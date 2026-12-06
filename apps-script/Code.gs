/**
 * ระบบบันทึกท่อแตก/ท่อรั่ว — Google Apps Script web app
 * หน้ากรอก (เลือกหน่วยงานจาก dropdown + พิกัด) และ Dashboard สรุป
 * ข้อมูลเก็บในชีต "Incidents" ของ Spreadsheet ที่ผูกกับสคริปต์นี้
 *
 * ขั้นตอนครั้งแรก: รัน setup() → รัน migrateLegacy() (ถ้าต้องการย้ายข้อมูลเก่า) → Deploy เป็น Web app
 */

// ---------- ตั้งค่า ----------
// Google Sheet "Pipe leak" ที่ใช้เก็บข้อมูล (ถ้าสร้างสคริปต์จากเมนู ส่วนขยาย > Apps Script ของชีตนี้ ใช้ค่าเดิมได้เลย)
var SPREADSHEET_ID = 'ใส่_ID_ของ_Google_Sheet';
// รุ่นของชุดไฟล์ ต้องตรงกันทั้ง Code.gs / Index / Styles / Script
var APP_VERSION = '2026-12-06-warm2';
var SHEET_INCIDENTS = 'Incidents';
var SHEET_SITES = 'Sites';
var SHEET_UPLOADS = 'Uploads';
var SHEET_USERS = 'Users';
// ผู้ดูแลระบบเริ่มต้น (เห็นทุกหน่วยงาน) เปลี่ยนรหัสผ่านได้ที่ชีต Users คอลัมน์ password
var DEFAULT_ADMINS = [['admin1@example.com', 'CHANGE_ME', 'ALL', 'admin', 'AMS'], ['admin2@example.com', 'CHANGE_ME', 'ALL', 'admin', 'ENS']];
var USER_HEADERS = ['email', 'password', 'site', 'role', 'name', 'active'];
var SESSION_HOURS = 6;
// ไฟล์ที่อัปโหลดจะไปอยู่ในโฟลเดอร์นี้ ซึ่งสร้างไว้ข้างชีต Pipe leak แล้วแยกโฟลเดอร์ย่อยตามรหัสหน่วยงาน
var ATTACH_FOLDER_NAME = 'ไฟล์แนบท่อแตก';
// true = ใครมีลิงก์ก็เปิดดูไฟล์ได้ (ไม่ต้องขอสิทธิ์) / false = เปิดได้เฉพาะคนที่แชร์โฟลเดอร์ให้
var SHARE_FILES_WITH_LINK = false;
var UPLOAD_HEADERS = ['uploaded_at', 'site', 'ref', 'file_name', 'url', 'source'];

// รหัสหน่วยงานเริ่มต้น (แก้ชื่อภาษาไทยได้ในชีต Sites หลังรัน setup)
// [รหัส, ชื่อนิคมฯ, จังหวัด, ละติจูด, ลองจิจูด, บริษัท] จุดกึ่งกลางใช้ซูมแผนที่ไปที่นิคมฯ ของแต่ละหน่วยงาน
var DEFAULT_SITES = [
  ['BCN', 'นิคมอุตสาหกรรมบางชัน', 'กรุงเทพมหานคร', 13.800800, 100.705300, 'GUSCO'],
  ['BPL', 'นิคมอุตสาหกรรมบางพลี', 'สมุทรปราการ', 13.576170, 100.797130, 'GUSCO'],
  ['BPO', 'นิคมอุตสาหกรรมบางปู', 'สมุทรปราการ', 13.545556, 100.659444, 'GUSCO'],
  ['LCB', 'นิคมอุตสาหกรรมแหลมฉบัง', 'ชลบุรี', 13.085800, 100.906100, 'GUSCO'],
  ['LKB', 'นิคมอุตสาหกรรมลาดกระบัง', 'กรุงเทพมหานคร', 13.768200, 100.802340, 'GUSCO'],
  ['LPN', 'นิคมอุตสาหกรรมลำพูน', 'ลำพูน', 18.591330, 99.051280, 'GUSCO'],
  ['MTP', 'นิคมอุตสาหกรรมมาบตาพุด', 'ระยอง', 12.684100, 101.144400, 'GUSCO'],
  ['SMK', 'นิคมอุตสาหกรรมสมุทรสาคร', 'สมุทรสาคร', 13.557786, 100.231737, 'GUSCO'],
  ['KKI', 'นิคมอุตสาหกรรมแก่งคอย', 'สระบุรี', 14.609400, 101.011800, 'GUSCO'],
  ['PCT', 'นิคมอุตสาหกรรมพิจิตร', 'พิจิตร', 16.575278, 100.160833, 'GUSCO'],
  ['SKL', 'นิคมอุตสาหกรรมภาคใต้ (ฉลุง)', 'สงขลา', 7.008132, 100.359832, 'GUSCO'],
  ['NKL', 'นิคมอุตสาหกรรมนครหลวง', 'พระนครศรีอยุธยา', 14.368000, 100.584000, 'GUSCO'],
  ['SKW', 'นิคมอุตสาหกรรมสระแก้ว', 'สระแก้ว', 13.684100, 102.502000, 'GUSCO'],
  ['SKD', 'นิคมอุตสาหกรรมสงขลา (สะเดา)', 'สงขลา', 6.535000, 100.419000, 'GUSCO']
];
var SITE_HEADERS = ['code', 'name_th', 'active', 'province', 'lat', 'lng', 'company'];

var HEADERS = [
  'ref', 'site', 'date', 'time', 'location', 'lat', 'lng',
  'size_mm', 'material', 'repeat', 'repeat_count',
  'cause_cat', 'cause', 'fix', 'budget', 'reporter',
  'repair_by', 'repair_type', 'cost_material', 'cost_labor', 'cost_equipment', 'cost_other',
  'repair_hours', 'water_loss_m3', 'attachment_url', 'status',
  'created_at', 'updated_at', 'source', 'legacy_ref'
];

var CAUSE_CATS = [
  'ท่อผุ/กัดกร่อน',
  'เสื่อมสภาพตามอายุ',
  'ข้อต่อ/อุปกรณ์ต่อท่อชำรุด',
  'รอยเชื่อมแตก',
  'ประตูน้ำ/วาล์วชำรุด',
  'ดินทรุด/แรงกดทับ',
  'บุคคลภายนอก/งานก่อสร้าง',
  'อื่นๆ'
];

// ชีตคำตอบเดิม (อ่านอย่างเดียว) — incident = บันทึกข้อมูล (เมื่อเกิดเหตุ), detail = บันทึกรายละเอียด
var LEGACY = [
  { site: 'BPO', incident: '18Vdx9aQo9llWhs6Hx2wCTuK-h2WxZlWsnUt5mW-KwG4', detail: '1iSZsiMqJe6y8RKI-xYzKT3iCBbKxmqAKtexPe7hDWVk' },
  { site: 'LCB', incident: '1qo4V2OYkddikjStFTLIUFHDodsD-g22tWbsWB09DNT8', detail: '1mKCcQE7-OnqI0h2KojTBIkLCmNmK4nB53TLKOC8-mLo' },
  { site: 'NKL', incident: '1vi49fEZI31aq1G4uH_vzF2ABBYqCqFJk2zzBIuMQhRE', detail: '1W8ixPwEho29_VJGoHa-rCUGWqKXTQGNiwsgpP05YSDs' },
  { site: 'BCN', incident: '13m1xA7nK3-ipiTZBQlPksheq_anxlQ6xhv9ljIH1Qek', detail: '1sfOE-Q6MJcLNs2eFZ-A5K6RV2866EPDhxvxWnEdIMjI' },
  { site: 'LPN', incident: '1hy6kd86tDo_26UvhsrK_NQpVuA7Jj_TANpfPR3zgSgk', detail: '1y6jbW1GZXPvfRiIEiHUuWVm7a0KWqbNzNIqKBb78DCo' },
  { site: 'SMK', incident: '1kF13KlAxomlV4_uiYiY9V2GLQKLzpc0PeSpTY55QRwg', detail: '' },
  { site: 'SKL', incident: '1MEb5FU0HzC4fWc6TGPJAzH_0mSOKrX5cC9hJx42284g', detail: '' }
];

// ---------- Web app ----------
function doGet(e) {
  var t = HtmlService.createTemplateFromFile('Index');
  var page = String((e && e.parameter && e.parameter.page) || 'form');
  if (['form', 'repair', 'dashboard'].indexOf(page) === -1) page = 'form';
  t.scripts = scripts_(page, null); // ไม่ส่งข้อมูลจนกว่าจะเข้าสู่ระบบ
  return t.evaluate()
    .setTitle('บันทึกท่อแตก/ท่อรั่ว')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** ใช้ใน Index.html: <?!= include('Styles'); ?> */
function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/**
 * ประกอบส่วน JavaScript ของหน้าเว็บ
 * โค้ดในไฟล์ Script ถูกส่งไปเป็นข้อความ JSON ที่มีแต่ตัวอักษร ASCII (ไม่มี < > & หรืออักษรไทยดิบ)
 * แล้วค่อยรันในเบราว์เซอร์ จึงไม่ถูก Apps Script แปลงหรือตัดตัวอักษรระหว่างทาง
 */
function scripts_(page, boot) {
  var js = HtmlService.createTemplateFromFile('Script').getRawContent();
  var runner =
    'var INITIAL_PAGE = ' + asciiJson_(page) + ';\n' +
    'var BOOT = ' + asciiJson_(boot) + ';\n' +
    'var SERVER_VERSION = ' + asciiJson_(APP_VERSION) + ';\n' +
    'var APP_JS = ' + asciiJson_(js) + ';\n' +
    'window.addEventListener("error", function (e) {\n' +
    '  var f = document.getElementById("fatal"); f.hidden = false;\n' +
    '  f.textContent = ' + asciiJson_('หน้าเว็บมีข้อผิดพลาด (แคปหน้าจอนี้ส่งให้ผู้ดูแล): ') + ' + (e.message || e) + (e.lineno ? ' + asciiJson_(' @ บรรทัด ') + ' + e.lineno + ' + asciiJson_(' ของไฟล์ Script') + ' : "");\n' +
    '});\n' +
    '(function () { var s = document.createElement("script"); s.text = APP_JS; document.body.appendChild(s); })();';
  return '<' + 'script>\n' + runner + '\n</' + 'script>';
}

/** JSON ที่มีแต่ ASCII: แปลง < > & และอักษรที่ไม่ใช่ ASCII เป็น \uXXXX */
function asciiJson_(v) {
  return JSON.stringify(v === undefined ? null : v).replace(/[<>&\u007f-\uffff]/g, function (c) {
    return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4);
  });
}

/** JSON ที่ฝังใน <script> ได้อย่างปลอดภัย */
function safeJson_(v) {
  return JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

/** ทดสอบในหน้าแก้โค้ด: เลือก testApp แล้วกดเรียกใช้ ดูผลใน "บันทึกการดำเนินการ" */
function testApp() {
  try {
    new Function(HtmlService.createTemplateFromFile('Script').getRawContent());
    Logger.log('ไฟล์ Script: ไวยากรณ์ถูกต้อง');
  } catch (err) {
    Logger.log('ไฟล์ Script มีข้อผิดพลาด (อาจคัดลอกมาไม่ครบ): ' + err);
  }
  var d = appData_({ email: 'test', site: 'ALL', role: 'admin', name: 'test' });
  Logger.log('ผู้ใช้ในชีต Users: ' + (getSheet_(SHEET_USERS).getLastRow() - 1) + ' บัญชี');
  Logger.log('หน่วยงาน ' + d.sites.length + ' แห่ง: ' + d.sites.map(function (s) { return s.code; }).join(', '));
  Logger.log('รายการในชีต Incidents: ' + d.records.length);
}

/** ข้อมูลตั้งต้นของหน้าเว็บ: รายชื่อหน่วยงาน หมวดสาเหตุ และรายการทั้งหมด */
function getAppData(token) {
  return appData_(auth_(token));
}

function appData_(user) {
  var all = user.role === 'admin';
  var mine = function (o) { return all || o.site === user.site; };
  var records = getRecords_().filter(mine);
  return { user: user, sites: getSites_().filter(function (s) { return all || s.code === user.site; }),
    causeCats: CAUSE_CATS, records: records, uploads: getUploads_(records).filter(mine) };
}

// ---------- เข้าสู่ระบบ ----------
/** เข้าสู่ระบบด้วยอีเมลและรหัสผ่านจากชีต Users */
function login(cred) {
  var email = String((cred && cred.email) || '').trim().toLowerCase();
  var pw = String((cred && cred.password) || '');
  var cache = CacheService.getScriptCache();
  var failKey = 'fail_' + email, fails = Number(cache.get(failKey) || 0);
  if (fails >= 5) throw new Error('ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่');
  var sh = getSheet_(SHEET_USERS);
  var v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) {
    var r = v[i];
    if (String(r[0]).trim().toLowerCase() !== email || r[5] === false || String(r[5]).toUpperCase() === 'FALSE') continue;
    var stored = String(r[1]);
    var ok = stored.indexOf('sha256$') === 0 ? hashPw_(pw, stored.split('$')[1]) === stored : (stored !== '' && stored === pw);
    if (!ok) break;
    if (stored.indexOf('sha256$') !== 0) sh.getRange(i + 1, 2).setValue(hashPw_(pw)); // เก็บรหัสผ่านแบบเข้ารหัสแทนข้อความจริง
    var role = String(r[3]).trim().toLowerCase() === 'admin' ? 'admin' : 'user';
    var user = { email: email, site: role === 'admin' ? 'ALL' : String(r[2]).trim().toUpperCase(), role: role, name: String(r[4] || email) };
    if (role !== 'admin' && !user.site) throw new Error('บัญชีนี้ยังไม่ได้ระบุหน่วยงานในชีต Users');
    var token = Utilities.getUuid();
    cache.put('sess_' + token, JSON.stringify(user), SESSION_HOURS * 3600);
    cache.remove(failKey);
    return { token: token, data: appData_(user) };
  }
  cache.put(failKey, String(fails + 1), 600);
  throw new Error('อีเมลหรือรหัสผ่านไม่ถูกต้อง');
}

function logout(token) {
  if (token) CacheService.getScriptCache().remove('sess_' + token);
  return true;
}

function auth_(token) {
  var s = token && CacheService.getScriptCache().get('sess_' + token);
  if (!s) throw new Error('SESSION: กรุณาเข้าสู่ระบบใหม่');
  return JSON.parse(s);
}

function checkSite_(user, site) {
  if (user.role !== 'admin' && String(site) !== user.site) throw new Error('บัญชีนี้บันทึกได้เฉพาะหน่วยงาน ' + user.site);
}

function hashPw_(pw, salt) {
  salt = salt || Utilities.getUuid().slice(0, 8);
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + '|' + pw, Utilities.Charset.UTF_8);
  return 'sha256$' + salt + '$' + bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/** บันทึกเหตุใหม่ หรืออัปเดตรายการเดิม (ถ้ามี ref) */
function saveRecord(form) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var user = auth_(form && form._token);
    var sh = getSheet_(SHEET_INCIDENTS);
    var now = new Date();
    var rec = sanitize_(form);
    checkSite_(user, rec.site);
    var rows = sh.getDataRange().getValues();
    var refCol = HEADERS.indexOf('ref');
    var rowIdx = -1;
    if (rec.ref) {
      for (var i = 1; i < rows.length; i++) if (String(rows[i][refCol]) === rec.ref) { rowIdx = i; break; }
    }
    if (rowIdx !== -1) checkSite_(user, rows[rowIdx][HEADERS.indexOf('site')]);
    if (rowIdx === -1) {
      rec.ref = nextRef_(rec.site, rec.date, rows);
      rec.created_at = fmtDateTime_(now);
      rec.source = 'webapp';
      rec.updated_at = fmtDateTime_(now);
      sh.appendRow(HEADERS.map(function (h) { return rec[h] === undefined ? '' : rec[h]; }));
    } else {
      var old = rows[rowIdx];
      var merged = HEADERS.map(function (h, c) {
        if (h === 'created_at' || h === 'source' || h === 'legacy_ref') return old[c];
        if (h === 'updated_at') return fmtDateTime_(now);
        if (h === 'attachment_url' && !rec.attachment_url) return old[c];
        if (!(h in form)) return old[c]; // ช่องที่ฟอร์มไม่ได้ส่งมา (เช่นผลซ่อม) คงค่าเดิมไว้
        return rec[h] === undefined ? old[c] : rec[h];
      });
      sh.getRange(rowIdx + 1, 1, 1, HEADERS.length).setValues([merged]);
    }
    return { ok: true, ref: rec.ref };
  } finally {
    lock.releaseLock();
  }
}

// บันทึกผลการซ่อม: ต้องอ้างอิงเลขที่จากการแจ้งเหตุครั้งแรกเท่านั้น
var REPAIR_FIELDS = ['repair_by', 'repair_type', 'cost_material', 'cost_labor', 'cost_equipment',
  'cost_other', 'repair_hours', 'water_loss_m3'];
function saveRepair(form) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var user = auth_(form && form._token);
    var ref = String((form && form.ref) || '').trim();
    var sh = getSheet_(SHEET_INCIDENTS);
    var rows = sh.getDataRange().getValues();
    var refCol = HEADERS.indexOf('ref');
    var rowIdx = -1;
    for (var i = 1; i < rows.length; i++) if (ref && String(rows[i][refCol]) === ref) { rowIdx = i; break; }
    if (rowIdx === -1) throw new Error('ต้องเลือกงานจากการแจ้งเหตุครั้งแรก (ไม่พบเลขที่ ' + ref + ')');
    var row = rows[rowIdx].slice();
    var col = function (h) { return HEADERS.indexOf(h); };
    checkSite_(user, row[col('site')]);
    var str = function (x) { return x === undefined || x === null ? '' : String(x).trim().slice(0, 200); };
    REPAIR_FIELDS.forEach(function (h) {
      if (h === 'repair_by' || h === 'repair_type') row[col(h)] = str(form[h]);
      else { var n = parseNum_(form[h]); row[col(h)] = n === '' ? '' : n; }
    });
    if (form.fileData && form.fileName) {
      var url = saveAttachment_(form.fileData, form.fileName, form.fileType, { site: row[col('site')], ref: ref });
      var oldUrl = String(row[col('attachment_url')] || '').trim();
      row[col('attachment_url')] = oldUrl ? oldUrl + '\n' + url : url; // เก็บทุกไฟล์ ไม่ทับของเดิม
    }
    row[col('status')] = str(form.status) === 'ปิดงาน' ? 'ปิดงาน' : 'รอดำเนินการ';
    row[col('updated_at')] = fmtDateTime_(new Date());
    sh.getRange(rowIdx + 1, 1, 1, HEADERS.length).setValues([row]);
    return { ok: true, ref: ref, status: row[col('status')] };
  } finally {
    lock.releaseLock();
  }
}

// ---------- ครั้งแรก ----------
function setup() {
  var ss = ss_();
  var blank = ss.getSheetByName('Sheet1');
  if (!ss.getSheetByName(SHEET_INCIDENTS) && blank && blank.getLastRow() === 0) blank.setName(SHEET_INCIDENTS);
  var sh = ss.getSheetByName(SHEET_INCIDENTS) || ss.insertSheet(SHEET_INCIDENTS);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange('C:D').setNumberFormat('@'); // เก็บวันที่/เวลาเป็นข้อความ yyyy-mm-dd / HH:mm
  }
  var st = ss.getSheetByName(SHEET_SITES) || ss.insertSheet(SHEET_SITES);
  if (st.getLastRow() === 0) { st.appendRow(SITE_HEADERS); st.setFrozenRows(1); }
  syncSites_(st);
  var up = ss.getSheetByName(SHEET_UPLOADS) || ss.insertSheet(SHEET_UPLOADS);
  if (up.getLastRow() === 0) { up.appendRow(UPLOAD_HEADERS); up.setFrozenRows(1); }
  var us = ss.getSheetByName(SHEET_USERS) || ss.insertSheet(SHEET_USERS);
  if (us.getLastRow() === 0) {
    us.appendRow(USER_HEADERS);
    DEFAULT_ADMINS.forEach(function (a) { us.appendRow(a.concat([true])); });
    us.appendRow(['ตัวอย่าง-bpo@gmail.com', 'ตั้งรหัสผ่าน', 'BPO', 'user', 'เจ้าหน้าที่ BPO', false]);
    us.setFrozenRows(1);
    us.getRange('B:B').setNumberFormat('@');
  }
}

/**
 * ปิดงานทุกรายการที่มีอยู่ในชีต Incidents ตอนนี้ (รันครั้งเดียว)
 * สำรองชีตไว้ก่อนเป็น "Incidents_backup_<วันเวลา>" ถ้าต้องการย้อนกลับ ให้คัดลอกข้อมูลจากชีตสำรองกลับมา
 */
function closeAllExisting() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = getSheet_(SHEET_INCIDENTS);
    var stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyyMMdd_HHmm');
    sh.copyTo(ss_()).setName(SHEET_INCIDENTS + '_backup_' + stamp);
    var last = sh.getLastRow();
    if (last < 2) { Logger.log('ไม่มีรายการ'); return; }
    var sCol = HEADERS.indexOf('status') + 1, uCol = HEADERS.indexOf('updated_at') + 1;
    var st = sh.getRange(2, sCol, last - 1, 1).getValues();
    var up = sh.getRange(2, uCol, last - 1, 1).getValues();
    var now = fmtDateTime_(new Date()), n = 0;
    for (var i = 0; i < st.length; i++) {
      if (st[i][0] !== 'ปิดงาน') { st[i][0] = 'ปิดงาน'; up[i][0] = now; n++; }
    }
    sh.getRange(2, sCol, last - 1, 1).setValues(st);
    sh.getRange(2, uCol, last - 1, 1).setValues(up);
    Logger.log('ปิดงานเพิ่ม ' + n + ' รายการ (สำรองไว้ที่ชีต ' + SHEET_INCIDENTS + '_backup_' + stamp + ')');
  } finally {
    lock.releaseLock();
  }
}

// ---------- ย้ายข้อมูลเก่า ----------
/**
 * อ่านชีตคำตอบเดิมทุกนิคมฯ รวม "บันทึกข้อมูล" กับ "บันทึกรายละเอียด" ด้วยเลขอ้างอิง
 * ทำความสะอาดตัวเลข วันที่ (พ.ศ.→ค.ศ.) แล้วเขียนลงชีต Incidents
 * รันซ้ำได้: จะลบเฉพาะแถวที่ source = 'legacy' แล้วนำเข้าใหม่ (แถวที่กรอกจากเว็บไม่ถูกแตะ)
 */
function migrateLegacy() {
  setup();
  var sh = getSheet_(SHEET_INCIDENTS);
  var all = sh.getDataRange().getValues();
  var keep = [all[0]].concat(all.slice(1).filter(function (r) { return r[HEADERS.indexOf('source')] !== 'legacy'; }));
  var out = [];
  var usedRefs = {};
  var log = [];

  LEGACY.forEach(function (cfg) {
    var inc = cfg.incident ? readSheet_(cfg.incident) : [];
    var det = cfg.detail ? readSheet_(cfg.detail) : [];
    var bykey = {};
    var recs = [];

    inc.forEach(function (r) {
      var raw = pick_(r, ['เลขที่อ้างอิง']);
      if (!raw && !pick_(r, ['วันที่ท่อแตก'])) return;
      var k = refKey_(raw, cfg.site);
      var ts = parseDate_(pick_(r, ['Timestamp']));
      var d = parseDate_(pick_(r, ['วันที่ท่อแตก']));
      if (d && ts && d > ts) { // วัน/เดือนสลับ เช่น 12/5/2025 ที่กรอกก่อนวันเกิดเหตุ
        var sw = new Date(d.getFullYear(), d.getDate() - 1, d.getMonth() + 1);
        if (sw <= ts && d.getDate() <= 12) d = sw;
      }
      var cause = pick_(r, ['สาเหตุ']);
      var closedCell = pick_(r, ['ปิดงาน']);
      var rec = {
        site: cfg.site, legacy_ref: raw, _key: k,
        date: d ? fmtDate_(d) : '',
        time: parseTime_(pick_(r, ['เวลาที่ท่อแตก'])),
        location: pick_(r, ['สถานที่']),
        size_mm: parseNum_(pick_(r, ['ขนาดท่อ'])),
        material: normMaterial_(pick_(r, ['ชนิดของท่อ'])),
        repeat: /^เคย/.test(pick_(r, ['เคยมีการแตก'])) ? 'เคย' : 'ไม่เคย',
        repeat_count: parseNum_(pick_(r, ['รวมแตกครั้งนี้'])),
        cause: cause, cause_cat: categorizeCause(cause),
        fix: pick_(r, ['แนวทางแก้ไข']),
        budget: parseNum_(pick_(r, ['งบประมาณ'])),
        reporter: pick_(r, ['ชื่อพนักงาน']),
        status: closedCell === undefined ? '' : (String(closedCell).toUpperCase() === 'TRUE' ? 'ปิดงาน' : 'รอดำเนินการ'), // '' = ไม่ระบุ (ชีตเดิมไม่มีช่องปิดงาน)
        _hasClosedCol: closedCell !== undefined,
        created_at: ts ? fmtDateTime_(ts) : ''
      };
      if (rec.repeat === 'ไม่เคย') rec.repeat_count = '';
      recs.push(rec);
      if (k) bykey[k] = bykey[k] || rec;
    });

    det.forEach(function (r) {
      var raw = pick_(r, ['เลขที่อ้างอิง']);
      if (!raw) return;
      var k = refKey_(raw, cfg.site);
      var rec = bykey[k] || findLoose_(recs, k);
      if (!rec) { // มีแต่รายละเอียด ไม่มีบันทึกเหตุ
        var ts = parseDate_(pick_(r, ['Timestamp']));
        rec = { site: cfg.site, legacy_ref: raw, _key: k, date: '', status: '',
                cause_cat: 'อื่นๆ', created_at: ts ? fmtDateTime_(ts) : '',
                cause: '(ข้อมูลเก่ามีเฉพาะส่วนรายละเอียดค่าซ่อม)' };
        recs.push(rec);
        log.push(cfg.site + ': ' + raw + ' มีเฉพาะรายละเอียด');
      }
      rec.cost_material = parseNum_(pick_(r, ['ค่าวัสดุ']));
      rec.cost_labor = parseNum_(pick_(r, ['ค่าแรง']));
      rec.cost_equipment = parseNum_(pick_(r, ['อุปกรณ์']));
      rec.cost_other = parseNum_(pick_(r, ['อื่นๆ']));
      var by = pick_(r, ['ซ่อม/เปลี่ยน โดย']);
      rec.repair_by = /GUSCO/i.test(by) ? 'GUSCO' : (by ? 'ผู้รับเหมา' : '');
      rec.repair_type = pick_(r, ['เป็นการซ่อมใด']);
      rec.repair_hours = parseHours_(pick_(r, ['เวลาที่ใช้ในการซ่อม']));
      rec.water_loss_m3 = parseNum_(pick_(r, ['ปริมาณน้ำสูญเสีย']));
      rec.attachment_url = pick_(r, ['แนบไฟล์']);
      var dc = pick_(r, ['ปิดงาน']);
      if (String(dc).toUpperCase() === 'TRUE') rec.status = 'ปิดงาน';
      else if (!rec._hasClosedCol && rec.repair_type === 'ถาวร') rec.status = 'ปิดงาน';
    });

    recs.forEach(function (rec) {
      var ref = cleanRef_(rec._key, cfg.site, rec.legacy_ref, rec.date);
      var base = ref, n = 2;
      while (usedRefs[ref]) ref = base + '-' + (n++);
      usedRefs[ref] = true;
      rec.ref = ref;
      rec.source = 'legacy';
      rec.updated_at = fmtDateTime_(new Date());
      out.push(HEADERS.map(function (h) { return rec[h] === undefined ? '' : rec[h]; }));
    });
    log.push(cfg.site + ': บันทึกเหตุ ' + inc.length + ' แถว, รายละเอียด ' + det.length + ' แถว → ' + recs.length + ' รายการ');
  });

  var rows = keep.concat(out);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, HEADERS.length).setValues(rows);
  Logger.log(log.join('\n'));
  return log;
}

// ---------- หมวดสาเหตุ (ใช้ทั้งตอนย้ายข้อมูลและฝั่งหน้าเว็บ) ----------
function categorizeCause(text) {
  var t = String(text || '').toLowerCase();
  if (!t) return 'อื่นๆ';
  if (/ก่อสร้าง|รถ|แบ็กโฮ|แบคโฮ|hdd|เหยียบ|การไฟฟ้า|ผรม|อุบัติเหตุ/.test(t)) return 'บุคคลภายนอก/งานก่อสร้าง';
  if (/ดินทรุด|ทรุด|หิน|กดทับ|manhole|บิดตัว/.test(t)) return 'ดินทรุด/แรงกดทับ';
  if (/เชื่อม|ตะเข็บ/.test(t)) return 'รอยเชื่อมแตก';
  if (/ประตูน้ำ|วาล์ว|valve/.test(t)) return 'ประตูน้ำ/วาล์วชำรุด';
  if (/สามทาง|สตับ|stub|ข้อต่อ|ข้องอ|ข้อลด|ยีโบ|ประกับ|แคล้ม|แคลม|หน้าจาน|หน้าแปลน|น็อต|ปะเก็น|ประเก็น|เฟล็กซ์|flex/.test(t)) return 'ข้อต่อ/อุปกรณ์ต่อท่อชำรุด';
  if (/ผุ|สนิม|กัดกร่อน|กร่อน/.test(t)) return 'ท่อผุ/กัดกร่อน';
  if (/เสื่อม|อายุ|นาน|การใช้งาน/.test(t)) return 'เสื่อมสภาพตามอายุ';
  return 'อื่นๆ';
}

// ---------- ภายใน ----------
function getSheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) { setup(); sh = ss_().getSheetByName(name); }
  return sh;
}

function getSites_() {
  var sh = getSheet_(SHEET_SITES);
  var v = sh.getDataRange().getValues().slice(1);
  return v.filter(function (r) { return r[0] && r[2] !== false && String(r[2]).toUpperCase() !== 'FALSE'; })
    .map(function (r) {
      var lat = parseNum_(r[4]), lng = parseNum_(r[5]);
      return { code: String(r[0]).trim(), name: String(r[1] || '').trim(), province: String(r[3] || '').trim(),
        lat: lat === '' ? null : lat, lng: lng === '' ? null : lng };
    });
}

/** เติมหัวคอลัมน์/ชื่อนิคมฯ/จังหวัด/พิกัดที่ยังว่างในชีต Sites และเพิ่มรหัสที่ยังไม่มี (ไม่ทับค่าที่แก้เองไว้) */
function syncSites_(st) {
  st.getRange(1, 1, 1, SITE_HEADERS.length).setValues([SITE_HEADERS]);
  var v = st.getDataRange().getValues();
  DEFAULT_SITES.forEach(function (d) {
    var i = 1;
    while (i < v.length && String(v[i][0]).trim().toUpperCase() !== d[0]) i++;
    if (i >= v.length) { var nr = [d[0], d[1], true, d[2], d[3], d[4], d[5]]; st.appendRow(nr); v.push(nr); return; }
    var row = v[i].slice(0, SITE_HEADERS.length);
    while (row.length < SITE_HEADERS.length) row.push('');
    var fill = [[1, d[1]], [3, d[2]], [4, d[3]], [5, d[4]], [6, d[5]]];
    var changed = false;
    fill.forEach(function (f) { if (row[f[0]] === '' || row[f[0]] === null) { row[f[0]] = f[1]; changed = true; } });
    if (row[2] === '') { row[2] = true; changed = true; }
    if (changed) st.getRange(i + 1, 1, 1, SITE_HEADERS.length).setValues([row]);
  });
}

function getRecords_() {
  var sh = getSheet_(SHEET_INCIDENTS);
  var v = sh.getDataRange().getDisplayValues();
  var h = v[0];
  return v.slice(1).filter(function (r) { return r[0]; }).map(function (r) {
    var o = {};
    h.forEach(function (k, i) { o[k] = r[i]; });
    return o;
  });
}

function sanitize_(f) {
  var str = function (x) { return x === undefined || x === null ? '' : String(x).trim().slice(0, 1000); };
  var num = function (x) { var n = parseNum_(x); return n === '' ? '' : n; };
  var sites = getSites_().map(function (s) { return s.code; });
  var site = str(f.site);
  if (sites.indexOf(site) === -1) throw new Error('กรุณาเลือกหน่วยงานจากรายการ');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str(f.date))) throw new Error('กรุณาระบุวันที่เกิดเหตุ');
  var lat = num(f.lat), lng = num(f.lng);
  if (lat !== '' && (lat < 5 || lat > 21)) throw new Error('ละติจูดต้องอยู่ระหว่าง 5–21 (ประเทศไทย)');
  if (lng !== '' && (lng < 97 || lng > 106)) throw new Error('ลองจิจูดต้องอยู่ระหว่าง 97–106 (ประเทศไทย)');
  var cat = CAUSE_CATS.indexOf(str(f.cause_cat)) >= 0 ? str(f.cause_cat) : categorizeCause(f.cause);
  return {
    ref: str(f.ref), site: site, date: str(f.date), time: str(f.time), location: str(f.location),
    lat: lat, lng: lng, size_mm: num(f.size_mm), material: str(f.material),
    repeat: str(f.repeat) === 'เคย' ? 'เคย' : 'ไม่เคย', repeat_count: num(f.repeat_count),
    cause_cat: cat, cause: str(f.cause), fix: str(f.fix), budget: num(f.budget), reporter: str(f.reporter),
    repair_by: str(f.repair_by), repair_type: str(f.repair_type),
    cost_material: num(f.cost_material), cost_labor: num(f.cost_labor),
    cost_equipment: num(f.cost_equipment), cost_other: num(f.cost_other),
    repair_hours: num(f.repair_hours), water_loss_m3: num(f.water_loss_m3),
    status: str(f.status) === 'ปิดงาน' ? 'ปิดงาน' : 'รอดำเนินการ'
  };
}

function nextRef_(site, isoDate, rows) {
  var be = (Number(String(isoDate).slice(0, 4)) || new Date().getFullYear()) + 543;
  var re = new RegExp('^' + site + '-(\\d+)/' + be + '$');
  var max = 0;
  rows.forEach(function (r) { var m = String(r[0]).match(re); if (m) max = Math.max(max, Number(m[1])); });
  return site + '-' + ('00' + (max + 1)).slice(-3) + '/' + be;
}

function saveAttachment_(b64, name, type, rec) {
  var folder = attachFolder_(rec.site);
  var fileName = String(rec.ref).replace(/[\\/]/g, '-') + '_' + String(name).replace(/[\\/:*?"<>|]/g, '_');
  var file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(b64), type || 'application/octet-stream', fileName));
  if (SHARE_FILES_WITH_LINK) file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  getSheet_(SHEET_UPLOADS).appendRow([fmtDateTime_(new Date()), rec.site, rec.ref, String(name), file.getUrl(), 'webapp']);
  return file.getUrl();
}

/** โฟลเดอร์ "ไฟล์แนบท่อแตก/<รหัสหน่วยงาน>" ที่อยู่โฟลเดอร์เดียวกับชีต Pipe leak */
function attachFolder_(site) {
  var parents = DriveApp.getFileById(ss_().getId()).getParents();
  var base = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var sub = function (parent, nm) { var it = parent.getFoldersByName(nm); return it.hasNext() ? it.next() : parent.createFolder(nm); };
  return sub(sub(base, ATTACH_FOLDER_NAME), String(site || 'อื่นๆ'));
}

/** ลิงก์โฟลเดอร์ไฟล์แนบ (รันใน editor เพื่อดูว่าไฟล์อยู่ที่ไหน) */
function showUploadFolder() {
  var f = attachFolder_('BPO').getParents().next();
  Logger.log('ไฟล์แนบอยู่ที่: ' + f.getUrl());
}

/** รายการไฟล์ทั้งหมด: จากชีต Uploads + ลิงก์ไฟล์จากฟอร์มเดิมที่ย้ายมา */
function getUploads_(records) {
  var out = [], seen = {};
  var sh = ss_().getSheetByName(SHEET_UPLOADS);
  if (sh && sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, UPLOAD_HEADERS.length).getDisplayValues().forEach(function (r) {
      if (!r[4]) return;
      seen[r[4]] = true;
      out.push({ uploaded_at: r[0], site: r[1], ref: r[2], file_name: r[3], url: r[4], source: r[5] || 'webapp' });
    });
  }
  (records || []).forEach(function (rec) {
    String(rec.attachment_url || '').split(/[\s,]+/).forEach(function (u, i) {
      if (!/^https?:\/\//.test(u) || seen[u]) return;
      seen[u] = true;
      out.push({ uploaded_at: rec.date, site: rec.site, ref: rec.ref, file_name: 'ไฟล์จากฟอร์มเดิม' + (i ? ' ' + (i + 1) : ''), url: u, source: 'ฟอร์มเดิม' });
    });
  });
  return out;
}

function readSheet_(id) {
  var sh = SpreadsheetApp.openById(id).getSheets()[0];
  var v = sh.getDataRange().getDisplayValues();
  if (v.length < 2) return [];
  var h = v[0];
  return v.slice(1).map(function (r) { var o = {}; h.forEach(function (k, i) { o[k] = r[i]; }); return o; });
}

function pick_(row, keys) {
  for (var k in row) for (var i = 0; i < keys.length; i++) if (k.indexOf(keys[i]) >= 0) return String(row[k]).trim();
  return undefined;
}

/** "ฺBPO/SM30/68", "BPO-SM001-69", "SMK11/2568", "001/2568" → "BPO|30|68" */
function refKey_(raw, site) {
  var s = String(raw || '').toUpperCase().replace(/[^A-Z0-9\/\-]/g, ' ');
  var nums = s.match(/\d+/g) || [];
  if (!nums.length) return '';
  var yy = '';
  var last = nums[nums.length - 1];
  if (nums.length >= 2 && (last.length === 2 || last.length === 4) && /^(25)?6\d$/.test(last)) { yy = last.slice(-2); nums.pop(); }
  return site + '|' + Number(nums[0]) + '|' + yy; // เลขลำดับคือตัวเลขชุดแรก
}

function findLoose_(recs, key) {
  var p = key.split('|');
  for (var i = 0; i < recs.length; i++) {
    var q = String(recs[i]._key || '').split('|');
    if (q[0] === p[0] && q[1] === p[1] && (!p[2] || !q[2])) return recs[i];
  }
  return null;
}

function cleanRef_(key, site, raw, isoDate) {
  var p = String(key || '').split('|');
  var be = p[2] ? '25' + p[2] : (isoDate ? String(Number(String(isoDate).slice(0, 4)) + 543) : '????');
  if (p.length === 3 && p[1]) return site + '-' + ('00' + p[1]).slice(-3) + '/' + be;
  return site + '-' + String(raw || 'X').replace(/\s+/g, '');
}

function parseNum_(x) {
  if (x === undefined || x === null) return '';
  if (typeof x === 'number') return x;
  var m = String(x).replace(/,/g, '').match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : '';
}

function parseHours_(x) {
  var s = String(x || '');
  var h = s.match(/(\d+(?:\.\d+)?)\s*(ชม|ชั่วโมง)/), mi = s.match(/(\d+)\s*นาที/);
  if (h && mi) return Math.round((Number(h[1]) + Number(mi[1]) / 60) * 100) / 100;
  return parseNum_(s);
}

/** M/D/YYYY (รูปแบบที่ชีตแสดง) หรือ YYYY-MM-DD; ปี พ.ศ. แปลงเป็น ค.ศ. */
function parseDate_(x) {
  var s = String(x || '').trim();
  var m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  var y, mo, d;
  if (m) { mo = +m[1]; d = +m[2]; y = +m[3]; }
  else if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else return null;
  if (y > 2400) y -= 543;
  return new Date(y, mo - 1, d);
}

function parseTime_(x) {
  var m = String(x || '').match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?/i);
  if (!m) return '';
  var h = +m[1];
  if (m[3]) { var pm = m[3].toUpperCase() === 'PM'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return ('0' + h).slice(-2) + ':' + m[2];
}

function normMaterial_(x) {
  var s = String(x || '').toUpperCase();
  if (/HDPE|PE/.test(s)) return 'HDPE';
  if (/STEEL|เหล็ก|GS|GI/.test(s)) return 'Steel';
  if (/PVC/.test(s)) return 'PVC';
  if (/DI|DUCTILE/.test(s)) return 'DI';
  return x ? String(x) : '';
}

function fmtDate_(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function fmtDateTime_(d) { return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'); }

function ss_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}
