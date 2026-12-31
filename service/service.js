'use strict';
var Task = typeof Promise === 'function' ? Promise : require('./promise');
var fs = require('fs');
var Service = require('webos-service');
var id = require('./package.json').name;
var service = new Service(id);
var file = __dirname + '/state.json';
var name = id + '.hourly';
var worker = require('./worker');
var io = {
  now: Date.now,
  request: require('./transport').createRequest(),
  token:function() {
    var fd;
    try {
      fd = fs.openSync('/var/luna/preferences/devmode_enabled','r');
      var buf = Buffer.alloc ? Buffer.alloc(4100) : new Buffer(4100);
      var n = fs.readSync(fd,buf,0,buf.length,0);
      return n < buf.length ? buf.toString('utf8',0,n).trim() : '';
    } catch (_) { return ''; }
    finally { if (fd !== undefined) fs.closeSync(fd); }
  },
  save:function(state) {
    fs.writeFileSync(file+'.tmp', JSON.stringify(state), {mode:384});
    fs.renameSync(file+'.tmp',file);
    return state;
  }
};
function load() {
  try {
    var s = JSON.parse(fs.readFileSync(file,'utf8'));
    if (typeof s.enabled !== 'boolean') throw Error();
    return s;
  } catch (e) {
    if (e.code === 'ENOENT') return {enabled:false};
    throw Error('storage');
  }
}
function activity(enable) {
  return new Task(function(resolve) {
    var timer = setTimeout(function(){resolve(false);},10000);
    service.call('luna://com.palm.activitymanager/'+(enable?'create':'cancel'),
      enable ? {activity:{name:name,description:'Developer Mode renewal',
        type:{foreground:true,persist:true},schedule:{interval:'1h'},
        callback:{method:'luna://'+id+'/tick',params:{}}},
        start:true, replace:true, subscribe:false} : {activityName:name},
      function(m){clearTimeout(timer); resolve(!!m.payload && m.payload.returnValue === true);});
  });
}
function handle(method) {
  var s = load();
  if (method === 'status') return s;
  if (method === 'disable') {
    s.enabled = false;
    io.save(s);
    return activity(false).then(function(ok) {
      s.warning = !ok;
      return s;
    });
  }
  if (method === 'enable') {
    return activity(true).then(function(ok) {
      if (!ok) throw Error('schedule');
      if (!s.enabled && s.status === 'unavailable') s.next = 0;
      s.enabled = true;
      io.save(s);
      return worker.run(io,s);
    });
  }
  return worker.run(io,s);
}
var queue = Task.resolve();
['status','enable','disable','tick'].forEach(function(method) {
  service.register(method,function(m) {
    if (method !== 'tick') {
      var raw = m.ls2Message;
      if (!raw || !raw.applicationID || (raw.applicationID() || '').split(' ')[0] !== id.slice(0,-8))
        return m.respond({returnValue:false,errorText:'Caller unavailable'});
    }
    queue = queue.then(function() {
      return handle(method);
    }).then(function(state) {
      return {returnValue:true,state:state};
    },function(e) {
      return {returnValue:false,errorText:e.message === 'schedule' ?
        'Could not schedule renewal' : 'Service or storage error'};
    }).then(function(response) {
      if (method === 'tick' && m.activity) {
        service.activityManager.complete(m.activity,
          {restart:!response.state || response.state.enabled},function(){m.respond(response);});
      } else m.respond(response);
    }).catch(function(){});
  });
});
