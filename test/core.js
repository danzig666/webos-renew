'use strict';
const assert = require('assert').strict;
const worker = require('../service/worker');
async function test(){
  for(const s of ['','1:1:00','1:00:60','1:60:00','1234567:00:00','1:00:00\n','1:00:0İ',null])
    assert.equal(worker.parse(s),-1);
  assert.equal(worker.parse('999999:59:59')>>>0,3599999999);
  for (const t of ['','a&x','a'.repeat(4097),'Ł',null]) assert(!worker.validToken(t));
  assert(worker.validToken('a'.repeat(4096)));
  async function scenario(replies,expected,ops,change){
    const calls=[],writes=[];
    const io={now:()=>1,token:()=>calls.length===change?'different':'sample123',
      save:s=>{writes.push(JSON.stringify(s));return s;},
      request:async op=>{
        assert(writes.length);
        calls.push(op);
        const value=replies.shift();
        if(value===undefined) throw Error();
        return {result:value===false?'failure':'success',errorMsg:value};
      }};
    const s=await worker.run(io,{enabled:true});
    assert.equal(s.status,expected);
    assert.deepEqual(calls,ops.split(' '));
    assert(!writes.join('').includes('sample123'));
    assert.equal(await worker.run(io,s),s);
    assert.equal(calls.length,ops.split(' ').length);
  }
  await scenario(['169:00:00'],'healthy','check');
  await scenario(['0:00:00'],'expired','check');
  await scenario(['broken'],'unverified','check');
  await scenario([],'retry','check');
  await scenario(['168:00:00',true,'999:00:00'],'renewed','check reset check');
  await scenario(['1:00:00',true,'1:01:00'],'unverified','check reset check');
  await scenario(['1:00:00',false],'unverified','check reset');
  for(let i=1;i<=3;i++) await scenario(['1:00:00',true,'999:00:00'],'session-changed',
    ['check','check reset','check reset check'][i-1],i);
  let count=0;
  await assert.rejects(worker.run({now:()=>5,token:()=> 'abc',save(){throw Error();},
    request(){count++;}},{enabled:true}));
  assert.equal(count,0);
  console.log('Passed Rust/Wasm worker scenarios');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
