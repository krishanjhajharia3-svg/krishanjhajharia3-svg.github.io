// ===== HELPERS (v3) =====
function localDateStr(d){d=d||new Date();if(!(d instanceof Date))d=new Date(d);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function todayStr(){return localDateStr(new Date());}
function isoToLocalDate(iso){if(!iso)return '';var d=new Date(iso);return isNaN(d)?'':localDateStr(d);}
function parseLocalDate(ds){if(!ds)return new Date(NaN);var p=String(ds).split('-');return new Date(+p[0],(+p[1])-1,+p[2]);}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function jsq(v){return String(v==null?'':v).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/"/g,'&quot;').replace(/</g,'&lt;');}
function waNumber(phone){var d=String(phone||'').replace(/\D/g,'');if(d.length>10)d=d.slice(-10);return '91'+d;}
function getDeletedIds(){try{return JSON.parse(localStorage.getItem('re_deleted_ids')||'[]');}catch(e){return [];}}
function addDeletedIds(ids){var s=getDeletedIds();ids.forEach(function(i){if(i&&s.indexOf(i)<0)s.push(i);});if(s.length>3000)s=s.slice(-3000);localStorage.setItem('re_deleted_ids',JSON.stringify(s));}
function untombstoneCurrent(){var ids={};leads.forEach(function(l){ids[l.id]=1;});localStorage.setItem('re_deleted_ids',JSON.stringify(getDeletedIds().filter(function(i){return !ids[i];})));}
function mergeLeadLists(local,cloud,deleted){
  var del={};(deleted||[]).forEach(function(i){del[i]=1;});
  var map={};
  (local||[]).forEach(function(l){if(l&&l.id&&!del[l.id])map[l.id]=l;});
  (cloud||[]).forEach(function(c){
    if(!c||!c.id||del[c.id])return;
    var l=map[c.id];
    if(!l){map[c.id]=c;return;}
    var lt=l.lastUpdated||l.createdAt||'',ct=c.lastUpdated||c.createdAt||'';
    if(ct>lt){var m=Object.assign({},c);if(!m.visitPhotosLocal&&l.visitPhotosLocal)m.visitPhotosLocal=l.visitPhotosLocal;map[c.id]=m;}
  });
  return Object.keys(map).map(function(k){return map[k];}).sort(function(a,b){return (b.createdAt||'').localeCompare(a.createdAt||'');});
}
function refreshAll(){
  try{renderLeads();}catch(e){}
  try{renderFollowups();}catch(e){}
  try{renderVisits();}catch(e){}
  try{updateStats();}catch(e){}
  try{renderHomeDashboard();}catch(e){}
  try{renderProjectChips();}catch(e){}
}
// फ़ोटो छोटा करें (compress)
function compressDataUrl(src,maxDim,quality){
  return new Promise(function(res,rej){
    var img=new Image();
    img.onload=function(){
      var sc=Math.min(1,maxDim/Math.max(img.width,img.height));
      var c=document.createElement('canvas');
      c.width=Math.max(1,Math.round(img.width*sc));c.height=Math.max(1,Math.round(img.height*sc));
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      res(c.toDataURL('image/jpeg',quality));
    };
    img.onerror=rej;img.src=src;
  });
}
function compressImage(file,maxDim,quality){
  return new Promise(function(res,rej){
    var fr=new FileReader();
    fr.onload=function(e){compressDataUrl(e.target.result,maxDim,quality).then(res,rej);};
    fr.onerror=rej;fr.readAsDataURL(file);
  });
}
// ===== END HELPERS =====
let leads=JSON.parse(localStorage.getItem('re_leads')||'[]');
let editingId=null,visitingId=null,contactId=null,currentFilter='all',deferredPrompt=null;

// ✅ ONE-TIME CLEANUP — App load par purana duplicate data hatao
(function cleanupOldStorage(){
  try{
    // 1. re_leads_backup tha — ab nahi chahiye (duplicate tha, ~32KB free)
    localStorage.removeItem('re_leads_backup');
    // 2. Sirf aaj aur kal ke snaps rakhein — baaki 5 din ke hatao (~100KB free)
    var today = new Date().getDay();
    var yesterday = (today + 6) % 7;
    for(var d = 0; d < 7; d++){
      if(d !== today && d !== yesterday){
        localStorage.removeItem('re_leads_snap_' + d);
      }
    }
  }catch(e){}
})();

// ✅ LAZY LOADING SYSTEM — Tab sirf tabhi render ho jab zaroorat ho
// Dirty Flags: data change hone par true hote hain → tab switch par render trigger hoga
window._leado_dirty = { leads:true, home:true, stats:true, followup:true, visits:true };
// Tab Init Flags: har tab sirf pehli baar poora setup kare — baad mein sirf data refresh
window._tabInit = { leads:false, home:false, stats:false, followup:false, visits:false };

// ===== ONBOARDING =====
function getUserName(){
  const f = localStorage.getItem('leado_fname')||'';
  const l = localStorage.getItem('leado_lname')||'';
  return (f+' '+l).trim() || 'Agent';
}
function getUserFirstName(){
  return localStorage.getItem('leado_fname') || 'Agent';
}
function getUserMobile(){
  return localStorage.getItem('leado_mobile') || '';
}
function getUserWhatsApp(){
  return localStorage.getItem('leado_whatsapp') || localStorage.getItem('leado_mobile') || '';
}
function getUserCity(){
  return localStorage.getItem('leado_city') || 'Jaipur';
}

function saveOnboarding(){
  const fname = document.getElementById('obFirstName').value.trim();
  const lname = document.getElementById('obLastName').value.trim();
  const mobile = document.getElementById('obMobile').value.trim();
  const err = document.getElementById('obErr');
  
  if(!fname || !lname || !mobile || mobile.length < 10){
    err.style.display='block';
    err.textContent = !fname||!lname ? 'Naam bharna zaroori hai!' : 'Sahi mobile number daalo!';
    return;
  }
  err.style.display='none';
  localStorage.setItem('leado_fname', fname);
  localStorage.setItem('leado_lname', lname);
  localStorage.setItem('leado_mobile', mobile);
  
  // Onboarding hide karo
  document.getElementById('onboardScreen').classList.remove('show');
  
  // UI update karo
  updateUserUI();
  
  showToast('✅ Swagat hai, '+fname+' ji! 🎉','success');
  
  // PIN screen dikhao
  setTimeout(function(){ initPinLock(); }, 500);
}

function updateUserUI(){
  const fname = getUserFirstName();
  const fullname = getUserName();
  const mobile = getUserMobile();
  const waNum = getUserWhatsApp();
  const city = getUserCity();
  
  // Header — naam dikhao
  const headerName = document.getElementById('headerName');
  if(headerName) headerName.textContent = fname ? fname+' Ji' : 'Leado';
  
  const headerSub = document.getElementById('headerSub');
  var _prof='Real Estate'; try{ _prof = getSetting('profession','Real Estate') || 'Real Estate'; }catch(e){}
  if(headerSub) headerSub.textContent = fname ? _prof+' · '+(city||'Jaipur') : 'Real Estate CRM';
  
  // Header avatar — initials + blue gradient
  const headerAvatar = document.getElementById('headerAvatar');
  if(headerAvatar){
    const initials = fullname ? fullname.trim().split(' ').slice(0,2).map(w=>w[0]||'').join('').toUpperCase() : 'K';
    headerAvatar.textContent = initials || 'K';
    headerAvatar.style.background = 'linear-gradient(135deg,#4f7cff,#7c3aed)';
    headerAvatar.style.color = '#fff';
    headerAvatar.style.fontFamily = "'Inter',sans-serif";
    headerAvatar.style.fontSize = initials.length > 1 ? '14px' : '18px';
    headerAvatar.style.fontWeight = '700';
    headerAvatar.style.letterSpacing = '-.5px';
    var _ph=''; try{ _ph = getSetting('profilePhoto',''); }catch(e){}
    if(_ph) headerAvatar.innerHTML = '<img src="'+_ph+'" style="width:100%;height:100%;object-fit:cover;border-radius:inherit">';
  }
  
  // Splash credit
  const credit = document.querySelector('.splash-credit');
  if(credit) credit.textContent = 'by '+fname+' | '+city;
  
  // Footer
  const footer = document.querySelector('.footer-contact');
  if(footer){
    footer.innerHTML = '';
    footer.appendChild(document.createTextNode('by '+fname+' | '+city+' | '));
    const callLink = document.createElement('a');
    callLink.href = 'tel:+91'+mobile;
    callLink.textContent = 'Call';
    footer.appendChild(callLink);
    footer.appendChild(document.createTextNode(' | '));
    const waLink = document.createElement('a');
    waLink.href = 'javascript:void(0)';
    waLink.textContent = 'WhatsApp';
    waLink.onclick = function(){ openWhatsApp('whatsapp://send?phone=91'+waNum); };
    footer.appendChild(waLink);
  }
}

// ✅ FIX: JSON.stringify sirf ek baar, debounce snap writes
let _snapWriteTimeout = null;
function saveData(){
  // ✅ FIX 1: JSON.stringify ek hi baar call karo — same string reuse
  const json = JSON.stringify(leads);
  try{
    localStorage.setItem('re_leads', json);
  }catch(err){
    // ✅ v3: memory भर गई — पुराने snapshots हटाकर दोबारा कोशिश
    for(var _d=0;_d<7;_d++) localStorage.removeItem('re_leads_snap_'+_d);
    try{ localStorage.setItem('re_leads', json); }
    catch(err2){ showToast('⚠️ Phone ki memory bhar gayi! Purani visit photos hatayein ya backup lein'); return; }
  }
  // ✅ FIX 2: re_leads_backup HATAYA — ye re_leads ka exact duplicate tha
  //           Sirf time stamp rakhein (data nahi)
  localStorage.setItem('re_leads_backup_time', new Date().toISOString());
  // ✅ FIX 3: Snap write debounce — har save par nahi, sirf 5s baad ek baar
  //           Aur purane snaps (3+ din ke) delete karo — max 2 snaps rakhein
  clearTimeout(_snapWriteTimeout);
  _snapWriteTimeout = setTimeout(function(){
    const today = new Date().getDay();
    const yesterday = (today + 6) % 7;
    // Sirf aaj aur kal ka snap rakhein — baaki delete karo
    for(var d = 0; d < 7; d++){
      if(d !== today && d !== yesterday){
        localStorage.removeItem('re_leads_snap_' + d);
      }
    }
    localStorage.setItem('re_leads_snap_' + today, json);
  }, 5000);
  if(driveAccessToken){clearTimeout(window._autoBackupTimer);window._autoBackupTimer=setTimeout(()=>{performDriveBackup(true);},3000);}
  // Firebase Firestore sync
  if(window._fbUser && window._fbDb && window._fbFunctions){
    clearTimeout(window._fbSyncTimer);
    window._fbSyncTimer = setTimeout(()=>{ syncToFirestore(); }, 2000);
  }
  // ✅ DIRTY FLAGS — data change hone par sabko re-render ke liye mark karo
  window._leado_dirty.leads = true;
  window._leado_dirty.home = true;
  window._leado_dirty.stats = true;
  window._leado_dirty.followup = true;
  window._leado_dirty.visits = true;
}

// ===== USER PROFILE =====
async function saveUserProfileToFirestore(data){
  if(!window._fbUser || !window._fbDb) return;
  try{
    const { doc, setDoc } = window._fbFunctions;
    const uid = window._fbUser.uid;
    const ref = doc(window._fbDb, 'users', uid, 'profile', 'info');
    await setDoc(ref, data);
  }catch(e){ console.log('Profile save error:', e); }
}

async function loadUserProfileFromFirestore(){
  if(!window._fbUser || !window._fbDb) return null;
  try{
    const { doc, getDoc } = window._fbFunctions;
    const uid = window._fbUser.uid;
    const ref = doc(window._fbDb, 'users', uid, 'profile', 'info');
    const snap = await getDoc(ref);
    if(snap.exists()) return snap.data();
  }catch(e){ console.log('Profile load error:', e); }
  return null;
}

function openProfileModal(isEdit){
  const modal = document.getElementById('profileModal');
  const cancelBtn = document.getElementById('profCancelBtn');
  const sub = modal.querySelector('div[style*="pehli baar"], div[style*="Pehli baar"]');
  
  if(isEdit){
    document.getElementById('profFirstName').value = localStorage.getItem('leado_fname')||'';
    document.getElementById('profLastName').value = localStorage.getItem('leado_lname')||'';
    document.getElementById('profMobile').value = localStorage.getItem('leado_mobile')||'';
    document.getElementById('profWhatsApp').value = localStorage.getItem('leado_whatsapp')||'';
    document.getElementById('profCity').value = localStorage.getItem('leado_city')||'';
    cancelBtn.style.display = 'block';
    document.querySelector('#profileModal .modal-title').textContent = 'Profile Edit Karein';
  } else {
    document.getElementById('profFirstName').value = '';
    document.getElementById('profLastName').value = '';
    document.getElementById('profMobile').value = '';
    document.getElementById('profWhatsApp').value = '';
    document.getElementById('profCity').value = '';
    cancelBtn.style.display = 'none';
    document.querySelector('#profileModal .modal-title').textContent = 'Apna Parichay';
  }
  document.getElementById('profErr').style.display = 'none';
  modal.classList.add('active');
}

function closeProfileModal(){
  document.getElementById('profileModal').classList.remove('active');
}

async function saveProfile(isEdit){
  const fname = document.getElementById('profFirstName').value.trim();
  const lname = document.getElementById('profLastName').value.trim();
  const mobile = document.getElementById('profMobile').value.trim();
  const err = document.getElementById('profErr');
  
  if(!fname || !lname || !mobile || mobile.length < 10){
    err.style.display = 'block';
    err.textContent = !fname||!lname ? 'Naam zaroori hai!' : '10 digit mobile daalo!';
    return;
  }
  err.style.display = 'none';
  
  const whatsapp = document.getElementById('profWhatsApp').value.trim() || mobile;
  const city = document.getElementById('profCity').value.trim() || 'Jaipur';
  
  // Save localStorage mein
  localStorage.setItem('leado_fname', fname);
  localStorage.setItem('leado_lname', lname);
  localStorage.setItem('leado_mobile', mobile);
  localStorage.setItem('leado_whatsapp', whatsapp);
  localStorage.setItem('leado_city', city);
  
  // Firestore mein bhi save karo
  const profileData = { fname, lname, mobile, whatsapp, city, updatedAt: new Date().toISOString() };
  await saveUserProfileToFirestore(profileData);
  
  // UI update
  updateUserUI();
  closeProfileModal();
  
  if(isEdit){
    showToast('✅ Profile update ho gayi!', 'success');
  } else {
    showToast('✅ Swagat hai, '+fname+' ji! 🎉', 'success');
    // Leads load karo
    await loadFromFirestore();
    renderHomeDashboard();
  }
}

async function checkAndLoadUserProfile(){
  // Firestore se profile load karo
  const profile = await loadUserProfileFromFirestore();
  if(profile && profile.fname){
    // Profile mili — localStorage mein save karo
    localStorage.setItem('leado_fname', profile.fname);
    localStorage.setItem('leado_lname', profile.lname||'');
    localStorage.setItem('leado_mobile', profile.mobile||'');
    localStorage.setItem('leado_whatsapp', profile.whatsapp||profile.mobile||'');
    localStorage.setItem('leado_city', profile.city||'Jaipur');
    updateUserUI();
    return true;
  } else {
    // Pehli baar — profile form dikhao
    openProfileModal(false);
    return false;
  }
}

// ===== CLOUD SYNC v2 — har lead apne alag document mein (1MB limit nahi) =====
// users/{uid}/leads/{leadId}   — ek lead
// users/{uid}/data/meta        — deletedIds, updatedAt
// users/{uid}/data/leads       — PURANA format (sirf padha jata hai, backup ke roop mein rehta hai)
function _cloudLeadClean(l){
  var c = Object.assign({}, l); delete c.visitPhotosLocal;
  return JSON.parse(JSON.stringify(c));
}
function _cloudHash(str){ var h = 2166136261; for(var i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h>>>0).toString(36) + ':' + str.length; }
function _cloudKey(uid, k){ return 're_cloud_' + k + '_' + uid; }
function _cloudGet(uid, k, def){ try{ return JSON.parse(localStorage.getItem(_cloudKey(uid,k)) || 'null') || def; }catch(e){ return def; } }
function _cloudSet(uid, k, v){ try{ localStorage.setItem(_cloudKey(uid,k), JSON.stringify(v)); }catch(e){} }
function _validDocId(id){ return typeof id === 'string' && id.length > 0 && id.length < 200 && id.indexOf('/') < 0 && id !== '.' && id !== '..'; }

let _cloudSyncBusy = false, _cloudSyncAgain = false;
async function syncToFirestore(){
  if(!window._fbUser || !window._fbDb || !window._fbFunctions || !window._fbFunctions.writeBatch) return;
  if(_cloudSyncBusy){ _cloudSyncAgain = true; return; }
  _cloudSyncBusy = true;
  try{
    const { doc, writeBatch } = window._fbFunctions;
    const db = window._fbDb, uid = window._fbUser.uid;
    const synced = _cloudGet(uid, 'synced', {});        // leadId -> hash jo cloud mein hai
    const delDone = _cloudGet(uid, 'deldone', {});      // cloud se delete ho chuke ids
    const ops = [];
    leads.forEach(function(l){
      if(!l || !_validDocId(l.id)) return;
      const clean = _cloudLeadClean(l);
      const h = _cloudHash(JSON.stringify(clean));
      if(synced[l.id] === h) return;
      ops.push({ type:'set', id:l.id, data:clean, hash:h });
      // Deal done / not interested / follow-up hata diya — server wala reminder bhi hatao
      if(l.status === 'converted' || l.status === 'dead' || !l.nextDate) ops.push({ type:'cancel', id:l.id });
    });
    getDeletedIds().forEach(function(id){
      if(!_validDocId(id) || delDone[id]) return;
      ops.push({ type:'del', id:id });
      ops.push({ type:'cancel', id:id });
    });
    // meta doc har sync par (deletedIds ki list)
    for(let i = 0; i < ops.length || i === 0; i += 400){
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(function(op){
        if(op.type === 'set') batch.set(doc(db, 'users', uid, 'leads', op.id), op.data);
        else if(op.type === 'del') batch.delete(doc(db, 'users', uid, 'leads', op.id));
        else if(op.type === 'cancel') batch.delete(doc(db, 'scheduled_notifications', op.id));
      });
      if(i + 400 >= ops.length){
        batch.set(doc(db, 'users', uid, 'data', 'meta'), { schema: 2, deletedIds: getDeletedIds(), updatedAt: new Date().toISOString(), totalLeads: leads.length });
      }
      await batch.commit();
      chunk.forEach(function(op){
        if(op.type === 'set') synced[op.id] = op.hash;
        else if(op.type === 'del'){ delDone[op.id] = 1; delete synced[op.id]; }
      });
      _cloudSet(uid, 'synced', synced); _cloudSet(uid, 'deldone', delDone);
    }
    updateFirebaseSyncStatus('Cloud sync ho gaya! (' + leads.length + ' leads)', 'success');
  }catch(e){
    updateFirebaseSyncStatus('Sync fail: ' + e.message);
  }finally{
    _cloudSyncBusy = false;
    if(_cloudSyncAgain){ _cloudSyncAgain = false; setTimeout(syncToFirestore, 1500); }
  }
}

async function loadFromFirestore(){
  if(!window._fbUser || !window._fbDb || !window._fbFunctions) return;
  try{
    const { doc, getDoc, collection, getDocs } = window._fbFunctions;
    const db = window._fbDb, uid = window._fbUser.uid;
    const [leadSnap, metaSnap, legacySnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'leads')),
      getDoc(doc(db, 'users', uid, 'data', 'meta')),
      getDoc(doc(db, 'users', uid, 'data', 'leads'))
    ]);
    const cloud = [];
    leadSnap.forEach(function(d){ const v = d.data(); if(v && v.id) cloud.push(v); });
    let deleted = getDeletedIds();
    if(metaSnap.exists()) deleted = deleted.concat(metaSnap.data().deletedIds || []);
    // Purana single-document data: pehli baar migrate karo, ya agar kisi purane version wale phone ne naya data likha ho
    if(legacySnap.exists()){
      const lg = legacySnap.data() || {};
      const seen = _cloudGet(uid, 'legacyseen', '');
      if(!cloud.length || (lg.updatedAt && lg.updatedAt > seen)){
        (Array.isArray(lg.leads) ? lg.leads : []).forEach(function(l){ cloud.push(l); });
        deleted = deleted.concat(lg.deletedIds || []);
        _cloudSet(uid, 'legacyseen', lg.updatedAt || new Date().toISOString());
      }
    }
    deleted = Array.from(new Set(deleted));
    localStorage.setItem('re_deleted_ids', JSON.stringify(deleted));
    // Jo leads cloud mein bilkul same hain unhe dobara upload na karo
    const synced = _cloudGet(uid, 'synced', {});
    leadSnap.forEach(function(d){ const v = d.data(); if(v && v.id) synced[v.id] = _cloudHash(JSON.stringify(_cloudLeadClean(v))); });
    _cloudSet(uid, 'synced', synced);
    const before = JSON.stringify(leads);
    leads = mergeLeadLists(leads, cloud, deleted);
    if(JSON.stringify(leads) !== before){
      saveData();
      refreshAll();
      showToast('☁️ Cloud se sync ho gaya — ' + leads.length + ' leads', 'success');
    } else {
      showToast('✅ Cloud sync active — ' + leads.length + ' leads', 'success');
    }
    syncToFirestore();
  }catch(e){ showToast('⚠️ Cloud load fail: ' + e.message); }
}

function updateFirebaseSyncStatus(msg, type=''){
  const el = document.getElementById('fbSyncStatus');
  if(el){ el.textContent = msg; el.className = 'fb-sync-status ' + type; }
}

// Firebase Google Login
async function firebaseGoogleLogin(){
  try{
    showToast('☁️ Google login ho raha hai...','');

    // Pehle popup try karo
    try{
      const { signInWithPopup } = window._fbFunctions;
      window._fbProvider.setCustomParameters({ prompt: 'select_account' });
      const result = window.LEADO_NATIVE ? await window.leadoNativeGoogleSignIn() : await signInWithPopup(window._fbAuth, window._fbProvider);
      if(result && result.user){
        window._fbUser = result.user;
        updateFirebaseUI(result.user);
        showToast('✅ '+result.user.displayName+' — Login ho gaya!','success');
        await checkAndLoadUserProfile();
        await loadFromFirestore();
        return;
      }
    } catch(popupErr){
      console.log('[Auth] Popup error:', popupErr.code);
      if(window.LEADO_NATIVE){ showToast('❌ Google login nahi hua: ' + (popupErr.message || popupErr.code || '')); return; }
      // Popup block hua — redirect try karo
      try{
        localStorage.setItem('fb_login_pending','1');
        const { signInWithRedirect } = window._fbFunctions;
        window._fbProvider.setCustomParameters({ prompt: 'select_account' });
        await signInWithRedirect(window._fbAuth, window._fbProvider);
      } catch(redirectErr){
        console.log('[Auth] Redirect error:', redirectErr.code);
        showToast('❌ Login fail — Internet check karo','');
      }
    }
  }catch(e){
    console.log('[Auth] Login error:', e.code, e.message);
    showToast('❌ Login fail: '+(e.message||e.code));
  }
}

function showFbLoginOverlay(show){
  let overlay = document.getElementById('fbLoginOverlay');
  if(!overlay){
    overlay = document.createElement('div');
    overlay.id = 'fbLoginOverlay';
    overlay.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:9999;flex-direction:column;align-items:center;justify-content:center;gap:16px';
    overlay.innerHTML = '<div style="width:48px;height:48px;border:3px solid rgba(0,212,170,0.3);border-top-color:#00d4aa;border-radius:50%;animation:spin 1s linear infinite"></div>'
      + '<div style="color:#fff;font-size:15px;font-family:Noto Sans Devanagari,sans-serif;text-align:center;padding:0 20px">Google se login ho raha hai...<br><span style="font-size:12px;color:rgba(255,255,255,0.6)">Please wait</span></div>'
      + '<button onclick="showFbLoginOverlay(false)" style="margin-top:8px;padding:10px 24px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.1);color:#fff;font-size:14px;cursor:pointer;font-family:Noto Sans Devanagari,sans-serif">← Wapas Jaao</button>';
    document.body.appendChild(overlay);
  }
  overlay.style.display = show ? 'flex' : 'none';
}

async function firebaseSignOut(){
  try{
    const { signOut } = window._fbFunctions;
    await signOut(window._fbAuth);
    window._fbUser = null;
    updateFirebaseUI(null);
    showToast('👋 Cloud logout ho gaya');
  }catch(e){ showToast('❌ Logout fail'); }
}

function updateFirebaseUI(user){
  const loggedOut = document.getElementById('fbNotLoggedIn');
  const loggedIn = document.getElementById('fbLoggedIn');
  if(!loggedOut || !loggedIn) return;
  if(user){
    loggedOut.style.display='none';
    loggedIn.style.display='block';
    document.getElementById('fbUserName').textContent = user.displayName || 'User';
    document.getElementById('fbUserEmail').textContent = user.email || '';
    const avatar = document.getElementById('fbAvatar');
    if(avatar && user.photoURL) avatar.innerHTML = `<img src="${user.photoURL}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:2px solid var(--accent-teal)">`;
  } else {
    loggedOut.style.display='block';
    loggedIn.style.display='none';
  }
}

// Auth state change pe UI update
window.addEventListener('fbUserReady', async (e)=>{
  updateFirebaseUI(e.detail);
  // Pehle profile check karo — phir leads load karo
  const hasProfile = await checkAndLoadUserProfile();
  if(hasProfile){
    await loadFromFirestore();
    renderHomeDashboard();
  }
});
window.addEventListener('fbUserSignedOut', ()=>{ updateFirebaseUI(null); });
function generateId(){return Date.now().toString(36)+Math.random().toString(36).substr(2)}

function updateStats(){
  const t=leads.filter(l=>l.status!=='dead').length,h=leads.filter(l=>l.status==='hot').length,w=leads.filter(l=>l.status==='warm').length,cv=leads.filter(l=>l.status==='converted').length,vi=leads.filter(l=>l.visited).length;
  document.getElementById('statTotal').textContent=t;
  document.getElementById('statHot').textContent=h;
  document.getElementById('statWarm').textContent=w;
  document.getElementById('statConverted').textContent=cv;
  document.getElementById('statVisit').textContent=vi;
  document.getElementById('sumHot').textContent=h;
  const d=leads.filter(l=>l.status==='dead').length;
  const sumDead=document.getElementById('sumDead');if(sumDead)sumDead.textContent=d;
  document.getElementById('sumWarm').textContent=w;
  document.getElementById('sumCold').textContent=leads.filter(l=>l.status==='cold').length;
  document.getElementById('sumConverted').textContent=cv;
  document.getElementById('sumVisit').textContent=vi;
  document.getElementById('sumTotal').textContent=t;
  // Unfollowed count — seedha updateStats mein
  var noDateCount = leads.filter(function(l){ return !l.nextDate; }).length;
  var fcEl = document.getElementById('fixerCount');
  if(fcEl) fcEl.textContent = noDateCount;
  const proj={};
  leads.forEach(l=>{const p=l.project||'Other';proj[p]=(proj[p]||0)+1});
  document.getElementById('projectSummary').innerHTML=Object.entries(proj).map(([k,v])=>`
    <div class="followup-item" onclick="switchTabByName('leads');setFilterByName('${k}')" style="cursor:pointer">
      <div class="followup-date-box"><div class="followup-day">${v}</div><div class="followup-month">Leads</div></div>
      <div class="followup-info"><div class="followup-name">${k}</div><div class="followup-note">${t?Math.round(v/t*100):0}% of total - Tap to filter</div></div>
    </div>`).join('')||'<div class="empty-state"><div class="empty-icon"><i class=ic-chart></i></div><div class="empty-sub">Koi lead nahi</div></div>';
  if(window._leado_dirty) window._leado_dirty.stats = false; // dirty reset
}

function setFilter(f,el){
  currentFilter=f;
  document.querySelectorAll('#filterChips .chip').forEach(c=>c.classList.remove('active'));
  if(el)el.classList.add('active');
  renderLeads();
}
function setFilterByName(f){
  currentFilter=f;
  document.querySelectorAll('#filterChips .chip').forEach(c=>{
    if(c.getAttribute('onclick')&&c.getAttribute('onclick').includes("'"+f+"'"))c.classList.add('active');
    else c.classList.remove('active');
  });
  renderLeads();
}

function renderLeads(){
  const q=(document.getElementById('searchInput')||{}).value||'';
  const qL=q.toLowerCase();
  let filtered=leads.filter(l=>{
    const mf=currentFilter==='all'?true:currentFilter==='nodate'?!l.nextDate:l.status===currentFilter||l.project===currentFilter;
    const ms=!qL||l.name.toLowerCase().includes(qL)||l.phone.includes(qL)||(l.project||'').toLowerCase().includes(qL)||(l.area||'').toLowerCase().includes(qL);
    return mf&&ms;
  }).sort((a,b)=>{
    if(_leadSort==='name') return (a.name||'').localeCompare(b.name||'');
    if(_leadSort==='date') return (a.nextDate||'9999')>(b.nextDate||'9999')?1:-1;
    if(_leadSort==='new') return (b.createdAt||'')>(a.createdAt||'')?1:-1;
    if(_leadSort==='call'){
      var ac=a.callHistory&&a.callHistory.length?a.callHistory[a.callHistory.length-1].date:'';
      var bc=b.callHistory&&b.callHistory.length?b.callHistory[b.callHistory.length-1].date:'';
      return ac>bc?-1:1;
    }
    const o={hot:0,warm:1,cold:2,converted:3,dead:4};const sa=(a.status in o)?o[a.status]:2,sb=(b.status in o)?o[b.status]:2;if(sa!==sb)return sa-sb;return (a.nextDate||'9999').localeCompare(b.nextDate||'9999');
  });

  window._filteredLeads=filtered;
  const c=document.getElementById('leadsContainer');
  if(!c) return;

  if(!filtered.length){
    c.innerHTML='<div class="empty-state" style="animation:fadeInUp 0.3s var(--fast)"><div class="empty-icon"><i class=ic-clipboard></i></div><div class="empty-title">Koi lead nahi mila</div><div class="empty-sub">+ button se naya lead jodein</div></div>';
    window._leado_dirty.leads=false; return;
  }

  const slabel={hot:'<i class=ic-flame></i> Ready to Buy',warm:'<i class=ic-star></i> Interested',cold:'<i class=ic-snowflake></i> Thinking',dead:'<i class=ic-ban></i> Not Interested',converted:'<i class=ic-check-circle></i> Deal Done'};

  // ✅ Lead card builder v4 — Professional redesign
  function buildCard(l){
    const isOD=l.nextDate&&l.nextDate<todayStr()&&l.status!=='converted'&&l.status!=='dead';
    // Avatar initials from name
    const initials=esc((l.name||'?').replace(/[^\p{L}\p{N}\s]/gu,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'?');
    const proj=(l.project||''). replace(/'/g,'`');
    const hasNotes=l.lastTalk||(l.callHistory&&l.callHistory.length);
    // Last call time calculate karo
    var lastCallDays='';
    if(l.callHistory&&l.callHistory.length){
      var lastCall=l.callHistory[l.callHistory.length-1];
      var daysDiff=Math.floor((new Date()-new Date(lastCall.date))/(1000*60*60*24));
      if(daysDiff===0) lastCallDays='Aaj';
      else if(daysDiff===1) lastCallDays='Kal';
      else lastCallDays=daysDiff+' din pehle';
    }
    const callInfo=l.callHistory&&l.callHistory.length?
      (l.callHistory[l.callHistory.length-1].result==='connected'?'Baat hui':'Nahi utha')+' · '+lastCallDays+' ('+l.callHistory.length+' calls)':''

    return '<div class="lead-card status-'+l.status+'" onclick="editLead(\''+ l.id +'\')">'
      // ─── HEAD: Avatar + Name + Badge ───
      +'<div class="lc-head">'+
        '<div class="lc-avatar lc-av-'+l.status+'">'+initials+'</div>'+
        '<div class="lc-info">'+
          '<div class="lc-name">'+esc(l.name)+'</div>'+
          '<div class="lc-phone"><i class=ic-phone-device></i> '+esc(l.phone)+'</div>'+
        '</div>'+
        '<span class="lc-badge badge-'+l.status+'">'+( slabel[l.status]||l.status )+'</span>'+
      '</div>'
      // ─── TAGS: Project, Date, Visit ───
      +'<div class="lc-tags">'+
        (l.project?'<span class="lc-tag lc-tag-proj"><i class=ic-building></i> '+esc(l.project)+'</span>':'')+
        (l.visited?'<span class="lc-tag lc-tag-visit"><i class=ic-home></i> Visited '+(l.visitDate?formatDate(l.visitDate):'')+'</span>':'')+
        (isOD?'<span class="lc-tag lc-tag-overdue"><i class=ic-alert></i> Overdue: '+formatDate(l.nextDate)+'</span>':
         l.nextDate?'<span class="lc-tag lc-tag-date"><i class=ic-calendar></i> '+formatDate(l.nextDate)+'</span>':'')+
        (lastCallDays?'<span class="lc-tag" style="background:rgba('+( l.callHistory&&l.callHistory.length&&l.callHistory[l.callHistory.length-1].result==='connected'?'0,201,167,.1':'255,77,109,.08')+')";border:1px solid rgba('+( l.callHistory&&l.callHistory.length&&l.callHistory[l.callHistory.length-1].result==='connected'?'0,201,167,.25':'255,77,109,.25')+')";color:var(--text-secondary)"><i class=ic-phone></i> '+lastCallDays+'</span>':'')+
        (l.source?'<span class="lc-tag" style="background:rgba(107,127,163,.08);color:var(--text-secondary);border:1px solid var(--border)">'+esc(l.source)+'</span>':'')+
      '</div>'
      // ─── NOTES ───
      +(hasNotes?'<div class="lc-notes">'+(callInfo||'')+( callInfo&&l.lastTalk?' · ':'')+esc( l.lastTalk||'')+'</div>':''  )
      // ─── PRIMARY ACTIONS ───
      +'<div class="lc-actions" onclick="event.stopPropagation()">'+
        '<button class="lc-btn-call" onclick="callLead(\''+ l.id +'\',\''+ l.phone +'\')"><i class=ic-phone></i> Call</button>'+
        '<button class="lc-btn-wa" onclick="waLeadById(\''+ l.id +'\')"><i class=ic-message></i> WhatsApp</button>'+
        '<button class="lc-btn-more" onclick="toggleLC(\'more-'+l.id+'\',this)" title="More actions">···</button>'+
      '</div>'
      // ─── MORE ACTIONS (hidden by default) ───
      +'<div class="lc-more" id="more-'+l.id+'" onclick="event.stopPropagation()">'+
        '<button class="lc-more-btn" onclick="openVisitModal(\''+ l.id +'\')"><i class=ic-home></i> Visit</button>'+
        '<button class="lc-more-btn" onclick="directSaveContact(leads.find(function(x){return x.id===\''+ l.id +'\';}))"><i class=ic-phone-device></i> Save</button>'+
        '<button class="lc-more-btn" onclick="showLeadHistory(\''+ l.id +'\')"><i class=ic-book></i> History</button>'+
        '<button class="lc-more-btn" onclick="editLead(\''+ l.id +'\')"><i class=ic-pencil></i> Edit</button>'+
      '</div>'
    +'</div>';
  }

  // ✅ PROGRESSIVE RENDERING — Pehle 12 leads turant, baaki next frame mein
  const BATCH = 12;
  if(filtered.length <= BATCH){
    c.innerHTML = filtered.map(buildCard).join('');
  } else {
    c.innerHTML = filtered.slice(0, BATCH).map(buildCard).join('');
    requestAnimationFrame(function(){
      if(document.getElementById('tab-leads').classList.contains('active')){
        c.innerHTML += filtered.slice(BATCH).map(buildCard).join('');
      }
    });
  }
  window._leado_dirty.leads = false; // Render complete — dirty flag reset
}

function renderVisits(){
  const visited=leads.filter(l=>l.visited).sort((a,b)=>new Date(b.visitDate||0)-new Date(a.visitDate||0));
  const c=document.getElementById('visitsContainer');
  if(!visited.length){c.innerHTML=`<div class="empty-state"><div class="empty-icon"><i class=ic-home></i></div><div class="empty-title">Abhi koi site visit nahi</div><div class="empty-sub">Lead card par <i class=ic-home></i> Visit dabao</div></div>`;return;}
  const sl={hot:'<i class=ic-flame></i> Ready to Buy',warm:'<i class=ic-star></i> Interested',cold:'<i class=ic-snowflake></i> Thinking',converted:'<i class=ic-check-circle></i> Deal Done',dead:'<i class=ic-ban></i> Not Interested'};
  c.innerHTML=visited.map(l=>`
    <div class="visit-card">
      <div class="visit-header">
        <div><div class="visit-name">${esc(l.name)}</div><div style="font-size:12px;color:var(--accent-teal)"><i class=ic-phone-device></i> ${l.phone}</div></div>
        <div class="visit-date-badge">${l.visitDate?formatDate(l.visitDate):'—'}</div>
      </div>
      <div class="visit-meta">
        <span class="visit-meta-item"><i class=ic-building></i> ${esc(l.project||'—')}</span>
        <span class="visit-meta-item"><i class=ic-pin></i> ${esc(l.area||'—')}</span>
        <span class="status-badge badge-${l.status}" style="font-size:10px">${sl[l.status]||l.status}</span>
      </div>
      ${l.visitNotes?`<div class="visit-notes"><i class=ic-message></i> ${esc(l.visitNotes)}</div>`:''}
      ${(l.visitPhotos&&l.visitPhotos.length)||(l.visitPhotosLocal&&l.visitPhotosLocal.length)?`
        <div style="margin-top:8px">
          <div style="font-size:11px;color:var(--accent-purple);margin-bottom:6px"><i class=ic-camera></i> ${(l.visitPhotos||l.visitPhotosLocal||[]).length} Photos</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5px">
            ${(l.visitPhotos?l.visitPhotos.map(p=>`<a href="${p.url}" target="_blank"><img src="https://drive.google.com/thumbnail?id=${p.id}&sz=w200" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;border:1px solid var(--border)"></a>`):l.visitPhotosLocal.map(p=>`<img src="${p.dataUrl}" style="width:100%;aspect-ratio:1;object-fit:cover;border-radius:6px;border:1px solid var(--border)">`)).join('')}
          </div>
        </div>`:''
      }
      <div class="visit-actions">
        <button class="action-btn call" onclick="callLead('${l.id}','${l.phone}')"><i class=ic-phone></i> Call</button>
        <button class="action-btn whatsapp" onclick="waLeadById('${l.id}')"><i class=ic-message></i> WA</button>
        <button class="action-btn savecon" onclick="openContactModal('${l.id}')"><i class=ic-phone-device></i> Save</button>
        <button class="action-btn edit" onclick="editLead('${l.id}')"><i class=ic-pencil></i> Edit</button>
        <button class="action-btn" style="border-color:rgba(255,77,109,.3);color:var(--accent-red)" onclick="removeVisit('${l.id}')"><i class=ic-x-circle></i> Remove</button>
      </div>
    </div>`).join('');
  if(window._leado_dirty) window._leado_dirty.visits = false; // dirty reset
}

function renderFollowups(){
  const today=todayStr();
  const up=leads.filter(l=>l.nextDate&&l.nextDate>=today&&l.status!=='converted'&&l.status!=='dead').sort((a,b)=>(a.nextDate+(a.nextTime||'')).localeCompare(b.nextDate+(b.nextTime||'')));
  const od=leads.filter(l=>l.nextDate&&l.nextDate<today&&l.status!=='converted'&&l.status!=='dead').sort((a,b)=>b.nextDate.localeCompare(a.nextDate));
  const mo=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const slabel={hot:'<i class=ic-flame></i>',warm:'<i class=ic-star></i>',cold:'<i class=ic-snowflake></i>',dead:'<i class=ic-ban></i>',converted:'<i class=ic-check-circle></i>'};
  document.getElementById('followupContainer').innerHTML=up.length?up.map(l=>{
    const d=parseLocalDate(l.nextDate);
    const isToday=d.toDateString()===new Date().toDateString();
    return `<div class="followup-item" style="flex-direction:column;align-items:stretch;padding:12px">
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:8px">
        <div class="followup-date-box" style="${isToday?'background:linear-gradient(135deg,rgba(212,168,67,.3),rgba(212,168,67,.1));border-color:var(--accent-gold)':''}">
          ${isToday?`<div class="followup-day" style="font-size:13px">Aaj</div><div class="followup-month">TODAY</div>`:`<div class="followup-day">${d.getDate()}</div><div class="followup-month">${mo[d.getMonth()]}</div>`}
        </div>
        <div class="followup-info" style="flex:1">
          <div class="followup-name">${esc(l.name)} ${slabel[l.status]||''} <span style="font-size:10px;color:var(--text-muted)">${l.phone}</span></div>
          <div class="followup-time"><i class=ic-clock></i> ${l.nextTime||'Time nahi'} | <i class=ic-building></i> ${esc(l.project||'—')}</div>
          <div class="followup-note">${esc(l.nextNote||l.lastTalk||'—')}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="action-btn call" style="flex:1;min-width:60px" onclick="callLead('${l.id}','${l.phone}')"><i class=ic-phone></i> Call</button>
        <button class="action-btn whatsapp" style="flex:1;min-width:60px" onclick="waLeadById('${l.id}')"><i class=ic-message></i> WA</button>
        <button class="action-btn" style="flex:1;min-width:60px;border-color:rgba(167,139,250,.3);color:var(--accent-purple)" onclick="openLeadHistory('${l.id}')"><i class=ic-clipboard></i> History</button>
        <button class="action-btn edit" style="flex:1;min-width:60px" onclick="editLead('${l.id}')"><i class=ic-pencil></i> Edit</button>
      </div>
    </div>`;
  }).join(''):`<div class="empty-state"><div class="empty-icon"><i class=ic-calendar></i></div><div class="empty-title">Koi follow-up nahi</div><div class="empty-sub">Lead add karte waqt date set karo</div></div>`;
  document.getElementById('overdueContainer').innerHTML=od.length?od.map(l=>{
    const d=parseLocalDate(l.nextDate);
    return `<div class="followup-item" style="border-color:rgba(255,77,109,.3);flex-direction:column;align-items:stretch;padding:12px">
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:8px">
        <div class="followup-date-box" style="border-color:rgba(255,77,109,.3)">
          <div class="followup-day" style="color:var(--accent-red)">${d.getDate()}</div>
          <div class="followup-month">${mo[d.getMonth()]}</div>
        </div>
        <div class="followup-info" style="flex:1">
          <div class="followup-name">${esc(l.name)} ${slabel[l.status]||''}<span class="overdue-badge">Overdue!</span></div>
          <div class="followup-time" style="color:var(--accent-red)"><i class=ic-phone></i> ${l.phone} | <i class=ic-building></i> ${esc(l.project||'—')}</div>
          <div class="followup-note">${esc(l.nextNote||l.lastTalk||'—')}</div>
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="action-btn call" style="flex:1;min-width:60px" onclick="callLead('${l.id}','${l.phone}')"><i class=ic-phone></i> Call</button>
        <button class="action-btn whatsapp" style="flex:1;min-width:60px" onclick="waLeadById('${l.id}')"><i class=ic-message></i> WA</button>
        <button class="action-btn" style="flex:1;min-width:60px;border-color:rgba(167,139,250,.3);color:var(--accent-purple)" onclick="openLeadHistory('${l.id}')"><i class=ic-clipboard></i> History</button>
        <button class="action-btn edit" style="flex:1;min-width:60px" onclick="editLead('${l.id}')"><i class=ic-pencil></i> Edit</button>
      </div>
    </div>`;
  }).join(''):`<p style="font-size:12px;color:var(--text-muted);text-align:center;padding:16px"><i class=ic-check-circle></i> Koi overdue nahi!</p>`;
  if(window._leado_dirty) window._leado_dirty.followup = false;
}

let selectedPhotos=[];
function handlePhotoSelect(event){
  const files=Array.from(event.target.files);
  if(!files.length)return;
  const remaining=5-selectedPhotos.length;
  const toAdd=files.slice(0,remaining);
  if(files.length>remaining)showToast(`⚠️ Max 5 photos — sirf ${remaining} add ho sakti hain`);
  toAdd.forEach(file=>{
    // ✅ v3: फ़ोटो compress — Drive के लिए 1280px, फ़ोन में सिर्फ़ छोटा thumbnail (480px)
    compressImage(file,1280,0.75).then(function(full){
      return compressDataUrl(full,480,0.6).then(function(thumb){
        if(selectedPhotos.length>=5)return;
        selectedPhotos.push({name:file.name,type:'image/jpeg',dataUrl:full,thumb:thumb,size:full.length});
        updatePhotoPreview();
      });
    }).catch(function(){showToast('⚠️ Yeh photo khul nahi payi');});
  });
  event.target.value='';
}
function updatePhotoPreview(){
  const area=document.getElementById('photoPreviewArea');
  const grid=document.getElementById('photoPreviewGrid');
  const count=document.getElementById('photoCount');
  const driveStatus=document.getElementById('driveUploadStatus');
  if(!selectedPhotos.length){area.style.display='none';return;}
  area.style.display='block';
  count.textContent=`${selectedPhotos.length} photo${selectedPhotos.length>1?'s':''} selected`;
  if(driveAccessToken){driveStatus.style.display='block';driveStatus.innerHTML='<i class=ic-cloud></i> Visit save hote hi <strong style="color:var(--accent-purple)">Google Drive</strong> mein upload hogi!';}
  else{driveStatus.style.display='block';driveStatus.innerHTML='<i class=ic-bulb></i> <strong style="color:var(--accent-gold)">Drive mein save karne ke liye</strong> Export → Google Drive Backup se pehle login karein<br><span style="color:var(--text-muted)">Ya photos sirf is device pe save hongi</span>';}
  grid.innerHTML=selectedPhotos.map((p,i)=>`
    <div style="position:relative;aspect-ratio:1;border-radius:8px;overflow:hidden;border:1px solid var(--border)">
      <img src="${p.thumb||p.dataUrl}" style="width:100%;height:100%;object-fit:cover">
      <button onclick="removePhoto(${i})" style="position:absolute;top:3px;right:3px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,.7);border:none;color:white;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center;line-height:1">×</button>
    </div>`).join('');
}
function removePhoto(idx){selectedPhotos.splice(idx,1);updatePhotoPreview();}
async function uploadPhotosToDrive(leadId,leadName){
  if(!driveAccessToken||!selectedPhotos.length)return[];
  const links=[];
  try{
    let photosFolderId=localStorage.getItem('re_photos_folder_id');
    if(!photosFolderId){
      const res=await fetch('https://www.googleapis.com/drive/v3/files',{method:'POST',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':'application/json'},body:JSON.stringify({name:'RE Diary Photos',mimeType:'application/vnd.google-apps.folder'})});
      const folder=await res.json();photosFolderId=folder.id;localStorage.setItem('re_photos_folder_id',photosFolderId);
    }
    for(let i=0;i<selectedPhotos.length;i++){
      const photo=selectedPhotos[i];showToast(`☁️ Photo ${i+1}/${selectedPhotos.length} upload ho rahi hai...`);
      const response=await fetch(photo.dataUrl);const blob=await response.blob();
      const fileName=`${leadName}_${new Date().toLocaleDateString('en-IN').replace(/\//g,'-')}_${i+1}.jpg`;
      const metadata={name:fileName,parents:[photosFolderId]};
      const form=new FormData();form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));form.append('file',blob);
      const uploadRes=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',headers:{Authorization:`Bearer ${driveAccessToken}`},body:form});
      if(uploadRes.ok){
        const file=await uploadRes.json();
        // ✅ v3: फ़ोटो अब public नहीं होतीं — सिर्फ़ आपके Google account में दिखेंगी
        links.push({id:file.id,name:fileName,url:`https://drive.google.com/file/d/${file.id}/view`});
      }
    }
    showToast(`✅ ${links.length} photos Drive mein save ho gayi!`,'success');
  }catch(e){console.error('Photo upload error:',e);showToast('⚠️ Photos local mein save hain — Drive upload baad mein');}
  return links;
}

function openVisitModal(id){
  const l=leads.find(x=>x.id===id);if(!l)return;
  visitingId=id;var _vm=document.getElementById('visitModal');if(_vm)_vm.dataset.leadId=id;
  // Button state reset - pichli baar disabled tha toh bhi theek ho
  window._visitSaving=false;
  const saveBtn=document.getElementById('visitSaveBtn');
  if(saveBtn){saveBtn.disabled=false;saveBtn.textContent='Visit save karein';}
  // Form fill karo
  document.getElementById('vName').textContent=l.name;
  document.getElementById('vPhone').textContent=''+l.phone;
  document.getElementById('vProject').textContent=''+(l.project||'—');
  document.getElementById('vDate').value=localDateStr(new Date());
  document.getElementById('vTime').value=new Date().toTimeString().slice(0,5);
  document.getElementById('vNotes').value='';
  document.getElementById('vStatus').value=l.status||'warm';
  selectedPhotos=[];
  document.getElementById('photoPreviewArea').style.display='none';
  document.getElementById('photoPreviewGrid').innerHTML='';
  document.getElementById('photoInput').value='';
  document.getElementById('visitModal').classList.add('active');
}
async function saveVisit(){
  // Guard: already saving? ruko
  if(window._visitSaving){return;}
  // visitingId check
  if(!visitingId){
    // Try to recover from modal
    var modal = document.getElementById('visitModal');
    if(modal && modal.dataset && modal.dataset.leadId) visitingId = modal.dataset.leadId;
    if(!visitingId){showToast('⚠️ Visit open karein pehle');return;}
  }
  const currentId=visitingId; // save karo - async mein change ho sakta hai
  const idx=leads.findIndex(l=>l.id===currentId);
  if(idx===-1){showToast('⚠️ Lead nahi mila!');return;}

  // Button disable - UI feedback
  const saveBtn=document.getElementById('visitSaveBtn');
  if(saveBtn){saveBtn.disabled=true;saveBtn.textContent='Save ho raha hai...';}
  window._visitSaving=true;

  try{
    // Data save karo
    leads[idx].visited=true;
    leads[idx].visitDate=document.getElementById('vDate').value||localDateStr(new Date());
    leads[idx].visitTime=document.getElementById('vTime').value||new Date().toTimeString().slice(0,5);
    leads[idx].visitNotes=document.getElementById('vNotes').value.trim();
    leads[idx].status=document.getElementById('vStatus').value;
    leads[idx].lastUpdated=new Date().toISOString();
    if(selectedPhotos.length){leads[idx].visitPhotosLocal=selectedPhotos.map(p=>({dataUrl:p.thumb||p.dataUrl,name:p.name}));}
    
    // localStorage mein save
    saveData();
    
    // Modal band karo PEHLE - phir render
    closeVisitModal();
    
    // UI update
    renderLeads();renderVisits();updateStats();renderHomeDashboard();
    switchTabByName('visits');updateBottomNav('visits');
    showToast('🏠 Site Visit save ho gayi!','success');
    setTimeout(()=>showConfetti(50,50),200);
    
    // Firebase sync background mein
    if(window._fbUser){setTimeout(()=>syncToFirestore(),2000);}
    
    // Drive upload background mein (currentId use karo - visitingId null ho chuka hai)
    if(selectedPhotos.length&&typeof driveAccessToken!=='undefined'&&driveAccessToken){
      const photosToUpload=[...selectedPhotos];
      const leadName=leads[idx].name.replace(/[^a-zA-Z0-9]/g,'_');
      try{
        const driveLinks=await uploadPhotosToDrive(currentId,leadName);
        if(driveLinks.length){
          const i2=leads.findIndex(l=>l.id===currentId);
          if(i2!==-1){leads[i2].visitPhotos=driveLinks;leads[i2].visitPhotosLocal=null;saveData();}
        }
      }catch(e){console.log('Photo upload skip:',e);}
    }
  }catch(err){
    console.error('saveVisit error:',err);
    showToast('❌ Save mein error hua, dobara try karein');
  }finally{
    // Hamesha reset karo - chahe error aaye ya na aaye
    window._visitSaving=false;
    if(saveBtn){saveBtn.disabled=false;saveBtn.textContent='Visit save karein';}
  }
}
function closeVisitModal(){document.getElementById('visitModal').classList.remove('active');visitingId=null;selectedPhotos=[];}
function removeVisit(id){
  if(confirm('Kya aap yeh visit delete karna chahte hain?')){
    const idx=leads.findIndex(l=>l.id===id);
    if(idx!==-1){leads[idx].lastUpdated=new Date().toISOString();leads[idx].visited=false;leads[idx].visitDate=null;leads[idx].visitNotes=null;leads[idx].visitPhotos=null;leads[idx].visitPhotosLocal=null;saveData();renderLeads();renderVisits();updateStats();showToast('Visit delete ho gaya!','success');}
  }
}

function openContactModal(id){
  const l=leads.find(x=>x.id===id);if(!l)return;
  contactId=id;
  document.getElementById('cName').textContent=l.name;
  document.getElementById('cPhone').textContent=''+l.phone;
  document.getElementById('cProject').textContent=''+(l.project||'—')+' | Leado';
  // Firebase se already logged in hai? Auto Google Contacts connect karo
  const fbUser=window._fbUser;
  if(fbUser){
    const isGoogle=fbUser.providerData&&fbUser.providerData.some(p=>p.providerId==='google.com');
    if(isGoogle){
      document.getElementById('googleUserName').textContent=fbUser.displayName||'Google User';
      document.getElementById('googleUserEmail').textContent=fbUser.email||'—';
      if(fbUser.photoURL){document.getElementById('googleAvatar').innerHTML='<img src="'+fbUser.photoURL+'" style="width:32px;height:32px;border-radius:50%;object-fit:cover">';}
      document.getElementById('googleNotLoggedIn').style.display='none';
      document.getElementById('googleLoggedIn').style.display='block';
      // Cached token restore karo - drive token bhi contacts ke liye kaam karta hai
      if(!googleAccessToken){
        var cached = sessionStorage.getItem('drive_token');
        if(cached){ googleAccessToken = cached; driveAccessToken = cached; }
      }
      // Token nahi hai? Silent request karo
      if(!googleAccessToken){
        if(!driveTokenClient){initDriveAuth();}
        if(driveTokenClient){
          try{
            var saveBtn=document.getElementById('saveToGoogleBtn');
            if(saveBtn){saveBtn.disabled=true;saveBtn.textContent='Token le raha hai...';}
            driveTokenClient.requestAccessToken({prompt:'',callback:function(){
              if(saveBtn){saveBtn.disabled=false;saveBtn.innerHTML='Google Contacts mein save karein';}
            }});
          }catch(e){console.log('token req:',e);}
        } else if(!tokenClient){
          initGoogleAuth();
          if(tokenClient){try{tokenClient.requestAccessToken({prompt:''});}catch(e){console.log('token req:',e);}}
        }
      }
    }
  }
  document.getElementById('contactModal').classList.add('active');
}
function doSaveContact(){
  const l=leads.find(x=>x.id===contactId);if(!l)return;
  directSaveContact(l);
  closeContactModal();
}

// Seedha phone ka native contact save dialog open karo
function directSaveContact(l){
  if(!l)return;
  var parts = (l.name||'').trim().split(' ');
  var firstName = parts[0]||'';
  var lastName = parts.slice(1).join(' ')||'';
  var statusLabel = l.status==='hot'?'Ready to Buy':l.status==='warm'?'Interested':l.status==='cold'?'Thinking':l.status==='converted'?'Converted':'Lead';

  var vc = 'BEGIN:VCARD\r\n'+
           'VERSION:3.0\r\n'+
           'FN:'+l.name+'\r\n'+
           'N:'+lastName+';'+firstName+';;;\r\n'+
           'TEL;TYPE=CELL,VOICE:+'+waNumber(l.phone)+'\r\n'+
           (l.area?'ADR;TYPE=HOME:;;'+l.area+';Jaipur;Rajasthan;;India\r\n':'')+
           'ORG:'+(l.project||'RE Lead')+'; Leado CRM\r\n'+
           'TITLE:'+statusLabel+'\r\n'+
           'NOTE:Project: '+(l.project||'-')+' | Area: '+(l.area||'-')+' | Status: '+statusLabel+' | Source: '+(l.source||'-')+'\r\n'+
           'END:VCARD';

  var fileName = (l.name||'contact').replace(/[^\w\s]/g,'').replace(/\s+/g,'_')+'.vcf';
  var blob = new Blob([vc],{type:'text/vcard'});

  // Android — Web Share API se seedha Contacts app mein
  if(navigator.share){
    try{
      var file = new File([blob], fileName, {type:'text/vcard'});
      var canShareFile = navigator.canShare && navigator.canShare({files:[file]});
      if(canShareFile){
        navigator.share({files:[file], title:l.name})
          .then(function(){ showToast('✅ Contact save ho gaya!','success'); })
          .catch(function(e){ if(e.name!=='AbortError') _vcfDownload(blob,fileName); });
        return;
      }
    }catch(e){ /* fallback */ }
  }
  // Fallback — direct download, open karke save hoga
  _vcfDownload(blob, fileName);
}

function _vcfDownload(blob, fileName){
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = fileName;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
  showToast('📱 VCF download hui — Open karke Save karein!','success');
}
function closeContactModal(){document.getElementById('contactModal').classList.remove('active');contactId=null;}


function renderProjectChips(){
  var box=document.getElementById('filterChips');if(!box)return;
  box.querySelectorAll('.proj-chip').forEach(function(c){c.remove();});
  getProjects().forEach(function(p){
    var d=document.createElement('div');
    d.className='chip proj-chip'+(currentFilter===p?' active':'');
    d.setAttribute('onclick',"setFilter('"+jsq(p)+"',this)");
    d.textContent=p;
    box.appendChild(d);
  });
}
function refreshFormDropdowns(){
  var projSel = document.getElementById('fProject');
  if(projSel){
    projSel.innerHTML = '<option value="">-- Project chunein --</option>'
      + getProjects().map(function(p){ return '<option value="'+esc(p)+'">'+esc(p)+'</option>'; }).join('')
      + '<option value="Other">Other (doosra project)</option>';
  }
  var srcSel = document.getElementById('fSource');
  if(srcSel){
    srcSel.innerHTML = getSources().map(function(s){ return '<option value="'+esc(s)+'">'+esc(s)+'</option>'; }).join('');
  }
}
function openAddModal(){
  // Projects dropdown dynamically update karo settings se
  var projSel = document.getElementById('fProject');
  if(projSel){
    var currVal = projSel.value;
    projSel.innerHTML = '<option value="">-- Project chunein --</option>'
      + getProjects().map(function(p){ return '<option value="'+p+'">'+p+'</option>'; }).join('')
      + '<option value="Other">Other (doosra project)</option>';
    if(currVal) projSel.value = currVal;
  }
  // Sources dropdown dynamically update karo
  var srcSel = document.getElementById('fSource');
  if(srcSel){
    var currSrc = srcSel.value;
    srcSel.innerHTML = getSources().map(function(s){ return '<option value="'+s+'">'+s+'</option>'; }).join('');
    if(currSrc) srcSel.value = currSrc;
  }
  editingId=null;
  document.getElementById('modalTitle').textContent='Naya lead jodein';
  document.getElementById('deleteLeadBtn').style.display='none';
  // ✅ Naya lead: hamesha leads tab pe wapas jaao
  window._editFromTab = 'leads';
  clearForm();
  const t=new Date();t.setDate(t.getDate()+1);
  document.getElementById('fNextDate').value=localDateStr(t);
  document.getElementById('fNextTime').value='10:00';
  document.getElementById('leadModal').classList.add('active');
}
function editLead(id){
  const l=leads.find(x=>x.id===id);if(!l)return;
  editingId=id;
  // ✅ BUG FIX: Jis tab se edit khola, save ke baad wahi tab open hoga
  const activeNav = document.querySelector('.bottom-nav-item.active');
  window._editFromTab = activeNav ? activeNav.id.replace('bn-','') : 'leads';
  document.getElementById('modalTitle').textContent='Lead edit karein';
  document.getElementById('deleteLeadBtn').style.display='block';
  document.getElementById('fName').value=l.name||'';
  document.getElementById('fPhone').value=l.phone||'';
  document.getElementById('fArea').value=l.area||'';
  refreshFormDropdowns();
  const kp=getProjects();
  if(kp.includes(l.project)){document.getElementById('fProject').value=l.project;document.getElementById('otherProjectGroup').style.display='none';document.getElementById('fProjectOther').value='';}
  else if(l.project){
    document.getElementById('fProject').value='Other';
    document.getElementById('otherProjectGroup').style.display='block';
    document.getElementById('fProjectOther').value=l.project;
    // Smart detect karo
    setTimeout(function(){ detectAreaInProject(l.project); }, 100);
  }
  else{document.getElementById('fProject').value='';document.getElementById('otherProjectGroup').style.display='none';}
  document.getElementById('fStatus').value=l.status||'warm';
  // ✅ v3: पुराना source list में न हो तो भी मिटेगा नहीं
  (function(){var ss=document.getElementById('fSource');var sv=l.source||getSources()[0]||'';
    if(sv&&!Array.from(ss.options).some(function(o){return o.value===sv;})){var o=document.createElement('option');o.value=sv;o.textContent=sv;ss.appendChild(o);}
    ss.value=sv;})();
  document.getElementById('fLastTalk').value=l.lastTalk||'';
  document.getElementById('fNextDate').value=l.nextDate||'';
  document.getElementById('fNextTime').value=l.nextTime||'';
  document.getElementById('fNextNote').value=l.nextNote||'';
  document.getElementById('leadModal').classList.add('active');
}
function closeModal(){try{if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();}catch(e){}document.getElementById('leadModal').classList.remove('active');}
// ✅ FIX: Keyboard khula ho to form ke button pehli baar mein tap nahi lete the
// (tap se pehle keyboard band hota, form khisakta, aur tap chook jata). Button par
// touch hote hi focus wahi rehne do — layout nahi hilega, click pakka lagega.
document.addEventListener('mousedown',function(e){
  var b=e.target&&e.target.closest&&e.target.closest('.modal-overlay button, .sticky-actions button');
  if(b) e.preventDefault();
},true);
function clearForm(){
  ['fName','fPhone','fArea','fLastTalk','fNextDate','fNextTime','fNextNote','fProjectOther'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('fProject').value='';
  document.getElementById('fStatus').value='warm';
  var _fs=document.getElementById('fSource'); if(_fs.options.length) _fs.selectedIndex=0;
  document.getElementById('otherProjectGroup').style.display='none';
}
function checkOtherProject(){
  const v=document.getElementById('fProject').value;
  document.getElementById('otherProjectGroup').style.display=v==='Other'?'block':'none';
  if(v!=='Other')document.getElementById('fProjectOther').value='';
}

// Real-time duplicate phone check
function checkPhoneDup(val){
  var warn = document.getElementById('dupPhoneWarn');
  var msg = document.getElementById('dupPhoneMsg');
  if(!warn || !msg) return;
  var clean = (val||'').replace(/\D/g,'').slice(-10);
  if(clean.length < 10){ warn.style.display='none'; return; }
  var dup = leads.find(function(l){
    return l.id !== editingId && l.phone && l.phone.replace(/\D/g,'').slice(-10) === clean;
  });
  if(dup){
    msg.textContent = 'Yeh number pehle se hai! Lead: ' + dup.name + ' (' + dup.status + ')';
    warn.style.display = 'block';
  } else {
    warn.style.display = 'none';
  }
}

function saveLead(){
  const name=document.getElementById('fName').value.trim();
  const phone=document.getElementById('fPhone').value.trim();
  if(!name||!phone){showToast('⚠️ Naam aur mobile number zaroori hai!');return;}
  // ── Duplicate phone check ──
  const cleanPhone = phone.replace(/\D/g,'').slice(-10); // last 10 digits
  const dupLead = leads.find(function(l){
    return l.id !== editingId && l.phone && l.phone.replace(/\D/g,'').slice(-10) === cleanPhone;
  });
  if(dupLead){
    if(!confirm('⚠️ Yeh number pehle se hai!\n\nLead: ' + dupLead.name + '\nStatus: ' + dupLead.status + '\n\nPhir bhi save karna hai?')) return;
  }
  let project=document.getElementById('fProject').value;
  if(project==='Other')project=document.getElementById('fProjectOther').value.trim()||'Other';
  const ld={name,phone,area:document.getElementById('fArea').value.trim(),project,status:document.getElementById('fStatus').value,source:document.getElementById('fSource').value,lastTalk:document.getElementById('fLastTalk').value.trim(),nextDate:document.getElementById('fNextDate').value,nextTime:document.getElementById('fNextTime').value,nextNote:document.getElementById('fNextNote').value.trim(),lastUpdated:new Date().toISOString()};
  const hnd=ld.nextDate;
  if(editingId){const idx=leads.findIndex(l=>l.id===editingId);if(idx!==-1)leads[idx]={...leads[idx],...ld};showToast('✅ Lead update ho gaya!','success');}
  else{ld.id=generateId();ld.createdAt=new Date().toISOString();leads.unshift(ld);showToast('✅ Lead save ho gaya!','success');}
  saveData();renderLeads();renderFollowups();updateStats();closeModal();
  // ✅ BUG FIX: Jis tab se edit khola tha, wahi tab pe wapas jao
  const returnTab = window._editFromTab || 'leads';
  switchTabByName(returnTab);
  updateBottomNav(returnTab);
  renderHomeDashboard();
  window._editFromTab = null;
  // Refresh AI lead selects
  // ✅ Notification schedule karo — app band ho tab bhi aayegi!
  const savedLead = editingId ? leads.find(l=>l.id===editingId) : leads[0];
  if(savedLead && savedLead.nextDate){
    scheduleFollowupNotification(savedLead);
  }
}
function deleteLead(){
  if(!editingId)return;
  if(!confirm('Kya aap yeh lead delete karna chahte hain?'))return;
  addDeletedIds([editingId]);
  leads=leads.filter(l=>l.id!==editingId);
  saveData();renderLeads();renderFollowups();renderVisits();updateStats();closeModal();
  const delReturnTab = window._editFromTab || 'leads';
  switchTabByName(delReturnTab);
  updateBottomNav(delReturnTab);
  window._editFromTab = null;
  showToast('🗑️ Lead delete ho gaya');
}

let callingId=null,selectedCallResult='connected',selectedDuration='< 1 min';

// ===== AUTO CALL TIMER =====
var _callTimerInterval = null;
var _callStartTime = null;
var _callEndTime = null;

function startCallTimer(){
  _callStartTime = Date.now();
  _callEndTime = null;
  var display = document.getElementById('callTimerDisplay');
  var status  = document.getElementById('callTimerStatus');
  if(display) { display.textContent = '0:00'; display.classList.add('running'); }
  if(status)  { status.textContent = 'Calling...'; status.className = 'call-timer-status cts-calling'; }
  clearInterval(_callTimerInterval);
  _callTimerInterval = setInterval(function(){
    if(!_callStartTime) return;
    var elapsed = Math.floor((Date.now() - _callStartTime) / 1000);
    var mins = Math.floor(elapsed / 60);
    var secs = elapsed % 60;
    if(display) display.textContent = mins + ':' + (secs < 10 ? '0' : '') + secs;
  }, 1000);
}

function stopCallTimer(){
  _callEndTime = Date.now();
  clearInterval(_callTimerInterval);
  var display = document.getElementById('callTimerDisplay');
  var status  = document.getElementById('callTimerStatus');
  var autoDiv = document.getElementById('callAutoDuration');
  var autoTxt = document.getElementById('callAutoDurationText');
  if(display) display.classList.remove('running');

  if(!_callStartTime) return;
  var elapsed = Math.floor((_callEndTime - _callStartTime) / 1000);
  var mins = Math.floor(elapsed / 60);
  var secs = elapsed % 60;
  var displayStr = mins + ':' + (secs < 10 ? '0' : '') + secs;

  // Auto duration category
  var autoCat;
  if(elapsed < 60)        autoCat = '< 1 min';
  else if(elapsed < 300)  autoCat = '1-5 min';
  else if(elapsed < 600)  autoCat = '5-10 min';
  else                    autoCat = '10+ min';

  selectedDuration = autoCat;

  // Update UI
  if(status) { status.textContent = '' + displayStr + ' baat hui'; status.className = 'call-timer-status cts-ended'; }
  if(autoDiv) { autoDiv.style.display = 'block'; }
  if(autoTxt) { autoTxt.textContent = autoCat + ' (' + displayStr + ')'; }

  // Duration buttons auto select
  document.querySelectorAll('.call-duration-btn').forEach(function(b){
    var isActive = b.getAttribute('onclick') === "selectDuration('" + autoCat + "')";
    b.classList.toggle('active', isActive);
  });

  // Agar timer 0 se kam (nahi utha) → automatically "Nahi Utha" select karo
  if(elapsed < 5){
    selectedCallResult = 'not_answered';
    document.querySelectorAll('.call-result-btn').forEach(function(b){ b.classList.remove('active'); });
    var naBtn = document.getElementById('crNotAnswered');
    if(naBtn) naBtn.classList.add('active');
    document.getElementById('callDurationGroup').style.display = 'none';
    if(status) { status.textContent = 'Nahi utha ('+displayStr+')'; status.className = 'call-timer-status cts-calling'; }
  }
}

// Page visibility change — jab user call se wapas aata hai
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState === 'visible' && _callStartTime && !_callEndTime){
    // User wapas aaya — call khatam samjho
    setTimeout(function(){
      if(_callStartTime && !_callEndTime && document.getElementById('callModal').classList.contains('active')){
        stopCallTimer();
      }
    }, 500);
  }
});

function callLead(id,phone){
  callingId=id;const l=leads.find(x=>x.id===id);if(!l)return;
  // Current tab yaad rakhein — save ke baad wapas isi par aayenge
  window._callFromTab = document.querySelector('.tab-content.active') ? document.querySelector('.tab-content.active').id.replace('tab-','') : 'leads';

  // Timer reset
  clearInterval(_callTimerInterval);
  _callStartTime = null;
  _callEndTime   = null;

  window.location.href='tel:+'+waNumber(l.phone);

  // Modal after 2.5 sec — call dialing time
  setTimeout(()=>{
    document.getElementById('callName').textContent=l.name;
    document.getElementById('callPhone').textContent=''+l.phone;
    document.getElementById('callProject').textContent=''+(l.project||'—');
    document.getElementById('callNotes').value='';document.getElementById('callStatusUpdate').value='';
    selectedCallResult='connected';selectedDuration='< 1 min';
    document.querySelectorAll('.call-result-btn').forEach(b=>b.classList.remove('active'));
    document.getElementById('crConnected').classList.add('active');
    document.querySelectorAll('.call-duration-btn').forEach((b,i)=>{if(i===0)b.classList.add('active');else b.classList.remove('active');});
    document.getElementById('callDurationGroup').style.display='block';
    document.getElementById('callFollowupCheck').checked=false;
    document.getElementById('callFollowupFields').style.display='none';
    document.getElementById('callFollowupHint').style.display='block';
    document.getElementById('callFollowupDate').value='';document.getElementById('callFollowupTime').value='';document.getElementById('callFollowupNote').value='';
    // Auto duration box reset
    var autoDiv = document.getElementById('callAutoDuration');
    if(autoDiv) autoDiv.style.display = 'none';
    var disp = document.getElementById('callTimerDisplay');
    if(disp){ disp.textContent='0:00'; disp.classList.remove('running'); }
    var stat = document.getElementById('callTimerStatus');
    if(stat){ stat.textContent='Calling...'; stat.className='call-timer-status cts-calling'; }
    document.getElementById('callModal').classList.add('active');
    // ✅ Timer START — modal khulte hi
    startCallTimer();
  },2500);
}
function selectCallResult(result){
  selectedCallResult=result;
  document.querySelectorAll('.call-result-btn').forEach(b=>b.classList.remove('active'));
  const map={connected:'crConnected',not_answered:'crNotAnswered',busy:'crBusy',call_later:'crLater'};
  document.getElementById(map[result]).classList.add('active');
  document.getElementById('callDurationGroup').style.display=result==='connected'?'block':'none';
}
function selectDuration(dur){
  selectedDuration=dur;
  document.querySelectorAll('.call-duration-btn').forEach(b=>{b.classList.toggle('active',b.getAttribute('onclick')===`selectDuration('${dur}')`);});
}
function toggleCallFollowup(){
  const checked=document.getElementById('callFollowupCheck').checked;
  document.getElementById('callFollowupFields').style.display=checked?'block':'none';
  document.getElementById('callFollowupHint').style.display=checked?'none':'block';
  if(checked){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);document.getElementById('callFollowupDate').value=localDateStr(tomorrow);document.getElementById('callFollowupTime').value='10:00';}
}
function saveCallRecord(){
  if(!callingId)return;const idx=leads.findIndex(l=>l.id===callingId);if(idx===-1)return;
  // ✅ Auto timer se actual duration
  var actualSeconds = (_callStartTime && _callEndTime) ? Math.floor((_callEndTime - _callStartTime)/1000) : 0;
  var actualDisplay = actualSeconds > 0 ? (Math.floor(actualSeconds/60)+':'+(actualSeconds%60<10?'0':'')+actualSeconds%60) : null;
  var finalDuration = selectedCallResult==='connected' ? (actualDisplay ? selectedDuration+' ('+actualDisplay+')' : selectedDuration) : null;
  const callRecord={date:new Date().toISOString(),result:selectedCallResult,duration:finalDuration,durationSecs:actualSeconds,notes:document.getElementById('callNotes').value.trim()};
  if(!leads[idx].callHistory)leads[idx].callHistory=[];
  leads[idx].callHistory.push(callRecord);leads[idx].lastUpdated=new Date().toISOString();
  const newStatus=document.getElementById('callStatusUpdate').value;if(newStatus)leads[idx].status=newStatus;
  if(callRecord.notes)leads[idx].lastTalk=callRecord.notes;
  const followupChecked=document.getElementById('callFollowupCheck').checked;
  const followupDate=document.getElementById('callFollowupDate').value;let addedFollowup=false;
  if(followupChecked&&followupDate){leads[idx].nextDate=followupDate;leads[idx].nextTime=document.getElementById('callFollowupTime').value||'10:00';leads[idx].nextNote=document.getElementById('callFollowupNote').value.trim()||callRecord.notes||'';addedFollowup=true;}
  saveData();renderLeads();renderVisits();renderFollowups();updateStats();closeCallModal();
  // ✅ Jis tab se call ki thi usi par wapas jao
  var backTab = window._callFromTab || 'leads';
  switchTabByName(backTab);updateBottomNav(backTab);
  // Call ke baad follow-up notification schedule karo
  const calledLead = leads.find(l=>l.id===callingId);
  if(calledLead && calledLead.nextDate) scheduleFollowupNotification(calledLead);
  renderHomeDashboard();
  const resultLabels={connected:'Baat hui',not_answered:'Nahi utha',busy:'Busy',call_later:'Baad mein'};
  let msg=`📞 Call record ho gayi — ${resultLabels[selectedCallResult]}`;
  if(addedFollowup)msg+=` | 📅 Follow-up set!`;
  showToast(msg,'success');
}
function closeCallModal(){clearInterval(_callTimerInterval);_callStartTime=null;_callEndTime=null;document.getElementById('callModal').classList.remove('active');callingId=null;}
function closeCallHistoryModal(){document.getElementById('callHistoryModal').classList.remove('active');}

// ===== LEAD SORT =====
var _leadSort = 'status';
function toggleSortMenu(){
  var m = document.getElementById('sortMenu');
  m.style.display = m.style.display === 'none' ? 'block' : 'none';
  document.addEventListener('click', function closeSortMenu(e){
    if(!e.target.closest('#sortMenu') && !e.target.closest('#sortBtn')){
      m.style.display='none';
      document.removeEventListener('click', closeSortMenu);
    }
  });
}
function setLeadSort(type){
  _leadSort = type;
  document.querySelectorAll('.sort-opt').forEach(function(el){ el.style.background=''; el.style.color='var(--text-primary)'; });
  var el = document.getElementById('sort-'+type);
  if(el){ el.style.background='var(--accent-primary)'; el.style.color='#fff'; }
  document.getElementById('sortMenu').style.display='none';
  var btn = document.getElementById('sortBtn');
  var labels = {status:'Status',date:'Date',name:'A-Z',new:'New',call:'Call'};
  if(btn) btn.textContent = '↕️ ' + (labels[type]||type);
  renderLeads();
}
// ===== END LEAD SORT =====

// ===== WEEKLY CHART =====
function renderWeeklyChart(){
  var chartEl = document.getElementById('weeklyChart');
  var labelsEl = document.getElementById('weeklyLabels');
  var totalEl = document.getElementById('weeklyTotal');
  if(!chartEl) return;

  var days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  var today = new Date();
  var weekData = [];
  for(var i=6; i>=0; i--){
    var d = new Date(today);
    d.setDate(today.getDate()-i);
    var ds = localDateStr(d);
    var dayLeads = leads.filter(function(l){ return isoToLocalDate(l.createdAt)===ds; }).length;
    var dayCalls = leads.reduce(function(sum,l){
      return sum + (l.callHistory||[]).filter(function(c){ return isoToLocalDate(c.date)===ds; }).length;
    },0);
    weekData.push({day: days[d.getDay()], leads: dayLeads, calls: dayCalls, isToday: i===0});
  }

  var maxVal = Math.max(1, Math.max.apply(null, weekData.map(function(d){ return Math.max(d.leads, d.calls); })));
  var totalLeads = weekData.reduce(function(s,d){ return s+d.leads; },0);
  var totalCalls = weekData.reduce(function(s,d){ return s+d.calls; },0);
  if(totalEl) totalEl.textContent = totalLeads + ' leads · ' + totalCalls + ' calls';

  chartEl.innerHTML = weekData.map(function(d){
    var lh = Math.max(4, Math.round((d.leads/maxVal)*50));
    var ch = Math.max(4, Math.round((d.calls/maxVal)*50));
    return '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px">'
      +'<div style="width:100%;display:flex;gap:2px;align-items:flex-end;height:50px">'
      +'<div style="flex:1;height:'+lh+'px;background:var(--accent-primary);border-radius:3px 3px 0 0;opacity:'+(d.isToday?1:0.6)+'"></div>'
      +'<div style="flex:1;height:'+ch+'px;background:var(--accent-teal);border-radius:3px 3px 0 0;opacity:'+(d.isToday?1:0.6)+'"></div>'
      +'</div>'
      +'</div>';
  }).join('');

  if(labelsEl) labelsEl.innerHTML = weekData.map(function(d){
    return '<span style="flex:1;text-align:center;'+(d.isToday?'color:var(--accent-primary);font-weight:700':'')+'">'+d.day+'</span>';
  }).join('');
}
// ===== END WEEKLY CHART =====

// ===== FOLLOW-UP DONE =====

// ===== END FOLLOW-UP DONE =====
// ===== LEAD HISTORY =====
function openLeadHistory(id){ showLeadHistory(id); }
function showLeadHistory(id){
  var l=leads.find(function(x){return x.id===id;});
  if(!l){showToast('⚠️ Lead nahi mila');return;}
  var slabel={hot:'Ready to Buy',warm:'Interested',cold:'Thinking',dead:'Not Interested',converted:'Converted'};
  document.getElementById('lhName').textContent=l.name+' — '+l.phone;
  document.getElementById('lhSub').textContent=(slabel[l.status]||l.status)+' | '+(l.project||'—');
  var events=[];
  // Lead created
  if(l.createdAt){
    events.push({cls:'lh-created',date:new Date(l.createdAt),label:'<i class=ic-sparkles></i> Lead Add Kiya',
      text:'Source: '+esc(l.source||'—')+' | Project: '+esc(l.project||'—')+(l.area?' | Area: '+esc(l.area):'')});
  }
  // Calls
  var rLabel={connected:'Baat hui',not_answered:'Nahi utha',busy:'Busy',call_later:'Baad mein'};
  if(l.callHistory&&l.callHistory.length){
    l.callHistory.forEach(function(call){
      var txt='';
      if(call.duration)txt+='<i class=ic-timer></i> '+esc(call.duration);
      if(call.notes)txt+=(txt?' | ':'')+' <i class=ic-message></i> '+esc(call.notes);
      if(call.statusUpdate)txt+=(txt?' | ':'')+'→ '+(slabel[call.statusUpdate]||esc(call.statusUpdate));
      events.push({cls:'lh-call',date:new Date(call.date),label:'<i class=ic-phone></i> Call — '+(rLabel[call.result]||call.result),text:txt});
    });
  }
  // Site visit
  if(l.visited&&l.visitDate){
    var vtxt=l.visitNotes?'<i class=ic-message></i> '+esc(l.visitNotes):'Visit complete hua';
    if(l.visitTime)vtxt+=' | <i class=ic-clock></i> '+esc(l.visitTime);
    events.push({cls:'lh-visit',date:new Date(l.visitDate),label:'<i class=ic-home></i> Site Visit Hua',text:vtxt});
  }
  // Follow-up
  if(l.nextDate){
    var isOD=l.nextDate<todayStr()&&l.status!=='converted'&&l.status!=='dead';
    var fd=parseLocalDate(l.nextDate);
    var ftxt='<i class=ic-calendar></i> '+fd.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
    if(l.nextTime)ftxt+=' <i class=ic-clock></i> '+esc(l.nextTime);
    if(l.nextNote)ftxt+=' | <i class=ic-note></i> '+esc(l.nextNote);
    events.push({cls:'lh-followup',date:fd,label:'<i class=ic-calendar></i> Follow-Up'+(isOD?' <i class=ic-alert></i> Overdue!':''),text:ftxt});
  }
  // Last talk
  if(l.lastTalk){
    events.push({cls:'lh-note',date:l.lastUpdated?new Date(l.lastUpdated):new Date(),label:'<i class=ic-message></i> Last Baat',text:esc(l.lastTalk)});
  }
  // Sort latest first
  events.sort(function(a,b){return b.date-a.date;});
  var totalCalls=l.callHistory?l.callHistory.length:0;
  var html='<div class="lh-stats"><i class=ic-chart></i> Events: '+events.length+' &nbsp;|&nbsp; <i class=ic-phone></i> Calls: '+totalCalls+' &nbsp;|&nbsp; <i class=ic-home></i> Visits: '+(l.visited?'1':'0')+'</div>';
  if(!events.length){
    html='<div class="lh-empty"><div class="lh-empty-icon"><i class=ic-clipboard></i></div><div>Abhi koi history nahi</div><div style="font-size:11px;margin-top:4px">Calls, visits aur notes yahan dikhenge</div></div>';
  }else{
    html+='<div class="lh-timeline">';
    events.forEach(function(ev){
      var dateStr=ev.date.toLocaleDateString('en-IN',{day:'numeric',month:'short'});
      html+='<div class="lh-item '+ev.cls+'">';
      html+='<div class="lh-row"><span class="lh-label">'+ev.label+'</span><span class="lh-date">'+dateStr+'</span></div>';
      if(ev.text)html+='<div class="lh-text">'+ev.text+'</div>';
      html+='</div>';
    });
    html+='</div>';
  }
  document.getElementById('leadHistoryContent').innerHTML=html;
  document.getElementById('leadHistoryModal').classList.add('active');
}
// ===== END LEAD HISTORY =====

// ===== UNIVERSAL WHATSAPP OPENER — history affect nahi hoga =====
function openWhatsApp(scheme){
  // Step 1: History replace karo — back button safe rahega
  history.replaceState(null, '', window.location.href);
  
  // Step 2: Hidden iframe — browser history mein entry nahi jayegi
  // + Play Store nahi khulega + WA Business & Normal dono support
  let iframe = document.getElementById('_waIframe');
  if(!iframe){
    iframe = document.createElement('iframe');
    iframe.id = '_waIframe';
    iframe.style.cssText = 'display:none;width:0;height:0;border:none;position:absolute;top:-9999px;left:-9999px';
    document.body.appendChild(iframe);
  }
  iframe.src = 'about:blank';
  
  setTimeout(function(){
    iframe.src = scheme;
    // 3 sec baad reset
    setTimeout(function(){ iframe.src = 'about:blank'; }, 3000);
  }, 50);
}

function waSend(phone,name,project){
  var tpl='';
  try{loadSettings();tpl=getSetting('waTemplate','')||'';}catch(e){}
  var msg=tpl
    ? tpl.replace(/\{naam\}/g,name||'').replace(/\{project\}/g,project||'property')
    : 'नमस्ते'+(name?' '+name+' जी':'')+'! मैं '+(project||'property')+' के बारे में आपसे बात करना चाहता था। क्या आप अभी available हैं?';
  openWhatsApp('whatsapp://send?phone='+waNumber(phone)+'&text='+encodeURIComponent(msg));
}
function waLeadById(id){var l=leads.find(function(x){return x.id===id;});if(!l)return;waSend(l.phone,l.name,l.project);}

function showExportOptions(){document.getElementById('exportModal').classList.add('active');}
function closeExportModal(){document.getElementById('exportModal').classList.remove('active');}
function exportData(){
  if(!leads.length){showToast('Koi lead nahi hai');return;}
  let csv='नाम,मोबाइल,Area,प्रोजेक्ट,Status,Source,Last Talk,Next Date,Next Time,Note,Site Visit,Visit Date,Visit Notes\n';
  leads.forEach(l=>{csv+=`"${l.name}","${l.phone}","${l.area||''}","${l.project||''}","${l.status}","${l.source||''}","${(l.lastTalk||'').replace(/"/g,"'")}","${l.nextDate||''}","${l.nextTime||''}","${(l.nextNote||'').replace(/"/g,"'")}","${l.visited?'Yes':'No'}","${l.visitDate||''}","${(l.visitNotes||'').replace(/"/g,"'")}"\n`;});
  const fn=`RE_Leads_${new Date().toLocaleDateString('en-IN').replace(/\//g,'-')}.csv`;
  try{
    const blob=new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8;'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=fn;
    document.body.appendChild(a);a.click();document.body.removeChild(a);setTimeout(()=>URL.revokeObjectURL(url),1000);
    showToast('📊 CSV Export ho gaya! Downloads mein dekhein','success');
  }catch(e){window.open('data:text/csv;charset=utf-8,'+encodeURIComponent('\uFEFF'+csv),'_blank');showToast('📊 Nayi tab mein khula — Save karein!','success');}
}
function exportViaWhatsApp(){
  if(!leads.length){showToast('Koi lead nahi hai');return;}
  let msg='🏠 *RE Diary - Lead List*\n\n';
  const ic={hot:'',warm:'',cold:'',converted:''};
  leads.slice(0,20).forEach((l,i)=>{msg+=`*${i+1}. ${l.name}* ${ic[l.status]||''}\n📱 ${l.phone} | 🏗️ ${l.project||'—'}\n`;if(l.nextDate)msg+=`📅 Next: ${l.nextDate}\n`;if(l.visited)msg+=`🏠 Site Visit: Kiya\n`;msg+='\n';});
  if(leads.length>20)msg+=`... aur ${leads.length-20} leads hain\n`;
  // iframe trick — history mein save nahi hoga
  openWhatsApp('whatsapp://send?text='+encodeURIComponent(msg));
}

function switchTab(tab,btn){
  if(tab==='ai')tab='leads';
  document.querySelectorAll('.tab-content').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
  const _tc=document.getElementById('tab-'+tab);if(_tc)_tc.classList.add('active');
  if(btn)btn.classList.add('active');
  else{const b=document.getElementById('tabBtn-'+tab);if(b)b.classList.add('active');}
  updateBottomNav(tab);
  // FAB sirf home/leads/visits/followup par dikhao
  var fab=document.querySelector('.fab');
  if(fab){
    var showFab=['home','leads','visits','followup'].indexOf(tab)>=0;
    fab.style.display=showFab?'flex':'none';
  }
}
function switchTabByName(tab){if(tab==='ai')tab='leads';switchTab(tab,document.getElementById('tabBtn-'+tab));}
function toggleLC(id,btn){
  const el=document.getElementById(id);
  if(!el)return;
  const open=el.classList.toggle('open');
  if(btn){btn.textContent=open?'':'···';btn.style.color=open?'var(--accent-primary)':'';}
}
function updateBottomNav(tab){
  document.querySelectorAll('.bottom-nav-item').forEach(b=>b.classList.remove('active'));
  const bn=document.getElementById('bn-'+tab);if(bn)bn.classList.add('active');
}

function formatDate(ds){if(!ds)return'—';var _d=/^\d{4}-\d{2}-\d{2}$/.test(ds)?parseLocalDate(ds):new Date(ds);if(isNaN(_d))return'—';var _o={day:'numeric',month:'short'};if(_d.getFullYear()!==new Date().getFullYear())_o.year='numeric';return _d.toLocaleDateString('en-IN',_o);}

function openSearch(){switchTabByName('leads');document.getElementById('searchInput').focus();}

window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredPrompt=e;document.getElementById('installBanner').classList.add('visible');});
function installApp(){if(deferredPrompt){deferredPrompt.prompt();deferredPrompt.userChoice.then(r=>{if(r.outcome==='accepted')showToast('🎉 App install ho gayi!','success');deferredPrompt=null;document.getElementById('installBanner').classList.remove('visible');});}}

// ===== AI FEATURES =====
// (AI key हटाई गई — client code में secret key नहीं रखनी चाहिए)

const _aiH=[];

// GOOGLE AUTH
const GOOGLE_CLIENT_ID='340057596820-su1s5i6i54vp9cvhdqo319ugl678ep1t.apps.googleusercontent.com';
const CONTACTS_SCOPE='https://www.googleapis.com/auth/contacts';
let googleAccessToken=null,googleUser=null,tokenClient=null;

function initGoogleAuth(){
  try{
    if(!window.google||!window.google.accounts)return;
    tokenClient=google.accounts.oauth2.initTokenClient({client_id:GOOGLE_CLIENT_ID,scope:CONTACTS_SCOPE,callback:(tokenResponse)=>{if(tokenResponse.error){showToast('❌ Google login failed');return;}googleAccessToken=tokenResponse.access_token;fetchGoogleUserInfo();}});
    const cached=sessionStorage.getItem('g_token');
    if(cached){googleAccessToken=cached;const cachedUser=sessionStorage.getItem('g_user');if(cachedUser){googleUser=JSON.parse(cachedUser);showGoogleLoggedIn();}}
  }catch(e){console.log('Google Auth init error:',e);}
}
function googleSignIn(){
  if(!tokenClient){showToast('⚠️ Google library load nahi hui, refresh karen');return;}
  tokenClient.requestAccessToken({prompt:'consent'});
}
async function fetchGoogleUserInfo(){
  try{
    const res=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:`Bearer ${googleAccessToken}`}});
    googleUser=await res.json();sessionStorage.setItem('g_token',googleAccessToken);sessionStorage.setItem('g_user',JSON.stringify(googleUser));showGoogleLoggedIn();showToast('✅ Google account connected!','success');
  }catch(e){showToast('❌ User info fetch nahi hui');}
}
function showGoogleLoggedIn(){
  document.getElementById('googleNotLoggedIn').style.display='none';document.getElementById('googleLoggedIn').style.display='block';
  if(googleUser){document.getElementById('googleUserName').textContent=googleUser.name||'Google User';document.getElementById('googleUserEmail').textContent=googleUser.email||'—';if(googleUser.picture)document.getElementById('googleAvatar').innerHTML=`<img src="${googleUser.picture}" style="width:32px;height:32px;border-radius:50%;object-fit:cover">`;}
}
function googleSignOut(){
  googleAccessToken=null;googleUser=null;sessionStorage.removeItem('g_token');sessionStorage.removeItem('g_user');
  document.getElementById('googleNotLoggedIn').style.display='block';document.getElementById('googleLoggedIn').style.display='none';showToast('👋 Google logout ho gaya');
}
async function saveToGoogleContacts(){
  const l=leads.find(x=>x.id===contactId);if(!l)return;
  // Token nahi hai? driveAccessToken ya cached try karo
  if(!googleAccessToken && driveAccessToken) googleAccessToken = driveAccessToken;
  if(!googleAccessToken){
    var cached = sessionStorage.getItem('drive_token');
    if(cached){ googleAccessToken = cached; driveAccessToken = cached; }
  }
  if(!googleAccessToken){
    showToast('⚠️ Google se connect karein — ek baar login zaruri hai');
    document.getElementById('googleNotLoggedIn').style.display='block';
    document.getElementById('googleLoggedIn').style.display='none';
    return;
  }
  const btn=document.getElementById('saveToGoogleBtn');btn.disabled=true;btn.textContent='Saving...';
  const contactBody={names:[{givenName:l.name.split(' ')[0],familyName:l.name.split(' ').slice(1).join(' ')||''}],phoneNumbers:[{value:`+${waNumber(l.phone)}`,type:'mobile'}],organizations:[{name:l.project||'RE Lead',title:`${l.status} Lead`}],addresses:l.area?[{city:l.area,region:'Rajasthan',country:'India'}]:[],biographies:[{value:`RE Diary | Project: ${l.project||'—'} | Area: ${l.area||'—'} | Status: ${l.status} | Source: ${l.source||'—'}`,contentType:'TEXT_PLAIN'}]};
  try{
    const res=await fetch('https://people.googleapis.com/v1/people:createContact',{method:'POST',headers:{'Authorization':`Bearer ${googleAccessToken}`,'Content-Type':'application/json'},body:JSON.stringify(contactBody)});
    if(res.status===401){googleSignOut();showToast('⚠️ Token expire hua — dobara login karein');btn.disabled=false;btn.innerHTML='🔵 Google Contacts mein save karein';return;}
    if(!res.ok){const err=await res.json();throw new Error(err.error?.message||'API error');}
    btn.disabled=false;btn.innerHTML='✅ Saved!';showToast(`✅ ${l.name} Google Contacts mein save ho gaya!`,'success');
    setTimeout(()=>{btn.innerHTML='Google Contacts mein save karein';closeContactModal();},1500);
  }catch(e){btn.disabled=false;btn.innerHTML='🔵 Google Contacts mein save karein';showToast(`❌ Error: ${e.message||'Contact save nahi hua'}`);}
}
function switchSaveMethod(method){
  document.querySelectorAll('.smt-btn').forEach(b=>b.classList.remove('active'));
  document.querySelectorAll('.smt-content').forEach(c=>c.classList.remove('active'));
  document.getElementById('smt'+method.charAt(0).toUpperCase()+method.slice(1)).classList.add('active');
  document.getElementById('smt'+method.charAt(0).toUpperCase()+method.slice(1)+'Content').classList.add('active');
}

// GOOGLE DRIVE BACKUP
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/drive.file';
const BACKUP_FILENAME='RE_Diary_Backup.json';
const BACKUP_FOLDER='RE Diary Backup';
let driveTokenClient=null,driveAccessToken=null,driveFolderId=null,driveFileId=null;

function initDriveAuth(){
  try{
    if(!window.google||!window.google.accounts)return;
    driveTokenClient=google.accounts.oauth2.initTokenClient({client_id:GOOGLE_CLIENT_ID,scope:DRIVE_SCOPE+' '+CONTACTS_SCOPE,callback:async(tokenResponse)=>{if(tokenResponse.error){showToast('❌ Google login failed');return;}driveAccessToken=tokenResponse.access_token;googleAccessToken=tokenResponse.access_token;sessionStorage.setItem('drive_token',driveAccessToken);fetchGoogleUserInfo();if(pendingDriveAction==='backup')await performDriveBackup();else if(pendingDriveAction==='restore')await performDriveRestore();pendingDriveAction=null;}});
    const cached=sessionStorage.getItem('drive_token');if(cached)driveAccessToken=cached;
    const bt=localStorage.getItem('re_drive_backup_time');
    if(bt){const d=new Date(bt).toLocaleString('en-IN');const _bt=document.getElementById('driveBackupTime');if(_bt)_bt.textContent='Last backup: '+d;}
  }catch(e){console.log('Drive auth init:',e);}
}
let pendingDriveAction=null;

async function getOrCreateFolder(){
  const searchRes=await fetch(`https://www.googleapis.com/drive/v3/files?q=name='${BACKUP_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false&fields=files(id,name)`,{headers:{Authorization:`Bearer ${driveAccessToken}`}});
  const searchData=await searchRes.json();
  if(searchData.files&&searchData.files.length>0)return searchData.files[0].id;
  const createRes=await fetch('https://www.googleapis.com/drive/v3/files',{method:'POST',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':'application/json'},body:JSON.stringify({name:BACKUP_FOLDER,mimeType:'application/vnd.google-apps.folder'})});
  const folder=await createRes.json();return folder.id;
}
async function getBackupFileId(folderId){
  const res=await fetch(`https://www.googleapis.com/drive/v3/files?q=name='${BACKUP_FILENAME}' and '${folderId}' in parents and trashed=false&fields=files(id,name,modifiedTime)`,{headers:{Authorization:`Bearer ${driveAccessToken}`}});
  const data=await res.json();if(data.files&&data.files.length>0)return data.files[0].id;return null;
}
async function performDriveBackup(silent=false){
  if(!silent)showToast('☁️ Drive mein backup ho raha hai...','');
  try{
    const backupData={version:'1.0',backupDate:new Date().toISOString(),totalLeads:leads.length,leads:leads};
    const content=JSON.stringify(backupData,null,2);
    const folderId=await getOrCreateFolder();const existingFileId=await getBackupFileId(folderId);let res;
    if(existingFileId){res=await fetch(`https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart`,{method:'PATCH',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':'multipart/related; boundary=backup_boundary'},body:`--backup_boundary\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({name:BACKUP_FILENAME})}\r\n--backup_boundary\r\nContent-Type: application/json\r\n\r\n${content}\r\n--backup_boundary--`});}
    else{res=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',{method:'POST',headers:{Authorization:`Bearer ${driveAccessToken}`,'Content-Type':'multipart/related; boundary=backup_boundary'},body:`--backup_boundary\r\nContent-Type: application/json\r\n\r\n${JSON.stringify({name:BACKUP_FILENAME,parents:[folderId]})}\r\n--backup_boundary\r\nContent-Type: application/json\r\n\r\n${content}\r\n--backup_boundary--`});}
    if(!res.ok)throw new Error('Upload failed');
    const now=new Date().toISOString();localStorage.setItem('re_drive_backup_time',now);
    const d=new Date(now).toLocaleString('en-IN');const el=document.getElementById('driveBackupTime');if(el)el.textContent='Last backup: '+d;
    if(!silent)showToast(`✅ ${leads.length} leads Drive mein backup ho gaye!`,'success');else showToast('☁️ Auto backup ho gaya!','success');
  }catch(e){console.error('Drive backup error:',e);if(!silent){if(e.message&&e.message.includes('401')){driveAccessToken=null;sessionStorage.removeItem('drive_token');showToast('⚠️ Session expire — dobara backup karein');}else showToast('❌ Backup fail: '+(e.message||'Unknown error'));}else{if(e.message&&e.message.includes('401')){driveAccessToken=null;sessionStorage.removeItem('drive_token');}}}
}
async function performDriveRestore(){
  showToast('🔄 Drive se data la raha hai...','');
  try{
    const folderId=await getOrCreateFolder();const fileId=await getBackupFileId(folderId);
    if(!fileId){showToast('⚠️ Drive mein koi backup nahi mila — pehle backup karein');return;}
    const res=await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`,{headers:{Authorization:`Bearer ${driveAccessToken}`}});
    if(!res.ok)throw new Error('Download failed');
    const backupData=await res.json();if(!backupData.leads||!Array.isArray(backupData.leads))throw new Error('Invalid backup file');
    const backupDate=backupData.backupDate?new Date(backupData.backupDate).toLocaleString('en-IN'):'—';
    if(confirm(`📦 Backup mila!\n\n📅 Date: ${backupDate}\n👥 Leads: ${backupData.leads.length}\n\nKya restore karein? Maujuda data replace ho jayega.`)){
      leads=backupData.leads;untombstoneCurrent();saveData();refreshAll();showToast(`✅ ${leads.length} leads restore ho gaye!`,'success');
    }
  }catch(e){console.error('Drive restore error:',e);showToast('❌ Restore fail: '+(e.message||'Unknown error'));}
}

window.addEventListener('load',()=>{setTimeout(()=>{initGoogleAuth();initDriveAuth();},800);});

['leadModal','contactModal','visitModal','exportModal','callModal','callHistoryModal','leadHistoryModal','settingsModal'].forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('click',function(e){if(e.target===this)this.classList.remove('active');});});

if('serviceWorker' in navigator){
  window.addEventListener('load', function(){
    // ✅ SIRF EK SW — OneSignalSDKWorker.js
    // Isme already SCHEDULE_NOTIFICATION handler hai
    // Multiple SW same scope pe conflict karte hain — isliye sirf ek
    navigator.serviceWorker.register('/OneSignalSDKWorker.js', {scope: '/'})
      .then(function(reg){
        console.log('[SW] Registered! Scope:', reg.scope);
        window._swRegistration = reg;
        return navigator.serviceWorker.ready;
      })
      .then(function(){
        console.log('[SW] Ready — scheduling notifications...');
        setTimeout(scheduleAllNotifications, 1000);
      })
      .catch(function(err){ console.log('[SW] Registration error:', err); });
  });

  // SW message — notification tap se lead open
  navigator.serviceWorker.addEventListener('message', function(e){
    if(e.data && e.data.type === 'OPEN_LEAD' && e.data.leadId){
      leadoOpenLeadFromNotif(e.data.leadId);
    }
  });
}

function checkNotifications(){
  const today=localDateStr(new Date());
  const overdue=leads.filter(l=>l.nextDate&&l.nextDate<today&&l.status!=='converted'&&l.status!=='dead');
  if(overdue.length>0&&localStorage.getItem('re_notified')!==today){document.getElementById('notifBadge').textContent=overdue.length;document.getElementById('notifBadge').style.display='flex';}
}
function showOverdueAlert(){
  const today=localDateStr(new Date());
  const overdue=leads.filter(l=>l.nextDate&&l.nextDate<today&&l.status!=='converted'&&l.status!=='dead');
  if(overdue.length>0){let msg=`⚠️ ${overdue.length} Follow-ups overdue hain!\n\n`;overdue.slice(0,5).forEach(l=>msg+=`• ${l.name} - ${l.nextDate}\n`);if(overdue.length>5)msg+=`... aur ${overdue.length-5} more`;alert(msg);localStorage.setItem('re_notified',today);document.getElementById('notifBadge').style.display='none';}
}

// ===== SPLASH SCREEN =====
window.addEventListener('load', () => {
  setTimeout(() => {
    const splash = document.getElementById('splashScreen');
    splash.classList.add('hide');
    setTimeout(() => {
      splash.style.display = 'none';
      // Pehli baar ya agar naam nahi hai toh onboarding dikhao
      const savedName = localStorage.getItem('leado_fname');
      if(!savedName || savedName.trim() === '' || savedName === 'Agent'){
        document.getElementById('onboardScreen').classList.add('show');
        return;
      }
      updateUserUI();
      initPinLock();
    }, 600);
  }, 2200);
});

// ===== PIN LOCK =====
const DEFAULT_PIN = '0000';
let pinEntry = '';
let pinMode = 'check'; // 'check' | 'set' | 'change'
// PIN ab seedha save nahi hota — salt + SHA-256 hash ("h1:salt:hash")
function _pinHex(buf){ return Array.from(new Uint8Array(buf)).map(function(b){ return b.toString(16).padStart(2,'0'); }).join(''); }
async function _pinDigest(salt, pin){ const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)); return _pinHex(d); }
async function pinStore(pin){
  const salt = _pinHex(crypto.getRandomValues(new Uint8Array(8)));
  localStorage.setItem('leado_pin', 'h1:' + salt + ':' + await _pinDigest(salt, pin));
}
async function pinVerify(pin){
  const saved = localStorage.getItem('leado_pin') || DEFAULT_PIN;
  if(saved.indexOf('h1:') === 0){
    const p = saved.split(':');
    return (await _pinDigest(p[1], pin)) === p[2];
  }
  // purana (bina hash) PIN — sahi ho to turant hash mein badal do
  if(pin === saved){ await pinStore(pin); return true; }
  return false;
}
// Galat koshish par rok: 5 galat = 30 sec, phir har 5 par dugna (max 15 min)
function pinLockLeft(){ return Math.max(0, (+localStorage.getItem('leado_pin_lock') || 0) - Date.now()); }
function pinFail(){
  const n = (+localStorage.getItem('leado_pin_fail') || 0) + 1;
  localStorage.setItem('leado_pin_fail', n);
  if(n % 5 === 0){ const secs = Math.min(900, 30 * Math.pow(2, n/5 - 1)); localStorage.setItem('leado_pin_lock', Date.now() + secs*1000); }
}
function pinOk(){ localStorage.removeItem('leado_pin_fail'); localStorage.removeItem('leado_pin_lock'); }

function initPinLock() {
  const savedPin = localStorage.getItem('leado_pin');
  if (!savedPin) {
    pinStore(DEFAULT_PIN);
    sessionStorage.setItem('leado_unlocked','1');
    showMainApp();
    return;
  }
  // Is session mein pehle se unlock hua hai? (refresh par PIN mat maango)
  if(sessionStorage.getItem('leado_unlocked') === '1'){
    showMainApp();
    return;
  }
  // Pehli baar is session mein — PIN maango
  pinMode = 'check';
  document.getElementById('pinSubText').textContent = 'PIN enter karein';
  document.getElementById('pinScreen').classList.add('show');
}

function pinPress(val) {
  if (val === 'del') {
    pinEntry = pinEntry.slice(0, -1);
  } else if (pinEntry.length < 4) {
    pinEntry += val;
  }
  updatePinDots();
  if (pinEntry.length === 4) {
    setTimeout(() => checkPin(), 150);
  }
}

function updatePinDots(mode = '') {
  for (let i = 0; i < 4; i++) {
    const dot = document.getElementById('pd' + i);
    dot.className = 'pin-dot';
    if (i < pinEntry.length) dot.classList.add(mode || 'filled');
  }
}

async function checkPin() {
  const wait = pinLockLeft();
  if (wait > 0) {
    updatePinDots('error');
    document.getElementById('pinErrorMsg').textContent = 'Bahut galat koshish — ' + Math.ceil(wait/1000) + ' sec baad try karein';
    setTimeout(() => { pinEntry = ''; updatePinDots(); }, 1000);
    return;
  }
  if (await pinVerify(pinEntry)) {
    pinOk();
    updatePinDots('filled');
    sessionStorage.setItem('leado_unlocked','1');
    setTimeout(() => {
      document.getElementById('pinScreen').classList.remove('show');
      if(!window._appShown) showMainApp();
    }, 300);
  } else {
    pinFail();
    updatePinDots('error');
    const w2 = pinLockLeft();
    document.getElementById('pinErrorMsg').textContent = w2 > 0 ? ('Bahut galat koshish — ' + Math.ceil(w2/1000) + ' sec baad try karein') : 'Galat PIN — dobara try karein';
    setTimeout(() => {
      pinEntry = '';
      updatePinDots();
      if(!pinLockLeft()) document.getElementById('pinErrorMsg').textContent = '';
    }, 1200);
  }
}

function showMainApp() {
  // ✅ PIN unlock ke BAAD hi sab kuch chale — ek ek step se
  window._appShown = true;
  try{ renderProjectChips(); }catch(e){}

  // Step 1: Notifications check (fast)
  checkNotifications();

  // Step 2: Home dashboard render karo (user pehle yahi dekhega)
  renderHomeDashboard();
  window._leado_dirty.home = false;
  window._tabInit.home = true;

  // Step 3: Stats bar numbers — thoda defer karo
  setTimeout(function(){ 
    updateStats();
    window._leado_dirty.stats = false;
  }, 150);

  // Step 4: Leads data background mein ready karo (sirf agar leads tab open hua tab render hoga)
  setTimeout(function(){
    // Leads render nahi karo abhi — sirf dirty flag true hai, tab click par khud render hoga
    // Lekin agar leads 0 hain to koi baat nahi
  }, 300);

  // Step 5: Follow-up popup — user ko settle hone do pehle
  setTimeout(function() {
    showTodayFollowupPopup();
  }, 1000);
}

async function pinForgot() {
  const err = document.getElementById('pinErrorMsg');
  // Google (Firebase) account jude ho to usi se pehchaan karo
  const fbUser = window._fbAuth && window._fbAuth.currentUser;
  if (fbUser && window._fbFunctions && window._fbProvider) {
    if (!confirm('PIN reset karne ke liye apne Google account (' + (fbUser.email || '') + ') se dobara login karein.')) return;
    try {
      window._fbProvider.setCustomParameters({ prompt: 'select_account' });
      const res = window.LEADO_NATIVE ? await window.leadoNativeGoogleSignIn() : await window._fbFunctions.signInWithPopup(window._fbAuth, window._fbProvider);
      if (!res || !res.user || res.user.uid !== fbUser.uid) { err.textContent = 'Yeh wahi Google account nahi hai'; return; }
    } catch (e) { err.textContent = 'Google login nahi ho paya — dobara try karein'; return; }
  } else {
    if (pinLockLeft() > 0) { err.textContent = 'Thodi der baad try karein'; return; }
    var mob = getUserMobile();
    var ans = prompt('PIN reset karne ke liye apna registered mobile number daalein:');
    if (ans === null) return;
    if (!mob || String(ans).replace(/\D/g,'').slice(-10) !== String(mob).replace(/\D/g,'').slice(-10)) {
      pinFail(); err.textContent = 'Mobile number match nahi hua'; return;
    }
  }
  await pinStore(DEFAULT_PIN);
  pinOk();
  pinEntry = '';
  updatePinDots();
  document.getElementById('pinSubText').textContent = 'PIN reset ho gaya! "0000" daalein, phir Settings mein badal lein';
  err.textContent = '';
}

// ✅ v3: PIN Lock Timer — ऐप इतनी देर background में रहे तो PIN फिर माँगो
document.addEventListener('visibilitychange', function(){
  if(document.visibilityState === 'hidden'){ window._hiddenAt = Date.now(); return; }
  var hiddenAt = window._hiddenAt; window._hiddenAt = null;
  if(!hiddenAt || !window._appShown) return;
  if(typeof callingId !== 'undefined' && callingId) return; // call के दौरान lock नहीं
  var mins = 5; try{ loadSettings(); mins = getSetting('pinTimer', 5); }catch(e){}
  if(!mins) return;
  if(Date.now() - hiddenAt > mins*60000 && localStorage.getItem('leado_pin')){
    sessionStorage.removeItem('leado_unlocked');
    pinEntry = ''; updatePinDots(); pinMode = 'check';
    document.getElementById('pinSubText').textContent = 'PIN daalein';
    document.getElementById('pinScreen').classList.add('show');
  }
});

// Settings mein PIN change

// ===== TODAY FOLLOWUP POPUP =====
function showTodayFollowupPopup() {
  const today = localDateStr(new Date());
  const todayLeads = leads.filter(l => l.nextDate === today && l.status !== 'converted' && l.status !== 'dead');
  const overdue = leads.filter(l => l.nextDate && l.nextDate < today && l.status !== 'converted' && l.status !== 'dead');
  const all = [...todayLeads, ...overdue.slice(0, 3)];

  if (!all.length) return;
  // Koi form khula ho to popup mat dikhao
  if (document.querySelector('.modal-overlay.active')) return;

  const popup = document.getElementById('notifPopup');
  const list = document.getElementById('notifList');
  const title = document.querySelector('#notifPopup .notif-title');

  title.textContent = `${todayLeads.length} aaj ke + ${overdue.length} overdue follow-ups`;
  list.innerHTML = all.map(l => `
    <div class="notif-item">
      <div>
        <div class="notif-name">${esc(l.name)}</div>
        <div class="notif-date">${l.nextDate === today ? '<i class=ic-clock></i> Aaj' : '<i class=ic-alert></i> Overdue: ' + formatDate(l.nextDate)} — ${esc(l.project || '')}</div>
      </div>
      <a href="tel:${l.phone}" style="background:rgba(0,212,170,.1);border:1px solid rgba(0,212,170,.3);color:#00d4aa;padding:5px 10px;border-radius:8px;font-size:11px;text-decoration:none"><i class=ic-phone></i> Call</a>
    </div>
  `).join('');

  popup.classList.add('show');
  // 8 second baad auto-hide (purana timer hata kar)
  clearTimeout(window._notifHideT);
  window._notifHideT = setTimeout(() => popup.classList.remove('show'), 8000);

  // Badge update
  document.getElementById('notifBadge').textContent = all.length;
  document.getElementById('notifBadge').style.display = 'flex';
}

function closeNotifPopup() {
  document.getElementById('notifPopup').classList.remove('show');
}

// Bell icon click — popup toggle
document.querySelector('.icon-btn[onclick="showOverdueAlert()"]').setAttribute('onclick', 'toggleNotifPopup()');
function toggleNotifPopup() {
  const popup = document.getElementById('notifPopup');
  if (popup.classList.contains('show')) {
    popup.classList.remove('show');
  } else {
    showTodayFollowupPopup();
    popup.classList.add('show');
  }
}

// ===== BROWSER NOTIFICATIONS =====

// Init new AI buttons

// ===== HOME DASHBOARD =====
function renderHomeDashboard() {
  const today = localDateStr(new Date());
  const now = new Date();
  const hour = now.getHours();

  // Greeting
  const greet = hour < 12 ? 'Subah ki shubhkaamnaayein' : hour < 17 ? 'Dopahar mein swagat hai' : 'Shaam ko namaskar';
  const uname = getUserFirstName();
  document.getElementById('homeGreeting').textContent = greet + ', ' + (uname && uname!=='Agent' ? uname : 'Agent') + ' ji! ';
  
  // Motivational quotes
  const quotes = [
    '"Har call ek naya mauka hai!" ',
    '"Aaj ki mehnat, kal ki safalta!" ',
    '"Ek aur lead, ek aur deal!" ',
    '"Follow-up hi closing hai!" ',
    '"Jaipur ka best agent aap ho!" ',
    '"Consistent raho, results aayenge!" ',
    '"Har na se deal ke kareeb ho!" ',
  ];
  const qEl = document.getElementById('motivQuote');
  if(qEl) qEl.textContent = quotes[new Date().getDay() % quotes.length];

  // Today stats
  const todayFollowups = leads.filter(l => l.nextDate === today && l.status !== 'converted' && l.status !== 'dead');
  const overdueLeads = leads.filter(l => l.nextDate && l.nextDate < today && l.status !== 'converted' && l.status !== 'dead');
  const todayNew = leads.filter(l => isoToLocalDate(l.createdAt)===today);
  const todayVisits = leads.filter(l => l.visitDate === today);
  const allFollowups = [...todayFollowups, ...overdueLeads];

  document.getElementById('homeTodayFollowup').textContent = allFollowups.length;
  document.getElementById('homeTodayNew').textContent = todayNew.length;
  document.getElementById('homeTodayVisit').textContent = todayVisits.length;

  // Sub greeting
  const subMsg = allFollowups.length > 0
    ? `Aaj ${allFollowups.length} follow-up${allFollowups.length > 1 ? 's' : ''} pending ${overdueLeads.length > 0 ? '('+overdueLeads.length+' overdue)' : ''}`
    : leads.length === 0 ? 'Pehla lead add karke shuru karein!' : 'Sab follow-ups complete! Badhiya kaam ';
  document.getElementById('homeGreetSub').textContent = subMsg;

  // Overdue alert
  const overdueAlert = document.getElementById('homeOverdueAlert');
  if (overdueLeads.length > 0) {
    overdueAlert.style.display = 'flex';
    document.getElementById('homeOverdueText').textContent = `${overdueLeads.length} overdue follow-up${overdueLeads.length > 1 ? 's' : ''} hain — aaj zaroor call karein!`;
  } else {
    overdueAlert.style.display = 'none';
  }

  // Today's followup list — Call + Done buttons
  const followupList = document.getElementById('homeTodayFollowupList');
  if (allFollowups.length === 0) {
    followupList.innerHTML = '<div class="home-empty"><i class=ic-check-circle></i> Aaj koi follow-up nahi — great job!</div>';
  } else {
    followupList.innerHTML = allFollowups.map(l => {
      const isOverdue = l.nextDate < today;
      const dotColor = l.status === 'hot' ? 'var(--accent-red)' : l.status === 'warm' ? 'var(--accent-gold)' : 'var(--accent-blue)';
      return `<div class="home-followup-item" id="hfi-${l.id}">
        <div class="home-f-left">
          <div class="home-f-dot" style="background:${dotColor}"></div>
          <div style="min-width:0">
            <div class="home-f-name">${esc(l.name)}</div>
            <div class="home-f-proj">${esc(l.project||'—')} · ${isOverdue ? '<i class=ic-alert></i> Overdue: '+formatDate(l.nextDate) : '<i class=ic-calendar></i> Aaj'}</div>
          </div>
        </div>
        <div class="home-f-btns">
          <button class="home-call-btn" onclick="homeCallAndOpen('${l.id}')"><i class=ic-phone></i> Call</button>
          <button class="home-done-btn" onclick="homeDone('${l.id}')"><i class=ic-check-circle></i></button>
        </div>
      </div>`;
    }).join('');
  }

  // Hot leads
  const hotLeads = leads.filter(l => l.status === 'hot' && l.status !== 'converted').slice(0, 5);
  const warmLeads = leads.filter(l => l.status === 'warm').slice(0, 3);
  const topLeads = [...hotLeads, ...warmLeads].slice(0, 5);
  const hotList = document.getElementById('homeHotLeads');
  if (topLeads.length === 0) {
    hotList.innerHTML = '<div class="home-empty">Koi hot/warm lead nahi — naaye leads add karein!</div>';
  } else {
    hotList.innerHTML = topLeads.map(l => `
      <div class="home-hot-item">
        <div style="min-width:0;flex:1">
          <div class="home-f-name">${esc(l.name)}</div>
          <div class="home-f-proj">${esc(l.project||'—')} · ${esc(l.area||'')}</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center">
          <span class="home-hot-badge ${l.status==='hot'?'badge-hot-sm':'badge-warm-sm'}">${l.status==='hot'?'HOT':'WARM'}</span>
          <button class="home-call-btn" onclick="homeCallAndOpen('${l.id}')"><i class=ic-phone></i></button>
        </div>
      </div>`).join('');
  }

  // Monthly progress
  const thisMonth = todayStr().slice(0, 7);
  const monthLeads = leads.filter(l => isoToLocalDate(l.createdAt).startsWith(thisMonth)).length;
  const monthDeals = leads.filter(l => l.status === 'converted' && isoToLocalDate(l.lastUpdated).startsWith(thisMonth)).length;
  const monthVisits = leads.filter(l => l.visitDate && l.visitDate.startsWith(thisMonth)).length;

  document.getElementById('homeProgLeads').textContent = monthLeads + ' is mahine';
  document.getElementById('homeProgDeals').textContent = monthDeals + ' deals close';
  document.getElementById('homeProgVisits').textContent = monthVisits + ' visits';

  const leadPct = Math.min(100, (monthLeads / 30) * 100);
  const dealPct = Math.min(100, (monthDeals / 10) * 100);
  const visitPct = Math.min(100, (monthVisits / 20) * 100);

  document.getElementById('homeProgLeadsBar').style.width = leadPct + '%';
  document.getElementById('homeProgDealsBar').style.width = dealPct + '%';
  document.getElementById('homeProgVisitsBar').style.width = visitPct + '%';
  if(window._leado_dirty) window._leado_dirty.home = false; // dirty reset
}

// Call button: phone dial + CALL RECORD modal open
function homeCallAndOpen(id) {
  const lead = leads.find(l => String(l.id) === String(id));
  if (!lead) return;
  // callLead already dial bhi karta hai aur call record modal bhi kholta hai
  callLead(lead.id, lead.phone);
}

// Done button: lead edit form open karo — status + next date update karo
function homeDone(id) {
  const lead = leads.find(l => String(l.id) === String(id));
  if (!lead) return;
  editLead(lead.id);
  showToast('✅ Status aur next follow-up date update karein!', 'success');
}

// ✅ SMART SWITCHtab — Sirf tab bhi render karo jab data dirty ho ya pehli baar khul raha ho
const _origSwitchTab = switchTab;
switchTab = function(tab, btn) {
  _origSwitchTab(tab, btn);

  if(tab === 'home'){
    if(window._leado_dirty.home || !window._tabInit.home){
      renderHomeDashboard();
      window._leado_dirty.home = false;
      window._tabInit.home = true;
    }
  }
  if(tab === 'leads'){
    if(window._leado_dirty.leads || !window._tabInit.leads){
      renderLeads();
      // dirty flag renderLeads ke andar reset hota hai
      window._tabInit.leads = true;
    }
  }
  if(tab === 'followup'){
    if(window._leado_dirty.followup || !window._tabInit.followup){
      renderFollowups();
      window._leado_dirty.followup = false;
      window._tabInit.followup = true;
    }
  }
  if(tab === 'visits'){
    if(window._leado_dirty.visits || !window._tabInit.visits){
      renderVisits();
      window._leado_dirty.visits = false;
      window._tabInit.visits = true;
    }
  }
  if(tab === 'summary'){
    if(window._leado_dirty.stats || !window._tabInit.stats){
      updateStats();
      window._leado_dirty.stats = false;
      window._tabInit.stats = true;
    }
    // Fixer count update karo jab bhi summary tab khule
    if(typeof updateFixerCount === 'function') updateFixerCount();
  }
  if(tab === 'calc'){
    // Calculator is stateless — no init needed, just show tab
  }
};

// NOTE: renderLeads, updateStats, renderHomeDashboard — ab showMainApp() mein chalte hain
// Tab switch hone par bhi render hota hai — startup par nahi


// ===== Notification tap -> seedha wahi lead kholo =====
// App band ho to bhi: leads load + PIN unlock hone tak rukta hai, phir lead kholta hai
function leadoOpenLeadFromNotif(id){
  if(!id) return;
  window._pendingOpenLead = String(id);
  var tries = 0;
  clearInterval(window._pendingOpenTimer);
  window._pendingOpenTimer = setInterval(function(){
    tries++;
    var pin = document.getElementById('pinScreen');
    var locked = pin && pin.classList.contains('show');
    var want = window._pendingOpenLead;
    var found = want && Array.isArray(leads) && leads.some(function(x){ return String(x.id) === want; });
    if(window._appShown && !locked && found){
      clearInterval(window._pendingOpenTimer);
      window._pendingOpenLead = null;
      try{ document.querySelectorAll('.modal-overlay.active').forEach(function(m){ if(m.id!=='leadModal') m.classList.remove('active'); }); }catch(e){}
      try{ switchTabByName('followup'); updateBottomNav('followup'); }catch(e){}
      setTimeout(function(){ try{ editLead(leads.find(function(x){ return String(x.id) === want; }).id); }catch(e){} }, 200);
    } else if(tries > 200){ // ~80 sec
      clearInterval(window._pendingOpenTimer);
      window._pendingOpenLead = null;
      try{ switchTabByName('followup'); updateBottomNav('followup'); }catch(e){}
      if(window._appShown && !found){ try{ showToast('Ye lead ab list mein nahi hai'); }catch(e){} }
    }
  }, 400);
}
window.leadoOpenLeadFromNotif = leadoOpenLeadFromNotif;
// Web: notification se ?lead=ID wala link khula ho
(function(){
  try{
    var q = new URLSearchParams(location.search).get('lead');
    if(q){ history.replaceState(null, '', location.pathname); leadoOpenLeadFromNotif(q); }
  }catch(e){}
})();
