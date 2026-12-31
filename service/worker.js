'use strict';
const fs = require('fs');
const core = new WebAssembly.Instance(new WebAssembly.Module(
  fs.readFileSync(__dirname + '/renew.wasm'))).exports;
const names = ['unverified','expired','healthy','reset','verify','renewed','session-changed'];

const buffer = new Uint8Array(core.memory.buffer,core.input(),4096);
function put(s,max) {
  if(typeof s !== 'string' || s.length > max) return 0;
  for(let i=0;i<s.length;i++) {
    const c=s.charCodeAt(i);
    if(c>127) return 0;
    buffer[i]=c;
  }
  return s.length;
}
function validToken(t) {
  const ok = !!core.valid_token(put(t,4096));
  buffer.fill(0);
  return ok;
}
function parse(s) {return core.parse(put(s,12));}

async function run(io, state) {
  const now = io.now();
  if (!state.enabled || (now >= state.checked && now < state.next)) return state;
  const token = io.token();
  const failures = state.failures || 0;
  const result = {enabled:true, checked:now, next:now+1000*core.retry_seconds(failures),
    failures:Math.min(3,failures+1), status:'retry', renewed:state.renewed || 0};
  if (!validToken(token)) {
    result.status = 'unavailable';
    return io.save(result);
  }
  io.save(result);
  let before = 0;
  try {
    for (let stage=0; stage<3; stage++) {
      const reply = await io.request(stage === 1 ? 'reset' : 'check', token);
      const current = parse(reply.errorMsg);
      const step = names[core.advance(stage,io.token() === token,reply.result === 'success',before,current)];
      if (step === 'reset') {before = current; continue;}
      if (step === 'verify') continue;
      result.status = step;
      if (step === 'renewed' || step === 'healthy' || step === 'expired') {
        result.seconds = current >>> 0;
        result.next = now + 86400000;
        result.failures = 0;
        if (step === 'renewed') result.renewed = now;
      }
      break;
    }
  } catch (_) { return result; }
  return io.save(result);
}
module.exports = {run,validToken,parse};
