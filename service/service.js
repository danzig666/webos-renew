'use strict';
const fs = require('fs');
const Service = require('webos-service');
const id = require('./package.json').name;
const service = new Service(id);
const file = __dirname + '/state.json';
const name = id + '.hourly';
const worker = require('./worker');
const io = {
  now: Date.now,
  request: require('./transport').createRequest(),
  token() {
    let fd;
    try {
      fd = fs.openSync('/var/luna/preferences/devmode_enabled','r');
      const buf = Buffer.alloc(4100);
      const n = fs.readSync(fd,buf,0,buf.length,0);
      return n < buf.length ? buf.toString('utf8',0,n).trim() : '';
    } catch (_) { return ''; }
    finally { if (fd !== undefined) fs.closeSync(fd); }
  },
  save(state) {
    fs.writeFileSync(file+'.tmp', JSON.stringify(state), {mode:384});
    fs.renameSync(file+'.tmp',file);
    return state;
  }
};
function load() {
  try {
    const s = JSON.parse(fs.readFileSync(file,'utf8'));
    if (typeof s.enabled !== 'boolean') throw Error();
    return s;
  } catch (e) {
    if (e.code === 'ENOENT') return {enabled:false};
    throw Error('storage');
  }
}
function activity(enable) {
  return new Promise(function(resolve) {
    const timer = setTimeout(function(){resolve(false);},10000);
    service.call('luna://com.palm.activitymanager/'+(enable?'create':'cancel'),
      enable ? {activity:{name,description:'Developer Mode renewal',
        type:{foreground:true,persist:true},schedule:{interval:'1h'},
        callback:{method:'luna://'+id+'/tick',params:{}}},
        start:true, replace:true, subscribe:false} : {activityName:name},
      function(m){clearTimeout(timer); resolve(!!m.payload && m.payload.returnValue === true);});
  });
}
async function handle(method) {
  let s = load();
  if (method === 'status') return s;
  if (method === 'disable') {
    s.enabled = false;
    io.save(s);
    s.warning = !(await activity(false));
    return s;
  }
  if (method === 'enable') {
    if (!(await activity(true))) throw Error('schedule');
    if (!s.enabled && s.status === 'unavailable') s.next = 0;
    s.enabled = true;
    io.save(s);
  }
  return worker.run(io,s);
}
let queue = Promise.resolve();
['status','enable','disable','tick'].forEach(function(method) {
  service.register(method,function(m) {
    if (method !== 'tick') {
      const raw = m.ls2Message;
      if (!raw || !raw.applicationID || (raw.applicationID() || '').split(' ')[0] !== id.slice(0,-8))
        return m.respond({returnValue:false,errorText:'Caller unavailable'});
    }
    queue = queue.then(async function() {
      let response;
      try { response = {returnValue:true,state:await handle(method)}; }
      catch(e) { response = {returnValue:false,errorText:e.message === 'schedule' ?
        'Could not schedule renewal' : 'Service or storage error'}; }
      if (method === 'tick' && m.activity) {
        service.activityManager.complete(m.activity,
          {restart:!response.state || response.state.enabled},function(){m.respond(response);});
      } else m.respond(response);
    }).catch(function(){});
  });
});
