'use strict';
// Run the service entry point with synthetic activity, filesystem and LG responses.
const assert=require('assert').strict;
const fs=require('fs'), path=require('path'), Module=require('module');
const base=path.resolve(process.argv[2]||'service');
const app=require(path.join(base,'package.json')).name.slice(0,-8);
const handlers={}, calls=[], activities=[], completions=[];
let data, now=1700000000000, schedule=true;
const original=Module._load;
class FakeService {
  constructor(id){
    assert.equal(id,app+'.service');
    this.activityManager={complete:(activity,opts,done)=>{completions.push(opts.restart);done();}};
  }
  register(method,handler){handlers[method]=handler;}
  call(uri,params,cb){activities.push({uri,params});cb({payload:{returnValue:schedule}});}
}
const disk=Object.create(fs);
disk.openSync=file=>{assert.equal(file,'/var/luna/preferences/devmode_enabled');return 5;};
disk.readSync=(_,buf)=>buf.write('fictional123\n');
disk.closeSync=()=>{};
disk.readFileSync=function(file,...args){
  if(!file.endsWith('state.json')) return fs.readFileSync(file,...args);
  if(!data) throw Object.assign(Error(),{code:'ENOENT'});
  return data;
};
disk.writeFileSync=(_,body)=>{data=body;};
disk.renameSync=()=>{};
const replies=['12:00:00','','990:00:00','965:00:00'];
Module._load=function(id,parent,...args){
  if(id==='webos-service') return FakeService;
  if(id==='fs' && parent.filename.startsWith(base)) return disk;
  if(id==='./transport') return {createRequest:()=>async op=>{
    calls.push(op);
    return {result:'success',errorMsg:replies.shift()};
  }};
  return original.call(this,id,parent,...args);
};
Date.now=()=>now;
require(path.join(base,'service.js'));
function invoke(method,caller=app){
  return new Promise(res=>handlers[method]({ls2Message:{applicationID:()=>caller+' 123'},
    activity:method==='tick'?{}:null,respond:res}));
}
async function test(){
  assert(!(await invoke('enable','other')).returnValue);
  assert(!(await invoke('status')).state.enabled);
  schedule=false;
  assert(!(await invoke('enable')).returnValue);
  assert(!data);
  schedule=true;
  const results=await Promise.all([invoke('enable'),invoke('tick')]);
  assert.equal(results[0].state.status,'renewed');
  const a=activities[1].params.activity;
  assert(a.type.persist);
  assert.equal(a.callback.method,'luna://'+app+'.service/tick');
  assert.equal(a.schedule.interval,'1h');
  assert.deepEqual(calls,['check','reset','check']);
  assert(!data.includes('fictional'));
  now+=86400000;
  assert.equal((await invoke('tick')).state.status,'healthy');
  assert(!(await invoke('disable')).state.enabled);
  assert(activities[2].uri.endsWith('/cancel'));
  now+=86400000;
  await invoke('tick');
  assert.deepEqual(completions,[true,true,false]);
  assert.equal(calls.length,4);
  console.log('Passed service lifecycle, schedule and concurrency checks');
}
const timeout=setTimeout(()=>process.exit(1),5000);
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>clearTimeout(timeout));
