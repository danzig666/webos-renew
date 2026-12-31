'use strict';
const fs=require('fs'),vm=require('vm'),assert=require('assert').strict;
const dir=process.argv[2]||'app';
const manifest=require('path').resolve(dir,'appinfo.json');
const app=require(manifest);
const elements={};
const html=fs.readFileSync(dir+'/index.html','utf8');
for(const m of html.matchAll(/id="(\w+)"/g)) elements[m[1]]={focus(){focus=this;}};
let focus, enabled=false;
const calls=[];
class Bridge {
  call(uri,params){
    assert(uri.startsWith('luna://'+app.id+'.service/'));
    assert.equal(params,'{}');
    const method=uri.split('/').pop();
    calls.push(method);
    if(method==='enable') enabled=true;
    if(method==='disable') enabled=false;
    this.onservicecallback(JSON.stringify({returnValue:true,state:{enabled,status:'healthy',seconds:90001}}));
  }
}
const document={getElementById:id=>elements[id]};
vm.runInNewContext(fs.readFileSync(dir+'/app.js','utf8'),{WebOSServiceBridge:Bridge,document,setTimeout,clearTimeout});
assert.equal(focus,elements.toggle);
elements.toggle.onclick();
assert.equal(elements.title.textContent,'Session healthy');
document.onkeydown({keyCode:39});
assert.equal(focus,elements.refresh);
focus.onclick();
elements.toggle.onclick();
assert.deepEqual(calls,['status','enable','status','disable']);
assert.equal(elements.toggle.textContent,'Enable renewal');
console.log('Passed UI bridge, controls and status checks');
