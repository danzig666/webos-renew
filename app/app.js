'use strict';
function el(id){ return document.getElementById(id); }
var toggle=el('toggle'), refresh=el('refresh'), pending=null, enabled=false;
function date(time){ return new Date(time).toLocaleString(); }
function render(s) {
  enabled=s.enabled;
  toggle.hidden=false;
  toggle.textContent=enabled?'Disable renewal':'Enable renewal';
  el('mode').textContent=enabled?'Auto renewal on':'Auto renewal off';
  var titles={healthy:'Session healthy',renewed:'Renewal verified',expired:'Session expired',
    retry:'Connection failed',unavailable:'Session unavailable',unverified:'Could not verify session',
    'session-changed':'Session changed'};
  el('title').textContent=enabled?(titles[s.status]||'Waiting for first check'):'Keep Developer Mode active';
  var info='When enabled, Renew sends your TV’s Developer Mode session token only to LG. It checks daily and renews with seven days or less left.';
  if(enabled){
    info='Renew will try again automatically. Check your network and the Developer Mode app.';
    if(s.status==='expired'||s.status==='unavailable') info='Open LG Developer Mode and confirm you are signed in with an active session.';
    else if(typeof s.seconds==='number') {
      var minutes=Math.floor(s.seconds/60);
      info=Math.floor(minutes/1440)+' days, '+Math.floor(minutes/60)%24+' hours and '+minutes%60+' minutes left at last check.';
    }
  } else if(s.warning) info='Renewal is disabled locally. webOS could not confirm schedule removal.';
  el('info').textContent=info;
  el('dates').textContent=(s.checked?'Last check · '+date(s.checked):'')+(enabled&&s.next?'   /   Next eligible · '+date(s.next):'')+(s.renewed?'   /   Last renewal · '+date(s.renewed):'');
  toggle.focus();
}
function call(method){
  if(pending) return;
  el('title').textContent='Connecting…';
  el('info').textContent=''; el('dates').textContent='';
  toggle.hidden=true;
  var request=pending={};
  function finish(data){
    if(request!==pending) return;
    clearTimeout(request.timer);
    pending=null;
    if(data && data.returnValue && data.state) return render(data.state);
    el('title').textContent='Service unavailable';
    el('info').textContent=(data&&data.errorText)||'Refresh status to retry. Check that the full IPK is installed.';
    refresh.focus();
  }
  request.timer=setTimeout(function(){finish();},50000);
  try{
    var bridge=request.bridge=new WebOSServiceBridge();
    bridge.onservicecallback=function(raw){
      var data;
      try{data=JSON.parse(raw);}catch(e){}
      finish(data);
    };
    bridge.call('luna://io.github.danzig666.renew.service/'+method,'{}');
  }catch(e){finish();}
}
toggle.onclick=function(){call(enabled?'disable':'enable');};
refresh.onclick=function(){call('status');};
document.onkeydown=function(e){
  if(e.keyCode===37&&!toggle.hidden) toggle.focus();
  if(e.keyCode===39) refresh.focus();
};
call('status');
