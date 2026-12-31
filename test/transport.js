'use strict';
const assert=require('assert').strict, EventEmitter=require('events');
const request=require('../service/transport').createRequest;
async function test(){
  let options;
  function fake(status,body){
    return request({request(opts,cb){
      options=opts;
      return Object.assign(new EventEmitter(),{destroy(){},end(){
        if(!status) return;
        const res=Object.assign(new EventEmitter(),{statusCode:status});
        cb(res);res.emit('data',Buffer.from(body));res.emit('end');
      }});
    }},25);
  }
  assert.equal((await fake(200,'{"result":"success"}')('check','abc')).result,'success');
  assert.equal(options.hostname,'developer.lge.com');
  assert.equal(options.path,'/secure/CheckDevModeSession.dev?sessionToken=abc');
  assert(options.rejectUnauthorized && options.ca.length>10);
  await assert.rejects(fake(302,'{}')('reset','abc'),/http-status/);
  assert.equal(options.path,'/secure/ResetDevModeSession.dev?sessionToken=abc');
  await assert.rejects(fake(200,'[]')('check','abc'),/invalid-response/);
  await assert.rejects(fake(200,' '.repeat(16385))('check','abc'),/response-too-large/);
  await assert.rejects(fake(0)('check','abc'),/timeout/);
  console.log('Passed HTTPS request, redirect, size limit and timeout checks');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
