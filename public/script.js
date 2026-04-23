/* ================================================================
   script.js — School Report Card Management System
   ================================================================
   Linked from: index.html
   Purpose    : All client-side logic — authentication, data
                persistence (localStorage), UI rendering, mark
                entry, report card generation, and promotion.

   DATA STORAGE
   ─────────────
   Everything lives in the browser's localStorage under the key
   'rcms_v1'. No server required. Admins can export/import a
   .json backup file for portability.

   TABLE OF CONTENTS
   ─────────────────
    1.  Constants & Data
         – DEFAULT_SUBJECTS  (16 Cameroonian curriculum subjects)
         – TERM_SEQS         (sequences per term mapping)
         – TERM_HDR_CLS      (CSS classes for term header colours)
    2.  Store — Load / Save / Default
    3.  Landing / Login flow
         – showLogin()       (show the login card for a role)
         – doLogin()         (Step 1: verify credentials)
         – doPickSubject()   (Step 2: teacher picks subject)
         – showClassPicker() (Step 3: teacher picks class)
         – selectLoginClass()
         – Back navigation helpers
         – logout()
    4.  App Launch
         – launchApp()       (wires header, sidebar & first page)
    5.  Admin Sidebar & Pages
         – buildAdminSidebar()
         – showAdminPage()   (routes to render* functions)
         – renderAdminDash()
         – renderAdminClasses()
         – renderAdminStudents()
         – renderAccounts()
         – renderMarksView()
         – renderAdminSubjects()
         – renderAdminPortals()
         – renderAdminPromotion()
         – renderAdminReportCards()
    6.  Teacher Sidebar & Pages
         – buildTeacherSidebar()
         – showTeacherPage() (routes to render* functions)
         – renderTeacherFill()
         – renderTeacherProgress()
         – renderTeacherAccount()
    7.  Admin Actions (CRUD)
         – Class CRUD        (createClass, deleteCls, editClass…)
         – Student CRUD      (addStudentEntry, saveEditStudent…)
         – Account CRUD      (addAdmin, addTeacher, editTeacher…)
         – Class assignment  (openAssignClasses, saveAssignClasses)
         – Data backup/restore
         – Class list print  (exportClassList)
    8.  Teacher Actions
         – cacheTeacherMark()  (debounced auto-save on input)
         – saveTeacherMarks()
         – markKeyNav()        (Enter/Tab jumps to next input)
         – saveTeacherAccount()
    9.  Grading & Report Card Computations
         – gr(), rm()              (generic grade/remark helpers)
         – gradeCAM(), remarkCAM() (Cameroonian grading scale)
         – getMk()                 (safe mark lookup)
         – termAvg()               (average of 2 sequences)
         – teacherName()           (find teacher who entered mark)
         – getStudentSubjects()    (per-student subject list)
         – computeStudentRows()    (full annual computation)
         – computeClassStats()     (class-wide min/max/avg/rank)
         – fmtMark()               (format number for display)
         – buildBulletinHTML()     (generate A4 report card HTML)
    10. Bulletin Controls
         – blClsChange(), blGetSelection()
         – blPreview(), blPrint(), blPrintAll()
    11. Subjects Page
         – openAddSubject(), openEditSubject(), saveSubjectEdit()
         – deleteSubject(), moveSubject(), resetSubjectsToDefault()
    12. Portal Management
         – renderAdminPortals()
         – togglePortal(), openAllInTerm(), lockAllInTerm()
         – openAllPortals(), lockAllPortals()
    13. Promotion System
         – getAnnualAvg(), getNextClass()
         – renderAdminPromotion(), savePromotionAvg()
         – moveClassOrder(), runPromotion()
    14. Modal Helpers
         – openM(), closeM()
         – Overlay click-outside-to-close
    15. Toast Notification
         – toast(msg)
    16. Mobile Sidebar Toggle
         – toggleSidebar(), closeSidebar()
    17. Bulletin Preview Scaling
         – scaleBulletinPreview()
================================================================ */
import { initializeApp }       from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore, doc, getDoc, setDoc, onSnapshot }
                               from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
// Your web app's Firebase configuration (PASTE YOUR CONFIG HERE)
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyBItnEpfopr3DLNYgRanYwxTYn4pYU9v8k",
  authDomain: "report-card-sytem.firebaseapp.com",
  databaseURL: "https://report-card-sytem-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "report-card-sytem",
  storageBucket: "report-card-sytem.firebasestorage.app",
  messagingSenderId: "1044980331609",
  appId: "1:1044980331609:web:689d36f83e14800f6bad48",
  measurementId: "G-0JL623Y5Q6"
};
// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db  = getFirestore(app);
const STORE_DOC = doc(db, 'stores', 'rcms_v1'); // single shared document

// ══════════════════════════════════════════════════════════════
// CONSTANTS & DATA
// ══════════════════════════════════════════════════════════════
const KEY = 'rcms_v1';

const DEFAULT_SUBJECTS = [
  {name:'Mathematics',coeff:5},{name:'Physics',coeff:4},{name:'Chemistry',coeff:4},
  {name:'Biology',coeff:4},{name:'English Language',coeff:5},{name:'French',coeff:5},
  {name:'History',coeff:4},{name:'Geography',coeff:4},{name:'Computer Science',coeff:4},
  {name:'Philosophy',coeff:4},{name:'Economics',coeff:4},{name:'Civic Education',coeff:4},
  {name:'Physical Education',coeff:2},{name:'Manual Labour',coeff:2},{name:'Arts',coeff:4},{name:'Music',coeff:4},
];
// getSubjects() is always read from store (dynamic getter)
function getSubjects() { return store.subjects || DEFAULT_SUBJECTS; }

const TERM_SEQS = {
  'Term 1': ['Sequence 1','Sequence 2'],
  'Term 2': ['Sequence 3','Sequence 4'],
  'Term 3': ['Sequence 5','Sequence 6'],
};
const TERM_HDR_CLS = {'Term 1':'t1-hdr','Term 2':'t2-hdr','Term 3':'t3-hdr'};

// Detect current term based on current date (adjust months as needed)
function getCurrentTerm() {
  const m = new Date().getMonth()+1; // 1-12
  if(m>=9||m<=1) return 'Term 1';
  if(m>=2&&m<=5) return 'Term 2';
  return 'Term 3';
}

function migrateStore(s) {
  if (!s.subjects)                   s.subjects      = DEFAULT_SUBJECTS.map(x=>({...x}));
  if (!s.portals)                    s.portals       = {};
  if (s.promotionAvg === undefined)  s.promotionAvg  = 10;
  if (!s.classOrder)                 s.classOrder    = [];
  return s;
}
function defaultStore() {
  return {
    admins:       [{username:'admin',pin:'1234',name:'Administrator'}],
    teachers:     [],
    classes:      {},
    exHistory:    [],
    subjects:     DEFAULT_SUBJECTS.map(s=>({...s})),
    portals:      {},
    promotionAvg: 10,
    classOrder:   []
  };
}

// --- Persistence: Firestore (shared) + localStorage (cache) ---

// Write to both Firestore and local cache
function save() {
  localStorage.setItem(KEY, JSON.stringify(store));
  setDoc(STORE_DOC, { data: JSON.stringify(store) })
    .catch(e => console.warn('Firestore save failed:', e));
}

// Boot: load from local cache for instant start, then Firestore overrides via onSnapshot
function loadStore() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY)) || defaultStore();
    return migrateStore(s);
  } catch { return defaultStore(); }
}

// Real-time listener: keeps every open device in sync
function startFirestoreSync() {
  let firstSnapshot = true;

  // Fallback: if Firestore takes >6s, show landing anyway with local data
  const fallbackTimer = setTimeout(() => {
    if (firstSnapshot) {
      firstSnapshot = false;
      console.warn('Firestore timeout — falling back to local data');
      document.getElementById('boot-msg').textContent = 'Offline mode — using local data';
      setTimeout(hideBoot, 800);
    }
  }, 6000);

  onSnapshot(STORE_DOC, (snap) => {
    if (!snap.exists()) {
      // First ever run — push local data up to Firestore
      save();
      if (firstSnapshot) { firstSnapshot = false; clearTimeout(fallbackTimer); hideBoot(); }
      return;
    }
    try {
      const remote = migrateStore(JSON.parse(snap.data().data));
      store = remote;
      localStorage.setItem(KEY, JSON.stringify(store));

      if (firstSnapshot) {
        // First load — data is ready, now show the landing screen
        firstSnapshot = false;
        clearTimeout(fallbackTimer);
        hideBoot();
      } else if (session) {
        // Subsequent updates — re-render current page live
        if (session.role === 'admin') renderCurrentAdminPage();
        else                          renderCurrentTeacherPage();
      }
    } catch(e) { console.warn('Firestore sync parse error:', e); }
  }, (err) => {
    console.warn('Firestore listener error:', err);
    if (firstSnapshot) {
      firstSnapshot = false;
      clearTimeout(fallbackTimer);
      document.getElementById('boot-msg').textContent = 'Could not connect — using local data';
      setTimeout(hideBoot, 1000);
    }
  });
}

function hideBoot() {
  const boot = document.getElementById('boot-screen');
  if (boot) boot.style.display = 'none';
  const landing = document.getElementById('landing');
  if (landing) landing.classList.remove('hidden');
}

let store = loadStore();

// Start syncing after the module loads
startFirestoreSync();

// Session state
let session = null; // {role:'admin'|'teacher', username, name, subj?, clsId?}

// UI state
let addForCls = null, addTotal = 0, addDone = 0;

// ══════════════════════════════════════════════════════════════
// LANDING / LOGIN
// ══════════════════════════════════════════════════════════════
// ── Login state (used across steps) ──
let _loginTeacher = null; // found teacher object after step 1
let _loginSubj    = null; // chosen subject after step 2

function showLogin(role) {
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  document.getElementById('login-err').classList.add('hidden');
  document.getElementById('li-user').value = '';
  document.getElementById('li-pin').value  = '';
  _loginTeacher = null;
  _loginSubj    = null;

  const badge = document.getElementById('login-badge');
  const title = document.getElementById('login-title');
  const sub   = document.getElementById('login-sub');

  // Always show step 1 (credentials), hide steps 2 & 3
  document.getElementById('li-step-creds').classList.remove('hidden');
  document.getElementById('li-step-subject').classList.add('hidden');
  document.getElementById('li-step-class').classList.add('hidden');
  document.getElementById('li-back-landing').classList.remove('hidden');

  if (role === 'admin') {
    badge.textContent = '🛡️';
    badge.className   = 'login-badge login-badge-admin';
    title.textContent = 'Admin Login';
    sub.textContent   = 'Enter admin credentials to manage classes and students';
    const btn = document.getElementById('li-btn');
    btn.className     = 'btn btn-navy';
    btn.style.cssText = 'width:100%;justify-content:center;padding:12px;';
  } else {
    badge.textContent = '✏️';
    badge.className   = 'login-badge login-badge-teacher';
    title.textContent = 'Teacher Login';
    sub.textContent   = 'Enter your username and PIN to continue';
    const btn = document.getElementById('li-btn');
    btn.className     = 'btn btn-gold';
    btn.style.cssText = 'width:100%;justify-content:center;padding:12px;';
  }
  window._loginRole = role;
}

// ── STEP 1: Verify credentials ──
function doLogin() {
  const user   = document.getElementById('li-user').value.trim();
  const pin    = document.getElementById('li-pin').value.trim();
  const role   = window._loginRole;
  const errEl  = document.getElementById('login-err');
  const errMsg = document.getElementById('login-err-msg');

  function showErr(msg) { errMsg.textContent = msg; errEl.classList.remove('hidden'); }
  errEl.classList.add('hidden');

  if (!user || !pin) { showErr('Please enter your username and PIN'); return; }

  if (role === 'admin') {
    const found = store.admins.find(a => a.username === user && a.pin === pin);
    if (!found) { showErr('Invalid username or PIN'); return; }
    session = {role:'admin', username:user, name:found.name||user};
    launchApp();
    return;
  }

  // ── Teacher flow ──
  const found = store.teachers.find(t => t.username === user && t.pin === pin);
  if (!found) { showErr('Invalid username or PIN'); return; }

  const assignedIds = found.classes || [];
  if (!assignedIds.length) {
    showErr('No classes assigned to your account yet. Please contact your administrator.');
    return;
  }

  _loginTeacher = found;

  // Collect all distinct subjects this teacher has (stored as array or single string)
  const subjList = Array.isArray(found.subj) ? found.subj : (found.subj ? [found.subj] : []);

  if (subjList.length > 1) {
    // Multiple subjects → show subject picker (step 2)
    document.getElementById('li-welcome-name').textContent = found.name || user;
    const sel = document.getElementById('li-subject');
    sel.innerHTML = '<option value="">Select subject…</option>';
    subjList.forEach(s => sel.innerHTML += `<option value="${s}">${s}</option>`);
    document.getElementById('li-step-creds').classList.add('hidden');
    document.getElementById('li-back-landing').classList.add('hidden');
    document.getElementById('li-step-subject').classList.remove('hidden');
  } else {
    // Single subject → skip to class picker (step 3)
    _loginSubj = subjList[0] || found.subj;
    showClassPicker();
  }
}

// ── STEP 2: Subject selected ──
function doPickSubject() {
  const subj   = document.getElementById('li-subject').value;
  const errEl  = document.getElementById('login-err');
  const errMsg = document.getElementById('login-err-msg');
  if (!subj) { errMsg.textContent = 'Please select a subject'; errEl.classList.remove('hidden'); return; }
  errEl.classList.add('hidden');
  _loginSubj = subj;
  document.getElementById('li-step-subject').classList.add('hidden');
  showClassPicker();
}

// ── STEP 3: Show assigned class cards ──
function showClassPicker() {
  const assignedIds = _loginTeacher.classes || [];
  const available   = assignedIds.map(id => store.classes[id]).filter(c => c && c.dataReady);
  const notReady    = assignedIds.map(id => store.classes[id]).filter(c => c && !c.dataReady);
  const errEl  = document.getElementById('login-err');
  const errMsg = document.getElementById('login-err-msg');

  if (!available.length) {
    errMsg.textContent = notReady.length
      ? 'Your assigned class(es) are not ready yet — the admin has not submitted student data. Please wait.'
      : 'No ready classes found. Please contact your administrator.';
    errEl.classList.remove('hidden');
    // Stay on creds step so teacher can see error
    document.getElementById('li-step-subject').classList.add('hidden');
    document.getElementById('li-step-creds').classList.remove('hidden');
    document.getElementById('li-back-landing').classList.remove('hidden');
    return;
  }

  const container = document.getElementById('li-class-cards');
  container.innerHTML = available.map(c => `
    <button onclick="selectLoginClass('${c.id}')" style="
      width:100%;text-align:left;padding:12px 16px;border:2px solid var(--border);
      border-radius:10px;background:var(--white);cursor:pointer;font-family:'Nunito',sans-serif;
      transition:all .15s;display:flex;align-items:center;justify-content:space-between;"
      onmouseover="this.style.borderColor='var(--gold)';this.style.background='var(--gold-lt)'"
      onmouseout="this.style.borderColor='var(--border)';this.style.background='var(--white)'">
      <div>
        <div style="font-weight:800;font-size:15px;color:var(--navy);">🏫 ${c.name}</div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px;">${(c.students||[]).length} students · ${c.year||'—'} · <strong style="color:var(--sky);">${_loginSubj}</strong></div>
      </div>
      <span style="font-size:18px;">→</span>
    </button>`).join('');

  // Show "back" to subject step only if there were multiple subjects
  const multiSubj = Array.isArray(_loginTeacher.subj) ? _loginTeacher.subj.length > 1 : false;
  document.getElementById('li-back-to-subj').style.display = multiSubj ? '' : 'none';

  document.getElementById('li-step-creds').classList.add('hidden');
  document.getElementById('li-step-subject').classList.add('hidden');
  document.getElementById('li-back-landing').classList.add('hidden');
  document.getElementById('li-step-class').classList.remove('hidden');
}

// ── STEP 3: Class card clicked ──
function selectLoginClass(clsId) {
  const cls = store.classes[clsId];
  if (!cls) return;
  session = {
    role: 'teacher',
    username: _loginTeacher.username,
    name: _loginTeacher.name || _loginTeacher.username,
    subj: _loginSubj,
    allSubjects: Array.isArray(_loginTeacher.subj) ? _loginTeacher.subj : (_loginTeacher.subj ? [_loginTeacher.subj] : []),
    clsId,
    clsName: cls.name,
    assignedClasses: _loginTeacher.classes || []
  };
  launchApp();
}

// ── Back navigation helpers ──
function backToCredentials() {
  document.getElementById('li-step-subject').classList.add('hidden');
  document.getElementById('li-step-class').classList.add('hidden');
  document.getElementById('li-step-creds').classList.remove('hidden');
  document.getElementById('li-back-landing').classList.remove('hidden');
  document.getElementById('login-err').classList.add('hidden');
  _loginTeacher = null; _loginSubj = null;
}

function backToSubjectStep() {
  document.getElementById('li-step-class').classList.add('hidden');
  document.getElementById('li-step-subject').classList.remove('hidden');
  document.getElementById('login-err').classList.add('hidden');
  _loginSubj = null;
}

function backToLanding() {
  _loginTeacher = null; _loginSubj = null;
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('landing').classList.remove('hidden');
}

document.getElementById('li-pin').addEventListener('keydown', e => { if(e.key==='Enter') doLogin(); });

function logout() {
  session = null;
  document.getElementById('app').style.display = 'none';
  document.getElementById('landing').classList.remove('hidden');
  toast('Logged out successfully');
}

// ══════════════════════════════════════════════════════════════
// APP LAUNCH
// ══════════════════════════════════════════════════════════════
function launchApp() {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app').style.display = 'flex';
  document.getElementById('app').style.flexDirection = 'column';

  const hdr = document.getElementById('app-header');
  const hdrLogo = document.getElementById('hdr-logo');
  const hdrTitle = document.getElementById('hdr-title');
  const hdrRole  = document.getElementById('hdr-role');
  const hdrUser  = document.getElementById('hdr-user');
  const sidebar  = document.getElementById('sidebar');

  if (session.role === 'admin') {
    hdr.className = 'app-header app-header-admin';
    hdrLogo.className = 'hdr-logo hdr-logo-admin';
    hdrLogo.textContent = '🛡️';
    hdrTitle.textContent = 'Admin Panel';
    hdrRole.textContent = 'School Report Card System';
    hdrUser.innerHTML = `Welcome, <strong>${session.name}</strong>`;
    sidebar.className = 'sidebar sb-admin';
    buildAdminSidebar();
    showAdminPage('dashboard');
  } else {
    hdr.className = 'app-header app-header-teacher';
    hdrLogo.className = 'hdr-logo hdr-logo-teacher';
    hdrLogo.textContent = '✏️';
    hdrTitle.textContent = 'Teacher Panel';
    hdrRole.textContent = `${session.subj} · ${session.clsName}`;
    hdrUser.innerHTML = `<strong>${session.name}</strong>`;
    sidebar.className = 'sidebar sb-teacher';
    buildTeacherSidebar();
    showTeacherPage('fill');
  }
}

// ══════════════════════════════════════════════════════════════
// ADMIN SIDEBAR & PAGES
// ══════════════════════════════════════════════════════════════
function buildAdminSidebar() {
  document.getElementById('sidebar').innerHTML = `
    <div class="sb-sec">Admin</div>
    <button class="sb-btn" onclick="showAdminPage('dashboard')" id="asb-dashboard"><span class="si">🏠</span>Dashboard</button>
    <button class="sb-btn" onclick="showAdminPage('classes')"   id="asb-classes"><span class="si">🏷️</span>Classes</button>
    <button class="sb-btn" onclick="showAdminPage('students')"  id="asb-students"><span class="si">👥</span>Students</button>
    <button class="sb-btn" onclick="showAdminPage('subjects')"   id="asb-subjects"><span class="si">📚</span>Subjects</button>
    <button class="sb-btn" onclick="showAdminPage('portals')"    id="asb-portals"><span class="si">🔑</span>Portals</button>
    <button class="sb-btn" onclick="showAdminPage('promotion')"  id="asb-promotion"><span class="si">🎓</span>Promotion</button>
    <div class="sb-div"></div>
    <div class="sb-sec">Management</div>
    <button class="sb-btn" onclick="showAdminPage('accounts')"  id="asb-accounts"><span class="si">👤</span>Accounts</button>
    <button class="sb-btn" onclick="showAdminPage('marks')"        id="asb-marks"><span class="si">📊</span>View Marks</button>
    <button class="sb-btn" onclick="showAdminPage('report-cards')" id="asb-report-cards"><span class="si">📄</span>Report Cards</button>`;
}

const ADMIN_PAGES = ['dashboard','classes','students','subjects','portals','promotion','accounts','marks','report-cards'];
let _currentAdminPage   = 'dashboard';
let _currentTeacherPage = 'fill';

function renderCurrentAdminPage()   { showAdminPage(_currentAdminPage); }
function renderCurrentTeacherPage() { showTeacherPage(_currentTeacherPage); }

function showAdminPage(p) {
  _currentAdminPage = p;
  ADMIN_PAGES.forEach(x => document.getElementById(`asb-${x}`)?.classList.remove('on','on-admin'));
  const btn = document.getElementById(`asb-${p}`);
  if(btn) { btn.classList.add('on','on-admin'); }
  const mc = document.getElementById('main-content');
  mc.innerHTML = '';
  if(p==='dashboard')    renderAdminDash();
  if(p==='classes')      renderAdminClasses();
  if(p==='students')     renderAdminStudents();
  if(p==='subjects')     renderAdminSubjects();
  if(p==='portals')      renderAdminPortals();
  if(p==='promotion')    renderAdminPromotion();
  if(p==='accounts')     renderAccounts();
  if(p==='marks')        renderMarksView();
  if(p==='report-cards') renderAdminReportCards();
}

// ── Admin Dashboard ──
function renderAdminDash() {
  const cls = sortedClasses();
  const totalSt = cls.reduce((a,c)=>a+(c.students||[]).length,0);
  const ready = cls.filter(c=>c.dataReady).length;
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">Admin Dashboard</div>
        <div class="pg-sub">Manage classes, students and accounts</div></div>
      <button class="btn btn-gold" onclick="openM('m-cls')">➕ Add Class</button>
    </div>
    <div class="stats-grid">
      <div class="stat-box"><div class="stat-n">${cls.length}</div><div class="stat-l">Classes</div></div>
      <div class="stat-box"><div class="stat-n">${totalSt}</div><div class="stat-l">Total Students</div></div>
      <div class="stat-box"><div class="stat-n">${ready}</div><div class="stat-l">Classes Ready</div></div>
      <div class="stat-box"><div class="stat-n">${store.teachers.length}</div><div class="stat-l">Teachers</div></div>
    </div>
    ${(()=>{
      const unassigned = store.teachers.filter(t=>!t.classes||t.classes.length===0);
      if(!unassigned.length) return '';
      return `<div class="notice notice-warn">
        ⚠️ <span><strong>${unassigned.length} teacher(s) have no classes assigned:</strong>
        ${unassigned.map(t=>`<strong>${t.name}</strong>`).join(', ')}.
        Go to <a href="#" onclick="showAdminPage('accounts');return false;" style="color:var(--navy);text-decoration:underline;">Accounts</a>
        and click 🏷️ Classes to assign them.</span>
      </div>`;
    })()}
    <div class="card">
      <div class="card-title">📋 Classes (${cls.length})</div>
      ${cls.length===0?'<p class="text-muted center" style="padding:30px;">No classes yet. Click "Add Class" to get started.</p>':''}
      <div class="cls-grid">${cls.map(c=>`
        <div class="cls-card" onclick="showAdminPage('classes')">
          <div class="cc-name">${c.name}</div>
          <div class="cc-info">${(c.students||[]).length} students · ${c.year||'—'}</div>
          <div class="cc-status ${c.dataReady?'cc-ready':'cc-pending'}">
            ${c.dataReady?'✅ Ready for marks':'⏳ Awaiting student data'}
          </div>
        </div>`).join('')}
      </div>
    </div>
    <div class="card" style="border-left:4px solid var(--gold);">
      <div class="card-title">💾 Data Backup & Restore</div>
      <p style="font-size:13px;color:var(--muted);margin-bottom:14px;">
        All data is stored in your <strong>browser's localStorage</strong> on this device.
        Use backup/restore to keep a safe copy on your computer as a <code>.json</code> file.
      </p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-navy btn-sm" onclick="backupData()">📥 Download Backup (.json)</button>
        <button class="btn btn-ghost btn-sm" onclick="document.getElementById('restore-file').click()">📤 Restore from Backup</button>
        <input type="file" id="restore-file" accept=".json" style="display:none" onchange="restoreData(this)"/>
      </div>
      <div class="notice notice-warn" style="margin-top:12px;margin-bottom:0;">
        ⚠️ <strong>Important:</strong> Data is saved to <em>this browser only</em> on this computer.
        Clearing your browser cache, using a different browser, or switching computers will lose all data.
        Download a backup regularly!
      </div>
    </div>`;
}

function backupData() {
  const json = JSON.stringify(store, null, 2);
  const blob = new Blob([json], {type:'application/json'});
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `rcms_backup_${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 150); // delay so browser can read blob before revoke
  toast('✅ Backup downloaded!');
}

function restoreData(input) {
  const file = input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed.admins || !parsed.classes) { toast('⚠️ Invalid backup file'); return; }
      if (!confirm('Restore from backup? This will REPLACE all current data with the backup.')) return;
      // Migrate if needed
      if (!parsed.subjects) parsed.subjects = DEFAULT_SUBJECTS.map(s=>({...s}));
      if (!parsed.portals)  parsed.portals  = {};
      Object.assign(store, parsed);
      save();
      toast('✅ Data restored from backup!');
      showAdminPage('dashboard');
    } catch { toast('⚠️ Could not read backup file'); }
  };
  reader.readAsText(file);
  input.value = '';
}

// ── Admin Classes ──
function renderAdminClasses() {
  const cls = sortedClasses();
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">Classes</div></div>
      <button class="btn btn-gold" onclick="openM('m-cls')">➕ Add Class</button>
    </div>
    <div class="card">
      ${cls.length===0?'<p class="text-muted center" style="padding:30px;">No classes created yet.</p>':''}
      <div class="cls-grid">${cls.map(c=>`
        <div class="cls-card">
          <div class="cc-name">${c.name}</div>
          <div class="cc-info">${(c.students||[]).length} students<br>${c.year||''}</div>
          <div class="cc-status ${c.dataReady?'cc-ready':'cc-pending'}">
            ${c.dataReady?'✅ Data submitted':'⏳ Needs students'}
          </div>
          <div style="margin-top:10px;display:flex;gap:5px;justify-content:center;flex-wrap:wrap;">
            ${!c.dataReady?`<button class="btn btn-gold btn-xs" onclick="startAddStudents('${c.id}')">👥 Add Students</button>`:''}
            <button class="btn btn-blue btn-xs" onclick="viewClassList('${c.id}')">📋 View</button>
            <button class="btn btn-ghost btn-xs" onclick="openEditClass('${c.id}')">✏️ Edit</button>
            <button class="btn btn-ghost btn-xs" onclick="exportClassList('${c.id}')">🖨 Print</button>
            <button class="btn btn-red btn-xs" onclick="deleteCls('${c.id}')">🗑</button>
          </div>
        </div>`).join('')}
      </div>
    </div>`;
}

// ── Admin Students ──
function renderAdminStudents() {
  const cls = sortedClasses();
  let rows = '';
  let idx = 1;
  cls.forEach(c => {
    (c.students||[]).forEach(st => {
      rows += `<tr>
        <td>${idx++}</td>
        <td><strong>${st.name}</strong></td>
        <td>${st.dob||'—'}</td>
        <td><span class="tag ${st.sex==='M'?'t-blue':'t-purple'}">${st.sex==='M'?'Male':'Female'}</span></td>
        <td><span class="tag t-gold">${c.name}</span></td>
        <td><span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${st.uid}</span></td>
        <td style="white-space:nowrap;">
          <button class="btn btn-blue btn-xs" onclick="openEditStudentPage('${c.id}','${st.uid}')">✏️</button>
          <button class="btn btn-red btn-xs" style="margin-left:3px;" onclick="delStudent('${c.id}','${st.uid}')">🗑</button>
        </td>
      </tr>`;
    });
  });
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">All Students</div>
        <div class="pg-sub">Total: ${rows?idx-1:0} students across all classes</div></div>
    </div>
    <div class="card">
      <div class="tbl-wrap"><table>
        <thead><tr><th>#</th><th>Name</th><th>Date/Place of Birth</th><th>Sex</th><th>Class</th><th>UID</th><th>Del</th></tr></thead>
        <tbody>${rows||'<tr><td colspan="7" class="center text-muted" style="padding:24px;">No students yet.</td></tr>'}</tbody>
      </table></div>
    </div>`;
}

// ── Accounts ──
function renderAccounts() {
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">Accounts</div></div>
      <div class="flex gap">
        <button class="btn btn-navy" onclick="openAddAdmin()">➕ Admin</button>
        <button class="btn btn-gold" onclick="openAddTeacher()">➕ Teacher</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">🛡️ Admin Accounts</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Username</th><th>Name</th><th>Actions</th></tr></thead>
        <tbody>${store.admins.map((a,i)=>`<tr>
          <td><strong>${a.username}</strong></td><td>${a.name||'—'}</td>
          <td>
            <button class="btn btn-blue btn-xs" onclick="openEditAdmin(${i})">✏️ Edit</button>
            ${i>0?`<button class="btn btn-red btn-xs" style="margin-left:4px;" onclick="delAdmin(${i})">🗑</button>`:'<span class="text-muted" style="margin-left:6px;font-size:11px;">Default</span>'}
          </td>
        </tr>`).join('')}</tbody>
      </table></div>
    </div>
    <div class="card">
      <div class="card-title">✏️ Teacher Accounts</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>Username</th><th>Name</th><th>Subject</th><th>Assigned Classes</th><th>Actions</th></tr></thead>
        <tbody>${store.teachers.length===0?'<tr><td colspan="5" class="center text-muted" style="padding:16px;">No teachers yet.</td></tr>':
          store.teachers.map((t,i)=>{
            const assigned=(t.classes||[]).map(cid=>store.classes[cid]?.name).filter(Boolean);
            const badge=assigned.length
              ?assigned.map(n=>`<span class="tag t-green" style="margin:1px;">${n}</span>`).join(' ')
              :'<span class="tag t-orange">None assigned</span>';
            return `<tr>
            <td><strong>${t.username}</strong></td><td>${t.name||'—'}</td>
            <td>${(Array.isArray(t.subj)?t.subj:(t.subj?[t.subj]:[])).map(s=>`<span class="tag t-blue" style="margin:1px;">${s}</span>`).join(' ')||'<span class="tag t-orange">—</span>'}</td>
            <td>${badge}</td>
            <td style="white-space:nowrap;">
              <button class="btn btn-green btn-xs" onclick="openAssignClasses(${i})">🏷️ Classes</button>
              <button class="btn btn-blue btn-xs" style="margin-left:3px;" onclick="openEditTeacher(${i})">✏️ Edit</button>
              <button class="btn btn-red btn-xs" style="margin-left:3px;" onclick="delTeacher(${i})">🗑</button>
            </td>
          </tr>`;}).join('')}
        </tbody>
      </table></div>
    </div>`;
}

function openEditAdmin(i) {
  const a = store.admins[i];
  document.getElementById('ea-idx').value  = i;
  document.getElementById('ea-name').value = a.name||'';
  document.getElementById('ea-user').value = a.username;
  document.getElementById('ea-pin').value  = '';
  openM('m-edit-admin');
}
function saveEditAdmin() {
  const i    = parseInt(document.getElementById('ea-idx').value);
  const name = document.getElementById('ea-name').value.trim();
  const user = document.getElementById('ea-user').value.trim();
  const pin  = document.getElementById('ea-pin').value.trim();
  if (!user) { toast('⚠️ Username required'); return; }
  if (store.admins.find((a,idx)=>a.username===user&&idx!==i)) { toast('⚠️ Username taken'); return; }
  store.admins[i].name     = name||user;
  store.admins[i].username = user;
  if (pin) store.admins[i].pin = pin;
  save(); closeM('m-edit-admin'); renderAccounts(); toast('✅ Admin account updated');
}

function openEditTeacher(i) {
  const t = store.teachers[i];
  document.getElementById('et-idx').value  = i;
  document.getElementById('et-name').value = t.name||'';
  document.getElementById('et-user').value = t.username;
  document.getElementById('et-pin').value  = '';
  const sel = document.getElementById('et-subj');
  sel.innerHTML = '';
  // Normalise stored subj to array
  const current = Array.isArray(t.subj) ? t.subj : (t.subj ? [t.subj] : []);
  getSubjects().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.name; opt.textContent = s.name;
    opt.selected = current.includes(s.name);
    sel.appendChild(opt);
  });
  openM('m-edit-teacher');
}
function saveEditTeacher() {
  const i    = parseInt(document.getElementById('et-idx').value);
  const name = document.getElementById('et-name').value.trim();
  const user = document.getElementById('et-user').value.trim();
  const pin  = document.getElementById('et-pin').value.trim();
  const subjs = [...document.getElementById('et-subj').selectedOptions].map(o=>o.value);
  if (!name||!user||!subjs.length) { toast('⚠️ Fill name, username and select at least one subject'); return; }
  if (store.teachers.find((t,idx)=>t.username===user&&idx!==i)) { toast('⚠️ Username taken'); return; }
  store.teachers[i].name     = name;
  store.teachers[i].username = user;
  store.teachers[i].subj     = subjs;
  if (pin) store.teachers[i].pin = pin;
  save(); closeM('m-edit-teacher'); renderAccounts(); toast('✅ Teacher account updated');
}

// ── Assign Classes ──
function openAssignClasses(i) {
  const t = store.teachers[i];
  document.getElementById('ac-idx').value = i;
  document.getElementById('ac-teacher-name').textContent = t.name || t.username;
  const assigned = t.classes || [];
  const allCls = sortedClasses();
  const list = document.getElementById('ac-cls-list');
  if (allCls.length === 0) {
    list.innerHTML = '<p class="text-muted" style="padding:10px;">No classes created yet. Create classes first.</p>';
  } else {
    list.innerHTML = allCls.map(c => `
      <label style="display:flex;align-items:center;gap:12px;padding:10px 14px;border:1.5px solid var(--border);
        border-radius:9px;cursor:pointer;background:var(--white);transition:all .13s;"
        onmouseover="this.style.borderColor='var(--sky)'" onmouseout="this.style.borderColor='var(--border)'">
        <input type="checkbox" value="${c.id}" ${assigned.includes(c.id)?'checked':''}
          style="width:16px;height:16px;accent-color:var(--gold);cursor:pointer;"/>
        <div style="flex:1;">
          <div style="font-weight:700;color:var(--navy);font-size:13px;">${c.name}</div>
          <div style="font-size:11px;color:var(--muted);">${(c.students||[]).length} students · ${c.year||'—'} · ${c.dataReady?'✅ Ready':'⏳ Pending'}</div>
        </div>
      </label>`).join('');
  }
  openM('m-assign-classes');
}

function saveAssignClasses() {
  const i = parseInt(document.getElementById('ac-idx').value);
  const checked = [...document.querySelectorAll('#ac-cls-list input[type=checkbox]:checked')].map(cb => cb.value);
  store.teachers[i].classes = checked;
  save(); closeM('m-assign-classes'); renderAccounts();
  toast(`✅ ${checked.length} class(es) assigned to ${store.teachers[i].name}`);
}

// ── Marks View ──
function renderMarksView() {
  const cls = sortedClasses();
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr"><div><div class="pg-title">View All Marks</div></div></div>
    <div class="card">
      <div class="frow mb">
        <div class="fg"><label>Class</label>
          <select id="mv-cls" onchange="loadMarksView()">
            <option value="">Select class…</option>
            ${cls.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}
          </select></div>
        <div class="fg"><label>Term</label>
          <select id="mv-term" onchange="mvTermChange()">
            <option value="">Select…</option>
            <option>Term 1</option><option>Term 2</option><option>Term 3</option>
          </select></div>
        <div class="fg"><label>Sequence</label>
          <select id="mv-seq" onchange="loadMarksView()"><option value="">Select…</option></select></div>
      </div>
      <div id="mv-content" class="text-muted center" style="padding:30px;">Select class, term and sequence.</div>
    </div>`;
  document.getElementById('mv-term').addEventListener('change', mvTermChange);
}

function mvTermChange() {
  const t=document.getElementById('mv-term').value;
  const sel=document.getElementById('mv-seq');
  sel.innerHTML='<option value="">Select…</option>';
  if(t&&TERM_SEQS[t]) TERM_SEQS[t].forEach(s=>sel.innerHTML+=`<option value="${s}">${s}</option>`);
  loadMarksView();
}

function loadMarksView() {
  const clsId=document.getElementById('mv-cls').value;
  const seq=document.getElementById('mv-seq').value;
  const el=document.getElementById('mv-content');
  if(!clsId||!seq){el.innerHTML='<p class="text-muted center" style="padding:30px;">Select class, term and sequence.</p>';return;}
  const cls=store.classes[clsId];
  const sd=(cls.marks&&cls.marks[seq])||{};
  // Collect all unique subjects across all students in class
  const allSubjNames = new Set();
  (cls.students||[]).forEach(st => getStudentSubjects(st).forEach(s => allSubjNames.add(s.name)));
  const allSubjs = getSubjects().filter(s => allSubjNames.has(s.name));
  let html=`<div class="tbl-wrap"><table><thead><tr><th>Student</th>
    ${allSubjs.map(s=>`<th title="${s.name}">${s.name.split(' ').map(w=>w[0]).join('')}<br><small>×${s.coeff}</small>`).join('')}
  </tr></thead><tbody>`;
  (cls.students||[]).forEach(st=>{
    const sm=sd[st.uid]||{};
    const stSubjNames = getStudentSubjects(st).map(s => s.name);
    html+=`<tr><td><strong>${st.name}</strong></td>`;
    allSubjs.forEach(subj=>{
      const k=subj.name.replace(/\s+/g,'_');
      const v=sm[k];
      if (!stSubjNames.includes(subj.name)) {
        html+=`<td style="text-align:center;background:#f5f5f5;color:#ccc;">—</td>`;
      } else {
        html+=`<td style="text-align:center;">${v!==undefined&&v!==''?`<strong>${v}</strong>`:'<span style="color:#ddd;">—</span>'}</td>`;
      }
    });
    html+='</tr>';
  });
  html+='</tbody></table></div>';
  el.innerHTML=html;
}

// ── Export ──


// ══════════════════════════════════════════════════════════════
// TEACHER SIDEBAR & PAGES
// ══════════════════════════════════════════════════════════════
function buildTeacherSidebar() {
  // Build class switcher buttons for all assigned classes
  const assignedIds = session.assignedClasses || [session.clsId];
  const clsButtons = assignedIds
    .map(cid => store.classes[cid])
    .filter(Boolean)
    .map(c => `
      <button class="sb-btn ${c.id===session.clsId?'on on-teacher':''}"
        id="tsb-cls-${c.id}"
        onclick="switchTeacherClass('${c.id}')"
        style="padding-left:22px;">
        <span class="si">🏫</span>${c.name}
      </button>`).join('');

  // Build subject switcher — only shown when teacher has multiple subjects
  const subjList = Array.isArray(session.allSubjects) ? session.allSubjects : (session.subj ? [session.subj] : []);
  const subjSection = subjList.length > 1 ? `
    <div class="sb-div"></div>
    <div class="sb-sec">My Subjects</div>
    ${subjList.map(s => `
      <button class="sb-btn ${s===session.subj?'on on-teacher':''}"
        onclick="switchTeacherSubject('${s}')"
        style="padding-left:22px;font-size:12px;">
        <span class="si">📚</span>${s}
      </button>`).join('')}` : `
    <div style="padding:6px 12px 0;">
      <div style="font-size:9px;letter-spacing:2px;text-transform:uppercase;color:rgba(255,255,255,.25);margin-bottom:3px;">Subject</div>
      <div style="font-size:12px;color:rgba(255,255,255,.7);font-weight:700;padding:4px 0;">${session.subj||'—'}</div>
    </div>`;

  document.getElementById('sidebar').innerHTML = `
    <div class="sb-sec">My Classes</div>
    ${clsButtons || '<div style="font-size:11px;color:rgba(255,255,255,.35);padding:6px 12px;">No classes assigned</div>'}
    ${subjSection}
    <div class="sb-div"></div>
    <div class="sb-sec">Actions</div>
    <button class="sb-btn" onclick="showTeacherPage('fill')" id="tsb-fill"><span class="si">✏️</span>Fill Marks</button>
    <button class="sb-btn" onclick="showTeacherPage('progress')" id="tsb-progress"><span class="si">📊</span>My Progress</button>
    <div class="sb-div"></div>
    <div class="sb-sec">Settings</div>
    <button class="sb-btn" onclick="showTeacherPage('account')" id="tsb-account"><span class="si">🔑</span>My Account</button>`;
}

function switchTeacherClass(clsId) {
  session.clsId   = clsId;
  session.clsName = store.classes[clsId]?.name || clsId;
  document.getElementById('hdr-role').textContent = `${session.subj} · ${session.clsName}`;
  buildTeacherSidebar();
  showTeacherPage('fill');
}

function switchTeacherSubject(subj) {
  session.subj = subj;
  document.getElementById('hdr-role').textContent = `${session.subj} · ${session.clsName}`;
  buildTeacherSidebar();
  showTeacherPage('fill');
}

const TEACHER_PAGES = ['fill','progress','account'];
function showTeacherPage(p) {
  _currentTeacherPage = p;
  TEACHER_PAGES.forEach(x => document.getElementById(`tsb-${x}`)?.classList.remove('on','on-teacher'));
  const btn = document.getElementById(`tsb-${p}`);
  if(btn) { btn.classList.add('on','on-teacher'); }
  const mc = document.getElementById('main-content');
  mc.innerHTML = '';
  if(p==='fill')     renderTeacherFill();
  if(p==='progress') renderTeacherProgress();
  if(p==='account')  renderTeacherAccount();
}

function renderTeacherFill() {
  const cls = store.classes[session.clsId];
  const curTerm = getCurrentTerm();
  const seqs = TERM_SEQS[curTerm]; // ['Sequence X', 'Sequence Y'] for current term
  const mc = document.getElementById('main-content');
  const key = session.subj.replace(/\s+/g,'_');
  const coeff = getSubjects().find(s=>s.name===session.subj)?.coeff||1;

  if (!cls || !cls.dataReady) {
    mc.innerHTML = `
      <div class="pg-hdr"><div class="pg-title">Fill Marks</div></div>
      <div class="notice notice-err">
        ⚠️ <strong>Class information not yet submitted by admin.</strong>
        The admin has not yet finalized the student list for <strong>${session.clsName}</strong>.
        Please contact your administrator to complete the class setup.
      </div>`;
    return;
  }

  const students = cls.students||[];

  // Portal open/locked state per sequence
  const portal0 = !!(store.portals && store.portals[seqs[0]]);
  const portal1 = !!(store.portals && store.portals[seqs[1]]);

  // Count fill progress (only students who take this subject)
  let filled0=0, filled1=0, subjTotal=0;
  students.forEach(st => {
    if (!getStudentSubjects(st).map(s=>s.name).includes(session.subj)) return;
    subjTotal++;
    const v0 = cls.marks&&cls.marks[seqs[0]]&&cls.marks[seqs[0]][st.uid]&&cls.marks[seqs[0]][st.uid][key];
    const v1 = cls.marks&&cls.marks[seqs[1]]&&cls.marks[seqs[1]][st.uid]&&cls.marks[seqs[1]][st.uid][key];
    if (v0!==undefined&&v0!=='') filled0++;
    if (v1!==undefined&&v1!=='') filled1++;
  });

  // ── Build one row per student ─────────────────────────────────
  // ALL students in the class are shown. Students who don't take this
  // subject appear greyed-out with a note; their inputs are disabled.
  let tableRows = '';
  students.forEach((st, idx) => {
    const takesSubj = getStudentSubjects(st).map(s=>s.name).includes(session.subj);
    const v0 = (cls.marks&&cls.marks[seqs[0]]&&cls.marks[seqs[0]][st.uid]&&cls.marks[seqs[0]][st.uid][key]) ?? '';
    const v1 = (cls.marks&&cls.marks[seqs[1]]&&cls.marks[seqs[1]][st.uid]&&cls.marks[seqs[1]][st.uid][key]) ?? '';

    // Live term average (always divide by 2, the number of sequences)
    const n0 = (v0!==''&&!isNaN(parseFloat(v0))) ? parseFloat(v0) : null;
    const n1 = (v1!==''&&!isNaN(parseFloat(v1))) ? parseFloat(v1) : null;
    let avgDisplay = '—';
    let avgColor = 'var(--muted)';
    if (n0!==null || n1!==null) {
      const avg = ((n0||0)+(n1||0)) / seqs.length; // always /2
      avgDisplay = avg.toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');
      avgColor = avg < 10 ? 'var(--red)' : 'var(--green)';
    }

    if (!takesSubj) {
      // Student not enrolled in this subject — show greyed row, no input
      tableRows += `<tr style="opacity:0.38;background:#f9fafb;">
        <td style="text-align:center;color:var(--muted);">${idx+1}</td>
        <td><strong>${st.name}</strong></td>
        <td style="text-align:center;"><span class="tag ${st.sex==='M'?'t-blue':'t-purple'}">${st.sex||'—'}</span></td>
        <td colspan="3" style="text-align:center;font-size:11px;color:var(--muted);font-style:italic;">
          Not enrolled in ${session.subj}
        </td>
      </tr>`;
      return;
    }

    // Seq input or lock notice per portal
    const inp0 = portal0
      ? `<input class="mark-inp" type="number" min="0" max="20" value="${v0}" placeholder="—"
           data-uid="${st.uid}" data-key="${key}" data-seq="${seqs[0]}"
           oninput="cacheTeacherMark(this)" onkeydown="markKeyNav(event,this)"
           style="width:66px;"/>`
      : `<span style="font-size:11px;color:var(--orange);font-weight:700;">🔒</span>`;
    const inp1 = portal1
      ? `<input class="mark-inp" type="number" min="0" max="20" value="${v1}" placeholder="—"
           data-uid="${st.uid}" data-key="${key}" data-seq="${seqs[1]}"
           oninput="cacheTeacherMark(this)" onkeydown="markKeyNav(event,this)"
           style="width:66px;"/>`
      : `<span style="font-size:11px;color:var(--orange);font-weight:700;">🔒</span>`;

    tableRows += `<tr id="st-row-${st.uid}">
      <td style="text-align:center;color:var(--muted);font-size:12px;">${idx+1}</td>
      <td><strong style="color:var(--navy);">${st.name}</strong></td>
      <td style="text-align:center;"><span class="tag ${st.sex==='M'?'t-blue':'t-purple'}">${st.sex||'—'}</span></td>
      <td style="text-align:center;">${inp0}</td>
      <td style="text-align:center;">${inp1}</td>
      <td style="text-align:center;font-weight:800;font-size:13px;color:${avgColor};"
          id="avg-${st.uid}">${avgDisplay}</td>
    </tr>`;
  });

  // ── Build fill-progress badges ─────────────────────────────────
  const pct0 = subjTotal>0?Math.round((filled0/subjTotal)*100):0;
  const pct1 = subjTotal>0?Math.round((filled1/subjTotal)*100):0;
  const lockNotice = (!portal0&&!portal1)
    ? `<div class="notice notice-warn" style="margin-bottom:12px;">
        🔒 Both portals for ${curTerm} are locked by the admin. Contact admin to open them.
       </div>` : '';

  // ── Previous terms (read-only summary) ─────────────────────────
  let prevTerms = '';
  Object.entries(TERM_SEQS).forEach(([term, tSeqs]) => {
    if (term === curTerm) return;
    const prevSeq0 = tSeqs[0], prevSeq1 = tSeqs[1];
    let prevRows = '';
    students.forEach((st, idx) => {
      if (!getStudentSubjects(st).map(s=>s.name).includes(session.subj)) return;
      const pv0 = getMk(cls, prevSeq0, st.uid, key);
      const pv1 = getMk(cls, prevSeq1, st.uid, key);
      const pAvg = (pv0!==null||pv1!==null)
        ? (((pv0||0)+(pv1||0))/tSeqs.length).toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1')
        : '—';
      prevRows += `<tr>
        <td style="text-align:center;color:var(--muted);font-size:12px;">${idx+1}</td>
        <td><strong>${st.name}</strong></td>
        <td style="text-align:center;">${pv0!==null?pv0:'—'}</td>
        <td style="text-align:center;">${pv1!==null?pv1:'—'}</td>
        <td style="text-align:center;font-weight:700;">${pAvg}</td>
      </tr>`;
    });
    if (prevRows) {
      prevTerms += `
        <details style="margin-top:14px;">
          <summary style="cursor:pointer;font-weight:700;color:var(--navy);font-size:13px;padding:8px 0;">
            📋 ${term} — View filled marks (read-only)
          </summary>
          <div class="tbl-wrap" style="margin-top:8px;">
            <table>
              <thead><tr>
                <th style="width:36px;">#</th><th>Student</th>
                <th style="text-align:center;">${prevSeq0}</th>
                <th style="text-align:center;">${prevSeq1}</th>
                <th style="text-align:center;">Term Avg</th>
              </tr></thead>
              <tbody>${prevRows}</tbody>
            </table>
          </div>
        </details>`;
    }
  });

  mc.innerHTML = `
    <div class="pg-hdr">
      <div>
        <div class="pg-title">Fill Marks</div>
        <div class="pg-sub">${session.subj} · Coeff ×${coeff} — ${cls.name}</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;">
        <span id="autosave-indicator" style="font-size:11px;color:var(--muted);"></span>
        <button class="btn btn-green" onclick="saveTeacherMarks()">💾 Save All Marks</button>
      </div>
    </div>

    <div class="card">
      <!-- Term header with progress -->
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
        <div>
          <div style="font-weight:800;font-size:14px;color:var(--navy);">📅 ${curTerm} — Mark Entry</div>
          <div style="font-size:12px;color:var(--muted);margin-top:3px;">
            <span class="${pct0===100?'tag t-green':'tag t-orange'}" style="margin-right:6px;">${seqs[0]}: ${filled0}/${subjTotal} (${pct0}%)</span>
            <span class="${pct1===100?'tag t-green':'tag t-orange'}">${seqs[1]}: ${filled1}/${subjTotal} (${pct1}%)</span>
          </div>
        </div>
        <span class="tag t-gold" style="font-size:13px;padding:5px 12px;">${session.subj}</span>
      </div>

      ${lockNotice}

      <!-- ── Main marks table: one row per student, both seqs side by side ── -->
      <div class="tbl-wrap">
        <table>
          <thead>
            <tr>
              <th style="width:36px;">#</th>
              <th>Student Name</th>
              <th style="text-align:center;width:44px;">Sex</th>
              <th style="text-align:center;">
                ${seqs[0]}
                ${!portal0?'🔒':''}
                <br><span style="font-weight:400;font-size:9px;opacity:.8;">/20</span>
              </th>
              <th style="text-align:center;">
                ${seqs[1]}
                ${!portal1?'🔒':''}
                <br><span style="font-weight:400;font-size:9px;opacity:.8;">/20</span>
              </th>
              <th style="text-align:center;">
                Term Avg
                <br><span style="font-weight:400;font-size:9px;opacity:.8;">/20</span>
              </th>
            </tr>
          </thead>
          <tbody>
            ${tableRows||'<tr><td colspan="6" class="center text-muted" style="padding:20px;">No students in this class.</td></tr>'}
          </tbody>
        </table>
      </div>

      ${prevTerms}
    </div>`;
}

let _autoSaveTimer = null;

function cacheTeacherMark(inp) {
  const raw = inp.value.trim();
  // Validate: must be a number in 0–20
  const parsed = parseFloat(raw);
  if (raw !== '' && (isNaN(parsed) || parsed < 0 || parsed > 20)) {
    inp.style.borderColor = 'var(--red)';
    inp.title = 'Mark must be between 0 and 20';
    toast('⚠️ Invalid mark — must be a number between 0 and 20');
    return;
  }
  // Clamp and round to 2 decimal places if valid
  inp.style.borderColor = '';
  inp.title = '';
  const clamped = raw === '' ? '' : String(Math.round(Math.min(20, Math.max(0, parsed)) * 100) / 100);
  if (clamped !== raw) inp.value = clamped;

  const {uid, key, seq} = inp.dataset;
  const cls = store.classes[session.clsId];
  if (!cls.marks) cls.marks = {};
  if (!cls.marks[seq]) cls.marks[seq] = {};
  if (!cls.marks[seq][uid]) cls.marks[seq][uid] = {};
  cls.marks[seq][uid][key] = clamped;
  if (clamped !== '') {
    cls.marks[seq][uid][key+'_teacher'] = session.name;
  } else {
    delete cls.marks[seq][uid][key+'_teacher'];
  }

  // ── Update the live term-avg cell for this student row ──
  // Always divide by the total number of sequences in the term (2)
  const curTerm = getCurrentTerm();
  const seqs = TERM_SEQS[curTerm];
  const n0 = getMk(cls, seqs[0], uid, key);
  const n1 = getMk(cls, seqs[1], uid, key);
  const avgCell = document.getElementById(`avg-${uid}`);
  if (avgCell) {
    if (n0 === null && n1 === null) {
      avgCell.textContent = '—';
      avgCell.style.color = 'var(--muted)';
    } else {
      const avg = ((n0||0) + (n1||0)) / seqs.length; // always /2
      const display = avg.toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');
      avgCell.textContent = display;
      avgCell.style.color = avg < 10 ? 'var(--red)' : 'var(--green)';
    }
  }

  // Debounced auto-save: saves 2 seconds after the last keystroke
  clearTimeout(_autoSaveTimer);
  const indicator = document.getElementById('autosave-indicator');
  if (indicator) { indicator.textContent = '⏳ Unsaved…'; indicator.style.color = 'var(--muted)'; }
  _autoSaveTimer = setTimeout(() => {
    save();
    if (indicator) { indicator.textContent = '✅ Saved'; indicator.style.color = '#16a34a';
      setTimeout(() => { if(indicator) indicator.textContent = ''; }, 2000); }
  }, 2000);
}

function saveTeacherMarks() {
  clearTimeout(_autoSaveTimer);
  save();
  const indicator = document.getElementById('autosave-indicator');
  if (indicator) { indicator.textContent = '✅ Saved'; indicator.style.color = '#86efac';
    setTimeout(() => { if(indicator) indicator.textContent = ''; }, 2000); }
  toast('✅ Marks saved!');
}

function markKeyNav(e, inp) {
  if (e.key !== 'Enter' && e.key !== 'Tab') return;
  e.preventDefault();
  // Find all mark inputs in the panel, jump to the next one
  const all = [...document.querySelectorAll('.mark-inp')];
  const idx = all.indexOf(inp);
  if (idx >= 0 && idx < all.length - 1) {
    all[idx + 1].focus();
    all[idx + 1].select();
  }
}

function renderTeacherAccount() {
  const t = store.teachers.find(t => t.username === session.username);
  if (!t) {
    document.getElementById('main-content').innerHTML =
      `<div class="pg-hdr"><div class="pg-title">My Account</div></div>
       <div class="notice notice-err">⚠️ Account not found. Please log out and log in again.</div>`;
    return;
  }
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">My Account</div>
        <div class="pg-sub">Manage your username and PIN</div></div>
    </div>
    <div class="card" style="max-width:480px;">
      <div class="card-title">👤 Account Info</div>
      <div class="notice notice-info" style="margin-bottom:18px;">
        ℹ️ You are logged in as <strong>${t.name}</strong> · Subject(s): <strong>${(Array.isArray(t.subj)?t.subj:(t.subj?[t.subj]:[])).join(', ')||'—'}</strong>
      </div>
      <div style="margin-bottom:16px;">
        <div style="font-size:10px;font-weight:800;color:var(--navy);letter-spacing:.7px;text-transform:uppercase;margin-bottom:6px;">Assigned Classes</div>
        ${(()=>{
          const ids = t.classes||[];
          if(!ids.length) return '<span class="tag t-orange">No classes assigned yet — contact your admin</span>';
          return ids.map(cid=>store.classes[cid]).filter(Boolean)
            .map(c=>`<span class="tag t-green" style="margin:2px;">${c.name}</span>`).join(' ');
        })()}
      </div>
      <hr/>
      <div class="fg mb"><label>Display Name</label>
        <input id="ta-name" value="${t.name}" placeholder="Your full name"/></div>
      <hr/>
      <div class="card-title" style="font-size:15px;margin-top:10px;">🔒 Change Credentials</div>
      <div class="fg mb"><label>New Username</label>
        <input id="ta-user" value="${t.username}" placeholder="New username"/></div>
      <div class="fg mb"><label>New PIN</label>
        <input id="ta-pin" type="password" placeholder="Leave blank to keep current PIN"/></div>
      <div class="fg mb"><label>Current PIN (required to save)</label>
        <input id="ta-cur-pin" type="password" placeholder="Enter your current PIN to confirm"/></div>
      <div style="display:flex;gap:10px;margin-top:6px;">
        <button class="btn btn-gold" onclick="saveTeacherAccount()">💾 Save Changes</button>
      </div>
    </div>`;
}

function saveTeacherAccount() {
  const idx = store.teachers.findIndex(t => t.username === session.username);
  if (idx < 0) { toast('⚠️ Account not found'); return; }
  const t = store.teachers[idx];

  const newName  = document.getElementById('ta-name').value.trim();
  const newUser  = document.getElementById('ta-user').value.trim();
  const newPin   = document.getElementById('ta-pin').value.trim();
  const curPin   = document.getElementById('ta-cur-pin').value.trim();

  if (!curPin) { toast('⚠️ Enter your current PIN to save changes'); return; }
  if (curPin !== t.pin) { toast('⚠️ Current PIN is incorrect'); return; }
  if (!newName) { toast('⚠️ Display name cannot be empty'); return; }
  if (!newUser) { toast('⚠️ Username cannot be empty'); return; }

  // Check username uniqueness (allow keeping same username)
  if (newUser !== t.username && store.teachers.find(x => x.username === newUser)) {
    toast('⚠️ That username is already taken'); return;
  }

  store.teachers[idx].name     = newName;
  store.teachers[idx].username = newUser;
  if (newPin) store.teachers[idx].pin = newPin;

  // Update live session
  session.name     = newName;
  session.username = newUser;
  document.getElementById('hdr-user').innerHTML = `<strong>${newName}</strong>`;

  save();
  toast('✅ Account updated successfully');
  document.getElementById('ta-cur-pin').value = '';
  document.getElementById('ta-pin').value     = '';
}

function renderTeacherProgress() {
  const cls = store.classes[session.clsId];
  if (!cls || !cls.dataReady) {
    document.getElementById('main-content').innerHTML = `
      <div class="pg-hdr"><div class="pg-title">My Progress</div></div>
      <div class="notice notice-err">⚠️ Class data not submitted by admin yet.</div>`;
    return;
  }
  const key = session.subj.replace(/\s+/g,'_');
  const subjectStudents = (cls.students||[]).filter(st => getStudentSubjects(st).map(s=>s.name).includes(session.subj));
  const total = subjectStudents.length;
  let html = `<div class="pg-hdr"><div><div class="pg-title">My Progress</div>
    <div class="pg-sub">${session.subj} — ${cls.name}</div></div></div>`;
  html += `<div class="stats-grid">`;
  Object.entries(TERM_SEQS).forEach(([term, seqs]) => {
    seqs.forEach(seq => {
      const sd = (cls.marks&&cls.marks[seq])||{};
      const filled = subjectStudents.filter(st=>sd[st.uid]&&sd[st.uid][key]!==undefined&&sd[st.uid][key]!=='').length;
      const pct = total>0?Math.round((filled/total)*100):0;
      html += `<div class="stat-box">
        <div class="stat-n" style="font-size:24px;">${pct}%</div>
        <div class="stat-l">${seq}</div>
        <div class="prog" style="margin-top:8px;"><div class="prog-fill" style="width:${pct}%"></div></div>
        <div style="font-size:11px;color:var(--muted);margin-top:4px;">${filled}/${total} done</div>
      </div>`;
    });
  });
  html += '</div>';
  document.getElementById('main-content').innerHTML = html;
}

// ══════════════════════════════════════════════════════════════
// ADMIN ACTIONS
// ══════════════════════════════════════════════════════════════

// Class CRUD
function sortedClasses() {
  return Object.values(store.classes).sort((a,b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));
}

function createClass() {
  const name  = document.getElementById('nc-name').value.trim();
  const year  = document.getElementById('nc-year').value.trim();
  const count = parseInt(document.getElementById('nc-count').value) || 0;
  if (!name)  { toast('⚠️ Enter class name'); return; }
  if (count < 1) { toast('⚠️ Enter student count'); return; }
  if (year && !/^\d{4}[\/\-]\d{4}$/.test(year)) {
    toast('⚠️ Academic year must be in format 2025/2026 or 2025-2026');
    return;
  }
  const id = 'cls_'+Date.now();
  store.classes[id] = {id, name, year, students:[], marks:{}, dataReady:false};
  save(); closeM('m-cls');
  toast(`Class "${name}" created`);
  // Auto-start student entry
  startAddStudents(id, count);
}

function startAddStudents(clsId, preCount) {
  const cls = store.classes[clsId];
  addForCls = clsId;
  addTotal  = preCount || (cls.students.length > 0 ? cls.students.length + 10 : 30);
  addDone   = cls.students.length;
  document.getElementById('mas-cls-name').textContent = cls.name;
  // Populate subject selector
  const subjSel = document.getElementById('as-subj');
  subjSel.innerHTML = '';
  getSubjects().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.name; opt.textContent = `${s.name} (×${s.coeff})`;
    subjSel.appendChild(opt);
  });
  // Select all by default for new class, none for existing
  [...subjSel.options].forEach(o => o.selected = true); // always pre-select all; admin deselects exceptions
  updateAddProg();
  refreshAddedList();
  openM('m-addst');
}

function refreshAddedList() {
  const cls = store.classes[addForCls];
  const lst = document.getElementById('as-added-list');
  if (!cls.students.length) {
    lst.innerHTML = '<div style="padding:12px 14px;font-size:12px;color:var(--muted);">No students added yet.</div>';
    return;
  }
  lst.innerHTML = cls.students.map((s, i) => `
    <div style="display:flex;align-items:center;gap:8px;padding:7px 12px;
      border-bottom:1px solid var(--border);font-size:12px;background:${i%2===0?'#fff':'#f9fafb'};">
      <span style="color:var(--muted);min-width:22px;font-weight:700;">${i+1}.</span>
      <span style="flex:1;font-weight:700;color:var(--navy);">${s.name}</span>
      <span style="color:var(--muted);font-size:11px;min-width:80px;">${s.subjects ? s.subjects.length + ' subject(s)' : 'all'}</span>
      <span style="color:var(--muted);min-width:100px;">${s.dob||'—'}</span>
      <span class="tag ${s.sex==='M'?'t-blue':'t-purple'}" style="min-width:48px;text-align:center;">${s.sex==='M'?'M':'F'}</span>
      <button class="btn btn-blue btn-xs" onclick="openEditStudentInModal('${s.uid}')">✏️</button>
      <button class="btn btn-red btn-xs" onclick="removeStudentInModal('${s.uid}')">🗑</button>
    </div>`).join('');
}

function updateAddProg() {
  const pct = addTotal>0?Math.round((addDone/addTotal)*100):0;
  document.getElementById('mas-prog-txt').textContent = `${addDone} of ${addTotal} students added`;
  document.getElementById('mas-bar').style.width = pct+'%';
  document.getElementById('btn-addst').textContent =
    addDone >= addTotal ? 'All Added ✓' : `Add Student (${addDone+1}/${addTotal}) →`;
}

function addStudentEntry() {
  const name = document.getElementById('as-name').value.trim();
  const dob  = document.getElementById('as-dob').value.trim();
  const sex  = document.getElementById('as-sex').value;
  const subjs = [...document.getElementById('as-subj').selectedOptions].map(o => o.value);
  if (!name) { toast('⚠️ Enter student name'); return; }
  if (!subjs.length) { toast('⚠️ Select at least one subject for this student'); return; }
  const cls  = store.classes[addForCls];
  // Non-blocking duplicate name warning
  if (cls.students.some(s => s.name.trim().toLowerCase() === name.toLowerCase())) {
    toast(`⚠️ "${name}" already exists in this class — check for a duplicate`);
    // Does not block — allows same name (different person) intentionally
  }
  const uid  = 'ST' + String(Date.now() + cls.students.length).slice(-9);
  cls.students.push({name, dob, sex, uid, subjects: subjs});
  save(); addDone++;

  document.getElementById('as-name').value = '';
  document.getElementById('as-dob').value  = '';
  document.getElementById('as-sex').value  = '';
  // Reset subject selection — select all again
  const subjSel = document.getElementById('as-subj');
  [...subjSel.options].forEach(o => o.selected = true);
  document.getElementById('as-name').focus();
  updateAddProg();
  refreshAddedList();
  const lst = document.getElementById('as-added-list');
  lst.scrollTop = lst.scrollHeight;
  if (addDone >= addTotal) toast(`✅ ${addTotal} students added!`);
}

// Edit a student while still in the add-students modal
function openEditStudentInModal(uid) {
  const cls = store.classes[addForCls];
  const st  = cls.students.find(s => s.uid === uid);
  if (!st) return;
  document.getElementById('es-cls-id').value = addForCls;
  document.getElementById('es-uid').value    = uid;
  document.getElementById('es-name').value   = st.name;
  document.getElementById('es-dob').value    = st.dob || '';
  document.getElementById('es-sex').value    = st.sex || '';
  // Populate subjects
  const sel = document.getElementById('es-subj');
  sel.innerHTML = '';
  const current = st.subjects || getSubjects().map(s => s.name);
  getSubjects().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.name; opt.textContent = `${s.name} (×${s.coeff})`;
    opt.selected = current.includes(s.name);
    sel.appendChild(opt);
  });
  openM('m-edit-student');
}

// Remove a student while still in the add-students modal
function removeStudentInModal(uid) {
  const cls = store.classes[addForCls];
  const st  = cls.students.find(s => s.uid === uid);
  if (!st) { toast('⚠️ Student not found'); return; }
  if (!confirm(`Remove "${st.name}" from the list?`)) return;
  cls.students = cls.students.filter(s => s.uid !== uid);
  addDone = cls.students.length;
  save();
  updateAddProg();
  refreshAddedList();
  toast(`🗑 "${st.name}" removed`);
}

function finishAddStudents() {
  const cls = store.classes[addForCls];
  if (cls.students.length === 0) { toast('⚠️ Add at least one student'); return; }
  // Sort alphabetically A-Z by name
  cls.students.sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));
  cls.dataReady = true;
  save(); closeM('m-addst');
  toast(`✅ Class "${cls.name}" sorted A–Z and ready for mark entry`);
  showAdminPage('classes');
}

document.getElementById('as-dob').addEventListener('keydown', e => { if(e.key==='Enter') addStudentEntry(); });

function saveEditStudent() {
  const clsId = document.getElementById('es-cls-id').value;
  const uid   = document.getElementById('es-uid').value;
  const name  = document.getElementById('es-name').value.trim();
  const dob   = document.getElementById('es-dob').value.trim();
  const sex   = document.getElementById('es-sex').value;
  const subjs = [...document.getElementById('es-subj').selectedOptions].map(o => o.value);
  if (!name) { toast('⚠️ Name cannot be empty'); return; }
  if (!subjs.length) { toast('⚠️ Select at least one subject'); return; }
  const cls = store.classes[clsId];
  const st  = cls.students.find(s => s.uid === uid);
  if (!st) { toast('⚠️ Student not found'); return; }
  st.name = name;
  st.dob  = dob;
  st.sex  = sex;
  st.subjects = subjs;
  save();
  closeM('m-edit-student');
  if (clsId === addForCls && document.getElementById('m-addst') &&
      !document.getElementById('m-addst').classList.contains('hidden')) {
    refreshAddedList();
  }
  const mc = document.getElementById('main-content');
  if (mc && mc.querySelector('.pg-title') &&
      mc.querySelector('.pg-title').textContent.includes('Students')) {
    showAdminPage('students');
  }
  toast(`✅ "${name}" updated`);
}

function deleteCls(id) {
  if (!confirm(`Delete class "${store.classes[id].name}" and all data?`)) return;
  delete store.classes[id];
  // Remove stale ID from classOrder so promotion list stays clean
  if (store.classOrder) store.classOrder = store.classOrder.filter(x => x !== id);
  save(); showAdminPage('classes'); toast('Class deleted');
}

function openEditClass(id) {
  const cls = store.classes[id];
  if (!cls) return;
  document.getElementById('ec-id').value   = id;
  document.getElementById('ec-name').value = cls.name;
  document.getElementById('ec-year').value = cls.year || '';
  openM('m-edit-class');
}

function saveEditClass() {
  const id   = document.getElementById('ec-id').value;
  const name = document.getElementById('ec-name').value.trim();
  const year = document.getElementById('ec-year').value.trim();
  if (!name) { toast('⚠️ Class name required'); return; }
  store.classes[id].name = name;
  store.classes[id].year = year;
  save(); closeM('m-edit-class'); showAdminPage('classes');
  toast(`✅ Class "${name}" updated`);
}

function openEditStudentPage(clsId, uid) {
  const cls = store.classes[clsId];
  const st  = cls.students.find(s => s.uid === uid);
  if (!st) return;
  document.getElementById('es-cls-id').value = clsId;
  document.getElementById('es-uid').value    = uid;
  document.getElementById('es-name').value   = st.name;
  document.getElementById('es-dob').value    = st.dob || '';
  document.getElementById('es-sex').value    = st.sex || '';
  // Populate subjects
  const sel = document.getElementById('es-subj');
  sel.innerHTML = '';
  const current = st.subjects || getSubjects().map(s => s.name);
  getSubjects().forEach(s => {
    const opt = document.createElement('option');
    opt.value = s.name; opt.textContent = `${s.name} (×${s.coeff})`;
    opt.selected = current.includes(s.name);
    sel.appendChild(opt);
  });
  openM('m-edit-student');
}

function delStudent(clsId, uid) {
  const cls = store.classes[clsId];
  const st  = cls.students.find(s=>s.uid===uid);
  if (!st) { toast('⚠️ Student not found'); return; }
  if (!confirm(`Remove "${st.name}"?`)) return;
  cls.students = cls.students.filter(s=>s.uid!==uid);
  save(); showAdminPage('students'); toast('Student removed');
}

// ── View Class List ──
function viewClassList(clsId) {
  const cls = store.classes[clsId];
  const rows = (cls.students||[]).map((st,i)=>`<tr>
    <td>${i+1}</td><td><strong>${st.name}</strong></td><td>${st.dob||'—'}</td>
    <td><span class="tag ${st.sex==='M'?'t-blue':'t-purple'}">${st.sex==='M'?'Male':'Female'}</span></td>
    <td><span style="font-family:'JetBrains Mono',monospace;font-size:11px;">${st.uid}</span></td>
    <td><button class="btn btn-blue btn-xs" onclick="openEditStudentPage('${clsId}','${st.uid}')">✏️ Edit</button></td>
  </tr>`).join('');
  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">${cls.name} — Class List</div>
        <div class="pg-sub">${(cls.students||[]).length} students · ${cls.year||''}</div></div>
      <div class="flex gap">
        <button class="btn btn-navy" onclick="startAddStudents('${clsId}')">👥 Add More</button>
        <button class="btn btn-gold" onclick="exportClassList('${clsId}')">🖨 Print Class List</button>
        <button class="btn btn-ghost btn-sm" onclick="showAdminPage('classes')">← Back</button>
      </div>
    </div>
    <div class="card">
      <div class="tbl-wrap"><table>
        <thead><tr><th>#</th><th>Name</th><th>Date/Place of Birth</th><th>Sex</th><th>UID</th><th>Edit</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </div>`;
}

// ── Print Class List (bulletin-style header, fully inlined styles) ──
function exportClassList(clsId) {
  const cls      = store.classes[clsId];
  const students = cls.students || [];

  const rows = students.map((st, i) => `
    <tr>
      <td style="text-align:center;border:1px solid #000;padding:3px 5px;">${i + 1}</td>
      <td style="border:1px solid #000;padding:3px 6px;font-weight:600;">${st.name}</td>
      <td style="border:1px solid #000;padding:3px 6px;">${st.dob || '—'}</td>
      <td style="text-align:center;border:1px solid #000;padding:3px 5px;">${st.sex === 'M' ? 'Male' : st.sex === 'F' ? 'Female' : '—'}</td>
      <td style="text-align:center;border:1px solid #000;padding:3px 6px;font-family:monospace;font-size:8pt;">${st.uid}</td>
    </tr>`).join('');

  const html = `<!DOCTYPE html>
<html><head>
<meta charset="UTF-8"/>
<title>Class List — ${cls.name}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;}
  body{background:#fff;font-family:'Times New Roman',Times,serif;font-size:10pt;color:#000;}
  .page{width:210mm;min-height:297mm;padding:10mm 12mm;margin:0 auto;}

  /* ── School header table ── */
  .hdr-tbl{width:100%;border-collapse:collapse;border:1.5px solid #000;margin-bottom:5mm;}
  .hdr-tbl td{vertical-align:top;padding:3px 6px;font-size:8pt;line-height:1.5;}
  .hdr-fr{width:36%;border-right:1px solid #000;}
  .hdr-logo{width:28%;text-align:center;border-right:1px solid #000;vertical-align:middle;padding:4px;}
  .hdr-en{width:36%;}
  .bold{font-weight:700;}

   /* ── Title ── */
  .main-title{text-align:center;font-weight:700;font-size:14pt;text-transform:uppercase;
    letter-spacing:.5px;margin:4mm 0 2mm;line-height:1.3;}
  .sub-title{text-align:center;font-size:11pt;margin-bottom:5mm;}

  /* ── Student table ── */
  .st-tbl{width:100%;border-collapse:collapse;border:1.5px solid #000;font-size:9.5pt;}
  .st-tbl th{background:#d0d0d0;border:1px solid #000;padding:4px 6px;
    text-align:center;font-weight:700;font-size:9pt;}
  .st-tbl th.left{text-align:left;}
  .st-tbl td{border:1px solid #000;padding:3px 6px;font-size:9pt;}
  .st-tbl tr:nth-child(even) td{background:#f7f7f7;}

  
  @media print{
    body{margin:0;}
    .page{margin:0;padding:8mm 10mm;width:100%;}
  }
</style>
</head>
<body>
<div class="page">

  <!-- ═══ SCHOOL HEADER ═══ -->
  <table class="hdr-tbl"><tr>
    <td class="hdr-fr">
      <div class="bold">REPUBLIQUE DU CAMEROUN</div>
      <div>Paix-Travail-Patrie</div>
      <div>MINISTERE DES ENSEIGNEMENTS SECONDAIRES</div>
      <div>DELEGATION REGIONALE DU SUD OUEST</div>
      <div>DELEGATION DEPARTEMENTALE DU FAKO</div>
      <div class="bold">LYCEE BILINGUE DE NOTRE MERE MUTENGENE</div>
      <div>Tel: (+237) 676 214 599</div>
    </td>
    <td class="hdr-logo">
      <div style="font-size:30pt;line-height:1.1;">🏫</div>
      <div style="font-size:7pt;font-weight:700;margin-top:2mm;">OUR MOTHER<br>BILINGUAL H.S.</div>
    </td>
    <td class="hdr-en">
      <div class="bold">REPUBLIC OF CAMEROON</div>
      <div>Peace-Work-Fatherland</div>
      <div>MINISTRY OF SECONDARY EDUCATION</div>
      <div>REGIONAL DELEGATION FOR THE SOUTH WEST</div>
      <div>DIVISIONAL DELEGATION FOR FAKO</div>
      <div class="bold">OUR MOTHER BILINGUAL HIGH SCHOOL MUTENGENE</div>
      <div>Email:</div>
    </td>
  </tr></table>

  <!-- ═══ TITLE ═══ -->
  <div class="main-title">CLASS LIST FOR ${cls.name}</div>
  <div class="sub-title">
    ACADEMIC YEAR / ANNEE SCOLAIRE: ${cls.year || '——'}
    &nbsp;&nbsp;·&nbsp;&nbsp;
    Total Students: ${students.length}
  </div>

  <!-- ═══ STUDENT TABLE ═══ -->
  <table class="st-tbl">
    <thead>
      <tr>
        <th style="width:5%;">#</th>
        <th class="left" style="width:32%;">Student Full Name</th>
        <th class="left" style="width:26%;">Date / Place of Birth</th>
        <th style="width:9%;">Sex</th>
        <th style="width:28%;">Unique ID</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

 
</div>
<script>window.onload = function(){ window.print(); };<\/script>

</body></html>`;

  const w = window.open('', '_blank', 'width=900,height=750');
  if (!w) { toast('⚠️ Popup blocked — please allow popups for this page and try again.'); return; }
  w.document.write(html);
  w.document.close();
}

// ── Accounts ──
function openAddAdmin() { document.getElementById('aa-user').value=''; document.getElementById('aa-pin').value=''; openM('m-add-admin'); }
function addAdmin() {
  const user = document.getElementById('aa-user').value.trim();
  const pin  = document.getElementById('aa-pin').value.trim();
  if (!user||!pin) { toast('⚠️ Fill all fields'); return; }
  if (store.admins.find(a=>a.username===user)) { toast('⚠️ Username taken'); return; }
  store.admins.push({username:user, pin, name:user});
  save(); closeM('m-add-admin'); renderAccounts(); toast('Admin added');
}
function delAdmin(i) { store.admins.splice(i,1); save(); renderAccounts(); toast('Admin removed'); }

function openAddTeacher() {
  document.getElementById('at-name').value='';
  document.getElementById('at-user').value='';
  document.getElementById('at-pin').value='';
  const sel=document.getElementById('at-subj');
  sel.innerHTML='';
  getSubjects().forEach(s=>sel.innerHTML+=`<option value="${s.name}">${s.name}</option>`);
  // Deselect all
  [...sel.options].forEach(o=>o.selected=false);
  openM('m-add-teacher');
}
function addTeacher() {
  const name=document.getElementById('at-name').value.trim();
  const user=document.getElementById('at-user').value.trim();
  const pin =document.getElementById('at-pin').value.trim();
  const subjs=[...document.getElementById('at-subj').selectedOptions].map(o=>o.value);
  if (!name||!user||!pin||!subjs.length) { toast('⚠️ Fill all fields and select at least one subject'); return; }
  if (store.teachers.find(t=>t.username===user)) { toast('⚠️ Username taken'); return; }
  store.teachers.push({name, username:user, pin, subj:subjs});
  save(); closeM('m-add-teacher'); renderAccounts(); toast('Teacher added');
}
function delTeacher(i) { store.teachers.splice(i,1); save(); renderAccounts(); toast('Teacher removed'); }

// ══════════════════════════════════════════════════════════════
// EXPORT REPORT CARDS
// ══════════════════════════════════════════════════════════════
function gr(v){return v>=18?'A':v>=15?'B':v>=12?'C':v>=10?'D':v>=5?'E':'F';}
function rm(v){return v>=18?'Excellent':v>=15?'Very Good':v>=12?'Good':v>=10?'Average':v>=5?'Below Average':'Fail';}



// ══════════════════════════════════════════════════════════════
// MODALS & UTILS
// ══════════════════════════════════════════════════════════════
function openM(id){document.getElementById(id).classList.remove('hidden');}
function closeM(id){document.getElementById(id).classList.add('hidden');}
document.querySelectorAll('.overlay').forEach(o=>o.addEventListener('click',e=>{if(e.target===o)o.classList.add('hidden');}));

function toast(msg){
  const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');
  setTimeout(()=>t.classList.remove('show'),2800);
}

// ══════════════════════════════════════════════════════════════
// ADMIN REPORT CARDS PAGE  (Bulletin de Notes)
// ══════════════════════════════════════════════════════════════

/* Cameroonian grading scale */
function gradeCAM(v){
  if(v>=16) return 'A';
  if(v>=15) return 'B+';
  if(v>=14) return 'B';
  if(v>=12) return 'C+';
  if(v>=10) return 'C';
  if(v>=7)  return 'D';
  if(v>=5)  return 'E';
  return 'F';
}
function remarkCAM(v){
  if(v>=16) return 'Competences very well acquired';
  if(v>=14) return 'Competences well acquired';
  if(v>=12) return 'Competences acquired';
  if(v>=10) return 'Competences averagely acquired';
  return 'Competences not acquired';
}

/* Get stored mark (or null) for a student/sequence/subject */
function getMk(cls, seq, uid, key){
  const v = cls.marks&&cls.marks[seq]&&cls.marks[seq][uid]&&cls.marks[seq][uid][key];
  return (v!==undefined && v!=='') ? parseFloat(v) : null;
}

/* Term average for a student+subject (average of the 2 sequences in that term).
   IMPORTANT: always divide by the total number of sequences (2), NOT by the
   number of filled ones. If Seq1=14 and Seq2 is blank → avg = 14/2 = 7, not 14. */
function termAvg(cls, term, uid, key){
  const seqs = TERM_SEQS[term]||[];
  const filled = seqs.map(s=>getMk(cls,s,uid,key)).filter(x=>x!==null);
  if(!filled.length) return null; // no marks at all → no average
  // Divide by total sequences in the term (always 2), not by filled count
  const sum = filled.reduce((a,b)=>a+b,0);
  return Math.round((sum / seqs.length)*100)/100;
}

/* Teacher name for a subject (from any sequence that has it) */
function teacherName(cls, uid, key){
  for(const seqs of Object.values(TERM_SEQS)){
    for(const seq of seqs){
      const t = cls.marks&&cls.marks[seq]&&cls.marks[seq][uid]&&cls.marks[seq][uid][key+'_teacher'];
      if(t) return t;
    }
  }
  return '';
}

/* Build all computed rows for one student */
/* Get subjects for a specific student — falls back to all class subjects if none stored */
function getStudentSubjects(st) {
  if (st.subjects && st.subjects.length) {
    return getSubjects().filter(s => st.subjects.includes(s.name));
  }
  return getSubjects();
}

function computeStudentRows(cls, st){
  const rows = [];
  let totalCoeff=0, totalAVC=0;
  getStudentSubjects(st).forEach(subj=>{
    const key = subj.name.replace(/\s+/g,'_');
    const t1  = termAvg(cls,'Term 1',st.uid,key);
    const t2  = termAvg(cls,'Term 2',st.uid,key);
    const t3  = termAvg(cls,'Term 3',st.uid,key);
    const vals = [t1,t2,t3].filter(x=>x!==null);
    const av  = vals.length ? Math.round((vals.reduce((a,b)=>a+b,0)/vals.length)*100)/100 : null;
    const avc = av!==null ? Math.round(av*subj.coeff*100)/100 : null;
    if(avc!==null){ totalCoeff+=subj.coeff; totalAVC+=avc; }
    rows.push({subj, key, t1, t2, t3, av, avc, teacher:teacherName(cls,st.uid,key)});
  });
  const wAvg = totalCoeff>0 ? Math.round((totalAVC/totalCoeff)*100)/100 : null;
  return {rows, totalCoeff, totalAVC, wAvg};
}

/* Compute class-wide stats: per-subject min/max, class avg, position, etc. */
function computeClassStats(cls){
  const subjMinMax={};
  const studentAvgs=[];
  getSubjects().forEach(subj=>{ subjMinMax[subj.name]={min:Infinity,max:-Infinity}; });

  (cls.students||[]).forEach(st=>{
    const {rows,wAvg}=computeStudentRows(cls,st);
    rows.forEach(r=>{
      if(r.av!==null){
        const mm=subjMinMax[r.subj.name];
        if(r.av<mm.min) mm.min=r.av;
        if(r.av>mm.max) mm.max=r.av;
      }
    });
    if(wAvg!==null) studentAvgs.push({uid:st.uid,avg:wAvg});
  });
  // Clean up subjects with no data
  getSubjects().forEach(subj=>{
    if(subjMinMax[subj.name].min===Infinity) subjMinMax[subj.name]={min:null,max:null};
  });
  // Sort for ranks
  studentAvgs.sort((a,b)=>b.avg-a.avg);
  const classAvg = studentAvgs.length
    ? Math.round(studentAvgs.reduce((a,x)=>a+x.avg,0)/studentAvgs.length*100)/100 : null;
  const classPassed = studentAvgs.filter(x=>x.avg>=10).length;
  const classMin = studentAvgs.length ? studentAvgs[studentAvgs.length-1].avg : null;
  const classMax = studentAvgs.length ? studentAvgs[0].avg : null;
  const successRate = studentAvgs.length
    ? Math.round(classPassed/studentAvgs.length*10000)/100 : null;
  return {subjMinMax, studentAvgs, classAvg, classPassed, classMin, classMax, successRate};
}

/* Format a number for display (show 2 decimal places, red if < 10) */
function fmtMark(v, red=false){
  if(v===null||v===undefined) return '<span class="bl-no-data">—</span>';
  const s = v.toFixed(2).replace(/\.00$/,'').replace(/(\.\d)0$/,'$1');
  return red&&v<10 ? `<span class="bl-red">${s}</span>` : s;
}

/* Build the full bulletin HTML for one student — term = 'Term 1'|'Term 2'|'Term 3' */
function buildBulletinHTML(cls, st, term){
  term = term || 'Term 3';
  const isFinalTerm = (term === 'Term 3');
  const seqPair = TERM_SEQS[term] || [];

  // ── Compute per-subject data for THIS TERM ──────────────────────────────
  // ALL class subjects are listed. Subjects where the student has no marks at
  // all are shown as empty rows and EXCLUDED from average calculation.
  // "av" is always computed by dividing by 2 (total seqs), not filled count.
  const allSubjs = getSubjects(); // show every subject on the report card
  const rows = [];
  let totalCoeff = 0, totalAVC = 0;

  allSubjs.forEach(subj => {
    const key   = subj.name.replace(/\s+/g,'_');
    const seq1v = getMk(cls, seqPair[0]||'', st.uid, key);
    const seq2v = getMk(cls, seqPair[1]||'', st.uid, key);
    const hasMark = (seq1v !== null || seq2v !== null);

    // Term average: always divide by number of sequences in the term (2)
    // so a single filled sequence is worth half, not full credit.
    let av = null, avc = null;
    if (hasMark) {
      const sum = (seq1v||0) + (seq2v||0);
      av  = Math.round((sum / seqPair.length) * 100) / 100;
      avc = Math.round(av * subj.coeff * 100) / 100;
      totalCoeff += subj.coeff;
      totalAVC   += avc;
    }

    rows.push({ subj, key, av, avc, seq1v, seq2v, hasMark,
                teacher: teacherName(cls, st.uid, key) });
  });

  const wAvg = totalCoeff > 0
    ? Math.round((totalAVC / totalCoeff) * 100) / 100
    : null;

  // ── Class-wide stats for THIS TERM (rank, min, max, avg) ──────────────
  function termWAvg(student) {
    let tC = 0, tAC = 0;
    getSubjects().forEach(subj => {
      const k    = subj.name.replace(/\s+/g,'_');
      const sv1  = getMk(cls, seqPair[0]||'', student.uid, k);
      const sv2  = getMk(cls, seqPair[1]||'', student.uid, k);
      if (sv1 === null && sv2 === null) return; // no marks → skip
      // Always divide by 2
      const av = ((sv1||0) + (sv2||0)) / seqPair.length;
      tC  += subj.coeff;
      tAC += av * subj.coeff;
    });
    return tC > 0 ? Math.round((tAC / tC) * 100) / 100 : null;
  }

  const termAvgs = (cls.students||[])
    .map(s => ({ uid: s.uid, avg: termWAvg(s) }))
    .filter(x => x.avg !== null);
  termAvgs.sort((a,b) => b.avg - a.avg);
  const rank            = termAvgs.findIndex(x => x.uid === st.uid) + 1;
  const termClassAvg    = termAvgs.length ? Math.round(termAvgs.reduce((a,x)=>a+x.avg,0)/termAvgs.length*100)/100 : null;
  const termClassMin    = termAvgs.length ? termAvgs[termAvgs.length-1].avg : null;
  const termClassMax    = termAvgs.length ? termAvgs[0].avg : null;
  const termClassPassed = termAvgs.filter(x => x.avg >= 10).length;
  const termSuccessRate = termAvgs.length ? Math.round(termClassPassed/termAvgs.length*10000)/100 : null;
  const classAvgStr    = termClassAvg !== null ? termClassAvg.toFixed(2) : '—';
  const classMinMaxStr = termClassMin !== null ? `${termClassMin.toFixed(2)} - ${termClassMax.toFixed(2)}` : '—';

  const subjectsPassed = rows.filter(r => r.hasMark && r.av !== null && r.av >= 10).length;
  const subjectsFailed = rows.filter(r => r.hasMark && r.av !== null && r.av < 10).length;
  const classEnroll    = (cls.students||[]).length;
  const classAttend    = classEnroll;

  // ── Build subject rows HTML ──────────────────────────────────────────────
  // Columns: Subject | Seq1 | Seq2 | Term Avg | Coef | Avg×Coef | Grade | Remarks
  let subjectRowsHTML = '';
  rows.forEach(r => {
    if (!r.hasMark) {
      // No marks at all for this subject this term.
      // Shown as a minimal reference row (excluded from all calculations).
      // Uses .bl-empty-row class for ultra-tight padding defined in styles.css.
      subjectRowsHTML += `
        <tr class="bl-empty-row">
          <td class="subj-col">${r.subj.name}</td>
          <td class="num-col">—</td>
          <td class="num-col">—</td>
          <td class="num-col">—</td>
          <td class="coef-col">${r.subj.coeff}</td>
          <td class="avc-col">—</td>
          <td class="grade-col">—</td>
          <td class="rmk-col"></td>
        </tr>`;
      return;
    }

    const isRed   = r.av !== null && r.av < 10;
    const avCell  = `<td class="num-col${isRed?' bl-red':''}">${fmtMark(r.av)}</td>`;
    const avcCell = `<td class="avc-col${isRed?' bl-red':''}">${fmtMark(r.avc)}</td>`;

    subjectRowsHTML += `
      <tr>
        <td class="subj-col">
          ${r.subj.name}
          ${r.teacher ? `<br><small style="font-weight:400;color:#444;">${r.teacher}</small>` : ''}
        </td>
        <td class="num-col">${fmtMark(r.seq1v)}</td>
        <td class="num-col">${fmtMark(r.seq2v)}</td>
        ${avCell}
        <td class="coef-col">${r.subj.coeff}</td>
        ${avcCell}
        <td class="grade-col">${r.av !== null ? gradeCAM(r.av) : '—'}</td>
        <td class="rmk-col" style="font-size:7pt;">${r.av !== null ? remarkCAM(r.av) : ''}</td>
      </tr>`;
  });

  const avgGrade  = wAvg !== null ? gradeCAM(wAvg) : '—';
  const promAvg   = store.promotionAvg ?? 10;
  const nextId    = getNextClass(cls.id);
  const nextCls   = nextId ? store.classes[nextId] : null;
  // For promotion decision on Term 3, use the annual average across all 3 terms
  const annualData = isFinalTerm ? computeStudentRows(cls, st) : null;
  const annualAvg  = isFinalTerm ? annualData.wAvg : null;
  const isPromoted = isFinalTerm
    ? (annualAvg !== null && annualAvg >= promAvg)
    : (wAvg !== null && wAvg >= promAvg);
  const decisionLabel = !isFinalTerm ? null
    : annualAvg === null ? '—'
      : isPromoted
        ? (nextCls ? `PROMOTED TO ${nextCls.name.toUpperCase()}` : 'COMPLETED (FINAL CLASS)')
        : `REPEATS ${cls.name.toUpperCase()}`;
  const decisionColor = (isFinalTerm && annualAvg !== null)
    ? (isPromoted ? '#16a34a' : '#dc2626')
    : '#666';
  const termPassFail      = wAvg === null ? '—' : wAvg >= 10 ? 'PASS' : 'FAIL';
  const termPassFailColor = wAvg === null ? '#999' : wAvg >= 10 ? '#16a34a' : '#dc2626';

  // ── TOTAL ROW column layout (8 columns total):
  //   1:subj | 2:seq1 | 3:seq2 | 4:termAvg | 5:coef | 6:avc | 7:grade | 8:remarks
  //   colspan="4" covers cols 1-4, then coef(5)=totalCoeff, avc(6)=totalAVC, colspan="2" for avg label
  const totalRowHTML = `
    <tr class="bl-total-row">
      <td colspan="4" style="text-align:right;padding-right:3mm;font-weight:700;">TOTAL</td>
      <td class="coef-col" style="font-weight:700;">${totalCoeff > 0 ? totalCoeff : ''}</td>
      <td class="avc-col"  style="font-weight:700;">${totalAVC  > 0 ? totalAVC.toFixed(2)  : ''}</td>
      <td colspan="2" style="font-weight:700;padding-left:3mm;">
        ${term.toUpperCase()} AVERAGE: ${wAvg !== null ? wAvg.toFixed(2) : '—'}
      </td>
    </tr>`;

  return `<div class="bulletin-paper">

  <!-- ═══ SCHOOL HEADER ═══ -->
  <table class="bl-school-hdr"><tr>
    <td class="bl-hdr-fr">
      <div class="bl-hdr-strong">REPUBLIQUE DU CAMEROUN</div>
      <div>Paix-Travail-Patrie</div>
      <div>MINISTERE DES ENSEIGNEMENTS SECONDAIRES</div>
      <div>DELEGATION REGIONALE DU SUD OUEST</div>
      <div>DELEGATION DEPARTEMENTALE DU FAKO</div>
      <div class="bl-hdr-strong">LYCEE BILINGUE DE NOTRE MERE MUTENGENE</div>
      <div>Tel: (+237) 676 214 599</div>
    </td>
    <td class="bl-hdr-logo">
      <div style="font-size:28pt;line-height:1;">🏫</div>
      <div style="font-size:7pt;font-weight:700;margin-top:1mm;">OUR MOTHER<br>BILINGUAL H.S.</div>
    </td>
    <td class="bl-hdr-en">
      <div class="bl-hdr-strong">REPUBLIC OF CAMEROON</div>
      <div>Peace-Work-Fatherland</div>
      <div>MINISTRY OF SECONDARY EDUCATION</div>
      <div>REGIONAL DELEGATION FOR THE SOUTH WEST</div>
      <div>DIVISIONAL DELEGATION FOR FAKO</div>
      <div class="bl-hdr-strong">OUR MOTHER BILINGUAL HIGH SCHOOL MUTENGENE</div>
      <div>Email:</div>
    </td>
  </tr></table>

  <!-- ═══ TERM BANNER + MAIN TITLE ═══ -->
  <div style="text-align:center;font-weight:800;font-size:11pt;letter-spacing:1px;
    background:${isFinalTerm?'#0c2340':'#1a4f8a'};color:#fff;padding:2mm 4mm;margin-bottom:2mm;">
    ${term.toUpperCase()} REPORT CARD
    ${isFinalTerm?' — FINAL TERM (PROMOTION DECISION)':''}
  </div>
  <div class="bl-main-title">PROGRESS RECORD / BULLETIN DE NOTES — ${term.toUpperCase()}</div>
  <div class="bl-year-line">ACADEMIC YEAR / ANNEE SCOLAIRE: ${cls.year||'——'}</div>

  <!-- ═══ STUDENT INFO ═══ -->
  <table class="bl-info-tbl">
    <tr>
      <td class="bl-photo-cell" rowspan="7" style="width:26mm;height:35mm;text-align:center;vertical-align:middle;">
        4x4<br>Photo
      </td>
      <td colspan="2"><strong>Name of student:</strong> ${st.name}</td>
      <td colspan="2"><strong>Class:</strong> ${cls.name}</td>
    </tr>
    <tr>
      <td colspan="2"><strong>Date and place of birth:</strong> ${st.dob||'—'}</td>
      <td><strong>Gender:</strong> ${st.sex==='M'?'M':st.sex==='F'?'F':'—'}</td>
      <td><strong>Class enrolment:</strong> ${classEnroll}</td>
    </tr>
    <tr>
      <td colspan="2"><strong>Unique identification number:</strong> ${st.uid}</td>
      <td><strong>Repeater:</strong> ${st.repeater ? "Yes" : "No"}</td>
      <td><strong>Class attendance:</strong> ${classAttend}</td>
    </tr>
    <tr>
      <td colspan="4"><strong>Parent's or guardian's name and contact:</strong></td>
    </tr>
    <tr>
      <td colspan="2">&nbsp;</td>
      <td colspan="2"><strong>Number of subjects:</strong> ${rows.filter(r=>r.hasMark).length}</td>
    </tr>
    <tr>
      <td colspan="2">&nbsp;</td>
      <td colspan="2"><strong>Subjects passed:</strong> ${subjectsPassed} &nbsp;&nbsp; <strong>Subjects failed:</strong> ${subjectsFailed}</td>
    </tr>
    <tr>
      <td colspan="2">&nbsp;</td>
      <td><strong>Position:</strong> ${rank>0?rank:'—'}</td>
      <td><strong>Class Master:</strong> </td>
    </tr>
  </table>

  <!-- ═══ MARKS TABLE ═══ -->
  <!-- Columns: Subject | Seq1 | Seq2 | Term Avg | Coef | Avg×Coef | Grade | Remarks -->
  <table class="bl-marks-tbl">
    <thead>
      <tr>
        <th class="subj-col">Subject and Teacher's names</th>
        <th class="num-col">SEQ 1<br>/20</th>
        <th class="num-col">SEQ 2<br>/20</th>
        <th class="num-col">TERM<br>AV/20</th>
        <th class="coef-col">Coef</th>
        <th class="avc-col">AV×<br>Coef</th>
        <th class="grade-col">GRADE</th>
        <th class="rmk-col">Remarks and Teacher's signature</th>
      </tr>
    </thead>
    <tbody>
      ${subjectRowsHTML}
      ${totalRowHTML}
    </tbody>
  </table>

  <!-- ═══ BOTTOM SECTION ═══ -->
  <table class="bl-bottom-tbl">
    <tr>
      <!-- Discipline -->
      <td style="width:32%;vertical-align:top;">
        <table class="bl-bottom-inner" style="width:100%;">
          <tr><th colspan="2">Discipline</th></tr>
          <tr><td>Unjustified Abs. (h)</td><td>Conduct Warning</td></tr>
          <tr><td>Justified Abs. (h)</td><td>Reprimand</td></tr>
          <tr><td>Late (nbr of times)</td><td>Suspension</td></tr>
          <tr><td>Punishment (hours)</td><td>Dismissed</td></tr>
          <tr><td colspan="2" style="font-size:7.5pt;">Remarks on student performance</td></tr>
          <tr><td colspan="2" style="font-size:7.5pt;font-weight:700;height:8mm;">
            ${wAvg!==null?remarkCAM(wAvg).toUpperCase():''}
          </td></tr>
        </table>
      </td>
      <!-- Student Performance -->
      <td style="width:38%;vertical-align:top;">
        <table class="bl-bottom-inner" style="width:100%;">
          <tr><th colspan="3">Student Performance — ${term}</th></tr>
          <tr><td>TOTAL SCORE</td><td colspan="2">${totalAVC != null ? totalAVC.toFixed(2) : ''}</td></tr>
          <tr><td style="font-size:7pt;">TERM AVERAGE</td><td colspan="2" style="font-weight:800;">${wAvg!==null?wAvg.toFixed(2):'—'}</td></tr>
          ${isFinalTerm ? `<tr><td style="font-size:7pt;">ANNUAL AVERAGE</td><td colspan="2" style="font-weight:800;color:${annualAvg!==null&&annualAvg>=promAvg?'#16a34a':'#dc2626'};">${annualAvg!==null?annualAvg.toFixed(2):'—'}</td></tr>` : ''}
          <tr><td>GRADE</td><td colspan="2" style="font-weight:800;">${avgGrade}</td></tr>
          <tr>
            <td colspan="3" style="font-weight:900;font-size:10pt;text-align:center;
              color:${termPassFailColor};padding:2mm;letter-spacing:1px;">
              ${termPassFail}
            </td>
          </tr>
          <tr><td>Subjects passed</td><td colspan="2">${subjectsPassed}</td></tr>
          <tr><td>Subjects failed</td><td colspan="2">${subjectsFailed}</td></tr>
          ${isFinalTerm && decisionLabel ? `<tr>
            <td colspan="3" style="font-weight:900;font-size:8.5pt;text-align:center;
              color:${decisionColor};padding:2mm;border-top:1.5px solid #000;letter-spacing:.5px;">
              DECISION: ${decisionLabel}
            </td>
          </tr>` : ''}
        </table>
        <div style="font-size:7.5pt;margin-top:1mm;border-top:1px solid #000;padding-top:1mm;">
          Parent's or guardian's signature
        </div>
      </td>
      <!-- Class Profile -->
      <td style="width:30%;vertical-align:top;">
        <table class="bl-bottom-inner" style="width:100%;">
          <tr><th colspan="2">Class Profile</th></tr>
          <tr><td>Class Average</td><td style="text-align:center;">${classAvgStr}</td></tr>
          <tr><td>[Min-Max]</td><td style="text-align:center;font-size:7.5pt;">${classMinMaxStr}</td></tr>
          <tr><td>Number passed</td><td style="text-align:center;">${termClassPassed}</td></tr>
          <tr><td>Success rate (%)</td><td style="text-align:center;">${termSuccessRate!==null?termSuccessRate.toFixed(2)+'%':'—'}</td></tr>
        </table>
        <div style="font-size:7.5pt;margin-top:1mm;border-top:1px solid #000;padding-top:1mm;">
          Class master's signature
        </div>
        <div style="font-size:7.5pt;margin-top:2mm;border-top:1px solid #000;padding-top:1mm;">
          The PRINCIPAL
        </div>
      </td>
    </tr>
  </table>
</div>`;
}

// ══════════════════════════════════════════════════════════════
// ADMIN SUBJECTS PAGE
// ══════════════════════════════════════════════════════════════
function renderAdminSubjects() {
  if (!store.subjects) store.subjects = DEFAULT_SUBJECTS.map(s=>({...s}));
  const rows = store.subjects.map((s,i) => `
    <tr>
      <td>${i+1}</td>
      <td><strong>${s.name}</strong></td>
      <td style="text-align:center;"><span class="tag t-blue">×${s.coeff}</span></td>
      <td style="white-space:nowrap;">
        <button class="btn btn-blue btn-xs" onclick="openEditSubject(${i})">✏️ Edit</button>
        <button class="btn btn-red btn-xs" style="margin-left:3px;" onclick="deleteSubject(${i})">🗑</button>
        ${i>0?`<button class="btn btn-ghost btn-xs" style="margin-left:3px;" onclick="moveSubject(${i},-1)">▲</button>`:''}
        ${i<store.subjects.length-1?`<button class="btn btn-ghost btn-xs" onclick="moveSubject(${i},1)">▼</button>`:''}
      </td>
    </tr>`).join('');

  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">📚 Subjects & Coefficients</div>
        <div class="pg-sub">Manage subject names and their weights (coefficients)</div></div>
      <button class="btn btn-gold" onclick="openAddSubject()">➕ Add Subject</button>
    </div>
    <div class="notice notice-warn">
      ⚠️ <strong>Caution:</strong> Renaming or deleting subjects affects all stored marks and report cards.
      Deleting a subject does not erase already-saved marks, but they will no longer appear on reports.
    </div>
    <div class="card">
      <div class="card-title">📋 Subject List (${store.subjects.length} subjects)</div>
      <div class="tbl-wrap"><table>
        <thead><tr><th>#</th><th>Subject Name</th><th style="text-align:center;">Coefficient</th><th>Actions</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4" class="center text-muted" style="padding:20px;">No subjects defined.</td></tr>'}</tbody>
      </table></div>
      <div style="margin-top:14px;display:flex;gap:10px;">
        <button class="btn btn-ghost btn-sm" onclick="resetSubjectsToDefault()">↺ Reset to Defaults</button>
      </div>
    </div>`;
}

function openAddSubject() {
  document.getElementById('sbj-edit-idx').value = '-1';
  document.getElementById('sbj-edit-name').value = '';
  document.getElementById('sbj-edit-coeff').value = '4'; // sensible default; admin can change to 1-2 for PE etc.
  document.getElementById('m-subj-title').textContent = '➕ Add New Subject';
  openM('m-edit-subj');
}

function openEditSubject(i) {
  const s = store.subjects[i];
  document.getElementById('sbj-edit-idx').value = i;
  document.getElementById('sbj-edit-name').value = s.name;
  document.getElementById('sbj-edit-coeff').value = s.coeff;
  document.getElementById('m-subj-title').textContent = '✏️ Edit Subject';
  openM('m-edit-subj');
}

function saveSubjectEdit() {
  const i     = parseInt(document.getElementById('sbj-edit-idx').value);
  const name  = document.getElementById('sbj-edit-name').value.trim();
  const coeffRaw = parseFloat(document.getElementById('sbj-edit-coeff').value);
  if (!name) { toast('⚠️ Subject name required'); return; }
  if (isNaN(coeffRaw) || coeffRaw < 1 || coeffRaw > 10) { toast('⚠️ Coefficient must be a whole number between 1 and 10'); return; }
  if (!Number.isInteger(coeffRaw)) { toast('⚠️ Coefficient must be a whole number (e.g. 1, 2, 4) — decimals not allowed'); return; }
  const coeff = coeffRaw;

  if (i === -1) {
    // Add new
    if (store.subjects.find(s => s.name.toLowerCase() === name.toLowerCase())) {
      toast('⚠️ Subject already exists'); return;
    }
    store.subjects.push({ name, coeff });
    toast(`✅ Subject "${name}" added`);
  } else {
    // Edit existing
    const oldName = store.subjects[i].name;
    if (oldName !== name && store.subjects.find((s,idx) => idx!==i && s.name.toLowerCase()===name.toLowerCase())) {
      toast('⚠️ Another subject already has that name'); return;
    }
    store.subjects[i] = { name, coeff };
    toast(`✅ Subject "${name}" updated`);
  }
  save(); closeM('m-edit-subj'); renderAdminSubjects();
}

function deleteSubject(i) {
  const s = store.subjects[i];
  if (!confirm(`Delete subject "${s.name}" (coeff ×${s.coeff})?\n\nAlready-saved marks will not be deleted, but this subject will no longer appear on reports.`)) return;
  store.subjects.splice(i, 1);
  save(); renderAdminSubjects(); toast(`🗑 "${s.name}" removed`);
}

function moveSubject(i, dir) {
  const j = i + dir;
  if (j < 0 || j >= store.subjects.length) return;
  [store.subjects[i], store.subjects[j]] = [store.subjects[j], store.subjects[i]];
  save(); renderAdminSubjects();
}

function resetSubjectsToDefault() {
  if (!confirm('Reset subjects list to the default Cameroonian curriculum? This will overwrite your current subject list (marks data is safe).')) return;
  store.subjects = DEFAULT_SUBJECTS.map(s=>({...s}));
  save(); renderAdminSubjects(); toast('✅ Subjects reset to defaults');
}

// ══════════════════════════════════════════════════════════════
// ADMIN PORTALS PAGE (open/lock sequences for teachers)
// ══════════════════════════════════════════════════════════════
function renderAdminPortals() {
  if (!store.portals) store.portals = {};
  const allSeqs = Object.values(TERM_SEQS).flat();

  const rows = Object.entries(TERM_SEQS).map(([term, seqs]) => {
    const termColor = {'Term 1':'#1a4f8a','Term 2':'#7c3aed','Term 3':'#059669'}[term] || '#333';
    const seqCards = seqs.map(seq => {
      const isOpen = !!store.portals[seq];
      return `
        <div style="flex:1;min-width:200px;border:2px solid ${isOpen?'#16a34a':'#e5e7eb'};border-radius:10px;padding:14px 16px;
          background:${isOpen?'#f0fdf4':'#f9fafb'};transition:all .2s;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
            <div>
              <div style="font-weight:800;font-size:14px;color:${isOpen?'#14532d':'var(--navy)'};">🔑 ${seq}</div>
              <div style="font-size:11px;color:var(--muted);margin-top:2px;">${term}</div>
            </div>
            <span class="tag ${isOpen?'t-green':'t-red'}" style="font-size:12px;">${isOpen?'🟢 OPEN':'🔴 LOCKED'}</span>
          </div>
          <p style="font-size:11px;color:var(--muted);margin-bottom:12px;">
            ${isOpen
              ? 'Teachers can currently enter marks for this sequence.'
              : 'Portal is locked. Teachers cannot enter marks for this sequence.'}
          </p>
          <button class="btn ${isOpen?'btn-red':'btn-green'} btn-sm" style="width:100%;justify-content:center;"
            onclick="togglePortal('${seq}')">
            ${isOpen ? '🔒 Lock Portal' : '🔓 Open Portal'}
          </button>
        </div>`;
    }).join('');

    return `
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;">
          <div style="width:10px;height:10px;border-radius:50%;background:${termColor};"></div>
          <div class="card-title" style="margin:0;">${term}</div>
          <div style="margin-left:auto;display:flex;gap:8px;">
            <button class="btn btn-green btn-xs" onclick="openAllInTerm('${term}')">🔓 Open All</button>
            <button class="btn btn-red btn-xs" onclick="lockAllInTerm('${term}')">🔒 Lock All</button>
          </div>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">${seqCards}</div>
      </div>`;
  }).join('');

  const openCount = allSeqs.filter(s=>store.portals[s]).length;

  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">🔑 Portal Management</div>
        <div class="pg-sub">Control which sequences teachers can access. Only admin can open or lock portals.</div></div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-green btn-sm" onclick="openAllPortals()">🔓 Open All Portals</button>
        <button class="btn btn-red btn-sm" onclick="lockAllPortals()">🔒 Lock All Portals</button>
      </div>
    </div>
    <div class="notice notice-info">
      ℹ️ Currently <strong>${openCount} of ${allSeqs.length}</strong> sequence portal(s) are open.
      Teachers can only fill marks when their sequence's portal is open.
    </div>
    ${rows}`;
}

function togglePortal(seq) {
  if (!store.portals) store.portals = {};
  store.portals[seq] = !store.portals[seq];
  save();
  renderAdminPortals();
  toast(store.portals[seq] ? `🔓 "${seq}" portal opened` : `🔒 "${seq}" portal locked`);
}

function openAllInTerm(term) {
  if (!store.portals) store.portals = {};
  (TERM_SEQS[term]||[]).forEach(s => store.portals[s] = true);
  save(); renderAdminPortals(); toast(`🔓 All ${term} portals opened`);
}

function lockAllInTerm(term) {
  if (!store.portals) store.portals = {};
  (TERM_SEQS[term]||[]).forEach(s => store.portals[s] = false);
  save(); renderAdminPortals(); toast(`🔒 All ${term} portals locked`);
}

function openAllPortals() {
  if (!store.portals) store.portals = {};
  Object.values(TERM_SEQS).flat().forEach(s => store.portals[s] = true);
  save(); renderAdminPortals(); toast('🔓 All portals opened');
}

function lockAllPortals() {
  if (!store.portals) store.portals = {};
  Object.values(TERM_SEQS).flat().forEach(s => store.portals[s] = false);
  save(); renderAdminPortals(); toast('🔒 All portals locked');
}


// ══════════════════════════════════════════════════════════════
// PROMOTION SYSTEM
// ══════════════════════════════════════════════════════════════

/* Return the annual weighted average for a student across all 3 terms */
function getAnnualAvg(cls, st) {
  const { wAvg } = computeStudentRows(cls, st);
  return wAvg; // null if no marks at all
}

/* Get the next class in the ordered sequence, or null if last/not configured */
function getNextClass(clsId) {
  const order = store.classOrder || [];
  const idx   = order.indexOf(clsId);
  if (idx < 0 || idx >= order.length - 1) return null;
  return order[idx + 1];
}

function renderAdminPromotion() {
  const cls        = sortedClasses();
  const promAvg    = store.promotionAvg ?? 10;
  const classOrder = store.classOrder   || [];

  // Build "class order" UI — drag-and-drop order not needed; simple ordered list
  const allIds  = cls.map(c => c.id);
  // Fill any missing from classOrder
  const ordered = classOrder.filter(id => allIds.includes(id));
  allIds.forEach(id => { if (!ordered.includes(id)) ordered.push(id); });

  const orderedCards = ordered.map((id, i) => {
    const c = store.classes[id];
    const isLast = i === ordered.length - 1;
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:10px 14px;
        border:2px solid var(--border);border-radius:10px;background:var(--white);margin-bottom:8px;">
        <span style="font-size:18px;min-width:30px;text-align:center;font-weight:800;color:var(--muted);">${i+1}</span>
        <div style="flex:1;">
          <div style="font-weight:800;color:var(--navy);">${c.name}</div>
          <div style="font-size:11px;color:var(--muted);">${(c.students||[]).length} students · ${c.year||'—'}</div>
        </div>
        <span class="tag ${isLast?'t-red':'t-blue'}" style="font-size:11px;">${isLast?'🏁 Final Class':'→ promotes to '+((store.classes[ordered[i+1]]||{}).name||'?')}</span>
        <div style="display:flex;flex-direction:column;gap:3px;">
          ${i>0?`<button class="btn btn-ghost btn-xs" onclick="moveClassOrder('${id}',-1)">▲</button>`:'<div style="height:22px;"></div>'}
          ${i<ordered.length-1?`<button class="btn btn-ghost btn-xs" onclick="moveClassOrder('${id}',1)">▼</button>`:'<div style="height:22px;"></div>'}
        </div>
      </div>`;
  }).join('');

  // Per-class promotion preview
  const classResults = ordered.map(id => {
    const c        = store.classes[id];
    const nextId   = getNextClass(id);
    const nextCls  = nextId ? store.classes[nextId] : null;
    const students = c.students || [];
    let promoted = 0, repeated = 0, noData = 0;
    const rows = students.map(st => {
      const avg = getAnnualAvg(c, st);
      if (avg === null) { noData++; return `<tr>
        <td><strong>${st.name}</strong></td>
        <td style="text-align:center;">—</td>
        <td><span class="tag t-orange">No marks</span></td>
        <td style="text-align:center;color:var(--muted);font-size:11px;">—</td></tr>`; }
      const pass = avg >= promAvg;
      if (pass) promoted++; else repeated++;
      return `<tr>
        <td><strong>${st.name}</strong></td>
        <td style="text-align:center;font-weight:800;color:${avg<promAvg?'var(--red)':'var(--green)'};">${avg.toFixed(2)}</td>
        <td><span class="tag ${pass?'t-green':'t-red'}">${pass?'✅ Promoted':'🔁 Repeats'}</span></td>
        <td style="text-align:center;font-size:12px;color:var(--muted);">${pass?(nextCls?nextCls.name:'(Final class)'):'Stays in '+c.name}</td></tr>`;
    }).join('');

    return `
      <div class="card" style="margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px;">
          <div>
            <div class="card-title" style="margin:0;">${c.name}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">
              ${students.length} students · Pass mark: <strong>${promAvg}/20</strong>
              ${nextCls?` · Promotes to: <strong>${nextCls.name}</strong>`:' · <strong>Final class (no promotion)</strong>'}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <span class="tag t-green">✅ ${promoted} promoted</span>
            <span class="tag t-red">🔁 ${repeated} repeat</span>
            ${noData?`<span class="tag t-orange">⚠️ ${noData} no data</span>`:''}
            ${students.length&&nextCls?`<button class="btn btn-navy btn-sm" onclick="runPromotion('${id}')">🚀 Apply Promotion</button>`:''}
          </div>
        </div>
        ${students.length===0?'<p class="text-muted" style="padding:10px;">No students.</p>':`
        <div class="tbl-wrap"><table>
          <thead><tr><th>Student</th><th style="text-align:center;">Annual Avg</th><th>Decision</th><th style="text-align:center;">Next Class</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>`}
      </div>`;
  }).join('');

  document.getElementById('main-content').innerHTML = `
    <div class="pg-hdr">
      <div><div class="pg-title">🎓 Promotion Manager</div>
        <div class="pg-sub">Set the pass mark, order your classes, then apply end-of-year promotions</div></div>
    </div>

    <!-- Promotion average setting -->
    <div class="card">
      <div class="card-title">⚙️ Promotion Settings</div>
      <div style="display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;">
        <div class="fg" style="max-width:220px;">
          <label>Minimum Annual Average to Pass (/ 20)</label>
          <input id="prom-avg-inp" type="number" min="1" max="20" step="0.1"
            value="${promAvg}" style="font-size:16px;font-weight:800;"/>
        </div>
        <button class="btn btn-gold" onclick="savePromotionAvg()">💾 Save Pass Mark</button>
      </div>
      <div class="notice notice-info" style="margin-top:14px;margin-bottom:0;">
        ℹ️ Students with an annual weighted average ≥ <strong id="prom-avg-display">${promAvg}</strong>/20
        across all three terms will be promoted to the next class at year-end.
        Students below this average repeat the same class.
      </div>
    </div>

    <!-- Class order -->
    <div class="card">
      <div class="card-title">📋 Class Progression Order</div>
      <p class="text-muted" style="margin-bottom:12px;font-size:13px;">
        Use ▲ ▼ to set the order of classes from lowest (Form 1) to highest (Form 5, Upper Sixth, etc).
        Students promoted from each class move to the one directly below it in this list.
      </p>
      ${cls.length===0?'<p class="text-muted">No classes created yet.</p>':orderedCards}
    </div>

    <!-- Per-class results preview -->
    <div style="margin-bottom:8px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
      <div style="font-family:'Libre Baskerville',serif;font-size:20px;color:var(--navy);">📊 Promotion Preview</div>
      <div class="notice notice-warn" style="margin:0;font-size:12px;padding:8px 14px;">
        ⚠️ "Apply Promotion" <strong>permanently moves students</strong> to their next class
        and clears all their marks. Only do this at true year-end. <strong>Download a backup first!</strong>
      </div>
    </div>
    ${ordered.length===0?'<div class="card"><p class="text-muted center" style="padding:24px;">No classes configured.</p></div>':classResults}`;
}

function savePromotionAvg() {
  const v = parseFloat(document.getElementById('prom-avg-inp').value);
  if (isNaN(v) || v < 0 || v > 20) { toast('⚠️ Enter a value between 0 and 20'); return; }
  store.promotionAvg = v;
  save();
  document.getElementById('prom-avg-display').textContent = v;
  toast(`✅ Pass mark set to ${v}/20`);
  renderAdminPromotion();
}

function moveClassOrder(clsId, dir) {
  const order = [...(store.classOrder || [])];
  const allIds = sortedClasses().map(c => c.id);
  // Make sure all classes are in the order array
  allIds.forEach(id => { if (!order.includes(id)) order.push(id); });
  const idx = order.indexOf(clsId);
  if (idx < 0) return;
  const j = idx + dir;
  if (j < 0 || j >= order.length) return;
  [order[idx], order[j]] = [order[j], order[idx]];
  store.classOrder = order;
  save();
  renderAdminPromotion();
}

function runPromotion(clsId) {
  const cls     = store.classes[clsId];
  const nextId  = getNextClass(clsId);
  const nextCls = nextId ? store.classes[nextId] : null;
  const promAvg = store.promotionAvg ?? 10;

  if (!nextCls) { toast('⚠️ No next class configured for ' + cls.name); return; }
  if (!confirm(
    `Apply promotion for ${cls.name}?\n\n` +
    `• Students with annual average ≥ ${promAvg}/20 → moved to ${nextCls.name}\n` +
    `• Students below ${promAvg}/20 → stay in ${cls.name}\n\n` +
    `This CANNOT be undone. Make sure you have downloaded a backup first!`
  )) return;

  const students    = cls.students || [];
  const toPromote   = [];
  const toRepeat    = [];
  const noMarks     = [];

  students.forEach(st => {
    const avg = getAnnualAvg(cls, st);
    if (avg === null) {
      noMarks.push(st);   // no marks at all — kept in class, not promoted
    } else if (avg >= promAvg) {
      toPromote.push(st);
    } else {
      toRepeat.push(st);
    }
  });

  if (noMarks.length) {
    const names = noMarks.map(s => s.name).join(', ');
    if (!confirm(
      `⚠️ ${noMarks.length} student(s) have NO marks and will stay in ${cls.name}:\n${names}\n\nContinue anyway?`
    )) return;
  }

  // Move promoted students to next class — use base timestamp + index to avoid UID collisions
  const base = Date.now();
  toPromote.forEach((st, i) => {
    const newUid = 'ST' + String(base + i).slice(-9);
    nextCls.students.push({
      name: st.name,
      dob:  st.dob,
      sex:  st.sex,
      uid:  newUid,
      subjects: st.subjects || null,
      promotedFrom: cls.name
    });
  });

  // Sort next class A-Z
  nextCls.students.sort((a,b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));

  // Students who repeat stay, and students with no marks also stay — clear marks for a fresh year
  // noMarks students are kept in class but not promoted (already warned the admin above)
  cls.students = [...toRepeat, ...noMarks].map(st => ({...st, repeater: true}));
  // Clear all marks for the class (both promoted and repeating start fresh)
  cls.marks = {};
  // Re-sort repeating students A-Z
  cls.students.sort((a,b) => a.name.localeCompare(b.name, undefined, {sensitivity:'base'}));

  // Auto-advance academic year for both classes
  function nextAcademicYear(year) {
    if (!year) return year;
    // Match patterns like 2025/2026 or 2025-2026
    const m = year.match(/(\d{4})\s*[\/\-]\s*(\d{4})/);
    if (m) {
      const y1 = parseInt(m[1]) + 1;
      const y2 = parseInt(m[2]) + 1;
      const sep = year.includes('/') ? '/' : '-';
      return `${y1}${sep}${y2}`;
    }
    return year;
  }
  cls.year     = nextAcademicYear(cls.year);
  nextCls.year = nextAcademicYear(nextCls.year);

  save();

  toast(`✅ Done! ${toPromote.length} promoted to ${nextCls.name}, ${toRepeat.length} repeat${noMarks.length ? `, ${noMarks.length} had no marks (kept in ${cls.name})` : ''}.`);
  renderAdminPromotion();
}

/* Admin Report Cards page */
function renderAdminReportCards(){
  const cls=sortedClasses();
  document.getElementById('main-content').innerHTML=`
    <div class="pg-hdr">
      <div><div class="pg-title">📄 Report Cards</div>
        <div class="pg-sub">Select term, class and student — then Preview or Print</div></div>
    </div>
    <div class="card">
      <div class="bl-controls">
        <div class="bl-select-wrap">
          <div class="fg" style="min-width:160px;"><label>Term</label>
            <select id="bl-term">
              <option value="Term 1">Term 1 — First Term</option>
              <option value="Term 2">Term 2 — Second Term</option>
              <option value="Term 3">Term 3 — Third Term (Final)</option>
            </select></div>
          <div class="fg" style="min-width:180px;"><label>Class</label>
            <select id="bl-cls" onchange="blClsChange()">
              <option value="">Select class…</option>
              ${cls.map(c=>`<option value="${c.id}">${c.name}</option>`).join('')}
            </select></div>
          <div class="fg" style="min-width:200px;"><label>Student</label>
            <select id="bl-st"><option value="">Select class first…</option></select></div>
        </div>
        <button class="btn btn-gold" onclick="blPreview()">👁 Preview</button>
        <button class="btn btn-navy" onclick="blPrint()">🖨 Print</button>
        <button class="btn btn-green" onclick="blPrintAll()">📦 Print All</button>
      </div>
      <div class="notice notice-info">
        ℹ️ Each term has its own report card. Term 3 includes the promotion/repeat decision.
        Terms 1 &amp; 2 show marks and pass/fail only — no promotion decision.
        Use <strong>Print All</strong> for the whole class.
      </div>
    </div>
    <div id="bl-preview-area" style="background:#888;padding:20px;border-radius:8px;min-height:150px;
      display:flex;align-items:center;justify-content:center;color:#ccc;font-size:14px;">
      Select a term, class and student, then click Preview.
    </div>`;
  if(cls.length===1){
    document.getElementById('bl-cls').value=cls[0].id;
    blClsChange();
  }
}

function blClsChange(){
  const clsId=document.getElementById('bl-cls').value;
  const sel=document.getElementById('bl-st');
  sel.innerHTML='<option value="">— All Students —</option>';
  if(!clsId) return;
  const cls=store.classes[clsId];
  if(cls)(cls.students||[]).forEach(s=>sel.innerHTML+=`<option value="${s.uid}">${s.name}</option>`);
}

function blGetSelection(){
  const clsId=document.getElementById('bl-cls').value;
  const stUid=document.getElementById('bl-st').value;
  const term =(document.getElementById('bl-term')||{}).value || 'Term 3';
  if(!clsId){ toast('⚠️ Select a class'); return null; }
  const cls=store.classes[clsId];
  if(!cls){ toast('⚠️ Class not found'); return null; }
  const students=stUid?(cls.students||[]).filter(s=>s.uid===stUid):(cls.students||[]);
  return {cls,students,term};
}

function blPreview(){
  const sel=blGetSelection();
  if(!sel) return;
  const {cls,students,term}=sel;
  if(!students.length){ toast('⚠️ No students found'); return; }
  const area=document.getElementById('bl-preview-area');
  area.style.display='block';
  area.style.background='#888';
  area.style.padding='20px';
  area.innerHTML=students.map(st=>
    `<div style="margin-bottom:24px;">${buildBulletinHTML(cls,st,term)}</div>`
  ).join('');
}

function blPrint(){
  const sel=blGetSelection();
  if(!sel) return;
  const {cls,students,term}=sel;
  if(!students.length){ toast('⚠️ No students found'); return; }
  const html=students.map(st=>
    `<div style="page-break-after:always;">${buildBulletinHTML(cls,st,term)}</div>`
  ).join('');
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) { toast('⚠️ Popup blocked — please allow popups for this page and try again.'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Report Card — ${cls.name}</title>
    <link href="https://fonts.googleapis.com/css2?family=Nunito&display=swap" rel="stylesheet"/>
    <style>
      *{box-sizing:border-box;margin:0;padding:0;}
      body{background:#fff;margin:0;}
      ${[...document.styleSheets].flatMap(ss=>{try{return [...ss.cssRules].map(r=>r.cssText);}catch{return [];}}).filter(r=>r.includes('bl-')||r.includes('bulletin')).join('\n')}
    </style></head><body>${html}<script>window.onload=function(){window.print();}<\/script></body></html>`);
  w.document.close();
}

function blPrintAll(){
  document.getElementById('bl-st').value='';
  blPrint();
}

// Default admin password hint (first run)
console.log('Default admin — username: admin, PIN: 1234');

/* ── Mobile sidebar toggle ── */
function toggleSidebar(){
  const sb=document.getElementById('sidebar');
  const bd=document.getElementById('sb-backdrop');
  const open=sb.classList.toggle('sb-open');
  bd.classList.toggle('show',open);
}
function closeSidebar(){
  document.getElementById('sidebar').classList.remove('sb-open');
  document.getElementById('sb-backdrop').classList.remove('show');
}
// Close sidebar when a nav button is clicked on mobile
document.addEventListener('click',function(e){
  if(window.innerWidth<=640 && e.target.closest('.sb-btn')){
    closeSidebar();
  }
});

/* ── Scale bulletin paper preview to fit the viewport ──────────────────────
   Scales each .bulletin-paper so it fits within the preview area width.
   Also detects vertical overflow (content taller than one A4 page) and
   shows a warning badge on the paper so the admin knows it will print to
   two pages.  The actual print uses @page { size: A4 } so the browser
   handles page breaks automatically. ──────────────────────────────────── */
function scaleBulletinPreview(){
  const papers = document.querySelectorAll('.bulletin-paper');
  if (!papers.length) return;
  const area = document.getElementById('bl-preview-area');
  if (!area) return;

  const availW  = area.clientWidth - 32; // 32px = 2×16px area padding
  const paperW  = 794;                   // 210mm ≈ 794px at 96dpi
  const a4H_px  = 1123;                  // 297mm ≈ 1123px at 96dpi

  papers.forEach(p => {
    // Reset any previous transform before measuring natural height
    p.style.transform   = '';
    p.style.marginBottom = '';
    p.style.width        = paperW + 'px';

    const naturalH = p.scrollHeight;
    const overflows = naturalH > a4H_px;

    // Remove any previously injected overflow badge
    const old = p.querySelector('.bl-overflow-badge');
    if (old) old.remove();

    if (overflows) {
      // Add a small notice at the top of the paper (not printed — screen only)
      const badge = document.createElement('div');
      badge.className = 'bl-overflow-badge';
      badge.style.cssText = `
        background:#fff3cd;border:1px solid #ffc107;border-radius:4px;
        padding:4px 10px;font-size:10px;font-family:sans-serif;color:#856404;
        margin-bottom:4px;display:flex;align-items:center;gap:6px;
      `;
      badge.innerHTML = '⚠️ Content exceeds one A4 page — will print across 2 pages. ' +
        'Consider removing unused subjects via <strong>Admin → Subjects</strong> to reduce rows.';
      p.insertBefore(badge, p.firstChild);
    }

    // Scale horizontally (and proportionally vertically) to fit available width
    const scale = availW < paperW ? (availW / paperW) : 1;
    p.style.transformOrigin = 'top left';
    p.style.transform       = `scale(${scale})`;
    // Compensate the collapsed height so siblings aren't overlapped
    p.style.marginBottom = ((naturalH * scale) - naturalH) + 'px';
  });
}

// Re-scale whenever the window is resized
window.addEventListener('resize', scaleBulletinPreview);

// Patch blPreview so scaling runs after the bulletin HTML is injected
const _origBlPreview = typeof blPreview === 'function' ? blPreview : null;
if (_origBlPreview) {
  window.blPreview = function(){
    _origBlPreview();
    // Two timeouts: first pass after initial render, second after fonts/images settle
    setTimeout(scaleBulletinPreview, 60);
    setTimeout(scaleBulletinPreview, 400);
  };
}

// 1. Get the button from the HTML
const btn = document.getElementById('myBtn');

// 2. Tell the button what to do when clicked
btn.addEventListener('click', () => {
    console.log("Button was clicked!");
    
    // Call your Firebase function here
    // Example: saveData(); 
});

// ── Expose all onclick-callable functions to the global window scope ──
// Required because this file is loaded as type="module", which scopes
// everything locally. Inline onclick="" attributes need globals.
Object.assign(window, {
  // Landing / Login flow
  showLogin, doLogin, doPickSubject, selectLoginClass,
  backToCredentials, backToSubjectStep, backToLanding, logout,

  // Sync re-render helpers (called by Firestore onSnapshot)
  renderCurrentAdminPage, renderCurrentTeacherPage, hideBoot,

  // Modal helpers
  openM, closeM,

  // Admin pages
  showAdminPage,
  openAddAdmin, addAdmin, delAdmin,
  openEditAdmin, saveEditAdmin,
  openAddTeacher, addTeacher, delTeacher,
  openEditTeacher, saveEditTeacher,
  openAssignClasses, saveAssignClasses,

  // Class & student management
  createClass, deleteCls, openEditClass, saveEditClass, moveClassOrder,
  startAddStudents, addStudentEntry, finishAddStudents,
  openEditStudentInModal, removeStudentInModal,
  saveEditStudent, openEditStudentPage, delStudent,
  viewClassList, exportClassList,

  // Subjects
  openAddSubject, openEditSubject, saveSubjectEdit,
  deleteSubject, moveSubject, resetSubjectsToDefault,

  // Portals / sequences
  togglePortal, openAllInTerm, lockAllInTerm, openAllPortals, lockAllPortals,

  // Teacher panel
  showTeacherPage, switchTeacherClass, switchTeacherSubject,
  saveTeacherMarks, saveTeacherAccount,

  // Promotion
  savePromotionAvg, runPromotion,

  // Bulletin
  blPrint, blPrintAll,

  // Sidebar / UI
  toggleSidebar, closeSidebar,

  // Backup
  backupData,
});