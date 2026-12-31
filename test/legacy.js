'use strict';
// Deliberately ES5 so this runs unchanged on LG's oldest listed Node versions.
var assert = require('assert');
var fs = require('fs');
var path = require('path');
var Module = require('module');
var Events = require('events').EventEmitter;
var base = path.resolve(process.argv[2] || 'service');
var handlers = {}, calls = [], data, restarted;
var original = Module._load;
var replies = ['168:00:00','','999:00:00'];
var id = require(path.join(base,'package.json')).name;
if (process.argv[3] === 'fallback') {
  global.WebAssembly = undefined;
  global.Promise = undefined;
}
var disk = Object.create(fs);
disk.openSync = function(file) {
  assert.equal(file,'/var/luna/preferences/devmode_enabled');
  return 42;
};
disk.readSync = function(fd,b) { return b.write('mockSession123\n'); };
disk.closeSync = function() {};
disk.readFileSync = function(file,enc) {
  return /state\.json$/.test(file) ? data || '{"enabled":false}' : fs.readFileSync(file,enc);
};
disk.writeFileSync = function(file,body) { data = body; };
disk.renameSync = function() {};
function Service() {
  this.register = function(method,cb) { handlers[method] = cb; };
  this.call = function(uri,params,cb) { cb({payload:{returnValue:true}}); };
  this.activityManager = {complete:function(a,o,cb){restarted=o.restart;cb();}};
}
var https = {request:function(opts,cb) {
  assert.equal(opts.hostname,'developer.lge.com');
  assert(opts.rejectUnauthorized && opts.ca.length > 10);
  calls.push(opts.path.split('DevMode')[0]);
  var req = new Events();
  req.end = function() {
    var res = new Events();
    res.statusCode = 200;
    cb(res);
    var body = JSON.stringify({result:'success',errorMsg:replies.shift()});
    res.emit('data',Buffer.from ? Buffer.from(body) : new Buffer(body));
    res.emit('end');
  };
  return req;
}};
Module._load = function(key,parent) {
  if (key === 'webos-service') return Service;
  if (key === 'https') return https;
  if (key === 'fs' && parent.filename.indexOf(base) === 0) return disk;
  return original.apply(this,arguments);
};
require(path.join(base,'service.js'));
var worker = require(path.join(base,'worker.js'));
assert.equal(worker.parse('999999:59:59')>>>0,3599999999);
assert.equal(worker.parse('1:60:00'),-1);
assert(!worker.validToken('bad&token'));
var timer = setTimeout(function(){throw Error('Legacy test timed out');},4000);
function invoke(method,next) {
  handlers[method]({ls2Message:{applicationID:function(){return id.slice(0,-8);}},
    activity:method === 'tick' ? {} : null,
    respond:function(reply){process.nextTick(function(){assert(reply.returnValue);next(reply.state);});}});
}
invoke('enable',function(s) {
  assert.equal(s.status,'renewed');
  assert.equal(s.seconds,999*3600);
  assert.equal(data.indexOf('mockSession'),-1);
  invoke('tick',function(){
    assert(restarted);
    assert.deepEqual(calls,['/secure/Check','/secure/Reset','/secure/Check']);
    invoke('disable',function(off){
      assert(!off.enabled);
      clearTimeout(timer);
      console.log(process.version,'passed simulated renewal and scheduling');
    });
  });
});
