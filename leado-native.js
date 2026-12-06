// ===== LEADO ANDROID APP (Capacitor) =====
// Ye file sirf Leado ke Android app ke andar kaam karti hai. Browser / purane app mein kuch nahi karti.
(function(){
  var C = window.Capacitor;
  var isNative = !!(C && C.isNativePlatform && C.isNativePlatform());
  window.LEADO_NATIVE = isNative;
  if(!isNative) return;
  document.documentElement.classList.add('leado-native');
  var P = C.Plugins || {};
  var LN = P.LocalNotifications;

  // ---------- Google login: app ke andar Google ka apna login ----------
  window.leadoNativeGoogleSignIn = async function(){
    var FA = P.FirebaseAuthentication;
    if(!FA) throw new Error('Google login plugin nahi mila');
    var res = await FA.signInWithGoogle();
    var tok = res && res.credential && res.credential.idToken;
    if(!tok) throw new Error('Google se token nahi mila');
    var cred = window._fbGoogleAuthProvider.credential(tok);
    return window._fbFunctions.signInWithCredential(window._fbAuth, cred);
  };

  // ---------- WhatsApp / call: seedha phone ke app mein ----------
  window.openWhatsApp = function(scheme){
    var url = String(scheme || '');
    var m = url.match(/^whatsapp:\/\/send\?(.*)$/i);
    if(m){
      var q = new URLSearchParams(m[1]);
      var ph = (q.get('phone') || '').replace(/\D/g, '');
      var tx = q.get('text');
      url = 'https://wa.me/' + ph + (tx ? '?text=' + encodeURIComponent(tx) : '');
    }
    window.location.href = url;   // app ise WhatsApp mein kholta hai
  };

  // ---------- Voice se likhna: Android ki apni "bol kar likho" service ----------
  var SR = P.SpeechRecognition;
  if(SR){
    window.startVoice = async function(targetId, btnId, mode){
      var btn = document.getElementById(btnId), input = document.getElementById(targetId);
      if(!btn || !input) return;
      if(btn.classList.contains('listening')){ try{ await SR.stop(); }catch(e){} btn.classList.remove('listening'); return; }
      try{
        var av = await SR.available();
        if(!av || !av.available){ showToast('⚠️ Phone mein voice service nahi mili — Google app update karein'); return; }
        var perm = await SR.checkPermissions();
        if(perm.speechRecognition !== 'granted') perm = await SR.requestPermissions();
        if(perm.speechRecognition !== 'granted'){ showToast('⚠️ Mic ki permission dein (Settings → Apps → Leado → Permissions)'); return; }
        btn.classList.add('listening');
        var res = await SR.start({ language: targetId === 'fName' ? 'en-IN' : 'hi-IN', maxResults: 1, prompt: 'Boliye…', popup: true, partialResults: false });
        var t = (res && res.matches && res.matches[0]) || '';
        if(!t){ showToast('⚠️ Kuch suna nahi — dobara boliye'); return; }
        if(mode === 'number') t = t.replace(/[^0-9]/g, '');
        if(input.tagName === 'TEXTAREA') input.value = input.value ? input.value + ' ' + t : t; else input.value = t;
        input.dispatchEvent(new Event('input'));
        showToast('✅ Suna: ' + t.slice(0, 30));
      }catch(e){
        var m = (e && e.message) || String(e);
        showToast(/cancel|No match|didn/i.test(m) ? '⚠️ Kuch suna nahi — dobara boliye' : '⚠️ Voice: ' + m);
      }finally{ btn.classList.remove('listening'); }
    };
  }

  // ---------- Caller ID + Contacts (LeadoNative plugin) ----------
  var LNX = P.LeadoNative;
  if(LNX){
    function k10(ph){ var d = String(ph || '').replace(/\D/g, ''); return d.length > 10 ? d.slice(-10) : d; }
    // Leads ki chhoti list phone ko do (call aane par number milane ke liye)
    window.leadoSyncCallerData = function(){
      try{
        var map = {};
        ((typeof leads !== 'undefined' && leads) || []).forEach(function(l){
          var k = k10(l && l.phone); if(k.length < 7) return;
          var lastCall = (l.callHistory && l.callHistory.length) ? (l.callHistory[l.callHistory.length - 1].notes || '') : '';
          map[k] = { name: l.name || '', project: l.project || '', status: l.status || '', last: String(l.lastTalk || lastCall || l.nextNote || '').slice(0, 80) };
        });
        LNX.setCallerData({ map: JSON.stringify(map) });
      }catch(e){}
    };
    // Lead card ka "Save" — seedha phone ki contacts mein (ek tap)
    window.openContactModal = async function(id){
      var l = ((typeof leads !== 'undefined' && leads) || []).find(function(x){ return x.id === id; });
      if(!l) return;
      var d = String(l.phone || '').replace(/\D/g, '');
      var phone = String(l.phone || '').trim().charAt(0) === '+' ? String(l.phone).trim() : (d.length === 10 ? '+91' + d : (d.length === 12 && d.indexOf('91') === 0 ? '+' + d : String(l.phone || '')));
      try{
        var r = await LNX.saveContact({
          name: (l.name || 'Lead') + (l.project ? ' (' + l.project + ')' : ''),
          phone: phone,
          company: 'Leado lead' + (l.project ? ' — ' + l.project : ''),
          note: [l.area ? 'Area: ' + l.area : '', l.source ? 'Source: ' + l.source : '', l.lastTalk ? 'Baat: ' + l.lastTalk : ''].filter(Boolean).join(' | ')
        });
        if(r && r.existed) showToast('ℹ️ Ye number pehle se contacts mein hai: ' + (r.existingName || ''));
        else showToast('✅ ' + (l.name || 'Lead') + ' phone ki contacts mein save ho gaya', 'success');
      }catch(e){ showToast('⚠️ ' + ((e && e.message) || 'Contact save nahi hua')); }
    };
    // "Anjaan number" notification se aaye to nayi lead ka form, number bhar kar
    async function checkPendingNewLead(){
      try{
        var r = await LNX.takePendingNewLead();
        if(r && r.phone){
          openAddModal();
          setTimeout(function(){ var f = document.getElementById('fPhone'); if(f){ f.value = k10(r.phone); f.dispatchEvent(new Event('input')); } }, 200);
          showToast('📞 Naye number ki lead banayein');
        }
      }catch(e){}
    }
    window.addEventListener('load', function(){ setTimeout(checkPendingNewLead, 2500); });
    document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') setTimeout(checkPendingNewLead, 600); });

    // Settings mein "Caller ID" ka card
    async function renderCallerCard(){
      var modal = document.getElementById('settingsModal'); if(!modal) return;
      var host = modal.querySelector('.modal'); if(!host) return;
      var card = document.getElementById('leadoCallerCard');
      if(!card){
        card = document.createElement('div'); card.id = 'leadoCallerCard'; card.className = 'leado-caller-card';
        // Settings ke heading ke turant neeche
        host.insertBefore(card, host.children[2] || null);
      }
      var s = {}; try{ s = await LNX.callerIdStatus(); }catch(e){}
      function row(ok, label, btnText, act){
        return '<div class="lcc-row"><span class="lcc-dot ' + (ok ? 'ok' : '') + '"></span><span class="lcc-label">' + label + '</span>' +
          (ok ? '<span class="lcc-ok">Chalu</span>' : '<button type="button" class="lcc-btn" data-act="' + act + '">' + btnText + '</button>') + '</div>';
      }
      card.innerHTML = '<div class="lcc-title"><i class=ic-phone></i> Caller ID (call aate hi lead ki pehchaan)</div>' +
        row(s.role, 'Leado ko Caller ID app banayein', 'Chalu karein', 'role') +
        row(s.overlay, 'Call screen par patti dikhane ki ijazat', 'Ijazat dein', 'overlay') +
        row(s.contacts, 'Contacts (save + apne logon ko anjaan na maane)', 'Ijazat dein', 'contacts') +
        '<div class="lcc-note">Aapke clients ke number kisi server par nahi jaate — milan phone ke andar hi hota hai.</div>';
      card.querySelectorAll('.lcc-btn').forEach(function(b){
        b.onclick = async function(){
          var a = b.getAttribute('data-act');
          try{
            if(a === 'role') await LNX.requestCallerIdRole();
            else if(a === 'overlay') await LNX.openOverlaySettings();
            else if(a === 'contacts') await LNX.requestContactsPermission();
          }catch(e){ showToast('⚠️ ' + ((e && e.message) || e)); }
          setTimeout(renderCallerCard, 800);
        };
      });
    }
    new MutationObserver(function(){
      var m = document.getElementById('settingsModal');
      if(m && m.classList.contains('active')) renderCallerCard();
    }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', function(){
      var m = document.getElementById('settingsModal');
      if(document.visibilityState === 'visible' && m && m.classList.contains('active')) setTimeout(renderCallerCard, 500);
    });
  }

  // ---------- Follow-up alarm: phone khud bajayega (internet ke bina bhi) ----------
  if(!LN) return;
  var CH = 'leado_followups';
  function nid(id){ var h = 0; id = String(id); for(var i=0;i<id.length;i++){ h = (h*31 + id.charCodeAt(i)) | 0; } return Math.abs(h) % 2000000000 + 1; }
  function whenOf(l){
    if(!l.nextDate) return null;
    var p = String(l.nextDate).split('-'); var t = String(l.nextTime || '10:00').split(':');
    var d = new Date(+p[0], (+p[1]) - 1, +p[2], +t[0] || 0, +t[1] || 0, 0);
    return isNaN(d) ? null : d;
  }
  var ready = false;
  // Tap listener turant lagao (app band se khule tab bhi event na chhoote)
  try{
      LN.addListener('localNotificationActionPerformed', function(ev){
      var lid = null;
      try{ lid = ev && ev.notification && ev.notification.extra && ev.notification.extra.leadId; }catch(e){}
      if(lid && window.leadoOpenLeadFromNotif){ window.leadoOpenLeadFromNotif(lid); return; }
      try{ switchTabByName('followup'); updateBottomNav('followup'); }catch(e){}
    });
  }catch(e){}
  async function setup(){
    try{
      await LN.createChannel({ id: CH, name: 'Follow-up reminders', description: 'Lead follow-up ke alarm', importance: 5, visibility: 1, vibration: true, lights: true, lightColor: '#4F7CFF' });
    }catch(e){}
    try{
      var perm = await LN.checkPermissions();
      if(perm.display !== 'granted') perm = await LN.requestPermissions();
      ready = perm.display === 'granted';
      if(!ready) showToast('⚠️ Reminder ke liye notification permission dein (Settings → Apps → Leado)');
    }catch(e){ ready = false; }

    scheduleAll();
  }
  var busy = false, again = false;
  async function scheduleAll(){
    if(!ready) return;
    if(busy){ again = true; return; }
    busy = true;
    try{
      var pend = await LN.getPending();
      if(pend && pend.notifications && pend.notifications.length){
        await LN.cancel({ notifications: pend.notifications.map(function(n){ return { id: n.id }; }) });
      }
      var now = Date.now();
      var list = ((typeof leads !== 'undefined' && leads) || []).filter(function(l){ return l && l.nextDate && l.status !== 'converted' && l.status !== 'dead'; })
        .map(function(l){ return { l: l, at: whenOf(l) }; })
        .filter(function(x){ return x.at && x.at.getTime() > now + 15000; })
        .sort(function(a, b){ return a.at - b.at; })
        .slice(0, 60);
      if(list.length){
        await LN.schedule({ notifications: list.map(function(x){
          var l = x.l;
          return {
            id: nid(l.id), channelId: CH,
            title: '📞 Follow-up: ' + (l.name || 'Lead'),
            body: (l.project ? l.project + ' — ' : '') + (l.nextNote || 'Aaj call karna hai!'),
            largeBody: (l.project ? l.project + ' — ' : '') + (l.nextNote || 'Aaj call karna hai!') + (l.phone ? '\n' + l.phone : ''),
            schedule: { at: x.at, allowWhileIdle: true },
            smallIcon: 'ic_stat_leado', iconColor: '#4F7CFF',
            extra: { leadId: l.id }
          };
        }) });
      }
      console.log('[Native] Alarm set:', list.length);
    }catch(e){ console.log('[Native] Alarm error:', e && e.message); }
    finally{ busy = false; if(again){ again = false; setTimeout(scheduleAll, 500); } }
  }
  window.leadoNativeScheduleAll = scheduleAll;
  var _sa = scheduleAll;
  scheduleAll = async function(){ try{ if(window.leadoSyncCallerData) window.leadoSyncCallerData(); }catch(e){} return _sa(); };
  // Lead save / edit / delete ke baad alarm dobara set karo
  var t = null;
  function soon(){ clearTimeout(t); t = setTimeout(scheduleAll, 1500); }
  var _save = window.saveData;
  if(typeof _save === 'function'){ window.saveData = function(){ var r = _save.apply(this, arguments); soon(); return r; }; }
  window.addEventListener('load', function(){ setTimeout(setup, 1500); });
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') soon(); });
})();

// ===== Upar ki patti (status bar) ke icons ka rang =====
// Phone ki dark/light setting ki jagah Leado ke theme ke hisaab se:
// dark theme -> safed icons, light theme -> kaale icons. PIN/splash screen hamesha dark.
(function(){
  var C = window.Capacitor;
  if(!C || !C.isNativePlatform || !C.isNativePlatform()) return;
  var SB = (C.Plugins || {}).SystemBars;
  if(!SB || !SB.setStyle) return;
  var last = '';
  // Agar Leado khud patti ke peeche tak nahi failta (purana WebView), to patti ke peeche
  // phone ka safed rang hota hai -> wahan hamesha kaale icons.
  function behindBar(){
    try{
      var d = document.createElement('div');
      d.style.cssText = 'position:fixed;top:0;left:0;width:1px;visibility:hidden;pointer-events:none;height:max(var(--safe-area-inset-top,0px),env(safe-area-inset-top,0px))';
      document.body.appendChild(d); var h = d.getBoundingClientRect().height; d.remove();
      return h > 0;
    }catch(e){ return true; }
  }
  function want(){
    var b = document.body; if(!b) return 'DARK';
    if(!behindBar()) return 'LIGHT';
    var dark = !b.classList.contains('light-mode');
    var pin = document.getElementById('pinScreen');
    var spl = document.getElementById('splashScreen');
    var ob  = document.getElementById('onboardScreen');
    if(pin && pin.classList.contains('show')) dark = true;
    if(spl && getComputedStyle(spl).display !== 'none' && getComputedStyle(spl).opacity !== '0') dark = true;
    if(ob && getComputedStyle(ob).display !== 'none') dark = true;
    if(document.querySelector('.modal-overlay.active')) dark = true; // form ke peeche andhera parda
    return dark ? 'DARK' : 'LIGHT';
  }
  function apply(){
    var s = want(); if(s === last) return; last = s;
    try{ SB.setStyle({ style: s }); }catch(e){}
  }
  var t; function soon(){ clearTimeout(t); t = setTimeout(apply, 60); }
  function start(){
    apply();
    try{ new MutationObserver(soon).observe(document.body, { attributes:true, attributeFilter:['class','style'], subtree:true }); }catch(e){}
    setTimeout(apply, 1500); setTimeout(apply, 4000);
  }
  if(document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible'){ last=''; apply(); } });
})();
