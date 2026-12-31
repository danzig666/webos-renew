'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert').strict;
const dir=process.argv[2]||'app';
const manifest=require('path').resolve(dir,'appinfo.json');
const app=require(manifest);
const elements={};
const html=fs.readFileSync(dir+'/index.html','utf8');
for(const m of html.matchAll(/id="(\w+)"/g)) elements[m[1]]={focus(){document.activeElement=this;}};
const calls=[];
const now=Date.now();
let state={enabled:false}, visible;
class Bridge {
  call(uri,params){
    assert(uri.startsWith('luna://'+app.id+'.service/'));
    assert.equal(params,'{}');
    const method=uri.split('/').pop();
    calls.push(method);
    if(method==='enable') state={enabled:true,status:'healthy',checked:now-1000,seconds:900001,next:now+86400000};
    if(method==='disable') state.enabled=false;
    this.onservicecallback(JSON.stringify({returnValue:!!state,state}));
  }
}
const document={
  getElementById:id=>elements[id],
  addEventListener(event,fn){assert.equal(event,'visibilitychange');visible=fn;}
};
vm.runInNewContext(fs.readFileSync(dir+'/app.js','utf8'),{WebOSServiceBridge:Bridge,document,setTimeout,clearTimeout});
const value=id=>elements[id].textContent;
assert.equal(document.activeElement,elements.toggle);
assert.equal(value('checked'),'No checks yet');
elements.toggle.onclick();
assert.match(value('title'),/remaining/);
assert.match(value('info'),/Estimated expiry/);
assert.equal(document.activeElement,elements.refresh);
document.onkeydown({keyCode:37});
assert.equal(document.activeElement,elements.toggle);
document.onkeydown({keyCode:39});
assert.equal(document.activeElement,elements.refresh);
document.activeElement.onclick();
elements.toggle.onclick();
assert.deepEqual(calls,['status','enable','status','disable']);
assert.equal(value('toggle'),'Enable renewal');
assert.equal(value('next'),'Not scheduled');
assert.match(value('result'),/No extension/);
state={enabled:true,status:'renewed',renewed:now,checked:now-5000,seconds:700000,next:now+86400000};
visible();
assert.match(value('result'),/confirmed/);
assert.match(value('renewed'),/·/);
state.checked=now-800000000;
state.next=now-300;
visible();
assert.equal(value('title'),'Time left unknown');
assert.equal(value('next'),'Due now');
for(const status of ['retry','unverified','expired','unavailable','session-changed']){
  state={enabled:true,status,checked:now,next:now+60000};
  visible();
  assert.equal(elements.label.className,'warn');
  assert(!value('title').includes('remaining'));
  assert(value('result').length>0);
}
state=null;
visible();
assert.equal(value('title'),'Service unavailable');
assert.equal(value('next'),'Unknown');
assert.equal(document.activeElement,elements.refresh);
console.log('Passed UI history, forecasts, errors, resume and remote checks');

// Earlier webOS web engines expose the Palm bridge.
state={enabled:false};
vm.runInNewContext(fs.readFileSync(dir+'/app.js','utf8'),{PalmServiceBridge:Bridge,document,setTimeout,clearTimeout});
assert.equal(value('mode'),'Auto renewal off');
