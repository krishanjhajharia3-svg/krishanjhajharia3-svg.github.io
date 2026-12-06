(function() {
  // 1. All <a href> clicks fix
  document.addEventListener('click', function(e) {
    var target = e.target.closest('a[href]');
    if (!target) return;
    var href = target.getAttribute('href');
    if (!href) return;
    if (
      href.startsWith('tel:') ||
      href.startsWith('mailto:') ||
      href.startsWith('whatsapp:') ||
      href.includes('wa.me') ||
      href.includes('api.whatsapp.com') ||
      href.includes('drive.google.com') ||
      href.includes('docs.google.com') ||
      href.includes('accounts.google.com') ||
      href.includes('calendar.google.com')
    ) {
      e.preventDefault();
      e.stopPropagation();
      if (window.Android && window.Android.openExternal) {
        window.Android.openExternal(href);
      } else {
        window.open(href, '_system');
      }
    }
  }, true);

  // 2. window.open() calls fix
  var _origOpen = window.open;
  window.open = function(url, target, features) {
    if (url && (
      url.includes('wa.me') ||
      url.includes('whatsapp') ||
      url.includes('drive.google.com') ||
      url.includes('docs.google.com') ||
      url.includes('accounts.google.com') ||
      url.includes('calendar.google.com') ||
      String(url).startsWith('tel:') ||
      String(url).startsWith('mailto:')
    )) {
      if (window.Android && window.Android.openExternal) {
        window.Android.openExternal(url);
        return null;
      }
      return _origOpen.call(window, url, '_system', features);
    }
    return _origOpen.call(window, url, target, features);
  };

  // 3. location.href assign fix (tel: links)
  var _origAssign = window.location.assign.bind(window.location);
  var externalPrefixes = ['tel:', 'mailto:', 'whatsapp:'];
  externalPrefixes.forEach(function(prefix) {
    document.addEventListener('click', function(e) {
      var el = e.target.closest('[onclick]');
      if (!el) return;
    }, true);
  });
})();

// ===== PREMIUM UX FUNCTIONS =====

// Ripple effect — har button pe
function addRipple(e){
  const btn = e.currentTarget;
  const existing = btn.querySelector('.ripple-effect');
  if(existing) existing.remove();
  const ripple = document.createElement('span');
  ripple.className = 'ripple-effect';
  const rect = btn.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 2;
  ripple.style.cssText = 'width:'+size+'px;height:'+size+'px;left:'+(e.clientX-rect.left-size/2)+'px;top:'+(e.clientY-rect.top-size/2)+'px;';
  btn.appendChild(ripple);
  setTimeout(()=>ripple.remove(), 600);
}

// Sab buttons pe ripple add karo
// ✅ Ripple effects — idle time mein lagao, startup block na ho
(function attachRipples(){
  function doAttach(){
    document.querySelectorAll('.btn-primary,.btn-purple,.action-btn,.bottom-nav-item,.icon-btn').forEach(btn=>{
      if(!btn._rippleAttached){ btn.addEventListener('click', addRipple); btn._rippleAttached=true; }
    });
  }
  if('requestIdleCallback' in window){
    requestIdleCallback(doAttach, {timeout:2000});
  } else {
    setTimeout(doAttach, 500);
  }
})();

// Confetti — lead save hone pe
function showConfetti(x, y){
  const colors = ['#d4a843','#f0c96a','#00d4aa','#ff4d6d','#a78bfa','#4d9fff','#ffffff'];
  for(let i=0; i<18; i++){
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.cssText = 
      'left:'+(x||50)+'%;top:'+(y||30)+'%;'+
      'background:'+colors[Math.floor(Math.random()*colors.length)]+';'+
      'transform:rotate('+Math.random()*360+'deg);'+
      'animation-delay:'+Math.random()*0.3+'s;'+
      'animation-duration:'+(0.8+Math.random()*0.6)+'s;'+
      'width:'+(6+Math.random()*6)+'px;height:'+(6+Math.random()*6)+'px;';
    document.body.appendChild(piece);
    setTimeout(()=>piece.remove(), 1500);
  }
}

// Premium toast — icon ke saath
const _origToast = window.showToast;
function showToast(msg, type=''){
  const t = document.getElementById('toast');
  msg = String(msg == null ? '' : msg);
  var lead = '', m = msg.match(/^\s*(\p{Extended_Pictographic})️?\s*/u);
  if(m){ lead = m[1]; msg = msg.slice(m[0].length); }
  msg = msg.replace(/\s?\p{Extended_Pictographic}️?/gu, '').trim();
  var icMap = {'✅':'check-circle','❌':'x-circle','⚠':'alert','📞':'phone','☁':'cloud','💾':'save','🗑':'trash','📋':'clipboard','🔔':'bell','⚡':'zap','📱':'phone-device','🏠':'home','📅':'calendar'};
  var kind = type || (lead==='✅' ? 'success' : lead==='❌' ? 'error' : lead==='⚠' ? 'warn' : '');
  var icon = icMap[lead] || (kind==='success' ? 'check-circle' : kind==='error' ? 'x-circle' : kind==='warn' ? 'alert' : 'info');
  t.textContent = '';
  var ie = document.createElement('i'); ie.className = 'ic-' + icon; t.appendChild(ie);
  t.appendChild(document.createTextNode(' ' + msg));
  t.className = 'toast show ' + kind;
  // Vibration — mobile pe
  if(navigator.vibrate){
    if(type==='success') navigator.vibrate([10,50,10]);
    else navigator.vibrate(10);
  }
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(()=>t.className='toast', 3000);
}

// Stat counter animation

// Premium updateStats — animated counters (override existing)
// NOTE: _origUpdateStats stub hata diya — ab direct updateStats mein dirty flag hai

// Skeleton loader

// Lead save hone pe confetti — _origSaveLead stub hata diya (saveLead already called directly)

// ===== SWIPE GESTURE — Tab navigation =====
(function(){
  // ✅ Swipe order matches bottom nav: Home → Leads → Visits → Follow-Up → Summary
  const TAB_ORDER = ['home','leads','visits','followup','summary','calc'];
  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let currentTabIndex = 0;
  
  // Current active tab track karo — bottom nav se
  function getCurrentTabIndex(){
    const active = document.querySelector('.bottom-nav-item.active');
    if(!active) return 0;
    const id = active.id.replace('bn-','');
    const idx = TAB_ORDER.indexOf(id);
    return idx >= 0 ? idx : 0;
  }
  
  // Swipe se tab change karo — animation ke saath
  function swipeToTab(direction){
    currentTabIndex = getCurrentTabIndex();
    let newIndex;
    if(direction === 'left'){
      newIndex = Math.min(currentTabIndex + 1, TAB_ORDER.length - 1);
    } else {
      newIndex = Math.max(currentTabIndex - 1, 0);
    }
    
    if(newIndex === currentTabIndex) return;
    
    const newTab = TAB_ORDER[newIndex];
    
    // Slide animation
    const mainContent = document.querySelector('.main-content');
    if(mainContent){
      mainContent.style.transition = 'transform 0.25s cubic-bezier(0.25,0.46,0.45,0.94), opacity 0.2s';
      mainContent.style.transform = direction === 'left' ? 'translateX(-15px)' : 'translateX(15px)';
      mainContent.style.opacity = '0.7';
      setTimeout(()=>{
        switchTabByName(newTab);
        mainContent.style.transform = direction === 'left' ? 'translateX(15px)' : 'translateX(-15px)';
        setTimeout(()=>{
          mainContent.style.transition = 'transform 0.25s cubic-bezier(0.25,0.46,0.45,0.94), opacity 0.2s';
          mainContent.style.transform = 'translateX(0)';
          mainContent.style.opacity = '1';
        }, 30);
      }, 150);
    } else {
      switchTabByName(newTab);
    }
    
    // Haptic feedback
    if(navigator.vibrate) navigator.vibrate(8);
  }
  
  // Touch events
  const mainEl = document.body;
  
  mainEl.addEventListener('touchstart', function(e){
    // Input fields pe swipe disable karo
    if(e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
    // Modal open hai toh swipe disable
    if(document.querySelector('.modal-overlay.active')) return;
    
    touchStartX = e.touches[0].clientX;
    touchStartY = e.touches[0].clientY;
    touchStartTime = Date.now();
  }, {passive: true});
  
  mainEl.addEventListener('touchend', function(e){
    if(!touchStartX) return;
    if(document.querySelector('.modal-overlay.active')) return;
    
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const diffX = touchStartX - touchEndX;
    const diffY = Math.abs(touchStartY - touchEndY);
    const elapsed = Date.now() - touchStartTime;
    
    // Conditions:
    // 1. Horizontal swipe > 60px
    // 2. Vertical movement < 50px (scroll nahi)
    // 3. Fast swipe < 400ms
    if(Math.abs(diffX) > 60 && diffY < 50 && elapsed < 400){
      if(diffX > 0){
        swipeToTab('left');   // Left swipe → agla tab
      } else {
        swipeToTab('right');  // Right swipe → pichla tab
      }
    }
    
    touchStartX = 0;
  }, {passive: true});
  
  // Tab indicator — bottom mein swipe hint
  function showSwipeHint(){
    const hint = document.createElement('div');
    hint.style.cssText = 'position:fixed;bottom:75px;left:50%;transform:translateX(-50%);background:rgba(212,168,67,0.9);color:#0a0f1a;font-size:11px;padding:6px 14px;border-radius:20px;z-index:999;font-family:Noto Sans Devanagari,sans-serif;font-weight:600;pointer-events:none;animation:fadeInUp 0.3s ease,fadeIn 0.3s ease;white-space:nowrap';
    hint.textContent = '← Swipe karke tabs badlein →';
    document.body.appendChild(hint);
    setTimeout(()=>{ hint.style.opacity='0'; hint.style.transition='opacity 0.5s'; setTimeout(()=>hint.remove(),500); }, 2500);
  }
  
  // Pehli baar hint dikhao
  if(!localStorage.getItem('swipe_hint_shown')){
    setTimeout(showSwipeHint, 3000);
    localStorage.setItem('swipe_hint_shown','1');
  }
})();

// Follow-up reminder schedule karo
async function scheduleFollowupNotification(lead){
  if(!lead.nextDate) return;
  // nextTime nahi hai toh default 09:00 use karo
  if(lead.status === 'converted' || lead.status === 'dead') return;
  // Time nahi diya to reminder subah 10 baje
  if(!lead.nextTime) lead = {...lead, nextTime: '10:00'};
  
  try{
    // Date + Time combine karo
    const notifDateTime = new Date(lead.nextDate + 'T' + (lead.nextTime||'10:00') + ':00');
    const now = new Date();
    
    // Past time hai toh skip karo
    if(notifDateTime <= now) return;
    
    // Local notification schedule karo — Service Worker use karega
    const delay = notifDateTime.getTime() - now.getTime();
    
    // Notification data localStorage mein save karo
    const notifs = JSON.parse(localStorage.getItem('scheduled_notifs')||'[]');
    // Purani notification remove karo same lead ki
    const filtered = notifs.filter(n => n.leadId !== lead.id);
    filtered.push({
      leadId: lead.id,
      leadName: lead.name,
      leadPhone: lead.phone,
      project: lead.project||'',
      scheduledTime: notifDateTime.getTime(),
      message: lead.nextNote || 'Follow-up karna hai!'
    });
    localStorage.setItem('scheduled_notifs', JSON.stringify(filtered));

    // Firestore mein FCM notification schedule karo (app band ho tab bhi aayegi!)
    try {
      const fcmToken = window._fcmToken;
      if(fcmToken && window._fbDb){
        const {doc, setDoc} = window._fbFunctions;
        await setDoc(doc(window._fbDb, 'scheduled_notifications', lead.id), {
          token: fcmToken,
          uid: (window._fbUser && window._fbUser.uid) || '',
          leadId: lead.id,
          leadName: lead.name,
          project: lead.project || '',
          message: lead.nextNote || 'Follow-up karna hai!',
          followupDateTime: notifDateTime.toISOString(),
          scheduledAt: new Date().toISOString(),
          status: 'pending'
        });
        console.log('FCM notification Firestore mein save hua:', lead.name);
      }
    } catch(e){ console.log('Firestore save error:', e); }
    
    // Service Worker ko message bhejo
    if('serviceWorker' in navigator && navigator.serviceWorker.controller){
      navigator.serviceWorker.controller.postMessage({
        type: 'SCHEDULE_NOTIFICATION',
        data: {
          leadId: lead.id,
          title: 'Follow-up: ' + lead.name,
          body: (lead.project?lead.project+' — ':'') + (lead.nextNote||'Aaj call karna hai!'),
          scheduledTime: notifDateTime.getTime(),
          delay: delay
        }
      });
    }
    
    // Browser setTimeout se bhi schedule karo (app open ho tab)
    if(delay > 0 && delay < 24*60*60*1000){ // 24 hours ke andar
      clearTimeout(window['notif_'+lead.id]);
      window['notif_'+lead.id] = setTimeout(function(){
        showBrowserNotification(
          '📞 Follow-up: ' + lead.name,
          (lead.project?lead.project+' — ':'') + (lead.nextNote||'Aaj call karna hai!'),
          lead.id
        );
      }, delay);
    }
    
    console.log('Notification scheduled for:', lead.name, 'at', notifDateTime);
  } catch(e){ console.log('Notification schedule error:', e); }
}

// Browser notification dikhao
function showBrowserNotification(title, body, leadId){
  if(!('Notification' in window)) return;
  if(Notification.permission !== 'granted'){
    Notification.requestPermission().then(p => {
      if(p === 'granted') showBrowserNotification(title, body, leadId);
    });
    return;
  }
  const notif = new Notification(title, {
    body: body,
    icon: 'https://krishanjhajharia3-svg.github.io/icon-192.png',
    badge: 'https://krishanjhajharia3-svg.github.io/icon-192.png',
    tag: 'followup-' + leadId,
    requireInteraction: true,
    vibrate: [200, 100, 200]
  });
  notif.onclick = function(){
    window.focus();
    editLead(leadId);
    notif.close();
  };
  // Haptic
  if(navigator.vibrate) navigator.vibrate([200,100,200]);
}

// Sab leads ke notifications schedule karo
function scheduleAllNotifications(){
  const today = localDateStr(new Date());
  const upcomingLeads = leads.filter(l => 
    l.nextDate && l.nextDate >= today && l.status !== 'converted' && l.status !== 'dead'
  );
  upcomingLeads.forEach(l => scheduleFollowupNotification(l));
  if(upcomingLeads.length > 0){
    console.log('Scheduled notifications for', upcomingLeads.length, 'leads');
  }
}

// Notification permission maango

// ✅ v3: duplicate permission requests हटाए — अब सिर्फ़ नीचे वाला load listener

// ===== PLOT CALCULATOR =====
(function(){
  function fmtC(n){ return '₹'+Math.round(n).toLocaleString('en-IN'); }

  function calcEMI(p,ar,ty){
    var r=ar/100/12, n=ty*12;
    if(r===0) return p/n;
    return p*r*Math.pow(1+r,n)/(Math.pow(1+r,n)-1);
  }

  window.doCalc = function(){
    var size    = parseFloat(document.getElementById('cPlotSize').value)||0;
    var unit    = document.getElementById('cUnit').value;
    var mRate   = parseFloat(document.getElementById('cMarketRate').value)||0;
    var bRate   = parseFloat(document.getElementById('cBankRate').value)||0;
    var lPct    = parseFloat(document.getElementById('cLoanPct').value)/100;
    var ir      = parseFloat(document.getElementById('cIR').value);
    var tenure  = parseFloat(document.getElementById('cTenure').value);

    if(!size||!mRate||!bRate){
      document.getElementById('calcResults').style.display='none'; return;
    }
    document.getElementById('calcResults').style.display='block';

    var ul={'gaj':'Gaj','sqft':'Sq Ft','sqm':'Sq M'}[unit];
    var mVal  = size*mRate;
    var bVal  = size*bRate;
    var loan  = bVal*lPct;
    var self  = Math.max(0, mVal-loan);
    var emi   = calcEMI(loan,ir,tenure);
    var tPay  = emi*tenure*12;
    var pPct  = Math.round(loan/tPay*100);
    var iPct  = 100-pPct;

    document.getElementById('cRMarket').textContent    = fmtC(mVal);
    document.getElementById('cRBankVal').textContent   = fmtC(bVal);
    document.getElementById('cRLoan').textContent      = fmtC(loan);
    document.getElementById('cRLoanSub').textContent   = 'Bank val × '+Math.round(lPct*100)+'%';
    document.getElementById('cRDiff').textContent      = fmtC(self);
    document.getElementById('cREmi').textContent       = fmtC(emi)+'/mo';
    document.getElementById('cREmiSub').textContent    = tenure+' saal · '+ir.toFixed(2)+'%';
    document.getElementById('cRTotalPay').textContent  = fmtC(loan+self);
    document.getElementById('cRTotalPaySub').textContent= fmtC(loan)+' + '+fmtC(self);
    document.getElementById('cBrPrincipal').textContent= fmtC(loan);
    document.getElementById('cBrRate').textContent     = ir.toFixed(2)+'% per year';
    document.getElementById('cBrTenure').textContent   = tenure+' Saal ('+tenure*12+' months)';
    document.getElementById('cBrEmi').textContent      = fmtC(emi)+' / month';
    document.getElementById('cBrTotal').textContent    = fmtC(tPay);
    document.getElementById('cBarP').style.flex        = pPct+'';
    document.getElementById('cBarI').style.flex        = iPct+'';
    document.getElementById('cBarPPct').textContent    = pPct+'%';
    document.getElementById('cBarIPct').textContent    = iPct+'%';

    window._calcData = {size,ul,mRate,bRate,lPct,ir,tenure,mVal,bVal,loan,self,emi,tPay};
  };

  window.calcReset = function(){
    ['cPlotSize','cMarketRate','cBankRate'].forEach(function(id){
      document.getElementById(id).value='';
    });
    document.getElementById('cLoanPct').value='80';
    document.getElementById('cLoanPctVal').textContent='80%';
    document.getElementById('cIR').value='8.5';
    document.getElementById('cIRVal').textContent='8.50%';
    document.getElementById('cTenure').value='20';
    document.getElementById('cTenureVal').textContent='20 Saal';
    document.getElementById('cUnit').value='gaj';
    document.getElementById('calcResults').style.display='none';
    window._calcData=null;
  };

  window.calcShare = function(){
    var r=window._calcData;
    if(!r){showToast('⚠️ Pehle calculate karein');return;}
    var msg='🏠 *Plot Calculation — Leado*\n\n'
      +'📐 '+r.size+' '+r.ul+'\n'
      +'Market Rate: ₹'+r.mRate.toLocaleString('en-IN')+'/'+r.ul+'\n'
      +'Bank Rate: ₹'+r.bRate.toLocaleString('en-IN')+'/'+r.ul+'\n\n'
      +'*Value:*\n'
      +'Market Value: '+fmtC(r.mVal)+'\n'
      +'Bank Valuation: '+fmtC(r.bVal)+'\n'
      +'Bank Loan ('+Math.round(r.lPct*100)+'%): '+fmtC(r.loan)+'\n'
      +'*Khud Dena Hoga: '+fmtC(r.self)+'*\n\n'
      +'*EMI:*\n'
      +r.ir.toFixed(2)+'% · '+r.tenure+' Saal\n'
      +'Monthly EMI: '+fmtC(r.emi)+'\n'
      +'Total Payment: '+fmtC(r.tPay);
    openWhatsApp('whatsapp://send?text='+encodeURIComponent(msg));
  };
})();
// ===== END PLOT CALCULATOR =====

// ===== THEME (v3 — एक ही सिस्टम: dark / amoled / light) =====
(function(){
  var SUN='<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>';
  var MOON='<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
  window.applyTheme = function(mode, skipSave){
    if(['dark','amoled','light'].indexOf(mode)<0) mode='dark';
    document.body.classList.remove('light-mode','dark-mode','amoled-mode');
    document.body.style.background='';
    if(mode==='light') document.body.classList.add('light-mode');
    else { document.body.classList.add('dark-mode'); if(mode==='amoled') document.body.classList.add('amoled-mode'); }
    var icon=document.getElementById('themeIcon');
    if(icon) icon.innerHTML = mode==='light' ? MOON : SUN;
    var meta=document.querySelector('meta[name="theme-color"]');
    if(meta) meta.setAttribute('content', mode==='light' ? '#ffffff' : (mode==='amoled' ? '#000000' : '#0f1923'));
    if(!skipSave) localStorage.setItem('leado_theme', mode);
  };
  window.getTheme = function(){ return localStorage.getItem('leado_theme') || 'dark'; };
  applyTheme(getTheme(), true);
  window.toggleTheme = function(){
    var next = getTheme()==='light' ? 'dark' : 'light';
    applyTheme(next);
    showToast(next === 'light' ? '☀️ Light Mode ON' : '🌙 Dark Mode ON');
  };
})();
// ===== END LIGHT MODE =====

// ===== VOICE INPUT =====
(function(){
  var SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  var activeRecog = null;

  window.startVoice = function(targetId, btnId, mode){
    if(!SpeechRecognition){
      showToast('⚠️ Aapka browser voice support nahi karta');
      return;
    }
    var btn = document.getElementById(btnId);
    var input = document.getElementById(targetId);
    if(!btn || !input) return;

    // Agar already sun raha hai toh band karo
    if(btn.classList.contains('listening')){
      if(activeRecog){ activeRecog.stop(); activeRecog = null; }
      btn.classList.remove('listening');
      return;
    }

    var recog = new SpeechRecognition();
    recog.lang = (targetId === 'fName') ? 'en-US' : 'hi-IN';
    recog.continuous = false;
    recog.interimResults = false;
    activeRecog = recog;

    btn.classList.add('listening');
    showToast('🎤 Bol rahe hain... sunna shuru');

    recog.onresult = function(e){
      var transcript = e.results[0][0].transcript;
      if(mode === 'number'){
        // Numbers only — Hindi mein bole toh bhi convert
        transcript = transcript.replace(/[^0-9]/g,'');
      }
      if(input.tagName === 'TEXTAREA'){
        input.value = input.value ? input.value + ' ' + transcript : transcript;
      } else {
        input.value = transcript;
      }
      // Trigger input event for reactivity
      input.dispatchEvent(new Event('input'));
      showToast('✅ Suna: ' + transcript.slice(0,30));
    };

    recog.onerror = function(e){
      showToast('⚠️ Voice error: ' + (e.error === 'no-speech' ? 'Kuch suna nahi' : e.error));
      btn.classList.remove('listening');
      activeRecog = null;
    };

    recog.onend = function(){
      btn.classList.remove('listening');
      activeRecog = null;
    };

    recog.start();
  };
})();

// ===== END VOICE INPUT =====

// ── Pull-to-refresh band karo ──
// overscroll-behavior:none CSS se handle ho raha hai

// ===== FOLLOW-UP FIXER =====
(function(){
  var STATUS_COLORS = {hot:'#ef4444',warm:'#f59e0b',cold:'#3b82f6',converted:'#10b981',dead:'#6b7280'};

  // Update count badge in Summary tab
  function updateFixerCount(){
    var noDate = leads.filter(function(l){
      return !l.nextDate;
    });
    var badge = document.getElementById('fixerCount');
    if(badge){
      badge.textContent = noDate.length;
      // div element hai — display block use karo, inline nahi
      badge.style.display = '';
    }
  }

  // Open modal
  window.openFixerModal = function(){
    renderFixerList();
    document.getElementById('fixerModal').classList.add('active');
  };

  // Close on backdrop
  // ✅ v3: पहले यहाँ crash होता था (modal HTML बाद में है) — इसलिए Unfollowed का Save बटन कभी चलता ही नहीं था
  document.addEventListener('DOMContentLoaded', function(){
    var fm = document.getElementById('fixerModal');
    if(fm) fm.addEventListener('click', function(e){ if(e.target === this) this.classList.remove('active'); });
  });

  function renderFixerList(){
    var noDate = leads.filter(function(l){
      return !l.nextDate;
    });

    var el = document.getElementById('fixerList');
    if(!el) return;

    if(noDate.length === 0){
      el.innerHTML = '<div class="fixer-empty"> Sab leads ki follow-up date set hai!</div>';
      return;
    }

    // Today's date as default
    var today = new Date();
    today.setDate(today.getDate() + 1); // Default: kal
    var defaultDate = localDateStr(today);

    el.innerHTML = noDate.map(function(l){
      var initials = esc((l.name||'?').trim().charAt(0).toUpperCase());
      var color = STATUS_COLORS[l.status] || '#6b7280';
      var statusLabel = {hot:'<i class=ic-flame></i> Hot',warm:'<i class=ic-star></i> Interested',cold:'<i class=ic-snowflake></i> Thinking',dead:'<i class=ic-ban></i> No',converted:'<i class=ic-check-circle></i> Done'}[l.status] || l.status;
      return [
        '<div class="fixer-lead-item" id="fli-'+l.id+'">',
          '<div class="fixer-lead-avatar" style="background:'+color+'">'+initials+'</div>',
          '<div class="fixer-lead-info">',
            '<div class="fixer-lead-name">'+esc(l.name)+'</div>',
            '<div class="fixer-lead-meta">'+statusLabel+' &bull; '+(l.project||'—')+(l.phone?' &bull; '+l.phone:'')+'</div>',
          '</div>',
          '<input type="date" class="fixer-date-inp" id="fd-'+l.id+'" value="'+defaultDate+'" min="'+localDateStr(new Date())+'">',
          '<button class="fixer-save-btn" data-id="'+l.id+'" onclick="fixerSave(this.dataset.id)">Save</button>',
          '<span class="fixer-saved" id="fs-'+l.id+'"><i class=ic-check-circle></i> Done</span>',
        '</div>'
      ].join('');
    }).join('');
  }

  window.fixerSave = function(id){
    var inp = document.getElementById('fd-'+id);
    if(!inp || !inp.value) return;

    var lead = leads.find(function(l){ return l.id === id; });
    if(!lead) return;

    lead.nextDate = inp.value;
    lead.lastUpdated = new Date().toISOString();

    // Save to Firebase
    // Update lead in local array and save
    var li = leads.findIndex(function(x){ return x.id===id; });
    if(li>=0) leads[li] = lead;
    // ✅ v3: पहले यहाँ save ही नहीं होता था — अब फ़ोन + cloud दोनों में save
    saveData();
    try{ renderFollowups(); renderHomeDashboard(); }catch(e){}

    // UI feedback
    var saveBtn = document.querySelector('[data-id="'+id+'"].fixer-save-btn');
    var doneMsg = document.getElementById('fs-'+id);
    if(saveBtn) saveBtn.style.display = 'none';
    if(doneMsg) doneMsg.style.display = 'inline';

    // Schedule notification
    scheduleFollowupNotification(lead);

    // Remove item after 1.5 sec
    setTimeout(function(){
      var item = document.getElementById('fli-'+id);
      if(item){
        item.style.transition = 'opacity .3s, max-height .3s';
        item.style.opacity = '0';
        item.style.maxHeight = '0';
        item.style.overflow = 'hidden';
        setTimeout(function(){
          item.remove();
          // Check if list empty
          var el = document.getElementById('fixerList');
          if(el && el.children.length === 0){
            el.innerHTML = '<div class="fixer-empty"> Sab leads ki follow-up date set hai!</div>';
          }
          updateFixerCount();
        }, 350);
      }
    }, 1200);

    showToast('✅ '+lead.name+' — follow-up set!');
    updateFixerCount();
    window._leado_dirty.stats = true;
  };

  // Update count whenever leads load
  var _origRender = window.renderLeads;
  window.renderLeads = function(){
    if(_origRender) _origRender.apply(this, arguments);
    updateFixerCount();
  };

  // Also update on stats update
  var _origStats = window.updateStats;
  window.updateStats = function(){
    if(_origStats) _origStats.apply(this, arguments);
    updateFixerCount();
  };
})();
// ===== END FOLLOW-UP FIXER =====

// ═══════════════════════════════════════════════════
// SETTINGS PAGE
// ═══════════════════════════════════════════════════
var _appSettings = {};

function loadSettings(){
  try{ _appSettings = JSON.parse(localStorage.getItem('leado_settings')||'{}'); }catch(e){ _appSettings={}; }
}

function saveSetting(key, val){
  _appSettings[key] = val;
  localStorage.setItem('leado_settings', JSON.stringify(_appSettings));
}

function getSetting(key, def){
  return _appSettings.hasOwnProperty(key) ? _appSettings[key] : def;
}

function openSettings(){
  loadSettings();
  document.getElementById('settingsModal').classList.add('active');
  // Fill profile fields
  document.getElementById('settName').value = (localStorage.getItem('leado_fname')||'') + (localStorage.getItem('leado_lname') ? ' '+localStorage.getItem('leado_lname') : '');
  document.getElementById('settPhone').value = getUserMobile();
  document.getElementById('settCity').value = getUserCity();
  document.getElementById('settProfession').value = getSetting('profession', 'Real Estate');
  // Avatar
  var photo = getSetting('profilePhoto','');
  var av = document.getElementById('settingsAvatarPreview');
  if(av){
    if(photo){ av.innerHTML='<img src="'+photo+'" style="width:100%;height:100%;object-fit:cover">'; }
    else{ av.textContent = (getUserName()||'K').charAt(0).toUpperCase(); }
  }
  // Theme buttons
  var theme = getTheme();
  ['dark','amoled','light'].forEach(function(t){
    var b = document.getElementById('theme-'+t);
    if(b) b.style.borderWidth = t===theme ? '2px' : '1px';
    if(b) b.style.borderColor = t===theme ? 'var(--accent-primary)' : 'var(--border)';
  });
  // Font size
  var fs = getSetting('fontSize','normal');
  ['small','normal','large'].forEach(function(f){
    var b = document.getElementById('font-'+f);
    if(b) b.style.borderWidth = f===fs ? '2px' : '1px';
    if(b) b.style.borderColor = f===fs ? 'var(--accent-primary)' : 'var(--border)';
  });
  // PIN timer
  var pt = getSetting('pinTimer',5);
  [1,5,15,0].forEach(function(v){
    var id = v===0?'pin-never':'pin-'+v;
    var b = document.getElementById(id);
    if(b){ b.style.borderWidth = v===pt?'2px':'1px'; b.style.borderColor = v===pt?'var(--accent-primary)':'var(--border)'; }
  });
  // Morning time
  var mt = getSetting('morningTime','08:00');
  ['7','8','9','10'].forEach(function(h){
    var b = document.getElementById('morn-'+h);
    var hh = h.length===1?'0'+h:h;
    if(b){ b.style.borderWidth = (hh+':00')===mt?'2px':'1px'; b.style.borderColor = (hh+':00')===mt?'var(--accent-primary)':'var(--border)'; }
  });
  document.getElementById('settMorningOn').checked = getSetting('morningBriefing', true);
  document.getElementById('settDndOn').checked = getSetting('dndEnabled', false);
  document.getElementById('settDndStart').value = getSetting('dndStart','22:00');
  document.getElementById('settDndEnd').value = getSetting('dndEnd','08:00');
  // Follow-up days
  var fd = getSetting('defaultFollowupDays',3);
  [1,2,3,5,7].forEach(function(d){
    var b = document.getElementById('fu-'+d);
    if(b){ b.style.borderWidth = d===fd?'2px':'1px'; b.style.borderColor = d===fd?'var(--accent-primary)':'var(--border)'; }
  });
  // WA template
  document.getElementById('settWaTemplate').value = getSetting('waTemplate','Namaste {naam} Ji! Aapne {project} ke baare mein enquiry ki thi. Koi update ya information chahiye to batayein.');
  // Projects & Sources
  renderSettingsProjects();
  renderSettingsSources();
}

function closeSettings(){
  document.getElementById('settingsModal').classList.remove('active');
}

function saveProfileSettings(){
  var name = document.getElementById('settName').value.trim();
  var phone = document.getElementById('settPhone').value.trim();
  var city = document.getElementById('settCity').value.trim();
  var profession = document.getElementById('settProfession').value.trim();
  if(!name){ showToast('⚠️ Naam zaroori hai!'); return; }
  // ✅ v3: प्रोफ़ाइल अब एक ही जगह सेव होती है (Home, Header, Footer सब में दिखेगी)
  var parts = name.split(/\s+/);
  localStorage.setItem('leado_fname', parts[0]);
  localStorage.setItem('leado_lname', parts.slice(1).join(' '));
  if(phone) localStorage.setItem('leado_mobile', phone);
  if(city) localStorage.setItem('leado_city', city);
  saveSetting('profession', profession || 'Real Estate');
  updateUserUI();
  try{ renderHomeDashboard(); }catch(e){}
  if(typeof saveUserProfileToFirestore === 'function'){
    saveUserProfileToFirestore({ fname: parts[0], lname: parts.slice(1).join(' '), mobile: getUserMobile(), whatsapp: getUserWhatsApp(), city: getUserCity(), updatedAt: new Date().toISOString() });
  }
  showToast('✅ Profile save ho gayi!','success');
}

function handleProfilePhoto(input){
  if(!input.files||!input.files[0]) return;
  var reader = new FileReader();
  reader.onload = function(e){
    var dataUrl = e.target.result;
    saveSetting('profilePhoto', dataUrl);
    var av = document.getElementById('settingsAvatarPreview');
    if(av) av.innerHTML='<img src="'+dataUrl+'" style="width:100%;height:100%;object-fit:cover">';
    var ha = document.getElementById('headerAvatar');
    if(ha) ha.innerHTML='<img src="'+dataUrl+'" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">';
    showToast('✅ Photo update ho gaya!','success');
  };
  reader.readAsDataURL(input.files[0]);
}

function applyThemeSetting(theme){
  applyTheme(theme);
  ['dark','amoled','light'].forEach(function(t){
    var b=document.getElementById('theme-'+t);
    if(b){b.style.borderWidth=t===theme?'2px':'1px';b.style.borderColor=t===theme?'var(--accent-primary)':'var(--border)';}
  });
  showToast('✅ Theme change ho gaya!','success');
}

function applyFontSize(size){
  saveSetting('fontSize', size);
  var scale = size==='small'?0.9:size==='large'?1.1:1;
  document.documentElement.style.zoom = scale; // v3: px वाले CSS पर भी असर
  ['small','normal','large'].forEach(function(f){
    var b=document.getElementById('font-'+f);
    if(b){b.style.borderWidth=f===size?'2px':'1px';b.style.borderColor=f===size?'var(--accent-primary)':'var(--border)';}
  });
}

async function changePinSetting(){
  var oldPin = document.getElementById('settOldPin').value;
  var newPin = document.getElementById('settNewPin').value;
  if(pinLockLeft() > 0){ showToast('⚠️ Bahut galat koshish — thodi der baad try karein'); return; }
  if(!(await pinVerify(oldPin))){ pinFail(); showToast('❌ Purana PIN galat hai!'); return; }
  if(!/^\d{4}$/.test(newPin)){ showToast('⚠️ Naya PIN 4 digits ka hona chahiye!'); return; }
  await pinStore(newPin); pinOk();
  document.getElementById('settOldPin').value='';
  document.getElementById('settNewPin').value='';
  showToast('✅ PIN change ho gaya!','success');
}

function setPinTimer(mins){
  saveSetting('pinTimer', mins);
  [1,5,15,0].forEach(function(v){
    var id=v===0?'pin-never':'pin-'+v;
    var b=document.getElementById(id);
    if(b){b.style.borderWidth=v===mins?'2px':'1px';b.style.borderColor=v===mins?'var(--accent-primary)':'var(--border)';}
  });
  showToast('✅ PIN timer set ho gaya!','success');
}

function setMorningTime(time){
  saveSetting('morningTime', time);
  var h = time.split(':')[0];
  ['7','8','9','10'].forEach(function(hh){
    var b=document.getElementById('morn-'+hh);
    var t=(hh.length===1?'0'+hh:hh)+':00';
    if(b){b.style.borderWidth=t===time?'2px':'1px';b.style.borderColor=t===time?'var(--accent-primary)':'var(--border)';}
  });
}

function setDefaultFollowup(days){
  saveSetting('defaultFollowupDays', days);
  [1,2,3,5,7].forEach(function(d){
    var b=document.getElementById('fu-'+d);
    if(b){b.style.borderWidth=d===days?'2px':'1px';b.style.borderColor=d===days?'var(--accent-primary)':'var(--border)';}
  });
  showToast('✅ Default follow-up '+days+' din set!','success');
}

// PROJECTS MANAGE
var _customProjects = null;
function getProjects(){
  if(!_customProjects){
    try{ _customProjects = JSON.parse(localStorage.getItem('leado_projects')||'null'); }catch(e){}
    if(!_customProjects) _customProjects = ['Imperial Estate','Imperial Galaxy','Solitair Home','Dream Town','Govind Vihar'];
  }
  return _customProjects;
}
function saveProjects(){
  localStorage.setItem('leado_projects', JSON.stringify(_customProjects));
  try{ renderProjectChips(); }catch(e){}
  // Update lead form dropdown
  var sel = document.getElementById('fProject');
  if(sel){
    var curr = sel.value;
    sel.innerHTML = '<option value="">-- Project chunein --</option>'
      + _customProjects.map(function(p){ return '<option value="'+esc(p)+'">'+esc(p)+'</option>'; }).join('')
      + '<option value="Other">Other (doosra project)</option>';
    if(curr) sel.value = curr;
  }
}
function renderSettingsProjects(){
  var list = document.getElementById('settProjectsList');
  if(!list) return;
  list.innerHTML = getProjects().map(function(p,i){
    // Check karo is project mein koi lead hai
    var inUse = leads.some(function(l){ return l.project === p; });
    var removeBtn = inUse
      ? '<span style="padding:3px 8px;font-size:10px;color:var(--text-muted);background:var(--bg-card2);border-radius:6px;border:1px solid var(--border)">Leads hain</span>'
      : '<button onclick="removeProject('+i+')" style="padding:3px 8px;background:rgba(255,71,87,.1);border:1px solid rgba(255,71,87,.3);border-radius:6px;color:var(--accent-red);cursor:pointer;font-size:11px">✕</button>';
    return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">'
      +'<span style="flex:1;font-size:12px;color:var(--text-primary)"><i class=ic-building></i> '+p+(inUse?' <span style="font-size:10px;color:var(--text-muted)">('+leads.filter(function(l){return l.project===p;}).length+' leads)</span>':'')+'</span>'
      +removeBtn
      +'</div>';
  }).join('');
}
function addProject(){
  var inp = document.getElementById('settNewProject');
  var name = (inp.value||'').trim();
  if(!name){ showToast('⚠️ Project naam daalo!'); return; }
  if(getProjects().indexOf(name)>=0){ showToast('⚠️ Yeh project pehle se hai!'); return; }
  _customProjects.push(name);
  saveProjects(); renderSettingsProjects();
  inp.value='';
  showToast('✅ '+name+' add ho gaya!','success');
}
function removeProject(i){
  if(!confirm('Delete project "'+_customProjects[i]+'"?')) return;
  _customProjects.splice(i,1);
  saveProjects(); renderSettingsProjects();
}

// SOURCES MANAGE
var _customSources = null;
function getSources(){
  if(!_customSources){
    try{ _customSources = JSON.parse(localStorage.getItem('leado_sources')||'null'); }catch(e){}
    if(!_customSources) _customSources = ['Meta Ads','Google Ads','Referral','Cold Call','WhatsApp','99acres','MagicBricks','Walk-in'];
  }
  return _customSources;
}
function saveSources(){
  localStorage.setItem('leado_sources', JSON.stringify(_customSources));
  var sel = document.getElementById('fSource');
  if(sel){
    var curr = sel.value;
    sel.innerHTML = _customSources.map(function(s){ return '<option value="'+s+'">'+s+'</option>'; }).join('');
    if(curr) sel.value = curr;
    else sel.value = _customSources[0]||'';
  }
}
function renderSettingsSources(){
  var list = document.getElementById('settSourcesList');
  if(!list) return;
  list.innerHTML = getSources().map(function(s,i){
    return '<div style="display:flex;align-items:center;gap:6px;margin-bottom:5px">'
      +'<span style="flex:1;font-size:12px;color:var(--text-primary)"><i class=ic-megaphone></i> '+s+'</span>'
      +'<button onclick="removeSource('+i+')" style="padding:3px 8px;background:rgba(255,71,87,.1);border:1px solid rgba(255,71,87,.3);border-radius:6px;color:var(--accent-red);cursor:pointer;font-size:11px">✕</button>'
      +'</div>';
  }).join('');
}
function addSource(){
  var inp = document.getElementById('settNewSource');
  var name = (inp.value||'').trim();
  if(!name){ showToast('⚠️ Source naam daalo!'); return; }
  _customSources.push(name);
  saveSources(); renderSettingsSources();
  inp.value='';
  showToast('✅ '+name+' add ho gaya!','success');
}
function removeSource(i){
  _customSources.splice(i,1);
  saveSources(); renderSettingsSources();
}

// BACKUP & RESTORE
function backupData(){
  var backup = { leads:leads, settings:_appSettings, projects:_customProjects, sources:_customSources, timestamp:new Date().toISOString() };
  var blob = new Blob([JSON.stringify(backup,null,2)],{type:'application/json'});
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href=url; a.download='leado_backup_'+localDateStr(new Date())+'.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); },2000);
  showToast('✅ Backup download ho gaya!','success');
}
function restoreData(input){
  if(!input.files||!input.files[0]) return;
  var reader = new FileReader();
  reader.onload = function(e){
    try{
      var data = JSON.parse(e.target.result);
      if(!confirm('Restore karoge? Current data replace ho jaayega!')) return;
      if(data.leads){ leads = data.leads; untombstoneCurrent(); saveData(); refreshAll(); }
      if(data.settings){ _appSettings = data.settings; localStorage.setItem('leado_settings',JSON.stringify(_appSettings)); }
      if(data.projects){ _customProjects = data.projects; saveProjects(); }
      if(data.sources){ _customSources = data.sources; saveSources(); }
      showToast('✅ Backup restore ho gaya!','success');
      closeSettings();
    }catch(err){ showToast('❌ File galat hai — valid backup choose karo'); }
  };
  reader.readAsText(input.files[0]);
}

// DATA CLEAR
function clearAllData(type){
  if(!type || type==='all'){
    if(!confirm('⚠️ Saara data delete ho jayega — wapas nahi aayega!\n\nPehle backup le lein!')) return;
    addDeletedIds(leads.map(function(l){return l.id;}));
    leads = []; saveData(); refreshAll();
    showToast('✅ Saara data clear ho gaya','success');
    closeSettings();
  } else if(type==='calls'){
    if(!confirm('Saari call history delete karni hai?')) return;
    leads.forEach(function(l){ l.callHistory=[]; l.lastUpdated=new Date().toISOString(); });
    saveData(); updateStats();
    showToast('✅ Call history clear ho gayi','success');
  } else if(type==='visits'){
    if(!confirm('Saari visits delete karni hain?')) return;
    leads.forEach(function(l){ l.visited=false; l.visitDate=''; l.visitNotes=''; l.visitPhotosLocal=null; l.visitPhotos=null; l.lastUpdated=new Date().toISOString(); });
    saveData(); renderVisits(); updateStats();
    showToast('✅ Visits clear ho gayi','success');
  }
}

// Load settings on start
document.addEventListener('DOMContentLoaded', function(){
  loadSettings();
  // पुराने वर्ज़न की theme setting को नए सिस्टम में ले आओ
  if(!localStorage.getItem('leado_theme') && getSetting('theme','')) applyTheme(getSetting('theme','dark'));
  var savedFont = getSetting('fontSize','normal');
  if(savedFont!=='normal') applyFontSize(savedFont);
  // पुराने Settings वाले नाम को एक बार migrate करो
  var oldName = getSetting('name','');
  if(oldName && !localStorage.getItem('leado_fname')){
    var pp = oldName.trim().split(/\s+/);
    localStorage.setItem('leado_fname', pp[0]); localStorage.setItem('leado_lname', pp.slice(1).join(' '));
  }
  if(localStorage.getItem('leado_fname')) updateUserUI();
  try{ renderProjectChips(); }catch(e){}
});
// ═══════════════════════════════════════════════════
// END SETTINGS
// ═══════════════════════════════════════════════════

// ===== SMART AREA DETECTION IN PROJECT FIELD =====
var _areaKeywords = [
  'road','marg','nagar','vihar','colony','sector','block','ward','mohalla',
  'chowk','crossing','circle','bypass','highway','path','lane','street',
  'ajmer','vaishali','mansarovar','malviya','tonk','sikar','jagatpura',
  'sanganer','kalwar','murlipura','pratap','vidyadhar','gandhi','nehru',
  'per chahiye','chahiye','ke paas','ke pass','wala','wali','area',
  'market','bazar','bazaar','chauraha','tiraha'
];

function detectAreaInProject(val){
  var warn = document.getElementById('projectAreaWarn');
  var msg = document.getElementById('projectAreaMsg');
  if(!warn || !msg || !val || val.length < 3) {
    if(warn) warn.style.display='none';
    return;
  }
  var lower = val.toLowerCase();
  var matched = _areaKeywords.find(function(kw){ return lower.indexOf(kw) >= 0; });
  if(matched){
    warn.style.display = 'block';
    msg.textContent = '"'+val+'" mein "'+matched+'" word hai — yeh project naam nahi lagta. Area field mein daalna chahiye?';
  } else {
    warn.style.display = 'none';
  }
}

function moveToArea(){
  var projectOther = document.getElementById('fProjectOther');
  var areaField = document.getElementById('fArea');
  var warn = document.getElementById('projectAreaWarn');
  if(!projectOther || !areaField) return;
  var val = projectOther.value.trim();
  if(val){
    // Area field mein daalo
    if(areaField.value && areaField.value.trim()){
      areaField.value = areaField.value.trim() + ', ' + val;
    } else {
      areaField.value = val;
    }
    // Project field clear karo
    projectOther.value = '';
    if(warn) warn.style.display = 'none';
    // Project dropdown reset karo
    var projSel = document.getElementById('fProject');
    if(projSel) projSel.value = '';
    var otherGrp = document.getElementById('otherProjectGroup');
    if(otherGrp) otherGrp.style.display = 'none';
    showToast('✅ Area field mein move ho gaya!', 'success');
    // Area field highlight karo
    areaField.style.borderColor = 'var(--accent-gold)';
    areaField.focus();
    setTimeout(function(){ areaField.style.borderColor = ''; }, 2000);
  }
}
// ===== END SMART AREA DETECTION =====

// ═══════════════════════════════════════════════════
// DAILY NOTIFICATION SYSTEM — PWA
// ═══════════════════════════════════════════════════
function isDNDTime(){
  try{ loadSettings(); }catch(e){}
  if(!getSetting('dndEnabled',false)) return false;
  var now = new Date();
  var curr = now.getHours()*60 + now.getMinutes();
  var start = (getSetting('dndStart','22:00')||'22:00').split(':');
  var end = (getSetting('dndEnd','08:00')||'08:00').split(':');
  var s = parseInt(start[0])*60+parseInt(start[1]||0);
  var e = parseInt(end[0])*60+parseInt(end[1]||0);
  return s>e ? (curr>=s||curr<e) : (curr>=s&&curr<e);
}

function sendLocalNotif(title, body, tag){
  if(!('Notification' in window) || Notification.permission!=='granted') return;
  if(isDNDTime()) return;
  // Android/PWA par 'new Notification()' kaam nahi karta — service worker se dikhao
  var opts = {
    body: body, icon: '/icon-192.png', badge: '/icon-192.png',
    tag: tag || 'leado', vibrate: [200,100,200], data: { url: '/' }
  };
  if('serviceWorker' in navigator){
    navigator.serviceWorker.ready
      .then(function(reg){ return reg.showNotification(title, opts); })
      .catch(function(e){ console.log('Notif error:', e.message); });
  } else {
    try{ new Notification(title, opts); }catch(e){ console.log('Notif error:', e.message); }
  }
}

function getFollowupStats(){
  var today = localDateStr(new Date());
  return {
    todayFU: leads.filter(function(l){return l.nextDate===today&&l.status!=='converted'&&l.status!=='dead';}),
    overdueFU: leads.filter(function(l){return l.nextDate&&l.nextDate<today&&l.status!=='converted'&&l.status!=='dead';}),
    hotLeads: leads.filter(function(l){return l.status==='hot';})
  };
}

function checkAndSendNotifs(){
  if(!('Notification' in window) || Notification.permission!=='granted') return;
  try{ loadSettings(); }catch(e){}
  var now = new Date();
  var h = now.getHours();
  var m = now.getMinutes();
  var todayStr = now.toDateString();

  // ── Morning Briefing ──
  if(getSetting('morningBriefing',true)){
    var mTime = (getSetting('morningTime','08:00')||'08:00').split(':');
    var mH=parseInt(mTime[0]), mM=parseInt(mTime[1]||0);
    var _nowMin=h*60+m; if(_nowMin>=mH*60+mM && h<12){ // v3: समय निकल जाए तो भी सुबह ऐप खोलने पर मिलेगा
      var lastMorn = localStorage.getItem('leado_last_morning');
      if(lastMorn!==todayStr){
        var stats = getFollowupStats();
        var total = stats.todayFU.length + stats.overdueFU.length;
        if(total>0){
          var body = '';
          if(stats.todayFU.length>0) body += '📅 Aaj ke: '+stats.todayFU.length+' follow-up';
          if(stats.overdueFU.length>0) body += (body?'\n':'')+'⚠️ Overdue: '+stats.overdueFU.length+' pending';
          body += '\n👆 Tap karke call karein!';
          sendLocalNotif('🔔 Leado — Aaj ke Follow-ups ('+total+')', body, 'morning-briefing');
          localStorage.setItem('leado_last_morning', todayStr);
        }
      }
    }
  }

  // ── Shaam 5 baje Hot Lead Alert ──
  if(h>=17 && h<21){
    var lastEvening = localStorage.getItem('leado_last_evening');
    if(lastEvening!==todayStr){
      var stats2 = getFollowupStats();
      if(stats2.hotLeads.length>0 && stats2.overdueFU.length>0){
        var hotNames = stats2.hotLeads.slice(0,3).map(function(l){return l.name||l.phone;}).join(', ');
        sendLocalNotif(
          '🔥 Hot Leads Pending! — Aaj call karo',
          hotNames + '\n' + stats2.overdueFU.length + ' overdue follow-ups hain abhi bhi!',
          'evening-hot'
        );
        localStorage.setItem('leado_last_evening', todayStr);
      }
    }
  }

  // ── Dopahar 1 baje — Aaj ke baaki follow-ups reminder ──
  if(h>=13 && h<17){
    var lastNoon = localStorage.getItem('leado_last_noon');
    if(lastNoon!==todayStr){
      var stats3 = getFollowupStats();
      if(stats3.todayFU.length>0){
        var pending = stats3.todayFU.filter(function(l){
          // Unhe dikhao jinhe aaj call nahi ki
          var lastCall = l.callHistory && l.callHistory.length ? l.callHistory[l.callHistory.length-1].date : '';
          return !lastCall || isoToLocalDate(lastCall)!==todayStr();
        });
        if(pending.length>0){
          sendLocalNotif(
            '⏰ '+pending.length+' Follow-up Baaki Hain Aaj!',
            pending.slice(0,3).map(function(l){return l.name||l.phone;}).join(', ')+'\n👆 Tap karke dekhein',
            'noon-reminder'
          );
          localStorage.setItem('leado_last_noon', todayStr);
        }
      }
    }
  }
}

// ── Scheduler start karo ──
function startNotifScheduler(){
  if(window._notifScheduler) clearInterval(window._notifScheduler);
  setTimeout(checkAndSendNotifs, 2000); // ऐप खुलते ही एक बार जाँचो
  // Har 60 second mein check karo
  window._notifScheduler = setInterval(checkAndSendNotifs, 60000);
  console.log('Notification scheduler started');
}

// ── Permission maango agar nahi hai ──
function requestNotifPermission(){
  if(!('Notification' in window)) return;
  function _granted(){
    startNotifScheduler();
    try{ scheduleAllNotifications(); }catch(e){}
  }
  if(Notification.permission==='default'){
    Notification.requestPermission().then(function(p){
      if(p==='granted'){ _granted(); showToast('✅ Notifications on ho gayi!','success'); }
    });
  } else if(Notification.permission==='granted'){
    _granted();
  }
}

// App load hone par start karo
window.addEventListener('load', function(){
  setTimeout(function(){
    requestNotifPermission();
  }, 3000);
  // Weekly chart aur funnel render karo
  setTimeout(function(){
    if(typeof renderWeeklyChart === 'function') renderWeeklyChart();
    if(typeof updateStats === 'function') updateStats();
  }, 2000);
});

// Notification test function — Settings mein use hoga
function testNotification(){
  if(Notification.permission!=='granted'){
    requestNotifPermission();
    return;
  }
  var stats = getFollowupStats();
  var total = stats.todayFU.length + stats.overdueFU.length;
  sendLocalNotif(
    '🔔 Test — Leado Notification',
    'Notification kaam kar rahi hai!\n' + (total>0 ? total+' follow-ups pending hain.' : 'Aaj koi follow-up nahi.'),
    'test-notif'
  );
  showToast('✅ Test notification bheji!','success');
}
// ═══════════════════════════════════════════════════
// END NOTIFICATION SYSTEM
// ═══════════════════════════════════════════════════

// ===== ANDROID BACK BUTTON =====
// Back dabane par: pehle khula form/popup band ho, phir Home tab, phir app se bahar
(function(){
  if(!window.history || !history.pushState) return;
  function openLayers(){ return Array.prototype.slice.call(document.querySelectorAll('.modal-overlay.active, #notifPopup.show')); }
  function closeLayer(el){
    if(el.id === 'notifPopup'){ try{ closeNotifPopup(); }catch(e){ el.classList.remove('show'); } return; }
    var btn = el.querySelector('[onclick^="close"], [onclick*=".close"], [onclick*="close"]');
    if(btn){ try{ btn.click(); }catch(e){} }
    if(el.classList.contains('active')) el.classList.remove('active');
  }
  function guard(){ try{ history.pushState({ leado: 1 }, ''); }catch(e){} }
  guard();
  window.addEventListener('popstate', function(){
    var layers = openLayers();
    if(layers.length){ closeLayer(layers[layers.length - 1]); guard(); return; }
    var cur = (document.querySelector('.tab-content.active') || {}).id;
    if(cur && cur !== 'tab-home'){ try{ switchTabByName('home'); updateBottomNav('home'); }catch(e){} guard(); return; }
    history.back();
  });
  // Koi form khule to follow-up popup hata do, taaki form ke upar na aaye
  new MutationObserver(function(muts){
    for(var i = 0; i < muts.length; i++){
      var t = muts[i].target;
      if(t.classList && t.classList.contains('modal-overlay') && t.classList.contains('active')){
        var p = document.getElementById('notifPopup'); if(p) p.classList.remove('show');
        break;
      }
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();

// ===== DIN BADALNE PAR REFRESH =====
// App raat bhar khula rahe to subah 'Aaj ke follow-ups' kal wale na dikhein
(function(){
  var day = todayStr();
  function check(){ var d = todayStr(); if(d !== day){ day = d; try{ refreshAll(); }catch(e){} } }
  document.addEventListener('visibilitychange', function(){ if(document.visibilityState === 'visible') check(); });
  setInterval(check, 60000);
})();
