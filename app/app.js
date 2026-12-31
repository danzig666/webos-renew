'use strict';
function el(id) { return document.getElementById(id); }
function text(id, value) { el(id).textContent = value; }
var toggle = el('toggle'), refresh = el('refresh');
var pending = null, enabled = false;

function date(time) {
  var d = new Date(time);
  var months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  function two(n) { return ('0' + n).slice(-2); }
  return d.getDate()+' '+months[d.getMonth()]+' '+d.getFullYear()+' · '+two(d.getHours())+':'+two(d.getMinutes());
}
function duration(ms) {
  var m = Math.floor(ms / 60000);
  if (m < 1) return 'Under a minute';
  if (m < 60) return m+' min';
  if (m < 1440) return Math.floor(m/60)+'h '+m%60+'m';
  return Math.floor(m/1440)+'d '+Math.floor(m/60)%24+'h';
}
var outcomes = {
  healthy:'More than 7 days left. No extension needed.',
  renewed:'LG confirmed a longer session.',
  expired:'LG reported no time left.',
  retry:'The check did not finish.',
  unavailable:'No usable session token found.',
  unverified:'LG’s reply could not be verified.',
  'session-changed':'The session changed during the check.'
};
function headline(label, title, info, warn) {
  text('label',label);
  el('label').className = warn ? 'warn' : '';
  text('title',title);
  text('info',info);
}
function render(s, keepFocus) {
  var now = Date.now();
  enabled = s.enabled;
  var good = s.status === 'healthy' || s.status === 'renewed';
  var left = s.checked + s.seconds*1000 - now;
  var current = good && now >= s.checked && left > 0;
  var retry = s.checked && !good && s.status !== 'expired';
  var due = !s.next || now >= s.next || now < s.checked;
  toggle.hidden = false;
  toggle.textContent = enabled ? 'Disable renewal' : 'Enable renewal';
  text('mode',enabled ? 'Auto renewal on' : 'Auto renewal off');
  el('mode').className = enabled ? (current ? 'on' : 'warn') : '';
  text('checked',s.checked ? date(s.checked) : 'No checks yet');
  text('result',outcomes[s.status] || 'Enable renewal to check this TV’s session.');
  text('renewed',s.renewed ? date(s.renewed) : 'None recorded');
  text('verified',s.renewed ? 'Renew verified the extension with LG.' : 'Renew requests an extension at 7 days or less.');
  text('next',!enabled ? 'Not scheduled' : due ? 'Due now' : date(s.next));
  text('plan',!enabled ? 'No background checks while off.' :
    (due ? 'Waiting for webOS to run the check.' :
    (retry ? 'Retry' : 'Check')+' at or after this time while the TV is on.'));
  text('hint',enabled ? 'You can close Renew. The TV handles checks in the background.' :
    'Your session token goes only to LG. No PC or external scheduler is needed.');

  if (!enabled) {
    headline('Automatic renewal','Keep your session active',
      s.warning ? 'Renew is off. webOS could not confirm removal of the schedule. Any remaining checks will be skipped.' :
      'Renew checks Developer Mode daily. With 7 days or less left, it asks LG for more time and verifies the extension.',s.warning);
  } else if (current) {
    var expiry = 'Estimated expiry · '+date(now + left)+'\n';
    headline('Estimated time left',duration(left)+' remaining', expiry +
      (left <= 604800000 ? 'Renew will request more time if LG confirms 7 days or less at the next check.' :
      'Renew checks daily and asks LG for more time at 7 days or less.'));
  } else if (s.status === 'expired' || s.status === 'unavailable') {
    headline('Action needed',s.status === 'expired' ? 'Session expired' : 'Session unavailable',
      'Open LG Developer Mode and sign in to an active session. Renew cannot extend an expired session.',true);
  } else if (s.status === 'session-changed') {
    headline('Session updated','Session changed','Renew stopped the previous check. It will check the new session on its next attempt.',true);
  } else if (retry) {
    headline('Retry scheduled','Session unconfirmed','Check your TV’s internet connection and confirm the remaining time in LG Developer Mode. Renew will try again.',true);
  } else {
    headline('Awaiting a check','Time left unknown','Check LG Developer Mode for the current time left. Renew will check again when webOS runs the service.',true);
  }
  (keepFocus || enabled ? refresh : toggle).focus();
}
function call(method) {
  if (pending) return;
  var keepFocus = document.activeElement === refresh;
  var request = pending = {};
  toggle.disabled = refresh.disabled = true;
  headline('Developer Mode', method === 'enable' ? 'Enabling renewal…' :
    method === 'disable' ? 'Disabling renewal…' : 'Reading status…',
    method === 'enable' ? 'Setting up background checks. The first check can take a few seconds.' : '');
  function finish(data) {
    if (pending !== request) return;
    clearTimeout(request.timer);
    pending = null;
    toggle.disabled = refresh.disabled = false;
    if (data && data.returnValue && data.state) return render(data.state,keepFocus);
    toggle.hidden = true;
    text('mode','Status unknown');
    el('mode').className = 'warn';
    ['checked','renewed','next'].forEach(function(id){text(id,'Unknown');});
    ['result','verified','plan','hint'].forEach(function(id){text(id,'');});
    headline('Connection issue','Service unavailable',
      'Refresh status to retry. If the problem persists, check your installation and verify the session in LG Developer Mode.',true);
    refresh.focus();
  }
  request.timer = setTimeout(function(){finish();},50000);
  try {
    var Bridge = typeof WebOSServiceBridge !== 'undefined' ? WebOSServiceBridge : PalmServiceBridge;
    var bridge = request.bridge = new Bridge();
    bridge.onservicecallback = function(raw) {
      var data;
      try { data = JSON.parse(raw); } catch (_) {}
      finish(data);
    };
    bridge.call('luna://io.github.danzig666.renew.service/'+method,'{}');
  } catch (_) { finish(); }
}
toggle.onclick = function(){call(enabled ? 'disable' : 'enable');};
refresh.onclick = function(){call('status');};
document.onkeydown = function(e) {
  if (e.keyCode === 37 && !toggle.hidden) toggle.focus();
  if (e.keyCode === 39) refresh.focus();
};
document.addEventListener('visibilitychange',function(){
  if (!document.hidden) call('status');
});
call('status');
