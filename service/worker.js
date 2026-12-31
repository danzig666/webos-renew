'use strict';
var fs = require('fs');
var Task = typeof Promise === 'function' ? Promise : require('./promise');
function loadCore() {
  if (typeof WebAssembly !== 'undefined') {
    try {
      return new WebAssembly.Instance(new WebAssembly.Module(
        fs.readFileSync(__dirname + '/renew.wasm'))).exports;
    } catch (_) { /* Some firmware exposes WebAssembly but disables compilation. */ }
  }
  return require('./legacy');
}
var core = loadCore();
var names = ['unverified','expired','healthy','reset','verify','renewed','session-changed'];
var buffer = new Uint8Array(core.memory.buffer,core.input(),4096);
function put(s,max) {
  if(typeof s !== 'string' || s.length > max) return 0;
  for(var i=0;i<s.length;i++) {
    var c=s.charCodeAt(i);
    if(c>127) return 0;
    buffer[i]=c;
  }
  return s.length;
}
function validToken(t) {
  var ok = !!core.valid_token(put(t,4096));
  for (var i=0;i<buffer.length;i++) buffer[i]=0;
  return ok;
}
function parse(s) {return core.parse(put(s,12));}

function run(io, state) {
  return Task.resolve().then(function() {
    var now = io.now();
    if (!state.enabled || (now >= state.checked && now < state.next)) return state;
    var token = io.token();
    var failures = state.failures || 0;
    var result = {enabled:true, checked:now, next:now+1000*core.retry_seconds(failures),
      failures:Math.min(3,failures+1), status:'retry', renewed:state.renewed || 0};
    if (!validToken(token)) {
      result.status = 'unavailable';
      return io.save(result);
    }
    io.save(result);
    function request(stage,before) {
      return Task.resolve().then(function() {
        return io.request(stage === 1 ? 'reset' : 'check', token);
      }).then(function(reply) {
        var current = parse(reply.errorMsg);
        var step = names[core.advance(stage,io.token() === token,reply.result === 'success',before,current)];
        if (step === 'reset') return request(1,current);
        if (step === 'verify') return request(2,before);
        result.status = step;
        if (step === 'renewed' || step === 'healthy' || step === 'expired') {
          result.seconds = current >>> 0;
          result.next = now + 86400000;
          result.failures = 0;
          if (step === 'renewed') result.renewed = now;
        }
      });
    }
    return request(0,0).then(function(){return io.save(result);},function(){return result;});
  });
}
module.exports = {run:run,validToken:validToken,parse:parse};
