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
    LN.addListener('localNotificationActionPerformed', function(ev){
      try{ switchTabByName('followup'); updateBottomNav('followup'); }catch(e){}
    });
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
  // Lead save / edit / delete ke baad alarm dobara set karo
  var t = null;
  function soon(){ clearTimeout(t); t = setTimeout(scheduleAll, 1500); }
  var _save = window.saveData;
  if(typeof _save === 'function'){ window.saveData = function(){ var r = _save.apply(this, arguments); soon(); return r; }; }
  window.addEventListener('load', function(){ setTimeout(setup, 1500); });
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') soon(); });
})();
