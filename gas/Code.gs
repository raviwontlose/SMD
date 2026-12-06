/**
 * SEVARTHI – Programme & Venue Management System
 * Google Apps Script Web App Backend (V8 Runtime)
 *
 * Deployment:
 * 1. Create a Google Sheet and open Extensions -> Apps Script.
 * 2. Paste this file into Code.gs.
 * 3. Run setupSheets() from the editor.
 * 4. Run createFirstAdmin('Admin Name', 'admin', 'admin@example.com', 'StrongPassword!') or use first-run setup.
 * 5. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 */

var SCHEMA_DEFINITIONS = {
  Users: [
    'User ID', 'Name', 'Email', 'Username', 'Password Hash', 'Password Salt',
    'Hash Iterations', 'Role', 'Active', 'Created At', 'Updated At', 'Last Login At'
  ],
  LoginAttempts: [
    'Attempt ID', 'Username', 'Failed Count', 'First Failed At', 'Locked Until', 'Last Attempt At'
  ],
  Sevarthis: [
    'Sevarthi ID', 'Name', 'Mobile', 'Active', 'Notes', 'Unavailable Dates JSON',
    'Created At', 'Updated At'
  ],
  Hosts: [
    'Host ID', 'Name', 'Mobile', 'Address Notes', 'Active', 'Created At', 'Updated At'
  ],
  Venues: [
    'Venue ID', 'Name', 'Area', 'Address', 'Contact Person', 'Google Maps URL',
    'Active', 'Created At', 'Updated At'
  ],
  AvKits: [
    'AV Kit ID', 'Name', 'Active', 'Notes', 'Created At', 'Updated At'
  ],
  ProgrammeTypes: [
    'Type ID', 'Code', 'Name', 'Daily Limit', 'Default Duration Mins', 'Active'
  ],
  Settings: [
    'Key', 'Value', 'Description', 'Updated At', 'Updated By'
  ],
  DailyCapacity: [
    'Date', 'Projector Count', 'APT Count', 'Total Count', 'Last Updated At'
  ],
  Bookings: [
    'Booking ID', 'Programme Type', 'Date', 'Start Time', 'End Time',
    'Venue ID', 'Venue Name', 'Area', 'Host ID', 'Host Name', 'Host Mobile',
    'Sevarthi POC ID', 'Sevarthi POC Name', 'Mahatma Coordinator',
    'Dinner Required', 'Notes', 'Status', 'CompletionStatus',
    'AV Kit ID', 'AV Kit Name', 'Exception Approved', 'Exception ID',
    'Idempotency Key', 'Expires At', 'Created By', 'Created At', 'Updated By', 'Updated At'
  ],
  BookingSevarthis: [
    'Allocation ID', 'Booking ID', 'Sevarthi ID', 'Sevarthi Name', 'Role Label',
    'Date', 'Start Time', 'End Time', 'Assigned By', 'Assigned At', 'Active'
  ],
  StatusHistory: [
    'History ID', 'Booking ID', 'Previous Status', 'New Status',
    'Previous CompletionStatus', 'New CompletionStatus', 'Reason', 'Changed By', 'Changed At'
  ],
  ExceptionApprovals: [
    'Exception ID', 'Booking ID', 'Request Type', 'Requested By', 'Requested At',
    'Reason', 'Payload JSON', 'Status', 'Reviewed By', 'Reviewed At', 'Decision Reason'
  ],
  AuditLogs: [
    'Audit ID', 'IST Timestamp', 'User ID', 'Name', 'Role',
    'Action', 'Entity Type', 'Entity ID', 'Summary', 'Details JSON'
  ],
  ProgrammeReports: [
    'Report ID', 'Booking ID', 'Programme Type', 'Date', 'Start Time', 'End Time',
    'Mahatma Coordinator', 'Venue ID', 'Male Attendance', 'Male Mumukshus',
    'Female Attendance', 'Female Mumukshus', 'Children Attendance',
    'Total Attendance', 'Total Mumukshus', 'Custom Fields JSON', 'Remarks',
    'Submitted By', 'Submitted At', 'Updated By', 'Updated At', 'Report Version'
  ],
  ProgrammeReportFields: [
    'Field ID', 'Programme Type', 'Label', 'Type', 'Required',
    'Display Order', 'Active', 'Dropdown Options JSON'
  ],
  ProgrammeReportHistory: [
    'History ID', 'Report ID', 'Booking ID', 'Previous Version', 'Updated Version',
    'Previous Data JSON', 'Updated Data JSON', 'Changed By', 'Changed At', 'Change Reason'
  ]
};

var DEFAULT_SETTINGS = [
  ['max_projector_per_day', '2', 'Maximum Projector Show bookings allowed per day'],
  ['max_apt_per_day', '1', 'Maximum APT Satsang bookings allowed per day'],
  ['max_total_per_day', '3', 'Maximum total programme bookings allowed per day'],
  ['av_transfer_buffer_mins', '60', 'Minimum buffer minutes required to transfer an AV Kit between venues'],
  ['reservation_expiry_hours', '48', 'Hours before unconfirmed Reserved booking expires'],
  ['sevarthi_weekly_warn_limit', '3', 'Weekly assignment count threshold for Sevarthi workload warning'],
  ['sevarthi_consecutive_days_warn', '3', 'Consecutive working days threshold for Sevarthi burden warning'],
  ['whatsapp_template_sevarthi', 'Jai Sachidanand {{sevarthiName}},\nProgramme: {{programmeType}}\nDate: {{date}}\nTime: {{startTime}} to {{endTime}}\nVenue: {{venueName}}, {{area}}\nHost: {{hostName}} ({{hostMobile}})\nSevarthi POC: {{pocName}}', 'Individual Sevarthi assignment WhatsApp template'],
  ['whatsapp_template_daily', 'Daily Programme Schedule ({{date}}):\n{{scheduleLines}}', 'Combined daily schedule WhatsApp template'],
  ['whatsapp_template_host', 'Jai Sachidanand {{hostName}},\nYour {{programmeType}} is {{status}}.\nDate: {{date}}\nTime: {{startTime}} to {{endTime}}\nVenue: {{venueName}}, {{area}}\nSevarthi POC: {{pocName}}\nAV Kit: {{avKitName}}', 'Host confirmation WhatsApp template'],
  ['whatsapp_template_apt_report', 'Aptputra Satsang\nDate: {{date}}\nTime: {{timeRange}}\nMahatma: {{mahatma}}\nVenue: {{venue}}\nAttendance Details:\nMale: {{male}} ({{maleMumukshus}})\nFemale: {{female}} ({{femaleMumukshus}})\nChildren: {{children}}\nTotal Attendance: {{total}}\nTotal Mumukshus: {{totalMumukshus}}', 'APT Satsang attendance report WhatsApp template']
];

var DEFAULT_PROJECTOR_FIELDS = [
  ['PRF_PROJ_TOPIC', 'PROJECTOR_SHOW', 'Additional Programme Information', 'Multiline', false, 1, true, '[]'],
  ['PRF_PROJ_MUMUKSHU_COUNT', 'PROJECTOR_SHOW', 'Mumukshu Attendance Note', 'Text', false, 2, true, '[]'],
  ['PRF_PROJ_AV_QUALITY', 'PROJECTOR_SHOW', 'AV Equipment Check', 'Dropdown', false, 3, true, '["Smooth","Minor Issue","Needs Maintenance"]']
];

var SESSION_DURATION_MS = 12 * 60 * 60 * 1000;
var LOCKOUT_DURATION_MS = 15 * 60 * 1000;
var MAX_FAILED_ATTEMPTS = 5;
var HASH_ITERATIONS = 10000;
var DASHBOARD_CACHE_KEY = 'SEVARTHI_DASH_VER';

// ======================== SETUP & MIGRATION ========================

function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var now = nowIstIso();

  Object.keys(SCHEMA_DEFINITIONS).forEach(function(sheetName) {
    var expectedHeaders = SCHEMA_DEFINITIONS[sheetName];
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    } else {
      var lastCol = sheet.getLastColumn();
      if (lastCol === 0) {
        sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      } else {
        var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
          return String(h || '').trim();
        });
        var missing = expectedHeaders.filter(function(h) {
          return existingHeaders.indexOf(h) === -1;
        });
        if (missing.length > 0) {
          sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
        }
      }
    }
  });

  // Seed ProgrammeTypes idempotently
  var ptSheet = ss.getSheetByName('ProgrammeTypes');
  if (ptSheet.getLastRow() <= 1) {
    ptSheet.appendRow(['PT_PROJ', 'PROJECTOR_SHOW', 'Projector Show', 2, 90, true]);
    ptSheet.appendRow(['PT_APT', 'APT_SATSANG', 'APT Satsang', 1, 60, true]);
  }

  // Seed AvKits (AV Kit 1..3) idempotently
  var avSheet = ss.getSheetByName('AvKits');
  if (avSheet.getLastRow() <= 1) {
    avSheet.appendRow(['AVK_1', 'AV Kit 1', true, 'Primary Projector & Sound Kit', now, now]);
    avSheet.appendRow(['AVK_2', 'AV Kit 2', true, 'Secondary Portable AV Kit', now, now]);
    avSheet.appendRow(['AVK_3', 'AV Kit 3', true, 'Reserve / Satsang AV Kit', now, now]);
  }

  // Seed Settings idempotently (only missing keys)
  var settingsRows = readSheetObjects(ss, 'Settings');
  var existingKeys = {};
  settingsRows.forEach(function(r) { existingKeys[r['Key']] = true; });
  var settingsSheet = ss.getSheetByName('Settings');
  DEFAULT_SETTINGS.forEach(function(item) {
    if (!existingKeys[item[0]]) {
      settingsSheet.appendRow([item[0], item[1], item[2], now, 'SYSTEM']);
    }
  });

  // Seed Projector Show custom report fields idempotently
  var prfSheet = ss.getSheetByName('ProgrammeReportFields');
  if (prfSheet.getLastRow() <= 1) {
    DEFAULT_PROJECTOR_FIELDS.forEach(function(row) {
      prfSheet.appendRow(row);
    });
  }

  // Ensure signing secret exists in Script Properties
  ensureSigningSecret();
  invalidateDashboardCache();

  return { ok: true, data: { initializedAt: now, sheets: Object.keys(SCHEMA_DEFINITIONS).length } };
}

function createFirstAdmin(name, username, email, password) {
  setupSheets();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var users = readSheetObjects(ss, 'Users');
  var hasAdmin = users.some(function(u) {
    return String(u['Role']).toUpperCase() === 'ADMIN';
  });
  if (hasAdmin) {
    return { ok: true, data: { created: false, message: 'An admin account already exists.' } };
  }
  var cleanUsername = String(username || '').trim().toLowerCase();
  var cleanName = String(name || '').trim();
  var cleanEmail = String(email || '').trim().toLowerCase();
  var rawPassword = String(password || '');
  if (!cleanName || !cleanUsername || rawPassword.length < 8) {
    return fail('VALIDATION_ERROR', 'Name, username, and password (min 8 chars) are required.');
  }
  var now = nowIstIso();
  var salt = generateSalt();
  var hash = hashPassword(rawPassword, salt, HASH_ITERATIONS);
  var userId = generateId('USR');

  appendRowByHeaders(ss, 'Users', {
    'User ID': userId,
    'Name': cleanName,
    'Email': cleanEmail,
    'Username': cleanUsername,
    'Password Hash': hash,
    'Password Salt': salt,
    'Hash Iterations': HASH_ITERATIONS,
    'Role': 'ADMIN',
    'Active': true,
    'Created At': now,
    'Updated At': now,
    'Last Login At': ''
  });

  writeAuditLog(ss, { userId: userId, name: cleanName, role: 'ADMIN' }, 'ADMIN_BOOTSTRAP', 'User', userId, 'First admin account created: ' + cleanUsername, { username: cleanUsername });
  return { ok: true, data: { created: true, userId: userId, username: cleanUsername } };
}

/**
 * Idempotent helper to populate the 15 December 2026 Sola & Thaltej programme schedule rows
 * into the active Google Sheet. Safe to re-run (deduplicated via Idempotency Key).
 */
function seedDecember2026Schedule() {
  setupSheets();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var users = readSheetObjects(ss, 'Users');
  if (users.length === 0) {
    createFirstAdmin('System Administrator', 'admin', 'admin@sevarthi.org', 'Admin@1234');
    users = readSheetObjects(ss, 'Users');
  }
  var adminRow = users.filter(function(u) { return String(u['Role']).toUpperCase() === 'ADMIN' && toBool(u['Active']); })[0] || users[0];
  var actor = { userId: adminRow['User ID'], username: adminRow['Username'], name: adminRow['Name'], role: 'ADMIN' };

  var sevarthis = readSheetObjects(ss, 'Sevarthis');
  var sevByName = {};
  sevarthis.forEach(function(s) { sevByName[String(s['Name']).trim().toLowerCase()] = s['Sevarthi ID']; });
  var hosts = readSheetObjects(ss, 'Hosts');
  var hostByKey = {};
  hosts.forEach(function(h) { hostByKey[(String(h['Name']).trim() + '|' + String(h['Mobile']).trim()).toLowerCase()] = h['Host ID']; });
  var venues = readSheetObjects(ss, 'Venues');
  var venueByName = {};
  venues.forEach(function(v) { venueByName[String(v['Name']).trim().toLowerCase()] = v['Venue ID']; });

  function ensureSev(name, mobile, notes) {
    var key = String(name).trim().toLowerCase();
    if (sevByName[key]) return sevByName[key];
    var r = handleSaveSevarthi(ss, actor, { name: name, mobile: String(mobile || '').trim() || 'Pending', notes: notes || '', active: true });
    if (r.ok && r.data && r.data.sevarthiId) sevByName[key] = r.data.sevarthiId;
    return sevByName[key] || '';
  }

  function ensureHst(name, mobile, notes) {
    var key = (String(name).trim() + '|' + String(mobile).trim()).toLowerCase();
    if (hostByKey[key]) return hostByKey[key];
    var r = handleSaveHost(ss, actor, { name: name, mobile: mobile, addressNotes: notes || '', active: true });
    if (r.ok && r.data && r.data.hostId) hostByKey[key] = r.data.hostId;
    return hostByKey[key] || '';
  }

  function ensureVen(name, area, address, contactPerson, mapsUrl) {
    var key = String(name).trim().toLowerCase();
    if (venueByName[key]) return venueByName[key];
    var r = handleSaveVenue(ss, actor, { name: name, area: area, address: address, contactPerson: contactPerson, googleMapsUrl: mapsUrl, active: true });
    if (r.ok && r.data && r.data.venueId) venueByName[key] = r.data.venueId;
    return venueByName[key] || '';
  }

  var rosterSevarthis = [
    { name: 'Aaryan Hemnani YMBA', mobile: 'Pending', notes: 'Group: YMBA | On-site Sevarthi Roster' },
    { name: 'Ajay Chavda MBA Ahd', mobile: 'Pending', notes: 'Group: MBA Ahd | On-site Sevarthi Roster' },
    { name: 'Bhavsar Mrugesh MBA AMBA', mobile: '9998204207', notes: 'Group: MBA AMBA | Show POC (present at programme)' },
    { name: 'Chirag Patel Ahmd MHT DBF', mobile: 'Pending', notes: 'Group: Ahmd MHT DBF | On-site Sevarthi Roster' },
    { name: 'Dhruv Mehta AMBA', mobile: 'Pending', notes: 'Group: AMBA | On-site Sevarthi Roster' },
    { name: 'Dishantbhai MBA Ahd', mobile: 'Pending', notes: 'Group: MBA Ahd | On-site Sevarthi Roster' },
    { name: 'Heet Doshi MBA Bglr', mobile: 'Pending', notes: 'Group: MBA Bglr | On-site Sevarthi Roster' },
    { name: 'Krutarth Patel MBA AMBA', mobile: 'Pending', notes: 'Group: MBA AMBA | On-site Sevarthi Roster' },
    { name: 'Kuldip Barot MBA', mobile: 'Pending', notes: 'Group: MBA | On-site Sevarthi Roster' },
    { name: 'Kunal Sali', mobile: 'Pending', notes: 'On-site Sevarthi Roster' },
    { name: 'Maulikbhai MBA AMBA', mobile: 'Pending', notes: 'Group: MBA AMBA | On-site Sevarthi Roster' },
    { name: 'Neel Chotaliya YMBA', mobile: 'Pending', notes: 'Group: YMBA | On-site Sevarthi Roster' },
    { name: 'Neel Patel MBA AMBA', mobile: '7600452074', notes: 'Group: MBA AMBA | Show POC (present at programme)' },
    { name: 'Nilesh Khatri', mobile: 'Pending', notes: 'On-site Sevarthi Roster' },
    { name: 'Parikshit Patwari', mobile: 'Pending', notes: 'On-site Sevarthi Roster' },
    { name: 'Prince MBA AMBA Ahmd', mobile: 'Pending', notes: 'Group: MBA AMBA Ahmd | On-site Sevarthi Roster' },
    { name: 'Pritesh Nagar MBA Ahd', mobile: '7863818947', notes: 'Group: MBA Ahd | Show POC (present at programme)' },
    { name: 'Rahulbhai AMBA', mobile: 'Pending', notes: 'Group: AMBA | On-site Sevarthi Roster' },
    { name: 'Sujal K Baranda AMBA', mobile: 'Pending', notes: 'Group: AMBA | On-site Sevarthi Roster' },
    { name: 'Surya MBA AMBA', mobile: 'Pending', notes: 'Group: MBA AMBA | On-site Sevarthi Roster' },
    { name: 'Ravi Dave', mobile: '7567713898', notes: 'Show POC (present at programme)' }
  ];
  rosterSevarthis.forEach(function(s) { ensureSev(s.name, s.mobile, s.notes); });

  var rows = [
    { sr: 1, programmeType: 'APT_SATSANG', area: 'Sola', sevarthiPoc: 'Bhargavbhai Shah', hostName: 'Ashish Desai', hostMobile: '9925387490', venueName: 'Shivam Residency (E-302)', address: 'E-302, શિવમ રેસીડેન્સી ગણેશ મેરીડીયન ની પાછળ, વિશ્વાસ સીટી 1, એસ જી હાઇવે, સોલા 380061', mapsUrl: 'https://maps.app.goo.gl/qmrH8Zm2KCdq1UXn7', showPocName: 'Neel Patel MBA AMBA', showPocMobile: '7600452074', date: '2026-12-05', startTime: '20:30', endTime: '22:00', dinnerRequired: true, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 2, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Bhaveshbhai Patel', hostName: 'Bhaveshbhai Patel', hostMobile: '9426177511', venueName: 'Nilgiri Apartment (Common Plot)', address: 'કોમન પ્લોટ, નીલગીરી એપાર્ટમેન્ટ, સુદર્શન પ્રાઇમ ની સામે, સાઈબાબા મંદિરની પાસે, સોલા ભાગવત રોડ, સોલા 380061', mapsUrl: 'https://maps.app.goo.gl/Yf58mhoNuEBPoeZJA', showPocName: 'Bhavsar Mrugesh MBA AMBA', showPocMobile: '9998204207', date: '2026-12-05', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_2', confirmImmediately: true, timePending: false },
    { sr: 3, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Janakbhai Panchal', hostName: 'Janakbhai Panchal', hostMobile: '9979877741', venueName: 'Om Sky Flat', address: 'ઓમ સ્કાય ફ્લેટ, અનુષ્ઠાન બંગલો એ બાજુ મા, રેલવે ટ્રેક પાસે, સોલા, સાયન્સ સિટી.', mapsUrl: 'https://maps.app.goo.gl/x4nE8gym3tugZYL57', showPocName: 'Pritesh Nagar MBA Ahd', showPocMobile: '7863818947', date: '2026-12-05', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_3', confirmImmediately: true, timePending: false },
    { sr: 4, programmeType: 'PROJECTOR_SHOW', area: 'Thaltej', sevarthiPoc: 'Suresh bhai Patel', hostName: 'Dineshbhai Thakkar', hostMobile: '9825288117', venueName: 'Shivganesh-1', address: 'શિવગણેશ-1, ઝાયડસ હોસ્પિટલ રોડ, થલતેજ, અમદાવાદ', mapsUrl: 'https://maps.app.goo.gl/dZx7rSxVPhJc5YL48?g_st=iw', showPocName: 'Ravi Dave', showPocMobile: '7567713898', date: '2026-12-06', startTime: '20:00', endTime: '21:30', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 7, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Vijay Patel', hostMobile: '9375560600', venueName: 'Sagar Sangeet Complex 2', address: 'સાગર સંગીત કોમ્પ્લેક્સ 2, સાગર સંગીત ચાર રસ્તા, રિલાયન્સ માર્ટ પાસે, સાયન્સ સિટી', mapsUrl: 'https://maps.app.goo.gl/WABX5fvLbcBXP5kA8', showPocName: 'Neel Patel MBA AMBA', showPocMobile: '7600452074', date: '2026-12-07', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 8, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Vikas Patel', hostMobile: '9726960239', venueName: 'Serenity Lavish Apartment', address: 'સેરેનિટી લેવિશ એપાર્ટમેન્ટ, કેપિટલ-૨ ની સામે, સાયન્સ સિટી મેઈન રોડ', mapsUrl: 'https://maps.app.goo.gl/fvU5Mx5wDxcTQLQR6', showPocName: 'Neel Patel MBA AMBA', showPocMobile: '7600452074', date: '2026-12-10', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 14, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Amrutbhai K. Patel', hostName: 'Kanubhai Patel', hostMobile: '9725066050', venueName: 'Satva Apartment', address: 'સત્વ એપાર્ટમેન્ટ, સામે. શાલિન હોસ્પિટલ, સાયન્સ સિટી, સોલા', mapsUrl: 'https://maps.app.goo.gl/Q4Jmef1GpwYDN16w7', showPocName: '', showPocMobile: '', date: '2026-12-10', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_2', confirmImmediately: true, timePending: false },
    { sr: 9, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Mayur Patel', hostMobile: '9426617464', venueName: 'Sagar Sangeet - 3', address: 'સાગર સંગીત - ૩, મારુતિ વર્કશોપ પાસે, સોલા સાયન્સ સિટી રોડ', mapsUrl: 'https://maps.app.goo.gl/icQAC4R2btaxe9ZS8', showPocName: '', showPocMobile: '', date: '2026-12-11', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 13, programmeType: 'APT_SATSANG', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Hashmukh Patel', hostMobile: '9427601910', venueName: 'Hir Asha Apartments', address: 'હિર આશા એપાર્ટમેન્ટ્સ, સાગર સંગીત કોમ્પ્લેક્સની સામે, સોલા ગામ પાસે', mapsUrl: 'https://maps.app.goo.gl/72md3ZZHy5TMHtZn8', showPocName: '', showPocMobile: '', date: '2026-12-11', startTime: '20:45', endTime: '22:15', dinnerRequired: false, avKitId: 'AVK_2', confirmImmediately: true, timePending: false, allowOverlapException: true },
    { sr: 15, programmeType: 'APT_SATSANG', area: 'Sola', sevarthiPoc: 'Vijay Modi', hostName: 'Gandhi Saheb', hostMobile: '6352526478', venueName: 'Suramya Gold Flat', address: 'સુરમ્ય ગોલ્ડ ફ્લેટ, પંચામૃત બંગલાની બાજુમાં, સાયન્સ સિટી, સોલા', mapsUrl: 'https://maps.app.goo.gl/4SSxf4dvorNGPc6D9', showPocName: '', showPocMobile: '', date: '2026-12-12', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 10, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Rajeshbhai P Patel', hostName: 'Parthiv Patel', hostMobile: '9426518394', venueName: 'Oram Sky', address: 'ઓરમ સ્કાય, સિલ્વર રેસિડેન્સીની પાછળ, એમ્પાયર બિઝનેસ હબની સામે, સાયન્સ સિટી રોડ, સોલા, અમદાવાદ', mapsUrl: 'https://maps.app.goo.gl/Adnec1Ra8bcxFuvt5', showPocName: '', showPocMobile: '', date: '2026-12-12', startTime: '20:00', endTime: '21:30', dinnerRequired: false, avKitId: 'AVK_2', confirmImmediately: true, timePending: false },
    { sr: 6, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Bhavesh Patel', hostName: 'Sanjay Raval', hostMobile: '9712075566', venueName: 'Viva Savoy', address: 'વિવા સવોય, ભાગવત વિદ્યાપીઠની પાછળ, સપ્તપદી પાર્ટી પ્લોટ પાસે, સોલા ભાગવત, સોલા-380060', mapsUrl: 'https://maps.app.goo.gl/u1XNeHbbkf9ahAYi8?g_st=iw', showPocName: '', showPocMobile: '', date: '2026-12-12', startTime: '20:00', endTime: '21:30', dinnerRequired: false, avKitId: 'AVK_3', confirmImmediately: true, timePending: false },
    { sr: 11, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Jashvant Patel', hostMobile: '9908396706', venueName: 'Park View Eden', address: 'પાર્ક વ્યૂ ઈડન, શાલિન હોસ્પિટલની સામે, સોલા સાયન્સ સિટી રોડ', mapsUrl: 'https://maps.app.goo.gl/xosu9DmS1aZrLBo77', showPocName: '', showPocMobile: '', date: '2026-12-17', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false },
    { sr: 12, programmeType: 'PROJECTOR_SHOW', area: 'Sola', sevarthiPoc: 'Navin bhai Oza', hostName: 'Alpesh Desai', hostMobile: '9909034030', venueName: 'Everest Empire Apartments', address: 'એવરેસ્ટ એમ્પાયર એપાર્ટમેન્ટ્સ, 42 પાર્કવ્યૂની સામે, સાયન્સ સિટી', mapsUrl: 'https://maps.app.goo.gl/GqP76DUxSezVswZG9', showPocName: '', showPocMobile: '', date: '2026-12-19', startTime: '20:30', endTime: '22:00', dinnerRequired: false, avKitId: '', confirmImmediately: false, timePending: true },
    { sr: 5, programmeType: 'PROJECTOR_SHOW', area: 'Thaltej', sevarthiPoc: 'Suresh bhai Patel', hostName: 'Ashvin Patel', hostMobile: '9879313930', venueName: 'Shivganesh-2', address: 'શિવગણેશ-2, ઝાયડસ હોસ્પિટલ રોડ, થલતેજ, અમદાવાદ', mapsUrl: 'https://maps.app.goo.gl/UnjzL8StkFEvM3sM6?g_st=iw', showPocName: '', showPocMobile: '', date: '2026-12-20', startTime: '20:15', endTime: '21:45', dinnerRequired: false, avKitId: 'AVK_1', confirmImmediately: true, timePending: false }
  ];

  var inserted = 0;
  rows.forEach(function(r) {
    var venueId = ensureVen(r.venueName, r.area, r.address, r.hostName, r.mapsUrl);
    var hostId = ensureHst(r.hostName, r.hostMobile, r.venueName + ', ' + r.area);
    var pocMobile = r.sevarthiPoc === r.hostName ? r.hostMobile : 'Pending';
    var pocId = ensureSev(r.sevarthiPoc, pocMobile, 'Sevarthi POC (' + r.area + ')');
    var showPocId = r.showPocName ? ensureSev(r.showPocName, r.showPocMobile, 'Show POC (present at programme)') : '';

    var notes = ['SR #' + r.sr, 'Sevarthi POC: ' + r.sevarthiPoc];
    notes.push(r.showPocName ? ('Show POC: ' + r.showPocName + ' (' + r.showPocMobile + ')') : 'Show POC: To be assigned');
    if (r.timePending) notes.push('Flyer Time: Pending (tentative 08:30 - 10:00 PM)');
    if (r.programmeType === 'APT_SATSANG') notes.push('Dinner: ' + (r.dinnerRequired ? 'Yes' : 'No/Pending'));

    var createRes = handleCreateBooking(ss, actor, {
      idempotencyKey: 'DEC2026_SR_' + r.sr,
      programmeType: r.programmeType,
      date: r.date,
      startTime: r.startTime,
      endTime: r.endTime,
      venueId: venueId,
      hostId: hostId,
      sevarthiPocId: r.allowOverlapException ? '' : pocId,
      avKitId: r.avKitId,
      dinnerRequired: r.dinnerRequired,
      notes: notes.join(' | '),
      confirmImmediately: r.confirmImmediately
    });
    if (createRes.ok && createRes.data && !createRes.data.deduplicated) {
      inserted++;
      var bookingId = createRes.data.booking.bookingId;
      if (r.allowOverlapException) {
        var excRes = handleRequestException(ss, actor, {
          bookingId: bookingId,
          requestType: 'SEVARTHI_CONFLICT',
          reason: 'SR #' + r.sr + ': ' + r.sevarthiPoc + ' coordinates two overlapping Dec 11 Sola programmes pending on-site Show POC assignment.'
        });
        if (excRes.ok && excRes.data && excRes.data.exceptionId) {
          handleDecideException(ss, actor, {
            exceptionId: excRes.data.exceptionId,
            decision: 'Approved',
            decisionReason: 'Approved coordinator overlap; assign on-site Show POC before Dec 11.'
          });
        }
        handleSaveAllocation(ss, actor, {
          bookingId: bookingId,
          avKitId: r.avKitId,
          sevarthis: [{ sevarthiId: pocId, roleLabel: 'POC' }]
        });
      } else if (showPocId) {
        handleSaveAllocation(ss, actor, {
          bookingId: bookingId,
          avKitId: r.avKitId,
          sevarthis: [
            { sevarthiId: pocId, roleLabel: 'POC' },
            { sevarthiId: showPocId, roleLabel: 'Support' }
          ]
        });
      }

      if (r.sr === 1) {
        handleSubmitReport(ss, actor, {
          bookingId: bookingId,
          date: '2026-12-05',
          startTime: '21:00',
          endTime: '22:00',
          mahatmaCoordinator: 'Bhargav Shah',
          venueId: venueId,
          maleAttendance: 44,
          maleMumukshus: 38,
          femaleAttendance: 46,
          femaleMumukshus: 36,
          childrenAttendance: 2,
          remarks: 'Brothers: 44 (38 Mumukshu / 6 Mahatma) | Sisters: 46 (36 Mumukshu / 10 Mahatma) | Children: 2 | Total Mumukshu: 74 | Total Mahatma: 16* | Total Attendance: 92'
        });
      } else if (r.sr === 2) {
        handleSubmitReport(ss, actor, {
          bookingId: bookingId,
          date: '2026-12-05',
          startTime: '20:30',
          endTime: '22:00',
          mahatmaCoordinator: 'Bhaveshbhai Patel',
          venueId: venueId,
          maleAttendance: 20,
          maleMumukshus: 17,
          femaleAttendance: 31,
          femaleMumukshus: 28,
          childrenAttendance: 3,
          customFields: {
            PRF_PROJ_TOPIC: 'Projector Show at Nilgiri Apartment, Sola (Aptaputra / Mahatma: —)',
            PRF_PROJ_MUMUKSHU_COUNT: '48 Mumukshus (17 Male + 28 Female + 3 Children) | Total Mahatma: 6 (3M / 3F)',
            PRF_PROJ_AV_QUALITY: 'Smooth'
          },
          remarks: 'Brothers: 20 (17 Mumukshu / 3 Mahatma) | Sisters: 31 (28 Mumukshu / 3 Mahatma) | Children: 3 (3 Mumukshu) | Total Mumukshu: 48 | Total Mahatma: 6 | Total Attendance: 54'
        });
      } else if (r.sr === 3) {
        handleSubmitReport(ss, actor, {
          bookingId: bookingId,
          date: '2026-12-05',
          startTime: '20:30',
          endTime: '22:00',
          mahatmaCoordinator: 'Janakbhai Panchal',
          venueId: venueId,
          maleAttendance: 13,
          maleMumukshus: 7,
          femaleAttendance: 26,
          femaleMumukshus: 18,
          childrenAttendance: 2,
          customFields: {
            PRF_PROJ_TOPIC: 'Projector Show at Om Sky Flat, Sola (Aptaputra / Mahatma: —)',
            PRF_PROJ_MUMUKSHU_COUNT: '27 Mumukshus (7 Male + 18 Female + 2 Children) | Total Mahatma: 14 (6M / 8F)',
            PRF_PROJ_AV_QUALITY: 'Smooth'
          },
          remarks: 'Brothers: 13 (7 Mumukshu / 6 Mahatma) | Sisters: 26 (18 Mumukshu / 8 Mahatma) | Children: 2 (2 Mumukshu) | Total Mumukshu: 27 | Total Mahatma: 14 | Total Attendance: 41'
        });
      }
    }
  });

  return ok({ inserted: inserted, totalRows: rows.length });
}

// ======================== HTTP HANDLERS ========================

function doGet(e) {
  return jsonResponse({
    ok: true,
    data: {
      service: 'SEVARTHI Programme & Venue Management System',
      status: 'healthy',
      timestamp: nowIstIso()
    }
  });
}

function doPost(e) {
  try {
    var bodyText = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var req = JSON.parse(bodyText);
    var action = String(req.action || '').trim();
    var token = req.token ? String(req.token) : '';
    var payload = req.payload || {};

    var result = dispatchAction(action, token, payload);
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse(fail('BAD_REQUEST', 'Malformed request payload.'));
  }
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ok(data) {
  return { ok: true, data: data };
}

function fail(code, message) {
  return { ok: false, error: { code: code, message: message } };
}

// ======================== ROUTER & AUTH ========================

function dispatchAction(action, token, payload) {
  if (!action) return fail('BAD_REQUEST', 'Action is required.');

  if (action === 'health') {
    return ok({ status: 'healthy', timestamp: nowIstIso() });
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();

  if (action === 'auth.bootstrapStatus') {
    var usersSheet = ss.getSheetByName('Users');
    var needsBootstrap = !usersSheet || usersSheet.getLastRow() <= 1;
    return ok({ needsBootstrap: needsBootstrap });
  }

  if (action === 'auth.bootstrapAdmin') {
    return withLock(function() {
      var users = ss.getSheetByName('Users') ? readSheetObjects(ss, 'Users') : [];
      if (users.length > 0) {
        return fail('FORBIDDEN', 'Bootstrap is closed because users already exist.');
      }
      return createFirstAdmin(payload.name, payload.username, payload.email, payload.password);
    });
  }

  if (action === 'auth.login') {
    return withLock(function() {
      return handleLogin(ss, payload);
    });
  }

  // Every other endpoint requires a valid session
  var authResult = authenticateToken(ss, token);
  if (!authResult.ok) return authResult;
  var actor = authResult.data;

  switch (action) {
    case 'auth.logout':
      writeAuditLog(ss, actor, 'LOGOUT', 'User', actor.userId, 'User logged out', {});
      return ok({ loggedOut: true });

    case 'auth.me':
      return ok({ user: actor });

    // Users (ADMIN only)
    case 'users.list':
      return requireRole(actor, ['ADMIN'], function() { return handleListUsers(ss); });
    case 'users.create':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleCreateUser(ss, actor, payload); }); });
    case 'users.update':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleUpdateUser(ss, actor, payload); }); });
    case 'users.resetPassword':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleResetPassword(ss, actor, payload); }); });

    // Masters
    case 'masters.getAll':
      return handleGetAllMasters(ss, payload);
    case 'sevarthis.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveSevarthi(ss, actor, payload); }); });
    case 'sevarthis.history':
      return handleSevarthiHistory(ss, payload);
    case 'hosts.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveHost(ss, actor, payload); }); });
    case 'venues.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveVenue(ss, actor, payload); }); });
    case 'avKits.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveAvKit(ss, actor, payload); }); });
    case 'programmeTypes.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveProgrammeType(ss, actor, payload); }); });

    // Settings
    case 'settings.get':
      return handleGetSettings(ss);
    case 'settings.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveSettings(ss, actor, payload); }); });

    // Bookings
    case 'bookings.list':
      return handleListBookings(ss, payload);
    case 'bookings.get':
      return handleGetBooking(ss, payload);
    case 'bookings.validate':
      return handleValidateBooking(ss, payload);
    case 'bookings.create':
      return withLock(function() { return handleCreateBooking(ss, actor, payload); });
    case 'bookings.update':
      return withLock(function() { return handleUpdateBooking(ss, actor, payload); });
    case 'bookings.confirm':
      return withLock(function() { return handleConfirmBooking(ss, actor, payload); });
    case 'bookings.cancel':
      return withLock(function() { return handleCancelBooking(ss, actor, payload); });
    case 'bookings.reject':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleRejectBooking(ss, actor, payload); }); });

    // Allocations
    case 'allocations.options':
      return handleAllocationOptions(ss, payload);
    case 'allocations.save':
      return withLock(function() { return handleSaveAllocation(ss, actor, payload); });
    case 'allocations.avSchedule':
      return handleAvSchedule(ss, payload);

    // Exceptions
    case 'exceptions.list':
      return handleListExceptions(ss, actor, payload);
    case 'exceptions.request':
      return withLock(function() { return handleRequestException(ss, actor, payload); });
    case 'exceptions.verify':
      return requireRole(actor, ['ADMIN'], function() { return handleVerifyException(ss, payload); });
    case 'exceptions.decide':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleDecideException(ss, actor, payload); }); });

    // Programme Reports & Templates
    case 'reports.templates.list':
      return handleListReportFields(ss, payload);
    case 'reports.templates.save':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleSaveReportField(ss, actor, payload); }); });
    case 'reports.templates.reorder':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleReorderReportFields(ss, actor, payload); }); });
    case 'reports.list':
      return handleListReports(ss, payload);
    case 'reports.get':
      return handleGetReport(ss, payload);
    case 'reports.submit':
      return withLock(function() { return handleSubmitReport(ss, actor, payload); });
    case 'reports.update':
      return withLock(function() { return handleUpdateReport(ss, actor, payload); });
    case 'reports.reopen':
      return requireRole(actor, ['ADMIN'], function() { return withLock(function() { return handleReopenProgramme(ss, actor, payload); }); });
    case 'reports.history':
      return handleGetReportHistory(ss, payload);
    case 'reports.exportCsv':
      return handleExportReportsCsv(ss, payload);

    // Dashboard & Analytics
    case 'dashboard.get':
      return handleGetDashboard(ss, payload);
    case 'dashboard.analyticsReport':
      return handleGetAnalyticsReport(ss, payload);

    // Audit Logs (ADMIN only, strictly read-only)
    case 'audit.list':
      return requireRole(actor, ['ADMIN'], function() { return handleListAuditLogs(ss, payload); });

    default:
      return fail('NOT_FOUND', 'Unknown action: ' + action);
  }
}

function requireRole(actor, allowedRoles, fn) {
  if (!actor || allowedRoles.indexOf(actor.role) === -1) {
    return fail('FORBIDDEN', 'You do not have permission to perform this action.');
  }
  return fn();
}

function withLock(fn) {
  var lock = LockService.getScriptLock();
  var acquired = false;
  try {
    lock.waitLock(15000);
    acquired = true;
    return fn();
  } catch (err) {
    return fail('CONCURRENCY_LOCK', 'System busy processing another request. Please retry.');
  } finally {
    if (acquired) {
      lock.releaseLock();
    }
  }
}

// ======================== SECURITY HELPERS ========================

function ensureSigningSecret() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('SESSION_SECRET');
  if (!secret || secret.length < 32) {
    secret = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
    props.setProperty('SESSION_SECRET', secret);
  }
  return secret;
}

function generateSalt() {
  return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
}

function bytesToHex(bytes) {
  var hex = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i] < 0 ? bytes[i] + 256 : bytes[i];
    var h = b.toString(16);
    hex.push(h.length === 1 ? '0' + h : h);
  }
  return hex.join('');
}

function hashPassword(password, salt, iterations) {
  var iters = iterations || HASH_ITERATIONS;
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + password);
  for (var i = 1; i < iters; i++) {
    digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digest);
  }
  return bytesToHex(digest);
}

function constantTimeEquals(a, b) {
  var sA = String(a || '');
  var sB = String(b || '');
  if (sA.length !== sB.length) return false;
  var diff = 0;
  for (var i = 0; i < sA.length; i++) {
    diff |= (sA.charCodeAt(i) ^ sB.charCodeAt(i));
  }
  return diff === 0;
}

function base64UrlEncodeStr(str) {
  var bytes = Utilities.newBlob(str).getBytes();
  return base64UrlEncodeBytes(bytes);
}

function base64UrlEncodeBytes(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64UrlDecodeStr(str) {
  var padded = str.replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) padded += '=';
  var bytes = Utilities.base64Decode(padded);
  return Utilities.newBlob(bytes).getDataAsString();
}

function signSessionToken(user) {
  var secret = ensureSigningSecret();
  var nowMs = Date.now();
  var payload = {
    uid: user['User ID'],
    username: user['Username'],
    name: user['Name'],
    role: user['Role'],
    iat: nowMs,
    exp: nowMs + SESSION_DURATION_MS
  };
  var payloadB64 = base64UrlEncodeStr(JSON.stringify(payload));
  var sigBytes = Utilities.computeHmacSha256Signature(payloadB64, secret);
  var sigB64 = base64UrlEncodeBytes(sigBytes);
  return {
    token: payloadB64 + '.' + sigB64,
    expiresAt: formatIstTimestamp(new Date(payload.exp))
  };
}

function authenticateToken(ss, token) {
  if (!token || token.indexOf('.') === -1) {
    return fail('UNAUTHORIZED', 'Authentication required.');
  }
  var parts = token.split('.');
  if (parts.length !== 2) {
    return fail('UNAUTHORIZED', 'Invalid session token.');
  }
  var secret = ensureSigningSecret();
  var expectedSig = base64UrlEncodeBytes(Utilities.computeHmacSha256Signature(parts[0], secret));
  if (!constantTimeEquals(parts[1], expectedSig)) {
    return fail('UNAUTHORIZED', 'Invalid session signature.');
  }
  var claims;
  try {
    claims = JSON.parse(base64UrlDecodeStr(parts[0]));
  } catch (e) {
    return fail('UNAUTHORIZED', 'Invalid session payload.');
  }
  if (!claims || !claims.exp || Date.now() > Number(claims.exp)) {
    return fail('TOKEN_EXPIRED', 'Session has expired. Please sign in again.');
  }

  var users = readSheetObjects(ss, 'Users');
  var user = users.filter(function(u) { return u['User ID'] === claims.uid; })[0];
  if (!user) {
    return fail('UNAUTHORIZED', 'User account no longer exists.');
  }
  if (!toBool(user['Active'])) {
    return fail('ACCOUNT_INACTIVE', 'User account is deactivated.');
  }
  return ok({
    userId: user['User ID'],
    username: user['Username'],
    name: user['Name'],
    email: user['Email'],
    role: user['Role']
  });
}

// ======================== AUTH HANDLERS ========================

function handleLogin(ss, payload) {
  var username = String(payload.username || '').trim().toLowerCase();
  var password = String(payload.password || '');
  if (!username || !password) {
    return fail('VALIDATION_ERROR', 'Username and password are required.');
  }

  var nowMs = Date.now();
  var nowIso = nowIstIso();

  // Check LoginAttempts lockout
  var attempts = readSheetObjects(ss, 'LoginAttempts');
  var attemptRow = attempts.filter(function(a) { return String(a['Username']).toLowerCase() === username; })[0];
  if (attemptRow && attemptRow['Locked Until']) {
    var lockedUntilMs = parseDateMs(attemptRow['Locked Until']);
    if (lockedUntilMs > nowMs) {
      var minsLeft = Math.ceil((lockedUntilMs - nowMs) / 60000);
      return fail('ACCOUNT_LOCKED', 'Account locked due to repeated failed attempts. Try again in ' + minsLeft + ' minute(s).');
    }
  }

  var users = readSheetObjects(ss, 'Users');
  var user = users.filter(function(u) { return String(u['Username']).toLowerCase() === username; })[0];

  if (!user) {
    recordFailedAttempt(ss, attemptRow, username, nowMs, nowIso);
    writeAuditLog(ss, { userId: 'ANON', name: username, role: 'NONE' }, 'LOGIN_FAILED', 'User', username, 'Login failed: unknown username', { username: username });
    return fail('INVALID_CREDENTIALS', 'Invalid username or password.');
  }

  if (!toBool(user['Active'])) {
    writeAuditLog(ss, { userId: user['User ID'], name: user['Name'], role: user['Role'] }, 'LOGIN_BLOCKED_INACTIVE', 'User', user['User ID'], 'Inactive account login attempt', {});
    return fail('ACCOUNT_INACTIVE', 'Account is deactivated. Contact an administrator.');
  }

  var iters = Number(user['Hash Iterations']) || HASH_ITERATIONS;
  var computedHash = hashPassword(password, String(user['Password Salt']), iters);
  if (!constantTimeEquals(computedHash, String(user['Password Hash']))) {
    var lockState = recordFailedAttempt(ss, attemptRow, username, nowMs, nowIso);
    writeAuditLog(ss, { userId: user['User ID'], name: user['Name'], role: user['Role'] }, 'LOGIN_FAILED', 'User', user['User ID'], 'Invalid password attempt #' + lockState.count, { locked: lockState.locked });
    if (lockState.locked) {
      return fail('ACCOUNT_LOCKED', 'Account locked for 15 minutes after 5 failed login attempts.');
    }
    return fail('INVALID_CREDENTIALS', 'Invalid username or password.');
  }

  // Clear attempts & update Last Login At
  if (attemptRow) {
    updateRowByKey(ss, 'LoginAttempts', 'Attempt ID', attemptRow['Attempt ID'], {
      'Failed Count': 0,
      'First Failed At': '',
      'Locked Until': '',
      'Last Attempt At': nowIso
    });
  }

  updateRowByKey(ss, 'Users', 'User ID', user['User ID'], {
    'Last Login At': nowIso,
    'Updated At': nowIso
  });

  var session = signSessionToken(user);
  var actor = {
    userId: user['User ID'],
    username: user['Username'],
    name: user['Name'],
    email: user['Email'],
    role: user['Role']
  };
  writeAuditLog(ss, actor, 'LOGIN', 'User', user['User ID'], 'User signed in', {});

  return ok({
    token: session.token,
    expiresAt: session.expiresAt,
    user: actor
  });
}

function recordFailedAttempt(ss, existingRow, username, nowMs, nowIso) {
  var prevCount = 0;
  var firstFailedAt = nowIso;
  if (existingRow) {
    var prevLock = existingRow['Locked Until'] ? parseDateMs(existingRow['Locked Until']) : 0;
    if (prevLock && prevLock <= nowMs) {
      prevCount = 0;
    } else {
      prevCount = Number(existingRow['Failed Count'] || 0);
      firstFailedAt = existingRow['First Failed At'] || nowIso;
    }
  }
  var nextCount = prevCount + 1;
  var locked = nextCount >= MAX_FAILED_ATTEMPTS;
  var lockedUntil = locked ? formatIstTimestamp(new Date(nowMs + LOCKOUT_DURATION_MS)) : '';

  if (existingRow) {
    updateRowByKey(ss, 'LoginAttempts', 'Attempt ID', existingRow['Attempt ID'], {
      'Failed Count': nextCount,
      'First Failed At': firstFailedAt,
      'Locked Until': lockedUntil,
      'Last Attempt At': nowIso
    });
  } else {
    appendRowByHeaders(ss, 'LoginAttempts', {
      'Attempt ID': generateId('LA'),
      'Username': username,
      'Failed Count': nextCount,
      'First Failed At': firstFailedAt,
      'Locked Until': lockedUntil,
      'Last Attempt At': nowIso
    });
  }
  return { count: nextCount, locked: locked };
}

// ======================== USER MANAGEMENT ========================

function sanitizeUser(u) {
  return {
    userId: u['User ID'],
    name: u['Name'],
    email: u['Email'],
    username: u['Username'],
    role: u['Role'],
    active: toBool(u['Active']),
    createdAt: u['Created At'],
    updatedAt: u['Updated At'],
    lastLoginAt: u['Last Login At']
  };
}

function handleListUsers(ss) {
  var users = readSheetObjects(ss, 'Users').map(sanitizeUser);
  return ok({ users: users });
}

function handleCreateUser(ss, actor, payload) {
  var name = String(payload.name || '').trim();
  var username = String(payload.username || '').trim().toLowerCase();
  var email = String(payload.email || '').trim().toLowerCase();
  var password = String(payload.password || '');
  var role = String(payload.role || 'OPERATOR').toUpperCase();

  if (!name || !username || password.length < 8) {
    return fail('VALIDATION_ERROR', 'Name, username, and password (min 8 chars) are required.');
  }
  if (role !== 'ADMIN' && role !== 'OPERATOR') {
    return fail('VALIDATION_ERROR', 'Role must be ADMIN or OPERATOR.');
  }

  var existing = readSheetObjects(ss, 'Users');
  if (existing.some(function(u) { return String(u['Username']).toLowerCase() === username; })) {
    return fail('DUPLICATE', 'Username already exists.');
  }

  var now = nowIstIso();
  var salt = generateSalt();
  var hash = hashPassword(password, salt, HASH_ITERATIONS);
  var userId = generateId('USR');

  var row = {
    'User ID': userId,
    'Name': name,
    'Email': email,
    'Username': username,
    'Password Hash': hash,
    'Password Salt': salt,
    'Hash Iterations': HASH_ITERATIONS,
    'Role': role,
    'Active': payload.active !== false,
    'Created At': now,
    'Updated At': now,
    'Last Login At': ''
  };
  appendRowByHeaders(ss, 'Users', row);
  writeAuditLog(ss, actor, 'USER_CREATE', 'User', userId, 'Created user ' + username + ' (' + role + ')', { role: role });
  return ok({ user: sanitizeUser(row) });
}

function handleUpdateUser(ss, actor, payload) {
  var userId = String(payload.userId || '').trim();
  if (!userId) return fail('VALIDATION_ERROR', 'User ID is required.');
  var users = readSheetObjects(ss, 'Users');
  var existing = users.filter(function(u) { return u['User ID'] === userId; })[0];
  if (!existing) return fail('NOT_FOUND', 'User not found.');

  var nextRole = payload.role ? String(payload.role).toUpperCase() : existing['Role'];
  if (nextRole !== 'ADMIN' && nextRole !== 'OPERATOR') {
    return fail('VALIDATION_ERROR', 'Invalid role.');
  }
  var nextActive = payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']);
  if (userId === actor.userId && !nextActive) {
    return fail('VALIDATION_ERROR', 'You cannot deactivate your own account.');
  }

  // Ensure at least one active admin remains
  if (existing['Role'] === 'ADMIN' && (!nextActive || nextRole !== 'ADMIN')) {
    var otherAdmins = users.filter(function(u) {
      return u['User ID'] !== userId && u['Role'] === 'ADMIN' && toBool(u['Active']);
    });
    if (otherAdmins.length === 0) {
      return fail('VALIDATION_ERROR', 'At least one active ADMIN account must remain.');
    }
  }

  var now = nowIstIso();
  var patch = {
    'Name': payload.name !== undefined ? String(payload.name).trim() : existing['Name'],
    'Email': payload.email !== undefined ? String(payload.email).trim().toLowerCase() : existing['Email'],
    'Role': nextRole,
    'Active': nextActive,
    'Updated At': now
  };
  updateRowByKey(ss, 'Users', 'User ID', userId, patch);
  writeAuditLog(ss, actor, 'USER_UPDATE', 'User', userId, 'Updated user ' + existing['Username'], patch);
  return ok({ user: sanitizeUser(Object.assign({}, existing, patch)) });
}

function handleResetPassword(ss, actor, payload) {
  var userId = String(payload.userId || '').trim();
  var password = String(payload.password || '');
  if (!userId || password.length < 8) {
    return fail('VALIDATION_ERROR', 'User ID and new password (min 8 chars) are required.');
  }
  var users = readSheetObjects(ss, 'Users');
  var existing = users.filter(function(u) { return u['User ID'] === userId; })[0];
  if (!existing) return fail('NOT_FOUND', 'User not found.');

  var salt = generateSalt();
  var hash = hashPassword(password, salt, HASH_ITERATIONS);
  var now = nowIstIso();
  updateRowByKey(ss, 'Users', 'User ID', userId, {
    'Password Hash': hash,
    'Password Salt': salt,
    'Hash Iterations': HASH_ITERATIONS,
    'Updated At': now
  });
  writeAuditLog(ss, actor, 'USER_PASSWORD_RESET', 'User', userId, 'Reset password for ' + existing['Username'], {});
  return ok({ updated: true });
}

// ======================== MASTERS & SETTINGS ========================

function handleGetAllMasters(ss, payload) {
  var activeOnly = Boolean(payload && payload.activeOnly);
  var sevarthis = readSheetObjects(ss, 'Sevarthis').map(function(s) {
    return {
      sevarthiId: s['Sevarthi ID'],
      name: s['Name'],
      mobile: String(s['Mobile'] || ''),
      active: toBool(s['Active']),
      notes: s['Notes'] || '',
      unavailableDates: safeJsonParse(s['Unavailable Dates JSON'], []),
      createdAt: s['Created At'],
      updatedAt: s['Updated At']
    };
  });
  var hosts = readSheetObjects(ss, 'Hosts').map(function(h) {
    return {
      hostId: h['Host ID'],
      name: h['Name'],
      mobile: String(h['Mobile'] || ''),
      addressNotes: h['Address Notes'] || '',
      active: toBool(h['Active']),
      createdAt: h['Created At'],
      updatedAt: h['Updated At']
    };
  });
  var venues = readSheetObjects(ss, 'Venues').map(function(v) {
    return {
      venueId: v['Venue ID'],
      name: v['Name'],
      area: v['Area'] || '',
      address: v['Address'] || '',
      contactPerson: v['Contact Person'] || '',
      googleMapsUrl: v['Google Maps URL'] || '',
      active: toBool(v['Active']),
      createdAt: v['Created At'],
      updatedAt: v['Updated At']
    };
  });
  var avKits = readSheetObjects(ss, 'AvKits').map(function(k) {
    return {
      avKitId: k['AV Kit ID'],
      name: k['Name'],
      active: toBool(k['Active']),
      notes: k['Notes'] || '',
      createdAt: k['Created At'],
      updatedAt: k['Updated At']
    };
  });
  var programmeTypes = readSheetObjects(ss, 'ProgrammeTypes').map(function(p) {
    return {
      typeId: p['Type ID'],
      code: p['Code'],
      name: p['Name'],
      dailyLimit: Number(p['Daily Limit'] || 0),
      defaultDurationMins: Number(p['Default Duration Mins'] || 60),
      active: toBool(p['Active'])
    };
  });

  if (activeOnly) {
    sevarthis = sevarthis.filter(function(x) { return x.active; });
    hosts = hosts.filter(function(x) { return x.active; });
    venues = venues.filter(function(x) { return x.active; });
    avKits = avKits.filter(function(x) { return x.active; });
    programmeTypes = programmeTypes.filter(function(x) { return x.active; });
  }

  return ok({
    sevarthis: sevarthis,
    hosts: hosts,
    venues: venues,
    avKits: avKits,
    programmeTypes: programmeTypes
  });
}

function handleSaveSevarthi(ss, actor, payload) {
  var name = String(payload.name || '').trim();
  var mobile = String(payload.mobile || '').trim();
  if (!name || !mobile) {
    return fail('VALIDATION_ERROR', 'Sevarthi name and mobile are required.');
  }
  var now = nowIstIso();
  var unavailable = Array.isArray(payload.unavailableDates) ? payload.unavailableDates : [];
  var sevarthiId = payload.sevarthiId ? String(payload.sevarthiId).trim() : '';

  if (sevarthiId) {
    var existing = readSheetObjects(ss, 'Sevarthis').filter(function(s) { return s['Sevarthi ID'] === sevarthiId; })[0];
    if (!existing) return fail('NOT_FOUND', 'Sevarthi not found.');
    var patch = {
      'Name': name,
      'Mobile': mobile,
      'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']),
      'Notes': payload.notes !== undefined ? String(payload.notes) : existing['Notes'],
      'Unavailable Dates JSON': JSON.stringify(unavailable),
      'Updated At': now
    };
    updateRowByKey(ss, 'Sevarthis', 'Sevarthi ID', sevarthiId, patch);
    writeAuditLog(ss, actor, 'SEVARTHI_UPDATE', 'Sevarthi', sevarthiId, 'Updated Sevarthi ' + name, patch);
    invalidateDashboardCache();
    return ok({ sevarthiId: sevarthiId });
  } else {
    sevarthiId = generateId('SEV');
    appendRowByHeaders(ss, 'Sevarthis', {
      'Sevarthi ID': sevarthiId,
      'Name': name,
      'Mobile': mobile,
      'Active': payload.active !== false,
      'Notes': String(payload.notes || ''),
      'Unavailable Dates JSON': JSON.stringify(unavailable),
      'Created At': now,
      'Updated At': now
    });
    writeAuditLog(ss, actor, 'SEVARTHI_CREATE', 'Sevarthi', sevarthiId, 'Created Sevarthi ' + name, { mobile: mobile });
    invalidateDashboardCache();
    return ok({ sevarthiId: sevarthiId });
  }
}

function handleSevarthiHistory(ss, payload) {
  var sevarthiId = String(payload.sevarthiId || '').trim();
  var allocations = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) {
    return toBool(a['Active']) && (!sevarthiId || a['Sevarthi ID'] === sevarthiId);
  });
  var bookingsMap = indexBy(readSheetObjects(ss, 'Bookings'), 'Booking ID');
  var rows = allocations.map(function(a) {
    var b = bookingsMap[a['Booking ID']] || {};
    return {
      allocationId: a['Allocation ID'],
      bookingId: a['Booking ID'],
      sevarthiId: a['Sevarthi ID'],
      sevarthiName: a['Sevarthi Name'],
      roleLabel: a['Role Label'],
      date: a['Date'],
      startTime: a['Start Time'],
      endTime: a['End Time'],
      programmeType: b['Programme Type'] || '',
      venueName: b['Venue Name'] || '',
      bookingStatus: b['Status'] || '',
      completionStatus: b['CompletionStatus'] || ''
    };
  }).filter(function(r) {
    return r.bookingStatus !== 'Cancelled' && r.bookingStatus !== 'Rejected' && r.bookingStatus !== 'Expired';
  });

  var refDate = payload.referenceDate || todayIstDate();
  var stats = computeSevarthiStats(rows, refDate);
  return ok({ history: rows, stats: stats });
}

function handleSaveHost(ss, actor, payload) {
  var name = String(payload.name || '').trim();
  var mobile = String(payload.mobile || '').trim();
  if (!name || !mobile) {
    return fail('VALIDATION_ERROR', 'Host name and mobile are required.');
  }
  var now = nowIstIso();
  var hostId = payload.hostId ? String(payload.hostId).trim() : '';
  if (hostId) {
    var existing = readSheetObjects(ss, 'Hosts').filter(function(h) { return h['Host ID'] === hostId; })[0];
    if (!existing) return fail('NOT_FOUND', 'Host not found.');
    var patch = {
      'Name': name,
      'Mobile': mobile,
      'Address Notes': payload.addressNotes !== undefined ? String(payload.addressNotes) : existing['Address Notes'],
      'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']),
      'Updated At': now
    };
    updateRowByKey(ss, 'Hosts', 'Host ID', hostId, patch);
    writeAuditLog(ss, actor, 'HOST_UPDATE', 'Host', hostId, 'Updated Host ' + name, patch);
    return ok({ hostId: hostId });
  } else {
    hostId = generateId('HST');
    appendRowByHeaders(ss, 'Hosts', {
      'Host ID': hostId,
      'Name': name,
      'Mobile': mobile,
      'Address Notes': String(payload.addressNotes || ''),
      'Active': payload.active !== false,
      'Created At': now,
      'Updated At': now
    });
    writeAuditLog(ss, actor, 'HOST_CREATE', 'Host', hostId, 'Created Host ' + name, { mobile: mobile });
    return ok({ hostId: hostId });
  }
}

function handleSaveVenue(ss, actor, payload) {
  var name = String(payload.name || '').trim();
  var area = String(payload.area || '').trim();
  if (!name || !area) {
    return fail('VALIDATION_ERROR', 'Venue name and area are required.');
  }
  var now = nowIstIso();
  var venueId = payload.venueId ? String(payload.venueId).trim() : '';
  if (venueId) {
    var existing = readSheetObjects(ss, 'Venues').filter(function(v) { return v['Venue ID'] === venueId; })[0];
    if (!existing) return fail('NOT_FOUND', 'Venue not found.');
    var patch = {
      'Name': name,
      'Area': area,
      'Address': payload.address !== undefined ? String(payload.address) : existing['Address'],
      'Contact Person': payload.contactPerson !== undefined ? String(payload.contactPerson) : existing['Contact Person'],
      'Google Maps URL': payload.googleMapsUrl !== undefined ? String(payload.googleMapsUrl) : existing['Google Maps URL'],
      'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']),
      'Updated At': now
    };
    updateRowByKey(ss, 'Venues', 'Venue ID', venueId, patch);
    writeAuditLog(ss, actor, 'VENUE_UPDATE', 'Venue', venueId, 'Updated Venue ' + name, patch);
    invalidateDashboardCache();
    return ok({ venueId: venueId });
  } else {
    venueId = generateId('VEN');
    appendRowByHeaders(ss, 'Venues', {
      'Venue ID': venueId,
      'Name': name,
      'Area': area,
      'Address': String(payload.address || ''),
      'Contact Person': String(payload.contactPerson || ''),
      'Google Maps URL': String(payload.googleMapsUrl || ''),
      'Active': payload.active !== false,
      'Created At': now,
      'Updated At': now
    });
    writeAuditLog(ss, actor, 'VENUE_CREATE', 'Venue', venueId, 'Created Venue ' + name, { area: area });
    invalidateDashboardCache();
    return ok({ venueId: venueId });
  }
}

function handleSaveAvKit(ss, actor, payload) {
  var name = String(payload.name || '').trim();
  if (!name) return fail('VALIDATION_ERROR', 'AV Kit name is required.');
  var now = nowIstIso();
  var avKitId = payload.avKitId ? String(payload.avKitId).trim() : '';
  if (avKitId) {
    var existing = readSheetObjects(ss, 'AvKits').filter(function(k) { return k['AV Kit ID'] === avKitId; })[0];
    if (!existing) return fail('NOT_FOUND', 'AV Kit not found.');
    var patch = {
      'Name': name,
      'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']),
      'Notes': payload.notes !== undefined ? String(payload.notes) : existing['Notes'],
      'Updated At': now
    };
    updateRowByKey(ss, 'AvKits', 'AV Kit ID', avKitId, patch);
    writeAuditLog(ss, actor, 'AVKIT_UPDATE', 'AvKit', avKitId, 'Updated AV Kit ' + name, patch);
    invalidateDashboardCache();
    return ok({ avKitId: avKitId });
  } else {
    avKitId = generateId('AVK');
    appendRowByHeaders(ss, 'AvKits', {
      'AV Kit ID': avKitId,
      'Name': name,
      'Active': payload.active !== false,
      'Notes': String(payload.notes || ''),
      'Created At': now,
      'Updated At': now
    });
    writeAuditLog(ss, actor, 'AVKIT_CREATE', 'AvKit', avKitId, 'Created AV Kit ' + name, {});
    invalidateDashboardCache();
    return ok({ avKitId: avKitId });
  }
}

function handleSaveProgrammeType(ss, actor, payload) {
  var typeId = String(payload.typeId || '').trim();
  if (!typeId) return fail('VALIDATION_ERROR', 'Type ID is required.');
  var existing = readSheetObjects(ss, 'ProgrammeTypes').filter(function(p) { return p['Type ID'] === typeId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Programme type not found.');
  var patch = {
    'Name': payload.name !== undefined ? String(payload.name).trim() : existing['Name'],
    'Daily Limit': payload.dailyLimit !== undefined ? Number(payload.dailyLimit) : Number(existing['Daily Limit']),
    'Default Duration Mins': payload.defaultDurationMins !== undefined ? Number(payload.defaultDurationMins) : Number(existing['Default Duration Mins']),
    'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active'])
  };
  updateRowByKey(ss, 'ProgrammeTypes', 'Type ID', typeId, patch);
  writeAuditLog(ss, actor, 'PROGRAMME_TYPE_UPDATE', 'ProgrammeType', typeId, 'Updated Programme Type ' + patch['Name'], patch);
  invalidateDashboardCache();
  return ok({ typeId: typeId });
}

function getSettingsMap(ss) {
  var rows = readSheetObjects(ss, 'Settings');
  var map = {};
  DEFAULT_SETTINGS.forEach(function(item) { map[item[0]] = item[1]; });
  rows.forEach(function(r) { map[r['Key']] = String(r['Value'] !== undefined ? r['Value'] : ''); });
  return map;
}

function handleGetSettings(ss) {
  var rows = readSheetObjects(ss, 'Settings').map(function(r) {
    return {
      key: r['Key'],
      value: String(r['Value'] || ''),
      description: r['Description'] || '',
      updatedAt: r['Updated At'] || '',
      updatedBy: r['Updated By'] || ''
    };
  });
  return ok({ settings: rows, map: getSettingsMap(ss) });
}

function handleSaveSettings(ss, actor, payload) {
  var updates = payload.settings || {};
  var keys = Object.keys(updates);
  if (keys.length === 0) return fail('VALIDATION_ERROR', 'No settings provided.');

  var numericKeys = [
    'max_projector_per_day', 'max_apt_per_day', 'max_total_per_day',
    'av_transfer_buffer_mins', 'reservation_expiry_hours',
    'sevarthi_weekly_warn_limit', 'sevarthi_consecutive_days_warn'
  ];
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (numericKeys.indexOf(k) !== -1) {
      var n = Number(updates[k]);
      if (isNaN(n) || n < 0 || Math.floor(n) !== n) {
        return fail('VALIDATION_ERROR', 'Setting "' + k + '" must be a non-negative integer.');
      }
    }
  }

  var existingRows = readSheetObjects(ss, 'Settings');
  var existingKeys = {};
  existingRows.forEach(function(r) { existingKeys[r['Key']] = true; });
  var now = nowIstIso();

  keys.forEach(function(k) {
    var val = String(updates[k]);
    if (existingKeys[k]) {
      updateRowByKey(ss, 'Settings', 'Key', k, {
        'Value': val,
        'Updated At': now,
        'Updated By': actor.username
      });
    } else {
      appendRowByHeaders(ss, 'Settings', {
        'Key': k,
        'Value': val,
        'Description': '',
        'Updated At': now,
        'Updated By': actor.username
      });
    }
  });

  writeAuditLog(ss, actor, 'SETTINGS_UPDATE', 'Settings', 'GLOBAL', 'Updated system settings: ' + keys.join(', '), updates);
  invalidateDashboardCache();
  return handleGetSettings(ss);
}

// ======================== BOOKINGS & CAPACITY ========================

function expireStaleReservations(ss) {
  var bookings = readSheetObjects(ss, 'Bookings');
  var nowMs = Date.now();
  var nowIso = nowIstIso();
  var expiredAny = false;
  var affectedDates = {};

  bookings.forEach(function(b) {
    if (b['Status'] === 'Reserved' && b['Expires At']) {
      var expMs = parseDateMs(b['Expires At']);
      if (expMs > 0 && expMs <= nowMs) {
        updateRowByKey(ss, 'Bookings', 'Booking ID', b['Booking ID'], {
          'Status': 'Expired',
          'Updated By': 'SYSTEM',
          'Updated At': nowIso
        });
        appendStatusHistory(ss, b['Booking ID'], 'Reserved', 'Expired', b['CompletionStatus'], b['CompletionStatus'], 'Auto-expired unconfirmed reservation', 'SYSTEM', nowIso);
        writeAuditLog(ss, { userId: 'SYSTEM', name: 'System', role: 'SYSTEM' }, 'BOOKING_AUTO_EXPIRE', 'Booking', b['Booking ID'], 'Reservation expired for ' + b['Date'], {});
        affectedDates[b['Date']] = true;
        expiredAny = true;
      }
    }
  });

  if (expiredAny) {
    Object.keys(affectedDates).forEach(function(d) {
      recalculateDailyCapacity(ss, d);
    });
    invalidateDashboardCache();
  }
}

function recalculateDailyCapacity(ss, dateStr) {
  var bookings = readSheetObjects(ss, 'Bookings').filter(function(b) {
    return b['Date'] === dateStr && (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
  });
  var proj = 0;
  var apt = 0;
  bookings.forEach(function(b) {
    if (b['Programme Type'] === 'PROJECTOR_SHOW') proj++;
    else if (b['Programme Type'] === 'APT_SATSANG') apt++;
  });
  var total = proj + apt;
  var now = nowIstIso();
  var existing = readSheetObjects(ss, 'DailyCapacity').filter(function(c) { return c['Date'] === dateStr; })[0];
  if (existing) {
    updateRowByKey(ss, 'DailyCapacity', 'Date', dateStr, {
      'Projector Count': proj,
      'APT Count': apt,
      'Total Count': total,
      'Last Updated At': now
    });
  } else {
    appendRowByHeaders(ss, 'DailyCapacity', {
      'Date': dateStr,
      'Projector Count': proj,
      'APT Count': apt,
      'Total Count': total,
      'Last Updated At': now
    });
  }
  return { projectorCount: proj, aptCount: apt, totalCount: total };
}

function formatBookingObject(b, allocationsByBooking, reportByBooking) {
  var allocs = allocationsByBooking ? (allocationsByBooking[b['Booking ID']] || []) : [];
  var rep = reportByBooking ? reportByBooking[b['Booking ID']] : null;
  return {
    bookingId: b['Booking ID'],
    programmeType: b['Programme Type'],
    date: b['Date'],
    startTime: b['Start Time'],
    endTime: b['End Time'],
    venueId: b['Venue ID'],
    venueName: b['Venue Name'],
    area: b['Area'],
    hostId: b['Host ID'],
    hostName: b['Host Name'],
    hostMobile: String(b['Host Mobile'] || ''),
    sevarthiPocId: b['Sevarthi POC ID'] || '',
    sevarthiPocName: b['Sevarthi POC Name'] || '',
    mahatmaCoordinator: b['Mahatma Coordinator'] || '',
    dinnerRequired: toBool(b['Dinner Required']),
    notes: b['Notes'] || '',
    status: b['Status'],
    completionStatus: b['CompletionStatus'] || 'NotDue',
    avKitId: b['AV Kit ID'] || '',
    avKitName: b['AV Kit Name'] || '',
    exceptionApproved: toBool(b['Exception Approved']),
    exceptionId: b['Exception ID'] || '',
    idempotencyKey: b['Idempotency Key'] || '',
    expiresAt: b['Expires At'] || '',
    createdBy: b['Created By'],
    createdAt: b['Created At'],
    updatedBy: b['Updated By'],
    updatedAt: b['Updated At'],
    allocatedSevarthis: allocs,
    reportId: rep ? rep['Report ID'] : ''
  };
}

function handleListBookings(ss, payload) {
  expireStaleReservations(ss);
  var rawBookings = readSheetObjects(ss, 'Bookings');
  var allocations = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) { return toBool(a['Active']); });
  var reports = readSheetObjects(ss, 'ProgrammeReports');

  var allocByBooking = {};
  allocations.forEach(function(a) {
    if (!allocByBooking[a['Booking ID']]) allocByBooking[a['Booking ID']] = [];
    allocByBooking[a['Booking ID']].push({
      allocationId: a['Allocation ID'],
      sevarthiId: a['Sevarthi ID'],
      sevarthiName: a['Sevarthi Name'],
      roleLabel: a['Role Label']
    });
  });

  var reportByBooking = {};
  reports.forEach(function(r) {
    reportByBooking[r['Booking ID']] = r;
  });

  var list = rawBookings.map(function(b) {
    return formatBookingObject(b, allocByBooking, reportByBooking);
  });

  if (payload) {
    if (payload.date) list = list.filter(function(b) { return b.date === payload.date; });
    if (payload.dateFrom) list = list.filter(function(b) { return b.date >= payload.dateFrom; });
    if (payload.dateTo) list = list.filter(function(b) { return b.date <= payload.dateTo; });
    if (payload.status) list = list.filter(function(b) { return b.status === payload.status; });
    if (payload.completionStatus) list = list.filter(function(b) { return b.completionStatus === payload.completionStatus; });
    if (payload.programmeType) list = list.filter(function(b) { return b.programmeType === payload.programmeType; });
    if (payload.venueId) list = list.filter(function(b) { return b.venueId === payload.venueId; });
    if (payload.mahatma) {
      var q = String(payload.mahatma).toLowerCase();
      list = list.filter(function(b) { return b.mahatmaCoordinator.toLowerCase().indexOf(q) !== -1; });
    }
  }

  list.sort(function(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return a.startTime < b.startTime ? -1 : 1;
  });

  var settings = getSettingsMap(ss);
  return ok({
    bookings: list,
    limits: {
      maxProjectorPerDay: Number(settings['max_projector_per_day'] || 2),
      maxAptPerDay: Number(settings['max_apt_per_day'] || 1),
      maxTotalPerDay: Number(settings['max_total_per_day'] || 3)
    }
  });
}

function handleGetBooking(ss, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  if (!bookingId) return fail('VALIDATION_ERROR', 'Booking ID is required.');
  var row = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!row) return fail('NOT_FOUND', 'Booking not found.');
  var allocs = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) {
    return a['Booking ID'] === bookingId && toBool(a['Active']);
  }).map(function(a) {
    return {
      allocationId: a['Allocation ID'],
      sevarthiId: a['Sevarthi ID'],
      sevarthiName: a['Sevarthi Name'],
      roleLabel: a['Role Label']
    };
  });
  var rep = readSheetObjects(ss, 'ProgrammeReports').filter(function(r) { return r['Booking ID'] === bookingId; })[0];
  var history = readSheetObjects(ss, 'StatusHistory').filter(function(h) { return h['Booking ID'] === bookingId; }).map(function(h) {
    return {
      historyId: h['History ID'],
      previousStatus: h['Previous Status'],
      newStatus: h['New Status'],
      previousCompletionStatus: h['Previous CompletionStatus'],
      newCompletionStatus: h['New CompletionStatus'],
      reason: h['Reason'],
      changedBy: h['Changed By'],
      changedAt: h['Changed At']
    };
  });
  var mapAlloc = {};
  mapAlloc[bookingId] = allocs;
  var mapRep = {};
  if (rep) mapRep[bookingId] = rep;

  return ok({
    booking: formatBookingObject(row, mapAlloc, mapRep),
    statusHistory: history
  });
}

function validateBookingRules(ss, payload, excludeBookingId) {
  var errors = [];
  var warnings = [];
  var settings = getSettingsMap(ss);

  var programmeType = String(payload.programmeType || '').trim();
  var date = String(payload.date || '').trim();
  var startTime = String(payload.startTime || '').trim();
  var endTime = String(payload.endTime || '').trim();
  var venueId = String(payload.venueId || '').trim();
  var hostId = String(payload.hostId || '').trim();
  var sevarthiPocId = String(payload.sevarthiPocId || '').trim();
  var avKitId = String(payload.avKitId || '').trim();

  if (programmeType !== 'PROJECTOR_SHOW' && programmeType !== 'APT_SATSANG') {
    errors.push('Programme Type must be PROJECTOR_SHOW or APT_SATSANG.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.push('Date must be in YYYY-MM-DD format.');
  }
  var startMins = parseTimeMins(startTime);
  var endMins = parseTimeMins(endTime);
  if (startMins < 0 || endMins < 0 || endMins <= startMins) {
    errors.push('Valid Start Time and End Time are required (End Time must be after Start Time).');
  }

  var venues = readSheetObjects(ss, 'Venues');
  var venue = venues.filter(function(v) { return v['Venue ID'] === venueId; })[0];
  if (!venue) {
    errors.push('Selected Venue does not exist.');
  } else if (!toBool(venue['Active'])) {
    errors.push('Selected Venue is inactive.');
  }

  var hosts = readSheetObjects(ss, 'Hosts');
  var host = hosts.filter(function(h) { return h['Host ID'] === hostId; })[0];
  if (!host) {
    errors.push('Selected Host does not exist.');
  } else if (!toBool(host['Active'])) {
    errors.push('Selected Host is inactive.');
  }

  var poc = null;
  if (sevarthiPocId) {
    poc = readSheetObjects(ss, 'Sevarthis').filter(function(s) { return s['Sevarthi ID'] === sevarthiPocId; })[0];
    if (!poc || !toBool(poc['Active'])) {
      errors.push('Selected Sevarthi POC is inactive or missing.');
    } else {
      var unavail = safeJsonParse(poc['Unavailable Dates JSON'], []);
      if (unavail.indexOf(date) !== -1) {
        errors.push('Sevarthi POC (' + poc['Name'] + ') is marked unavailable on ' + date + '.');
      }
    }
  }

  var avKit = null;
  if (avKitId) {
    avKit = readSheetObjects(ss, 'AvKits').filter(function(k) { return k['AV Kit ID'] === avKitId; })[0];
    if (!avKit || !toBool(avKit['Active'])) {
      errors.push('Selected AV Kit is inactive or missing.');
    }
  }

  // Check active bookings on same date
  var bookings = readSheetObjects(ss, 'Bookings').filter(function(b) {
    return b['Date'] === date &&
      b['Booking ID'] !== excludeBookingId &&
      (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
  });

  var maxProj = Number(settings['max_projector_per_day'] || 2);
  var maxApt = Number(settings['max_apt_per_day'] || 1);
  var maxTotal = Number(settings['max_total_per_day'] || 3);

  var projCount = 0;
  var aptCount = 0;
  bookings.forEach(function(b) {
    if (b['Programme Type'] === 'PROJECTOR_SHOW') projCount++;
    if (b['Programme Type'] === 'APT_SATSANG') aptCount++;
  });
  var totalCount = projCount + aptCount;

  // Check approved capacity exception for update/override
  var hasCapacityException = false;
  if (payload.exceptionId) {
    var exc = readSheetObjects(ss, 'ExceptionApprovals').filter(function(e) {
      return e['Exception ID'] === payload.exceptionId && e['Status'] === 'Approved' && e['Request Type'] === 'CAPACITY_OVERRIDE';
    })[0];
    if (exc) hasCapacityException = true;
  }

  if (!hasCapacityException) {
    if (totalCount >= maxTotal) {
      errors.push('Daily total programme limit (' + maxTotal + ') reached for ' + date + '.');
    }
    if (programmeType === 'PROJECTOR_SHOW' && projCount >= maxProj) {
      errors.push('Daily Projector Show limit (' + maxProj + ') reached for ' + date + '.');
    }
    if (programmeType === 'APT_SATSANG' && aptCount >= maxApt) {
      errors.push('Daily APT Satsang limit (' + maxApt + ') reached for ' + date + '.');
    }
  }

  // Venue overlap check
  if (startMins >= 0 && endMins > startMins && venueId) {
    bookings.forEach(function(b) {
      if (b['Venue ID'] === venueId) {
        var bStart = parseTimeMins(b['Start Time']);
        var bEnd = parseTimeMins(b['End Time']);
        if (timesOverlap(startMins, endMins, bStart, bEnd)) {
          errors.push('Venue "' + b['Venue Name'] + '" already has an overlapping booking (' + b['Start Time'] + '–' + b['End Time'] + ').');
        }
      }
    });
  }

  // Sevarthi POC conflict check
  if (sevarthiPocId && startMins >= 0 && endMins > startMins) {
    var sevConflict = findSevarthiTimeConflict(ss, sevarthiPocId, date, startMins, endMins, excludeBookingId);
    if (sevConflict) {
      errors.push('Sevarthi POC has a time conflict with booking ' + sevConflict.bookingId + ' (' + sevConflict.startTime + '–' + sevConflict.endTime + ').');
    }
  }

  // AV Kit overlap & transfer buffer check
  var transferBuffer = Number(settings['av_transfer_buffer_mins'] || 60);
  if (avKitId && startMins >= 0 && endMins > startMins) {
    var avConflict = checkAvKitConflict(bookings, avKitId, venueId, startMins, endMins, transferBuffer);
    if (avConflict.hardConflict) {
      errors.push(avConflict.message);
    } else if (avConflict.transferViolation) {
      errors.push(avConflict.message);
    } else if (avConflict.warning) {
      warnings.push(avConflict.warning);
    }
  }

  return {
    valid: errors.length === 0,
    errors: errors,
    warnings: warnings,
    venue: venue,
    host: host,
    poc: poc,
    avKit: avKit,
    capacity: {
      date: date,
      projectorUsed: projCount,
      projectorLimit: maxProj,
      aptUsed: aptCount,
      aptLimit: maxApt,
      totalUsed: totalCount,
      totalLimit: maxTotal
    }
  };
}

function handleValidateBooking(ss, payload) {
  expireStaleReservations(ss);
  var check = validateBookingRules(ss, payload, payload.bookingId || '');
  return ok({
    valid: check.valid,
    errors: check.errors,
    warnings: check.warnings,
    capacity: check.capacity
  });
}

function handleCreateBooking(ss, actor, payload) {
  expireStaleReservations(ss);
  var idempotencyKey = String(payload.idempotencyKey || '').trim();
  if (idempotencyKey) {
    var existingIdem = readSheetObjects(ss, 'Bookings').filter(function(b) {
      return b['Idempotency Key'] === idempotencyKey;
    })[0];
    if (existingIdem) {
      return ok({ booking: formatBookingObject(existingIdem), deduplicated: true });
    }
  }

  var check = validateBookingRules(ss, payload, '');
  if (!check.valid) {
    return fail('VALIDATION_ERROR', check.errors.join(' '));
  }

  var settings = getSettingsMap(ss);
  var expiryHours = Number(settings['reservation_expiry_hours'] || 48);
  var now = nowIstIso();
  var expiresAt = formatIstTimestamp(new Date(Date.now() + expiryHours * 3600 * 1000));
  var initialStatus = (payload.confirmImmediately && actor.role === 'ADMIN') ? 'Confirmed' : 'Reserved';
  var bookingId = generateId('BKG');

  var row = {
    'Booking ID': bookingId,
    'Programme Type': payload.programmeType,
    'Date': payload.date,
    'Start Time': payload.startTime,
    'End Time': payload.endTime,
    'Venue ID': check.venue['Venue ID'],
    'Venue Name': check.venue['Name'],
    'Area': check.venue['Area'],
    'Host ID': check.host['Host ID'],
    'Host Name': check.host['Name'],
    'Host Mobile': check.host['Mobile'],
    'Sevarthi POC ID': check.poc ? check.poc['Sevarthi ID'] : '',
    'Sevarthi POC Name': check.poc ? check.poc['Name'] : '',
    'Mahatma Coordinator': String(payload.mahatmaCoordinator || '').trim(),
    'Dinner Required': payload.programmeType === 'APT_SATSANG' ? Boolean(payload.dinnerRequired) : false,
    'Notes': String(payload.notes || ''),
    'Status': initialStatus,
    'CompletionStatus': initialStatus === 'Confirmed' ? 'ReportPending' : 'NotDue',
    'AV Kit ID': check.avKit ? check.avKit['AV Kit ID'] : '',
    'AV Kit Name': check.avKit ? check.avKit['Name'] : '',
    'Exception Approved': Boolean(payload.exceptionId),
    'Exception ID': String(payload.exceptionId || ''),
    'Idempotency Key': idempotencyKey,
    'Expires At': initialStatus === 'Reserved' ? expiresAt : '',
    'Created By': actor.username,
    'Created At': now,
    'Updated By': actor.username,
    'Updated At': now
  };

  appendRowByHeaders(ss, 'Bookings', row);

  if (check.poc) {
    appendRowByHeaders(ss, 'BookingSevarthis', {
      'Allocation ID': generateId('ALLOC'),
      'Booking ID': bookingId,
      'Sevarthi ID': check.poc['Sevarthi ID'],
      'Sevarthi Name': check.poc['Name'],
      'Role Label': 'POC',
      'Date': payload.date,
      'Start Time': payload.startTime,
      'End Time': payload.endTime,
      'Assigned By': actor.username,
      'Assigned At': now,
      'Active': true
    });
  }

  recalculateDailyCapacity(ss, payload.date);
  appendStatusHistory(ss, bookingId, '', initialStatus, '', row['CompletionStatus'], 'Booking created', actor.username, now);
  writeAuditLog(ss, actor, 'BOOKING_CREATE', 'Booking', bookingId, 'Created ' + payload.programmeType + ' booking on ' + payload.date, { venue: check.venue['Name'], status: initialStatus });
  invalidateDashboardCache();

  return ok({ booking: formatBookingObject(row), warnings: check.warnings });
}

function handleUpdateBooking(ss, actor, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  if (!bookingId) return fail('VALIDATION_ERROR', 'Booking ID is required.');
  var existing = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Booking not found.');

  if (existing['Status'] === 'Cancelled' || existing['Status'] === 'Rejected' || existing['Status'] === 'Expired') {
    return fail('INVALID_STATE', 'Cannot modify a ' + existing['Status'] + ' booking.');
  }
  if (existing['CompletionStatus'] === 'Completed') {
    return fail('INVALID_STATE', 'Completed programmes cannot be edited directly. Admin must reopen first.');
  }

  var merged = {
    programmeType: payload.programmeType || existing['Programme Type'],
    date: payload.date || existing['Date'],
    startTime: payload.startTime || existing['Start Time'],
    endTime: payload.endTime || existing['End Time'],
    venueId: payload.venueId || existing['Venue ID'],
    hostId: payload.hostId || existing['Host ID'],
    sevarthiPocId: payload.sevarthiPocId !== undefined ? payload.sevarthiPocId : existing['Sevarthi POC ID'],
    avKitId: payload.avKitId !== undefined ? payload.avKitId : existing['AV Kit ID'],
    mahatmaCoordinator: payload.mahatmaCoordinator !== undefined ? payload.mahatmaCoordinator : existing['Mahatma Coordinator'],
    dinnerRequired: payload.dinnerRequired !== undefined ? payload.dinnerRequired : toBool(existing['Dinner Required']),
    notes: payload.notes !== undefined ? payload.notes : existing['Notes'],
    exceptionId: payload.exceptionId || existing['Exception ID']
  };

  var check = validateBookingRules(ss, merged, bookingId);
  if (!check.valid) {
    return fail('VALIDATION_ERROR', check.errors.join(' '));
  }

  var now = nowIstIso();
  var patch = {
    'Programme Type': merged.programmeType,
    'Date': merged.date,
    'Start Time': merged.startTime,
    'End Time': merged.endTime,
    'Venue ID': check.venue['Venue ID'],
    'Venue Name': check.venue['Name'],
    'Area': check.venue['Area'],
    'Host ID': check.host['Host ID'],
    'Host Name': check.host['Name'],
    'Host Mobile': check.host['Mobile'],
    'Sevarthi POC ID': check.poc ? check.poc['Sevarthi ID'] : '',
    'Sevarthi POC Name': check.poc ? check.poc['Name'] : '',
    'Mahatma Coordinator': String(merged.mahatmaCoordinator || '').trim(),
    'Dinner Required': merged.programmeType === 'APT_SATSANG' ? Boolean(merged.dinnerRequired) : false,
    'Notes': String(merged.notes || ''),
    'AV Kit ID': check.avKit ? check.avKit['AV Kit ID'] : '',
    'AV Kit Name': check.avKit ? check.avKit['Name'] : '',
    'Updated By': actor.username,
    'Updated At': now
  };

  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, patch);
  if (existing['Date'] !== merged.date) {
    recalculateDailyCapacity(ss, existing['Date']);
  }
  recalculateDailyCapacity(ss, merged.date);

  // Sync active allocations date/time if rescheduled
  var allocRows = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) {
    return a['Booking ID'] === bookingId && toBool(a['Active']);
  });
  allocRows.forEach(function(a) {
    updateRowByKey(ss, 'BookingSevarthis', 'Allocation ID', a['Allocation ID'], {
      'Date': merged.date,
      'Start Time': merged.startTime,
      'End Time': merged.endTime
    });
  });

  writeAuditLog(ss, actor, 'BOOKING_UPDATE', 'Booking', bookingId, 'Updated booking on ' + merged.date, patch);
  invalidateDashboardCache();

  return ok({ booking: formatBookingObject(Object.assign({}, existing, patch)), warnings: check.warnings });
}

function handleConfirmBooking(ss, actor, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  var existing = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Booking not found.');
  if (existing['Status'] !== 'Reserved') {
    return fail('INVALID_STATE', 'Only Reserved bookings can be confirmed.');
  }
  var now = nowIstIso();
  var nextCompletion = existing['CompletionStatus'] === 'Completed' ? 'Completed' : 'ReportPending';
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, {
    'Status': 'Confirmed',
    'CompletionStatus': nextCompletion,
    'Expires At': '',
    'Updated By': actor.username,
    'Updated At': now
  });
  appendStatusHistory(ss, bookingId, 'Reserved', 'Confirmed', existing['CompletionStatus'], nextCompletion, String(payload.reason || 'Booking confirmed'), actor.username, now);
  writeAuditLog(ss, actor, 'BOOKING_CONFIRM', 'Booking', bookingId, 'Confirmed booking ' + bookingId, {});
  invalidateDashboardCache();
  return ok({ bookingId: bookingId, status: 'Confirmed', completionStatus: nextCompletion });
}

function handleCancelBooking(ss, actor, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  var reason = String(payload.reason || '').trim();
  if (!bookingId) return fail('VALIDATION_ERROR', 'Booking ID is required.');
  var existing = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Booking not found.');
  if (existing['Status'] === 'Cancelled' || existing['Status'] === 'Rejected' || existing['Status'] === 'Expired') {
    return fail('INVALID_STATE', 'Booking is already ' + existing['Status'] + '.');
  }
  if (existing['CompletionStatus'] === 'Completed') {
    return fail('INVALID_STATE', 'Completed programmes cannot be cancelled.');
  }

  // Operator cancellation rule: Operators can cancel Reserved bookings or upcoming Confirmed bookings they created before the programme date
  if (actor.role === 'OPERATOR') {
    var today = todayIstDate();
    if (existing['Status'] === 'Confirmed') {
      if (existing['Date'] <= today) {
        return fail('FORBIDDEN', 'Operators cannot cancel confirmed bookings on or after the programme date.');
      }
      if (existing['Created By'] !== actor.username) {
        return fail('FORBIDDEN', 'Operators can only cancel confirmed bookings they created.');
      }
    }
  }

  var now = nowIstIso();
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, {
    'Status': 'Cancelled',
    'Updated By': actor.username,
    'Updated At': now
  });
  // Deactivate allocations so Sevarthis/AV Kits are released
  readSheetObjects(ss, 'BookingSevarthis').forEach(function(a) {
    if (a['Booking ID'] === bookingId && toBool(a['Active'])) {
      updateRowByKey(ss, 'BookingSevarthis', 'Allocation ID', a['Allocation ID'], { 'Active': false });
    }
  });
  recalculateDailyCapacity(ss, existing['Date']);
  appendStatusHistory(ss, bookingId, existing['Status'], 'Cancelled', existing['CompletionStatus'], existing['CompletionStatus'], reason || 'Cancelled', actor.username, now);
  writeAuditLog(ss, actor, 'BOOKING_CANCEL', 'Booking', bookingId, 'Cancelled booking ' + bookingId, { reason: reason });
  invalidateDashboardCache();
  return ok({ bookingId: bookingId, status: 'Cancelled' });
}

function handleRejectBooking(ss, actor, payload) {
  var bookingId = String(payload.bookingId || '').trim();
  var reason = String(payload.reason || '').trim();
  if (!reason) return fail('VALIDATION_ERROR', 'Rejection reason is required.');
  var existing = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Booking not found.');
  if (existing['CompletionStatus'] === 'Completed') {
    return fail('INVALID_STATE', 'Completed programmes cannot be rejected.');
  }

  var now = nowIstIso();
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, {
    'Status': 'Rejected',
    'Updated By': actor.username,
    'Updated At': now
  });
  readSheetObjects(ss, 'BookingSevarthis').forEach(function(a) {
    if (a['Booking ID'] === bookingId && toBool(a['Active'])) {
      updateRowByKey(ss, 'BookingSevarthis', 'Allocation ID', a['Allocation ID'], { 'Active': false });
    }
  });
  recalculateDailyCapacity(ss, existing['Date']);
  appendStatusHistory(ss, bookingId, existing['Status'], 'Rejected', existing['CompletionStatus'], existing['CompletionStatus'], reason, actor.username, now);
  writeAuditLog(ss, actor, 'BOOKING_REJECT', 'Booking', bookingId, 'Rejected booking ' + bookingId, { reason: reason });
  invalidateDashboardCache();
  return ok({ bookingId: bookingId, status: 'Rejected' });
}

// ======================== ALLOCATION (SEVARTHIS & AV KITS) ========================

function findSevarthiTimeConflict(ss, sevarthiId, date, startMins, endMins, excludeBookingId) {
  var bookingsMap = indexBy(readSheetObjects(ss, 'Bookings'), 'Booking ID');
  var allocs = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) {
    return toBool(a['Active']) && a['Sevarthi ID'] === sevarthiId && a['Date'] === date && a['Booking ID'] !== excludeBookingId;
  });
  for (var i = 0; i < allocs.length; i++) {
    var a = allocs[i];
    var b = bookingsMap[a['Booking ID']];
    if (!b || (b['Status'] !== 'Reserved' && b['Status'] !== 'Confirmed')) continue;
    var aStart = parseTimeMins(a['Start Time']);
    var aEnd = parseTimeMins(a['End Time']);
    if (timesOverlap(startMins, endMins, aStart, aEnd)) {
      return { bookingId: a['Booking ID'], startTime: a['Start Time'], endTime: a['End Time'], venueName: b['Venue Name'] };
    }
  }
  return null;
}

function checkAvKitConflict(sameDateBookings, avKitId, targetVenueId, startMins, endMins, transferBufferMins) {
  var kitBookings = sameDateBookings.filter(function(b) { return b['AV Kit ID'] === avKitId; });
  var sameVenueMatch = false;

  for (var i = 0; i < kitBookings.length; i++) {
    var kb = kitBookings[i];
    var kStart = parseTimeMins(kb['Start Time']);
    var kEnd = parseTimeMins(kb['End Time']);
    if (timesOverlap(startMins, endMins, kStart, kEnd)) {
      return {
        hardConflict: true,
        transferViolation: false,
        sameVenueMatch: false,
        message: 'AV Kit is already allocated to booking ' + kb['Booking ID'] + ' (' + kb['Start Time'] + '–' + kb['End Time'] + ' at ' + kb['Venue Name'] + ').'
      };
    }
    if (kb['Venue ID'] === targetVenueId) {
      sameVenueMatch = true;
    } else {
      var gap = Math.min(Math.abs(startMins - kEnd), Math.abs(kStart - endMins));
      if (gap < transferBufferMins) {
        return {
          hardConflict: false,
          transferViolation: true,
          sameVenueMatch: false,
          gapMins: gap,
          message: 'AV Kit transfer between ' + kb['Venue Name'] + ' and target venue has only ' + gap + ' mins gap (requires ' + transferBufferMins + ' mins buffer).'
        };
      }
    }
  }
  return {
    hardConflict: false,
    transferViolation: false,
    sameVenueMatch: sameVenueMatch,
    warning: sameVenueMatch ? 'Same-venue AV Kit preference matched (no transfer needed).' : ''
  };
}

function computeSevarthiStats(activeRows, refDateStr) {
  var refMs = parseYmdMs(refDateStr);
  var weekAgoMs = refMs - 6 * 86400000;
  var monthPrefix = refDateStr.slice(0, 7);

  var weeklyCount = 0;
  var monthlyCount = 0;
  var allTimeCount = activeRows.length;
  var dateSet = {};

  activeRows.forEach(function(r) {
    var dMs = parseYmdMs(r.date);
    if (dMs >= weekAgoMs && dMs <= refMs) weeklyCount++;
    if (String(r.date).indexOf(monthPrefix) === 0) monthlyCount++;
    dateSet[r.date] = true;
  });

  // Compute max consecutive days ending on or including refDate
  var sortedDates = Object.keys(dateSet).sort();
  var maxConsecutive = 0;
  var streak = 0;
  var prevMs = null;
  sortedDates.forEach(function(d) {
    var curMs = parseYmdMs(d);
    if (prevMs !== null && curMs - prevMs === 86400000) {
      streak++;
    } else {
      streak = 1;
    }
    if (streak > maxConsecutive) maxConsecutive = streak;
    prevMs = curMs;
  });

  return {
    weeklyCount: weeklyCount,
    monthlyCount: monthlyCount,
    allTimeCount: allTimeCount,
    consecutiveDays: maxConsecutive
  };
}

function handleAllocationOptions(ss, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  var booking = bookingId ? readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0] : null;
  var date = booking ? booking['Date'] : String(payload.date || '');
  var startTime = booking ? booking['Start Time'] : String(payload.startTime || '');
  var endTime = booking ? booking['End Time'] : String(payload.endTime || '');
  var venueId = booking ? booking['Venue ID'] : String(payload.venueId || '');

  var startMins = parseTimeMins(startTime);
  var endMins = parseTimeMins(endTime);
  var settings = getSettingsMap(ss);
  var weeklyWarn = Number(settings['sevarthi_weekly_warn_limit'] || 3);
  var consecWarn = Number(settings['sevarthi_consecutive_days_warn'] || 3);
  var transferBuffer = Number(settings['av_transfer_buffer_mins'] || 60);

  var allBookings = readSheetObjects(ss, 'Bookings');
  var bookingsMap = indexBy(allBookings, 'Booking ID');
  var sameDateBookings = allBookings.filter(function(b) {
    return b['Date'] === date && b['Booking ID'] !== bookingId && (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
  });

  var allAllocs = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) {
    if (!toBool(a['Active'])) return false;
    var b = bookingsMap[a['Booking ID']];
    return b && (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
  });

  var sevarthis = readSheetObjects(ss, 'Sevarthis').map(function(s) {
    var sid = s['Sevarthi ID'];
    var active = toBool(s['Active']);
    var unavailDates = safeJsonParse(s['Unavailable Dates JSON'], []);
    var isUnavailableDate = unavailDates.indexOf(date) !== -1;
    var conflict = (startMins >= 0 && endMins > startMins) ? findSevarthiTimeConflict(ss, sid, date, startMins, endMins, bookingId) : null;
    var sevRows = allAllocs.filter(function(a) { return a['Sevarthi ID'] === sid; }).map(function(a) { return { date: a['Date'] }; });
    var stats = computeSevarthiStats(sevRows, date || todayIstDate());

    var warnings = [];
    if (stats.weeklyCount >= weeklyWarn) warnings.push('High weekly workload (' + stats.weeklyCount + ' assignments)');
    if (stats.consecutiveDays >= consecWarn) warnings.push('Consecutive days burden (' + stats.consecutiveDays + ' days)');

    return {
      sevarthiId: sid,
      name: s['Name'],
      mobile: String(s['Mobile'] || ''),
      active: active,
      available: active && !isUnavailableDate && !conflict,
      unavailableReason: !active ? 'Inactive' : isUnavailableDate ? 'Marked unavailable on ' + date : conflict ? 'Conflict with ' + conflict.bookingId + ' (' + conflict.startTime + '–' + conflict.endTime + ')' : '',
      stats: stats,
      warnings: warnings
    };
  });

  var avKits = readSheetObjects(ss, 'AvKits').map(function(k) {
    var kid = k['AV Kit ID'];
    var active = toBool(k['Active']);
    var conflictCheck = (startMins >= 0 && endMins > startMins)
      ? checkAvKitConflict(sameDateBookings, kid, venueId, startMins, endMins, transferBuffer)
      : { hardConflict: false, transferViolation: false, sameVenueMatch: false, message: '' };

    return {
      avKitId: kid,
      name: k['Name'],
      active: active,
      notes: k['Notes'] || '',
      available: active && !conflictCheck.hardConflict && !conflictCheck.transferViolation,
      sameVenuePreferred: conflictCheck.sameVenueMatch,
      transferIssue: conflictCheck.transferViolation,
      conflictReason: !active ? 'Inactive' : (conflictCheck.message || '')
    };
  });

  // Sort same-venue preferred AV Kits first
  avKits.sort(function(a, b) {
    if (a.sameVenuePreferred !== b.sameVenuePreferred) return a.sameVenuePreferred ? -1 : 1;
    if (a.available !== b.available) return a.available ? -1 : 1;
    return a.name < b.name ? -1 : 1;
  });

  return ok({ sevarthis: sevarthis, avKits: avKits, transferBufferMins: transferBuffer });
}

function handleSaveAllocation(ss, actor, payload) {
  expireStaleReservations(ss);
  var bookingId = String(payload.bookingId || '').trim();
  if (!bookingId) return fail('VALIDATION_ERROR', 'Booking ID is required.');
  var booking = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!booking) return fail('NOT_FOUND', 'Booking not found.');
  if (booking['Status'] === 'Cancelled' || booking['Status'] === 'Rejected' || booking['Status'] === 'Expired') {
    return fail('INVALID_STATE', 'Cannot allocate resources to a ' + booking['Status'] + ' booking.');
  }

  var sevarthiItems = Array.isArray(payload.sevarthis) ? payload.sevarthis : [];
  var avKitId = payload.avKitId !== undefined ? String(payload.avKitId || '').trim() : booking['AV Kit ID'];
  var date = booking['Date'];
  var startMins = parseTimeMins(booking['Start Time']);
  var endMins = parseTimeMins(booking['End Time']);
  var settings = getSettingsMap(ss);
  var transferBuffer = Number(settings['av_transfer_buffer_mins'] || 60);

  // Check approved exceptions for this booking
  var approvedExceptions = readSheetObjects(ss, 'ExceptionApprovals').filter(function(e) {
    return e['Booking ID'] === bookingId && e['Status'] === 'Approved';
  });
  var hasSevException = approvedExceptions.some(function(e) { return e['Request Type'] === 'SEVARTHI_CONFLICT'; });
  var hasAvException = approvedExceptions.some(function(e) { return e['Request Type'] === 'AV_TRANSFER_BUFFER'; });

  // Validate Sevarthis
  var sevarthisMap = indexBy(readSheetObjects(ss, 'Sevarthis'), 'Sevarthi ID');
  var validatedSevarthis = [];
  var pocId = '';
  var pocName = '';

  for (var i = 0; i < sevarthiItems.length; i++) {
    var item = sevarthiItems[i];
    var sid = String(item.sevarthiId || '').trim();
    var roleLabel = item.roleLabel === 'POC' ? 'POC' : 'Support';
    var sev = sevarthisMap[sid];
    if (!sev || !toBool(sev['Active'])) {
      return fail('VALIDATION_ERROR', 'Selected Sevarthi (' + sid + ') is inactive or not found.');
    }
    var unavail = safeJsonParse(sev['Unavailable Dates JSON'], []);
    if (unavail.indexOf(date) !== -1 && !hasSevException) {
      return fail('CONFLICT', sev['Name'] + ' is marked unavailable on ' + date + '.');
    }
    var conflict = findSevarthiTimeConflict(ss, sid, date, startMins, endMins, bookingId);
    if (conflict && !hasSevException) {
      return fail('CONFLICT', sev['Name'] + ' has an overlapping assignment (' + conflict.bookingId + ' ' + conflict.startTime + '–' + conflict.endTime + ').');
    }
    if (roleLabel === 'POC' && !pocId) {
      pocId = sid;
      pocName = sev['Name'];
    }
    validatedSevarthis.push({
      sevarthiId: sid,
      sevarthiName: sev['Name'],
      roleLabel: roleLabel
    });
  }

  // Validate AV Kit
  var avKitName = '';
  if (avKitId) {
    var avKit = readSheetObjects(ss, 'AvKits').filter(function(k) { return k['AV Kit ID'] === avKitId; })[0];
    if (!avKit || !toBool(avKit['Active'])) {
      return fail('VALIDATION_ERROR', 'Selected AV Kit is inactive or missing.');
    }
    var sameDateBookings = readSheetObjects(ss, 'Bookings').filter(function(b) {
      return b['Date'] === date && b['Booking ID'] !== bookingId && (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
    });
    var avCheck = checkAvKitConflict(sameDateBookings, avKitId, booking['Venue ID'], startMins, endMins, transferBuffer);
    if (avCheck.hardConflict) {
      return fail('CONFLICT', avCheck.message);
    }
    if (avCheck.transferViolation && !hasAvException) {
      return fail('TRANSFER_BUFFER_CONFLICT', avCheck.message);
    }
    avKitName = avKit['Name'];
  }

  // Deactivate previous allocations for this booking & write new set
  var now = nowIstIso();
  readSheetObjects(ss, 'BookingSevarthis').forEach(function(a) {
    if (a['Booking ID'] === bookingId && toBool(a['Active'])) {
      updateRowByKey(ss, 'BookingSevarthis', 'Allocation ID', a['Allocation ID'], { 'Active': false });
    }
  });

  validatedSevarthis.forEach(function(vs) {
    appendRowByHeaders(ss, 'BookingSevarthis', {
      'Allocation ID': generateId('ALLOC'),
      'Booking ID': bookingId,
      'Sevarthi ID': vs.sevarthiId,
      'Sevarthi Name': vs.sevarthiName,
      'Role Label': vs.roleLabel,
      'Date': date,
      'Start Time': booking['Start Time'],
      'End Time': booking['End Time'],
      'Assigned By': actor.username,
      'Assigned At': now,
      'Active': true
    });
  });

  var bookingPatch = {
    'AV Kit ID': avKitId,
    'AV Kit Name': avKitName,
    'Updated By': actor.username,
    'Updated At': now
  };
  if (pocId) {
    bookingPatch['Sevarthi POC ID'] = pocId;
    bookingPatch['Sevarthi POC Name'] = pocName;
  }
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, bookingPatch);
  writeAuditLog(ss, actor, 'ALLOCATION_SAVE', 'Booking', bookingId, 'Saved Sevarthi (' + validatedSevarthis.length + ') and AV Kit (' + (avKitName || 'None') + ') allocation', { sevarthis: validatedSevarthis, avKitId: avKitId });
  invalidateDashboardCache();

  return ok({ bookingId: bookingId, avKitId: avKitId, avKitName: avKitName, sevarthis: validatedSevarthis });
}

function handleAvSchedule(ss, payload) {
  expireStaleReservations(ss);
  var kits = readSheetObjects(ss, 'AvKits').map(function(k) {
    return { avKitId: k['AV Kit ID'], name: k['Name'], active: toBool(k['Active']), notes: k['Notes'] || '' };
  });
  var settings = getSettingsMap(ss);
  var transferBuffer = Number(settings['av_transfer_buffer_mins'] || 60);
  var bookings = readSheetObjects(ss, 'Bookings').filter(function(b) {
    return b['AV Kit ID'] && (b['Status'] === 'Reserved' || b['Status'] === 'Confirmed');
  });

  if (payload && payload.dateFrom) bookings = bookings.filter(function(b) { return b['Date'] >= payload.dateFrom; });
  if (payload && payload.dateTo) bookings = bookings.filter(function(b) { return b['Date'] <= payload.dateTo; });

  bookings.sort(function(a, b) {
    if (a['Date'] !== b['Date']) return a['Date'] < b['Date'] ? -1 : 1;
    return a['Start Time'] < b['Start Time'] ? -1 : 1;
  });

  var schedule = bookings.map(function(b) {
    return {
      bookingId: b['Booking ID'],
      avKitId: b['AV Kit ID'],
      avKitName: b['AV Kit Name'],
      programmeType: b['Programme Type'],
      date: b['Date'],
      startTime: b['Start Time'],
      endTime: b['End Time'],
      venueId: b['Venue ID'],
      venueName: b['Venue Name'],
      area: b['Area'],
      status: b['Status'],
      completionStatus: b['CompletionStatus']
    };
  });

  // Detect any cross-venue transfer flags across schedule
  var transfers = [];
  for (var i = 0; i < schedule.length; i++) {
    for (var j = i + 1; j < schedule.length; j++) {
      var a = schedule[i];
      var b = schedule[j];
      if (a.avKitId === b.avKitId && a.date === b.date) {
        var aStart = parseTimeMins(a.startTime), aEnd = parseTimeMins(a.endTime);
        var bStart = parseTimeMins(b.startTime), bEnd = parseTimeMins(b.endTime);
        var overlap = timesOverlap(aStart, aEnd, bStart, bEnd);
        var gap = Math.min(Math.abs(bStart - aEnd), Math.abs(aStart - bEnd));
        transfers.push({
          avKitId: a.avKitId,
          avKitName: a.avKitName,
          date: a.date,
          fromBookingId: a.bookingId,
          fromVenue: a.venueName,
          toBookingId: b.bookingId,
          toVenue: b.venueName,
          sameVenue: a.venueId === b.venueId,
          overlapConflict: overlap,
          gapMins: overlap ? 0 : gap,
          feasible: !overlap && (a.venueId === b.venueId || gap >= transferBuffer)
        });
      }
    }
  }

  return ok({ avKits: kits, schedule: schedule, transfers: transfers, transferBufferMins: transferBuffer });
}

// ======================== EXCEPTIONS ========================

function handleListExceptions(ss, actor, payload) {
  var rows = readSheetObjects(ss, 'ExceptionApprovals');
  if (actor.role === 'OPERATOR') {
    rows = rows.filter(function(r) { return r['Requested By'] === actor.username; });
  }
  if (payload && payload.status) {
    rows = rows.filter(function(r) { return r['Status'] === payload.status; });
  }
  rows.sort(function(a, b) { return a['Requested At'] > b['Requested At'] ? -1 : 1; });
  return ok({
    exceptions: rows.map(function(r) {
      return {
        exceptionId: r['Exception ID'],
        bookingId: r['Booking ID'],
        requestType: r['Request Type'],
        requestedBy: r['Requested By'],
        requestedAt: r['Requested At'],
        reason: r['Reason'],
        payload: safeJsonParse(r['Payload JSON'], {}),
        status: r['Status'],
        reviewedBy: r['Reviewed By'] || '',
        reviewedAt: r['Reviewed At'] || '',
        decisionReason: r['Decision Reason'] || ''
      };
    })
  });
}

function handleRequestException(ss, actor, payload) {
  var bookingId = String(payload.bookingId || '').trim();
  var requestType = String(payload.requestType || '').trim();
  var reason = String(payload.reason || '').trim();
  var allowedTypes = ['CAPACITY_OVERRIDE', 'AV_TRANSFER_BUFFER', 'SEVARTHI_CONFLICT', 'REPORT_DATE_CORRECTION'];
  if (allowedTypes.indexOf(requestType) === -1 || !reason) {
    return fail('VALIDATION_ERROR', 'Valid requestType and reason are required.');
  }
  var now = nowIstIso();
  var excId = generateId('EXC');
  appendRowByHeaders(ss, 'ExceptionApprovals', {
    'Exception ID': excId,
    'Booking ID': bookingId,
    'Request Type': requestType,
    'Requested By': actor.username,
    'Requested At': now,
    'Reason': reason,
    'Payload JSON': JSON.stringify(payload.details || {}),
    'Status': 'Pending',
    'Reviewed By': '',
    'Reviewed At': '',
    'Decision Reason': ''
  });
  writeAuditLog(ss, actor, 'EXCEPTION_REQUEST', 'Exception', excId, 'Requested exception (' + requestType + ')', { bookingId: bookingId, reason: reason });
  invalidateDashboardCache();
  return ok({ exceptionId: excId, status: 'Pending' });
}

function handleVerifyException(ss, payload) {
  var exceptionId = String(payload.exceptionId || '').trim();
  var exc = readSheetObjects(ss, 'ExceptionApprovals').filter(function(e) { return e['Exception ID'] === exceptionId; })[0];
  if (!exc) return fail('NOT_FOUND', 'Exception request not found.');
  var booking = exc['Booking ID'] ? readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === exc['Booking ID']; })[0] : null;
  var details = safeJsonParse(exc['Payload JSON'], {});
  var options = null;
  if (booking) {
    options = handleAllocationOptions(ss, { bookingId: booking['Booking ID'] }).data;
  } else if (details.date) {
    options = handleAllocationOptions(ss, { date: details.date, startTime: details.startTime || '18:00', endTime: details.endTime || '20:00', venueId: details.venueId || '' }).data;
  }
  return ok({
    exception: {
      exceptionId: exc['Exception ID'],
      bookingId: exc['Booking ID'],
      requestType: exc['Request Type'],
      requestedBy: exc['Requested By'],
      requestedAt: exc['Requested At'],
      reason: exc['Reason'],
      payload: details,
      status: exc['Status'],
      reviewedBy: exc['Reviewed By'],
      reviewedAt: exc['Reviewed At'],
      decisionReason: exc['Decision Reason']
    },
    booking: booking ? formatBookingObject(booking) : null,
    feasibility: options
  });
}

function handleDecideException(ss, actor, payload) {
  var exceptionId = String(payload.exceptionId || '').trim();
  var decision = String(payload.decision || '').trim(); // 'Approved' | 'Rejected'
  var decisionReason = String(payload.decisionReason || '').trim();
  if (!exceptionId || (decision !== 'Approved' && decision !== 'Rejected') || !decisionReason) {
    return fail('VALIDATION_ERROR', 'Exception ID, decision (Approved/Rejected), and decision reason are required.');
  }
  var exc = readSheetObjects(ss, 'ExceptionApprovals').filter(function(e) { return e['Exception ID'] === exceptionId; })[0];
  if (!exc) return fail('NOT_FOUND', 'Exception not found.');
  if (exc['Status'] !== 'Pending') {
    return fail('INVALID_STATE', 'Exception has already been reviewed (' + exc['Status'] + ').');
  }
  var now = nowIstIso();
  updateRowByKey(ss, 'ExceptionApprovals', 'Exception ID', exceptionId, {
    'Status': decision,
    'Reviewed By': actor.username,
    'Reviewed At': now,
    'Decision Reason': decisionReason
  });
  if (decision === 'Approved' && exc['Booking ID']) {
    var b = readSheetObjects(ss, 'Bookings').filter(function(x) { return x['Booking ID'] === exc['Booking ID']; })[0];
    if (b) {
      updateRowByKey(ss, 'Bookings', 'Booking ID', b['Booking ID'], {
        'Exception Approved': true,
        'Exception ID': exceptionId,
        'Updated By': actor.username,
        'Updated At': now
      });
    }
  }
  writeAuditLog(ss, actor, 'EXCEPTION_' + decision.toUpperCase(), 'Exception', exceptionId, decision + ' exception ' + exceptionId, { decisionReason: decisionReason });
  invalidateDashboardCache();
  return ok({ exceptionId: exceptionId, status: decision });
}

// ======================== PROGRAMME REPORTS & TEMPLATES ========================

function handleListReportFields(ss, payload) {
  var rows = readSheetObjects(ss, 'ProgrammeReportFields').map(function(f) {
    return {
      fieldId: f['Field ID'],
      programmeType: f['Programme Type'],
      label: f['Label'],
      type: f['Type'],
      required: toBool(f['Required']),
      displayOrder: Number(f['Display Order'] || 0),
      active: toBool(f['Active']),
      dropdownOptions: safeJsonParse(f['Dropdown Options JSON'], [])
    };
  });
  if (payload && payload.programmeType) {
    rows = rows.filter(function(f) { return f.programmeType === payload.programmeType; });
  }
  if (payload && payload.activeOnly) {
    rows = rows.filter(function(f) { return f.active; });
  }
  rows.sort(function(a, b) { return a.displayOrder - b.displayOrder; });
  return ok({ fields: rows });
}

function handleSaveReportField(ss, actor, payload) {
  var label = String(payload.label || '').trim();
  var programmeType = String(payload.programmeType || 'PROJECTOR_SHOW').trim();
  var type = String(payload.type || 'Text').trim();
  var allowedTypes = ['Text', 'Number', 'Date', 'Dropdown', 'Yes/No', 'Multiline'];
  if (!label || allowedTypes.indexOf(type) === -1) {
    return fail('VALIDATION_ERROR', 'Valid field label and type are required.');
  }
  var dropdownOptions = Array.isArray(payload.dropdownOptions) ? payload.dropdownOptions : [];
  var fieldId = payload.fieldId ? String(payload.fieldId).trim() : '';

  if (fieldId) {
    var existing = readSheetObjects(ss, 'ProgrammeReportFields').filter(function(f) { return f['Field ID'] === fieldId; })[0];
    if (!existing) return fail('NOT_FOUND', 'Report field not found.');
    var patch = {
      'Label': label,
      'Type': type,
      'Required': Boolean(payload.required),
      'Display Order': payload.displayOrder !== undefined ? Number(payload.displayOrder) : Number(existing['Display Order']),
      'Active': payload.active !== undefined ? Boolean(payload.active) : toBool(existing['Active']),
      'Dropdown Options JSON': JSON.stringify(dropdownOptions)
    };
    updateRowByKey(ss, 'ProgrammeReportFields', 'Field ID', fieldId, patch);
    writeAuditLog(ss, actor, 'REPORT_TEMPLATE_UPDATE', 'ProgrammeReportField', fieldId, 'Updated custom report field "' + label + '"', patch);
    return ok({ fieldId: fieldId });
  } else {
    fieldId = generateId('PRF');
    var all = readSheetObjects(ss, 'ProgrammeReportFields');
    var nextOrder = payload.displayOrder !== undefined ? Number(payload.displayOrder) : (all.length + 1);
    appendRowByHeaders(ss, 'ProgrammeReportFields', {
      'Field ID': fieldId,
      'Programme Type': programmeType,
      'Label': label,
      'Type': type,
      'Required': Boolean(payload.required),
      'Display Order': nextOrder,
      'Active': payload.active !== false,
      'Dropdown Options JSON': JSON.stringify(dropdownOptions)
    });
    writeAuditLog(ss, actor, 'REPORT_TEMPLATE_CREATE', 'ProgrammeReportField', fieldId, 'Added custom report field "' + label + '"', { type: type });
    return ok({ fieldId: fieldId });
  }
}

function handleReorderReportFields(ss, actor, payload) {
  var orderedIds = Array.isArray(payload.fieldIds) ? payload.fieldIds : [];
  orderedIds.forEach(function(fid, idx) {
    updateRowByKey(ss, 'ProgrammeReportFields', 'Field ID', fid, { 'Display Order': idx + 1 });
  });
  writeAuditLog(ss, actor, 'REPORT_TEMPLATE_REORDER', 'ProgrammeReportField', 'LIST', 'Reordered custom report fields', { orderedIds: orderedIds });
  return handleListReportFields(ss, {});
}

function formatReportObject(r, venuesMap) {
  var v = venuesMap ? venuesMap[r['Venue ID']] : null;
  return {
    reportId: r['Report ID'],
    bookingId: r['Booking ID'],
    programmeType: r['Programme Type'],
    date: r['Date'],
    startTime: r['Start Time'],
    endTime: r['End Time'],
    mahatmaCoordinator: r['Mahatma Coordinator'],
    venueId: r['Venue ID'],
    venueName: v ? v['Name'] : r['Venue ID'],
    area: v ? v['Area'] : '',
    maleAttendance: Number(r['Male Attendance'] || 0),
    maleMumukshus: Number(r['Male Mumukshus'] || 0),
    femaleAttendance: Number(r['Female Attendance'] || 0),
    femaleMumukshus: Number(r['Female Mumukshus'] || 0),
    childrenAttendance: Number(r['Children Attendance'] || 0),
    totalAttendance: Number(r['Total Attendance'] || 0),
    totalMumukshus: Number(r['Total Mumukshus'] || 0),
    customFields: safeJsonParse(r['Custom Fields JSON'], {}),
    remarks: r['Remarks'] || '',
    submittedBy: r['Submitted By'],
    submittedAt: r['Submitted At'],
    updatedBy: r['Updated By'],
    updatedAt: r['Updated At'],
    reportVersion: Number(r['Report Version'] || 1)
  };
}

function validateNonNegInt(val, label) {
  if (val === '' || val === null || val === undefined) return { err: label + ' is required.' };
  var n = Number(val);
  if (isNaN(n) || n < 0 || Math.floor(n) !== n) {
    return { err: label + ' must be a non-negative integer.' };
  }
  return { val: n };
}

function handleSubmitReport(ss, actor, payload) {
  var bookingId = String(payload.bookingId || '').trim();
  if (!bookingId) return fail('VALIDATION_ERROR', 'Booking ID is required.');

  var booking = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!booking) return fail('NOT_FOUND', 'Booking not found.');
  if (booking['Status'] !== 'Confirmed') {
    return fail('INVALID_STATE', 'Completion report can only be submitted for Confirmed bookings.');
  }

  var existingReports = readSheetObjects(ss, 'ProgrammeReports');
  if (existingReports.some(function(r) { return r['Booking ID'] === bookingId; })) {
    return fail('DUPLICATE_REPORT', 'A completion report has already been submitted for this booking.');
  }

  var date = String(payload.date || booking['Date']).trim();
  var startTime = String(payload.startTime || booking['Start Time']).trim();
  var endTime = String(payload.endTime || booking['End Time']).trim();
  var mahatma = String(payload.mahatmaCoordinator || booking['Mahatma Coordinator'] || '').trim();
  var venueId = String(payload.venueId || booking['Venue ID']).trim();

  if (!date || !startTime || !endTime || !mahatma || !venueId) {
    return fail('VALIDATION_ERROR', 'Date, Start/End Time, Mahatma/Coordinator, and Venue are mandatory.');
  }

  // Date must equal booking date unless an approved REPORT_DATE_CORRECTION exception exists
  if (date !== booking['Date']) {
    var hasDateCorrection = readSheetObjects(ss, 'ExceptionApprovals').some(function(e) {
      return e['Booking ID'] === bookingId && e['Request Type'] === 'REPORT_DATE_CORRECTION' && e['Status'] === 'Approved';
    });
    if (!hasDateCorrection) {
      return fail('VALIDATION_ERROR', 'Report date must match the booking date (' + booking['Date'] + ') unless an admin-authorised date correction exception is approved.');
    }
  }

  var mAtt = validateNonNegInt(payload.maleAttendance, 'Male Attendance');
  var fAtt = validateNonNegInt(payload.femaleAttendance, 'Female Attendance');
  var cAtt = validateNonNegInt(payload.childrenAttendance !== undefined ? payload.childrenAttendance : 0, 'Children Attendance');
  var mMum = validateNonNegInt(payload.maleMumukshus !== undefined ? payload.maleMumukshus : 0, 'Male Mumukshus');
  var fMum = validateNonNegInt(payload.femaleMumukshus !== undefined ? payload.femaleMumukshus : 0, 'Female Mumukshus');

  var errs = [mAtt.err, fAtt.err, cAtt.err, mMum.err, fMum.err].filter(Boolean);
  if (errs.length > 0) return fail('VALIDATION_ERROR', errs.join(' '));

  if (mMum.val > mAtt.val) return fail('VALIDATION_ERROR', 'Male Mumukshus cannot exceed Male Attendance.');
  if (fMum.val > fAtt.val) return fail('VALIDATION_ERROR', 'Female Mumukshus cannot exceed Female Attendance.');

  // Validate mandatory custom fields for Projector Show
  var customFields = payload.customFields || {};
  if (booking['Programme Type'] === 'PROJECTOR_SHOW') {
    var templateFields = readSheetObjects(ss, 'ProgrammeReportFields').filter(function(f) {
      return f['Programme Type'] === 'PROJECTOR_SHOW' && toBool(f['Active']) && toBool(f['Required']);
    });
    for (var i = 0; i < templateFields.length; i++) {
      var tf = templateFields[i];
      var val = customFields[tf['Field ID']];
      if (val === undefined || val === null || String(val).trim() === '') {
        return fail('VALIDATION_ERROR', 'Mandatory field "' + tf['Label'] + '" is required.');
      }
    }
  }

  var totalAttendance = mAtt.val + fAtt.val + cAtt.val;
  var totalMumukshus = mMum.val + fMum.val;
  var now = nowIstIso();
  var reportId = generateId('RPT');

  var reportRow = {
    'Report ID': reportId,
    'Booking ID': bookingId,
    'Programme Type': booking['Programme Type'],
    'Date': date,
    'Start Time': startTime,
    'End Time': endTime,
    'Mahatma Coordinator': mahatma,
    'Venue ID': venueId,
    'Male Attendance': mAtt.val,
    'Male Mumukshus': mMum.val,
    'Female Attendance': fAtt.val,
    'Female Mumukshus': fMum.val,
    'Children Attendance': cAtt.val,
    'Total Attendance': totalAttendance,
    'Total Mumukshus': totalMumukshus,
    'Custom Fields JSON': JSON.stringify(customFields),
    'Remarks': String(payload.remarks || ''),
    'Submitted By': actor.username,
    'Submitted At': now,
    'Updated By': actor.username,
    'Updated At': now,
    'Report Version': 1
  };

  appendRowByHeaders(ss, 'ProgrammeReports', reportRow);
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, {
    'CompletionStatus': 'Completed',
    'Mahatma Coordinator': mahatma,
    'Updated By': actor.username,
    'Updated At': now
  });
  appendStatusHistory(ss, bookingId, booking['Status'], booking['Status'], booking['CompletionStatus'], 'Completed', 'Completion report submitted (' + reportId + ')', actor.username, now);
  writeAuditLog(ss, actor, 'REPORT_SUBMIT', 'ProgrammeReport', reportId, 'Submitted completion report for booking ' + bookingId + ' (Total: ' + totalAttendance + ')', { totalAttendance: totalAttendance, totalMumukshus: totalMumukshus });
  invalidateDashboardCache();

  var venuesMap = indexBy(readSheetObjects(ss, 'Venues'), 'Venue ID');
  return ok({ report: formatReportObject(reportRow, venuesMap) });
}

function handleUpdateReport(ss, actor, payload) {
  var reportId = String(payload.reportId || '').trim();
  var changeReason = String(payload.changeReason || '').trim();
  if (!reportId || !changeReason) {
    return fail('VALIDATION_ERROR', 'Report ID and Change Reason are required.');
  }
  var existing = readSheetObjects(ss, 'ProgrammeReports').filter(function(r) { return r['Report ID'] === reportId; })[0];
  if (!existing) return fail('NOT_FOUND', 'Programme report not found.');

  var booking = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === existing['Booking ID']; })[0];
  var isReopened = booking && booking['CompletionStatus'] === 'Reopened';
  if (actor.role !== 'ADMIN' && !isReopened) {
    return fail('FORBIDDEN', 'Only Admins can edit submitted reports unless the programme has been reopened by an Admin.');
  }

  var mAtt = validateNonNegInt(payload.maleAttendance !== undefined ? payload.maleAttendance : existing['Male Attendance'], 'Male Attendance');
  var fAtt = validateNonNegInt(payload.femaleAttendance !== undefined ? payload.femaleAttendance : existing['Female Attendance'], 'Female Attendance');
  var cAtt = validateNonNegInt(payload.childrenAttendance !== undefined ? payload.childrenAttendance : existing['Children Attendance'], 'Children Attendance');
  var mMum = validateNonNegInt(payload.maleMumukshus !== undefined ? payload.maleMumukshus : existing['Male Mumukshus'], 'Male Mumukshus');
  var fMum = validateNonNegInt(payload.femaleMumukshus !== undefined ? payload.femaleMumukshus : existing['Female Mumukshus'], 'Female Mumukshus');

  var errs = [mAtt.err, fAtt.err, cAtt.err, mMum.err, fMum.err].filter(Boolean);
  if (errs.length > 0) return fail('VALIDATION_ERROR', errs.join(' '));
  if (mMum.val > mAtt.val) return fail('VALIDATION_ERROR', 'Male Mumukshus cannot exceed Male Attendance.');
  if (fMum.val > fAtt.val) return fail('VALIDATION_ERROR', 'Female Mumukshus cannot exceed Female Attendance.');

  var totalAttendance = mAtt.val + fAtt.val + cAtt.val;
  var totalMumukshus = mMum.val + fMum.val;
  var prevVersion = Number(existing['Report Version'] || 1);
  var nextVersion = prevVersion + 1;
  var now = nowIstIso();

  var venuesMap = indexBy(readSheetObjects(ss, 'Venues'), 'Venue ID');
  var prevSnapshot = formatReportObject(existing, venuesMap);

  var patch = {
    'Date': payload.date !== undefined ? String(payload.date) : existing['Date'],
    'Start Time': payload.startTime !== undefined ? String(payload.startTime) : existing['Start Time'],
    'End Time': payload.endTime !== undefined ? String(payload.endTime) : existing['End Time'],
    'Mahatma Coordinator': payload.mahatmaCoordinator !== undefined ? String(payload.mahatmaCoordinator) : existing['Mahatma Coordinator'],
    'Male Attendance': mAtt.val,
    'Male Mumukshus': mMum.val,
    'Female Attendance': fAtt.val,
    'Female Mumukshus': fMum.val,
    'Children Attendance': cAtt.val,
    'Total Attendance': totalAttendance,
    'Total Mumukshus': totalMumukshus,
    'Custom Fields JSON': payload.customFields !== undefined ? JSON.stringify(payload.customFields) : existing['Custom Fields JSON'],
    'Remarks': payload.remarks !== undefined ? String(payload.remarks) : existing['Remarks'],
    'Updated By': actor.username,
    'Updated At': now,
    'Report Version': nextVersion
  };

  var updatedRow = Object.assign({}, existing, patch);
  var newSnapshot = formatReportObject(updatedRow, venuesMap);

  updateRowByKey(ss, 'ProgrammeReports', 'Report ID', reportId, patch);
  appendRowByHeaders(ss, 'ProgrammeReportHistory', {
    'History ID': generateId('RPH'),
    'Report ID': reportId,
    'Booking ID': existing['Booking ID'],
    'Previous Version': prevVersion,
    'Updated Version': nextVersion,
    'Previous Data JSON': JSON.stringify(prevSnapshot),
    'Updated Data JSON': JSON.stringify(newSnapshot),
    'Changed By': actor.username,
    'Changed At': now,
    'Change Reason': changeReason
  });

  if (booking && booking['CompletionStatus'] === 'Reopened') {
    updateRowByKey(ss, 'Bookings', 'Booking ID', booking['Booking ID'], {
      'CompletionStatus': 'Completed',
      'Updated By': actor.username,
      'Updated At': now
    });
    appendStatusHistory(ss, booking['Booking ID'], booking['Status'], booking['Status'], 'Reopened', 'Completed', 'Report corrected: ' + changeReason, actor.username, now);
  }

  writeAuditLog(ss, actor, 'REPORT_UPDATE', 'ProgrammeReport', reportId, 'Edited report v' + prevVersion + ' -> v' + nextVersion, { reason: changeReason });
  invalidateDashboardCache();

  return ok({ report: newSnapshot });
}

function handleReopenProgramme(ss, actor, payload) {
  var bookingId = String(payload.bookingId || '').trim();
  var reason = String(payload.reason || '').trim();
  if (!bookingId || !reason) {
    return fail('VALIDATION_ERROR', 'Booking ID and reopen reason are required.');
  }
  var booking = readSheetObjects(ss, 'Bookings').filter(function(b) { return b['Booking ID'] === bookingId; })[0];
  if (!booking) return fail('NOT_FOUND', 'Booking not found.');
  if (booking['CompletionStatus'] !== 'Completed') {
    return fail('INVALID_STATE', 'Only Completed programmes can be reopened.');
  }
  var now = nowIstIso();
  updateRowByKey(ss, 'Bookings', 'Booking ID', bookingId, {
    'CompletionStatus': 'Reopened',
    'Updated By': actor.username,
    'Updated At': now
  });
  appendStatusHistory(ss, bookingId, booking['Status'], booking['Status'], 'Completed', 'Reopened', reason, actor.username, now);
  writeAuditLog(ss, actor, 'PROGRAMME_REOPEN', 'Booking', bookingId, 'Reopened completed programme ' + bookingId, { reason: reason });
  invalidateDashboardCache();
  return ok({ bookingId: bookingId, completionStatus: 'Reopened' });
}

function handleGetReport(ss, payload) {
  var venuesMap = indexBy(readSheetObjects(ss, 'Venues'), 'Venue ID');
  var reports = readSheetObjects(ss, 'ProgrammeReports');
  var found = null;
  if (payload.reportId) found = reports.filter(function(r) { return r['Report ID'] === payload.reportId; })[0];
  else if (payload.bookingId) found = reports.filter(function(r) { return r['Booking ID'] === payload.bookingId; })[0];
  if (!found) return fail('NOT_FOUND', 'Report not found.');
  return ok({ report: formatReportObject(found, venuesMap) });
}

function handleGetReportHistory(ss, payload) {
  var reportId = String(payload.reportId || '').trim();
  var bookingId = String(payload.bookingId || '').trim();
  var rows = readSheetObjects(ss, 'ProgrammeReportHistory').filter(function(h) {
    return (reportId && h['Report ID'] === reportId) || (bookingId && h['Booking ID'] === bookingId);
  });
  rows.sort(function(a, b) { return Number(b['Updated Version']) - Number(a['Updated Version']); });
  return ok({
    history: rows.map(function(h) {
      return {
        historyId: h['History ID'],
        reportId: h['Report ID'],
        bookingId: h['Booking ID'],
        previousVersion: Number(h['Previous Version']),
        updatedVersion: Number(h['Updated Version']),
        previousData: safeJsonParse(h['Previous Data JSON'], {}),
        updatedData: safeJsonParse(h['Updated Data JSON'], {}),
        changedBy: h['Changed By'],
        changedAt: h['Changed At'],
        changeReason: h['Change Reason']
      };
    })
  });
}

function handleListReports(ss, payload) {
  expireStaleReservations(ss);
  var tab = String((payload && payload.tab) || 'ALL').toUpperCase();
  var page = Math.max(1, Number((payload && payload.page) || 1));
  var pageSize = Math.min(100, Math.max(1, Number((payload && payload.pageSize) || 20)));

  var venuesMap = indexBy(readSheetObjects(ss, 'Venues'), 'Venue ID');
  var reports = readSheetObjects(ss, 'ProgrammeReports').map(function(r) { return formatReportObject(r, venuesMap); });
  var bookings = readSheetObjects(ss, 'Bookings');

  if (tab === 'PENDING') {
    var reportedIds = {};
    reports.forEach(function(r) { reportedIds[r.bookingId] = true; });
    var pending = bookings.filter(function(b) {
      return b['Status'] === 'Confirmed' && b['CompletionStatus'] !== 'Completed' && !reportedIds[b['Booking ID']];
    }).map(function(b) {
      return {
        reportId: '',
        bookingId: b['Booking ID'],
        programmeType: b['Programme Type'],
        date: b['Date'],
        startTime: b['Start Time'],
        endTime: b['End Time'],
        mahatmaCoordinator: b['Mahatma Coordinator'] || '',
        venueId: b['Venue ID'],
        venueName: b['Venue Name'],
        area: b['Area'],
        submissionStatus: b['CompletionStatus'] || 'ReportPending',
        totalAttendance: 0,
        totalMumukshus: 0,
        reportVersion: 0
      };
    });
    pending = applyReportListFilters(pending, payload);
    pending.sort(function(a, b) { return a.date > b.date ? -1 : 1; });
    var totalPending = pending.length;
    var pagedPending = pending.slice((page - 1) * pageSize, page * pageSize);
    return ok({ items: pagedPending, total: totalPending, page: page, pageSize: pageSize, tab: tab });
  }

  var bookingsMap = indexBy(bookings, 'Booking ID');
  var items = reports.map(function(r) {
    var b = bookingsMap[r.bookingId];
    return Object.assign({}, r, { submissionStatus: b ? b['CompletionStatus'] : 'Completed' });
  });

  if (tab === 'APT_SATSANG') {
    items = items.filter(function(r) { return r.programmeType === 'APT_SATSANG'; });
  } else if (tab === 'PROJECTOR_SHOW') {
    items = items.filter(function(r) { return r.programmeType === 'PROJECTOR_SHOW'; });
  }

  items = applyReportListFilters(items, payload);
  items.sort(function(a, b) { return a.date > b.date ? -1 : 1; });
  var total = items.length;
  var paged = items.slice((page - 1) * pageSize, page * pageSize);
  return ok({ items: paged, total: total, page: page, pageSize: pageSize, tab: tab });
}

function applyReportListFilters(items, payload) {
  if (!payload) return items;
  if (payload.dateFrom) items = items.filter(function(i) { return i.date >= payload.dateFrom; });
  if (payload.dateTo) items = items.filter(function(i) { return i.date <= payload.dateTo; });
  if (payload.programmeType) items = items.filter(function(i) { return i.programmeType === payload.programmeType; });
  if (payload.venueId) items = items.filter(function(i) { return i.venueId === payload.venueId; });
  if (payload.mahatma) {
    var q = String(payload.mahatma).toLowerCase();
    items = items.filter(function(i) { return String(i.mahatmaCoordinator || '').toLowerCase().indexOf(q) !== -1; });
  }
  if (payload.submissionStatus) {
    items = items.filter(function(i) { return i.submissionStatus === payload.submissionStatus; });
  }
  return items;
}

function handleExportReportsCsv(ss, payload) {
  var res = handleListReports(ss, Object.assign({}, payload, { page: 1, pageSize: 5000 }));
  if (!res.ok) return res;
  var rows = res.data.items;
  var header = ['Report ID', 'Booking ID', 'Programme Type', 'Date', 'Start Time', 'End Time', 'Mahatma/Coordinator', 'Venue', 'Male', 'Male Mumukshus', 'Female', 'Female Mumukshus', 'Children', 'Total Attendance', 'Total Mumukshus', 'Version', 'Status'];
  var lines = [header.map(csvEscape).join(',')];
  rows.forEach(function(r) {
    lines.push([
      r.reportId, r.bookingId, r.programmeType, r.date, r.startTime, r.endTime,
      r.mahatmaCoordinator, r.venueName,
      r.maleAttendance || 0, r.maleMumukshus || 0,
      r.femaleAttendance || 0, r.femaleMumukshus || 0,
      r.childrenAttendance || 0, r.totalAttendance || 0, r.totalMumukshus || 0,
      r.reportVersion || 0, r.submissionStatus || ''
    ].map(csvEscape).join(','));
  });
  return ok({ csv: lines.join('\n'), count: rows.length });
}

// ======================== MANAGEMENT DASHBOARD AGGREGATION ========================

function resolveFilterDateRange(payload) {
  var preset = String((payload && payload.preset) || 'CURRENT_MONTH').toUpperCase();
  var today = todayIstDate();
  var parts = today.split('-');
  var y = Number(parts[0]);
  var m = Number(parts[1]); // 1..12

  if (preset === 'ALL_TIME') return { dateFrom: '', dateTo: '', preset: preset };
  if (preset === 'CUSTOM') return { dateFrom: payload.dateFrom || '', dateTo: payload.dateTo || '', preset: preset };
  if (preset === 'CURRENT_MONTH') {
    return { dateFrom: pad4(y) + '-' + pad2(m) + '-01', dateTo: pad4(y) + '-' + pad2(m) + '-' + pad2(daysInMonth(y, m)), preset: preset };
  }
  if (preset === 'PREVIOUS_MONTH') {
    var pm = m === 1 ? 12 : m - 1;
    var py = m === 1 ? y - 1 : y;
    return { dateFrom: pad4(py) + '-' + pad2(pm) + '-01', dateTo: pad4(py) + '-' + pad2(pm) + '-' + pad2(daysInMonth(py, pm)), preset: preset };
  }
  if (preset === 'CURRENT_QUARTER') {
    var qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
    var qEndMonth = qStartMonth + 2;
    return { dateFrom: pad4(y) + '-' + pad2(qStartMonth) + '-01', dateTo: pad4(y) + '-' + pad2(qEndMonth) + '-' + pad2(daysInMonth(y, qEndMonth)), preset: preset };
  }
  if (preset === 'CURRENT_FY') {
    // India Financial Year: April 1 to March 31
    var fyStartYear = m >= 4 ? y : y - 1;
    return { dateFrom: pad4(fyStartYear) + '-04-01', dateTo: pad4(fyStartYear + 1) + '-03-31', preset: preset };
  }
  if (preset === 'CALENDAR_YEAR') {
    return { dateFrom: pad4(y) + '-01-01', dateTo: pad4(y) + '-12-31', preset: preset };
  }
  return { dateFrom: '', dateTo: '', preset: preset };
}

function getCacheVersion() {
  var cache = CacheService.getScriptCache();
  return cache.get(DASHBOARD_CACHE_KEY) || '1';
}

function invalidateDashboardCache() {
  try {
    var cache = CacheService.getScriptCache();
    cache.put(DASHBOARD_CACHE_KEY, String(Date.now()), 21600);
  } catch (e) {}
}

function handleGetDashboard(ss, payload) {
  expireStaleReservations(ss);
  var range = resolveFilterDateRange(payload || {});
  var filterType = (payload && payload.programmeType) ? String(payload.programmeType) : '';
  var filterVenue = (payload && payload.venueId) ? String(payload.venueId) : '';
  var filterMahatma = (payload && payload.mahatma) ? String(payload.mahatma).trim().toLowerCase() : '';
  var forceRefresh = Boolean(payload && payload.forceRefresh);

  var cacheKey = 'DASH_' + getCacheVersion() + '_' + JSON.stringify([range.dateFrom, range.dateTo, filterType, filterVenue, filterMahatma]);
  var cache = CacheService.getScriptCache();
  if (!forceRefresh) {
    var cached = cache.get(cacheKey);
    if (cached) {
      return ok(JSON.parse(cached));
    }
  }

  // Batch read all required sheets once
  var allBookings = readSheetObjects(ss, 'Bookings');
  var allReports = readSheetObjects(ss, 'ProgrammeReports');
  var allSevarthis = readSheetObjects(ss, 'Sevarthis');
  var allAllocs = readSheetObjects(ss, 'BookingSevarthis').filter(function(a) { return toBool(a['Active']); });
  var allAvKits = readSheetObjects(ss, 'AvKits');
  var allVenues = readSheetObjects(ss, 'Venues');
  var allExceptions = readSheetObjects(ss, 'ExceptionApprovals');
  var settings = getSettingsMap(ss);

  var venuesMap = indexBy(allVenues, 'Venue ID');
  var reportsByBooking = indexBy(allReports, 'Booking ID');

  // Filter bookings by global filters
  var bookings = allBookings.filter(function(b) {
    if (range.dateFrom && b['Date'] < range.dateFrom) return false;
    if (range.dateTo && b['Date'] > range.dateTo) return false;
    if (filterType && b['Programme Type'] !== filterType) return false;
    if (filterVenue && b['Venue ID'] !== filterVenue) return false;
    if (filterMahatma && String(b['Mahatma Coordinator'] || '').toLowerCase().indexOf(filterMahatma) === -1) return false;
    return true;
  });

  var bookingIdsSet = {};
  bookings.forEach(function(b) { bookingIdsSet[b['Booking ID']] = true; });

  // 1. Programme overview
  var overview = {
    total: bookings.length,
    projectorShows: 0,
    aptSatsangs: 0,
    completed: 0,
    confirmed: 0,
    reserved: 0,
    cancelled: 0,
    rejected: 0,
    expired: 0,
    pendingCompletionReports: 0
  };
  bookings.forEach(function(b) {
    if (b['Programme Type'] === 'PROJECTOR_SHOW') overview.projectorShows++;
    if (b['Programme Type'] === 'APT_SATSANG') overview.aptSatsangs++;
    if (b['Status'] === 'Confirmed') overview.confirmed++;
    if (b['Status'] === 'Reserved') overview.reserved++;
    if (b['Status'] === 'Cancelled') overview.cancelled++;
    if (b['Status'] === 'Rejected') overview.rejected++;
    if (b['Status'] === 'Expired') overview.expired++;
    if (b['CompletionStatus'] === 'Completed') overview.completed++;
    if (b['Status'] === 'Confirmed' && b['CompletionStatus'] !== 'Completed') overview.pendingCompletionReports++;
  });

  // 2. Attendance (only valid submitted reports for non-cancelled/non-rejected/non-expired matching bookings)
  var validReports = [];
  bookings.forEach(function(b) {
    if (b['Status'] !== 'Cancelled' && b['Status'] !== 'Rejected' && b['Status'] !== 'Expired' && b['CompletionStatus'] === 'Completed') {
      var rep = reportsByBooking[b['Booking ID']];
      if (rep) validReports.push(rep);
    }
  });

  var att = {
    completedWithReports: validReports.length,
    totalAttendance: 0,
    totalMumukshus: 0,
    male: 0,
    female: 0,
    children: 0,
    averagePerProgramme: 0,
    mumukshuParticipationPct: 0
  };
  validReports.forEach(function(r) {
    att.male += Number(r['Male Attendance'] || 0);
    att.female += Number(r['Female Attendance'] || 0);
    att.children += Number(r['Children Attendance'] || 0);
    att.totalAttendance += Number(r['Total Attendance'] || 0);
    att.totalMumukshus += Number(r['Total Mumukshus'] || 0);
  });
  att.averagePerProgramme = validReports.length > 0 ? round2(att.totalAttendance / validReports.length) : 0;
  att.mumukshuParticipationPct = att.totalAttendance > 0 ? round2((att.totalMumukshus / att.totalAttendance) * 100) : 0;

  // 3. Programme comparison (Projector Show vs APT Satsang)
  var comparison = ['PROJECTOR_SHOW', 'APT_SATSANG'].map(function(pt) {
    var ptBookings = bookings.filter(function(b) { return b['Programme Type'] === pt && b['Status'] !== 'Cancelled' && b['Status'] !== 'Rejected' && b['Status'] !== 'Expired'; });
    var ptReports = validReports.filter(function(r) { return r['Programme Type'] === pt; });
    var male = 0, female = 0, children = 0, totalAtt = 0, totalMum = 0;
    ptReports.forEach(function(r) {
      male += Number(r['Male Attendance'] || 0);
      female += Number(r['Female Attendance'] || 0);
      children += Number(r['Children Attendance'] || 0);
      totalAtt += Number(r['Total Attendance'] || 0);
      totalMum += Number(r['Total Mumukshus'] || 0);
    });
    return {
      programmeType: pt,
      label: pt === 'APT_SATSANG' ? 'APT Satsang' : 'Projector Show',
      bookingCount: ptBookings.length,
      completedReports: ptReports.length,
      totalAttendance: totalAtt,
      totalMumukshus: totalMum,
      male: male,
      female: female,
      children: children,
      averageAttendance: ptReports.length > 0 ? round2(totalAtt / ptReports.length) : 0,
      participationPct: totalAtt > 0 ? round2((totalMum / totalAtt) * 100) : 0
    };
  });

  // 4. Monthly trends
  var monthBuckets = {};
  bookings.forEach(function(b) {
    if (b['Status'] === 'Cancelled' || b['Status'] === 'Rejected' || b['Status'] === 'Expired') return;
    var ym = String(b['Date'] || '').slice(0, 7);
    if (!ym) return;
    if (!monthBuckets[ym]) monthBuckets[ym] = { month: ym, count: 0, projectorCount: 0, aptCount: 0, attendance: 0, mumukshus: 0, reportedCount: 0 };
    monthBuckets[ym].count++;
    if (b['Programme Type'] === 'PROJECTOR_SHOW') monthBuckets[ym].projectorCount++;
    if (b['Programme Type'] === 'APT_SATSANG') monthBuckets[ym].aptCount++;
  });
  validReports.forEach(function(r) {
    var ym = String(r['Date'] || '').slice(0, 7);
    if (!ym) return;
    if (!monthBuckets[ym]) monthBuckets[ym] = { month: ym, count: 0, projectorCount: 0, aptCount: 0, attendance: 0, mumukshus: 0, reportedCount: 0 };
    monthBuckets[ym].attendance += Number(r['Total Attendance'] || 0);
    monthBuckets[ym].mumukshus += Number(r['Total Mumukshus'] || 0);
    monthBuckets[ym].reportedCount++;
  });
  var monthlyTrends = Object.keys(monthBuckets).sort().map(function(ym, idx, arr) {
    var cur = monthBuckets[ym];
    var avgAtt = cur.reportedCount > 0 ? round2(cur.attendance / cur.reportedCount) : 0;
    var prev = idx > 0 ? monthBuckets[arr[idx - 1]] : null;
    var momChange = prev ? (cur.attendance - prev.attendance) : null;
    var growthPct = (prev && prev.attendance > 0) ? round2(((cur.attendance - prev.attendance) / prev.attendance) * 100) : null;
    return Object.assign({}, cur, {
      averageAttendance: avgAtt,
      momAttendanceChange: momChange,
      momAttendanceGrowthPct: growthPct
    });
  });

  // 5. Venue analytics
  var venueBuckets = {};
  bookings.forEach(function(b) {
    if (b['Status'] === 'Cancelled' || b['Status'] === 'Rejected' || b['Status'] === 'Expired') return;
    var vid = b['Venue ID'];
    if (!venueBuckets[vid]) {
      var v = venuesMap[vid];
      venueBuckets[vid] = { venueId: vid, venueName: b['Venue Name'] || (v ? v['Name'] : vid), area: b['Area'] || (v ? v['Area'] : ''), programmes: 0, reportedCount: 0, totalAttendance: 0 };
    }
    venueBuckets[vid].programmes++;
  });
  validReports.forEach(function(r) {
    var vid = r['Venue ID'];
    if (venueBuckets[vid]) {
      venueBuckets[vid].reportedCount++;
      venueBuckets[vid].totalAttendance += Number(r['Total Attendance'] || 0);
    }
  });
  var venueList = Object.keys(venueBuckets).map(function(vid) {
    var vb = venueBuckets[vid];
    return Object.assign({}, vb, {
      averageAttendance: vb.reportedCount > 0 ? round2(vb.totalAttendance / vb.reportedCount) : 0
    });
  });
  var topVenuesByProgrammes = venueList.slice().sort(function(a, b) { return b.programmes - a.programmes; }).slice(0, 5);
  var topVenuesByAttendance = venueList.slice().sort(function(a, b) { return b.totalAttendance - a.totalAttendance; }).slice(0, 5);

  // 6. Day-wise analytics
  var weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var dayBuckets = weekdayNames.map(function(name, i) {
    return { weekdayIndex: i, weekday: name, programmes: 0, projectorCount: 0, aptCount: 0, attendance: 0, reportedCount: 0, averageAttendance: 0 };
  });
  bookings.forEach(function(b) {
    if (b['Status'] === 'Cancelled' || b['Status'] === 'Rejected' || b['Status'] === 'Expired') return;
    var dow = new Date(b['Date'] + 'T12:00:00Z').getUTCDay();
    if (!isNaN(dow)) {
      dayBuckets[dow].programmes++;
      if (b['Programme Type'] === 'PROJECTOR_SHOW') dayBuckets[dow].projectorCount++;
      if (b['Programme Type'] === 'APT_SATSANG') dayBuckets[dow].aptCount++;
    }
  });
  validReports.forEach(function(r) {
    var dow = new Date(r['Date'] + 'T12:00:00Z').getUTCDay();
    if (!isNaN(dow)) {
      dayBuckets[dow].attendance += Number(r['Total Attendance'] || 0);
      dayBuckets[dow].reportedCount++;
    }
  });
  dayBuckets.forEach(function(d) {
    d.averageAttendance = d.reportedCount > 0 ? round2(d.attendance / d.reportedCount) : 0;
  });

  // 7. Sevarthi analytics
  var activeSevarthis = allSevarthis.filter(function(s) { return toBool(s['Active']); });
  var filteredAllocs = allAllocs.filter(function(a) {
    if (!bookingIdsSet[a['Booking ID']]) return false;
    var b = bookings.filter(function(x) { return x['Booking ID'] === a['Booking ID']; })[0];
    return b && b['Status'] !== 'Cancelled' && b['Status'] !== 'Rejected' && b['Status'] !== 'Expired';
  });
  var consecWarnLimit = Number(settings['sevarthi_consecutive_days_warn'] || 3);
  var refDate = range.dateTo || todayIstDate();

  var perSevarthi = activeSevarthis.map(function(s) {
    var sid = s['Sevarthi ID'];
    var rows = filteredAllocs.filter(function(a) { return a['Sevarthi ID'] === sid; }).map(function(a) { return { date: a['Date'] }; });
    var st = computeSevarthiStats(rows, refDate);
    return {
      sevarthiId: sid,
      name: s['Name'],
      assignments: rows.length,
      weeklyCount: st.weeklyCount,
      monthlyCount: st.monthlyCount,
      consecutiveDays: st.consecutiveDays,
      consecutiveWarning: st.consecutiveDays >= consecWarnLimit
    };
  });
  perSevarthi.sort(function(a, b) { return b.assignments - a.assignments; });
  var totalAssignments = filteredAllocs.length;
  var avgAssignments = activeSevarthis.length > 0 ? round2(totalAssignments / activeSevarthis.length) : 0;
  var highestWorkload = perSevarthi.length > 0 ? perSevarthi[0] : null;
  var consecutiveWarnings = perSevarthi.filter(function(s) { return s.consecutiveWarning; });
  var underutilised = perSevarthi.filter(function(s) { return s.assignments === 0 || (avgAssignments > 0 && s.assignments < avgAssignments * 0.5); });

  // 8. AV Kit analytics
  var activeKits = allAvKits.filter(function(k) { return toBool(k['Active']); });
  var avBookings = bookings.filter(function(b) {
    return b['AV Kit ID'] && b['Status'] !== 'Cancelled' && b['Status'] !== 'Rejected' && b['Status'] !== 'Expired';
  });
  // Utilisation denominator = distinct active dates in filter window (or distinct booking dates when All Time) * active kits
  var distinctDaysCount = computeRangeDaysCount(range.dateFrom, range.dateTo, bookings);
  var transferBuffer = Number(settings['av_transfer_buffer_mins'] || 60);
  var avScheduleData = handleAvSchedule(ss, { dateFrom: range.dateFrom, dateTo: range.dateTo }).data;
  var sameVenueCount = 0;
  var venueTrackerByKit = {};
  avBookings.slice().sort(function(a, b) { return a['Date'] < b['Date'] ? -1 : 1; }).forEach(function(b) {
    var kid = b['AV Kit ID'];
    if (venueTrackerByKit[kid] === b['Venue ID']) sameVenueCount++;
    venueTrackerByKit[kid] = b['Venue ID'];
  });

  var perKit = activeKits.map(function(k) {
    var kid = k['AV Kit ID'];
    var kitRows = avBookings.filter(function(b) { return b['AV Kit ID'] === kid; });
    var uniqueKitDays = {};
    kitRows.forEach(function(b) { uniqueKitDays[b['Date']] = true; });
    var utilRate = distinctDaysCount > 0 ? round2((Object.keys(uniqueKitDays).length / distinctDaysCount) * 100) : 0;
    return {
      avKitId: kid,
      name: k['Name'],
      allocationCount: kitRows.length,
      activeDaysUsed: Object.keys(uniqueKitDays).length,
      utilisationRatePct: Math.min(100, utilRate)
    };
  });
  var totalKitSlots = activeKits.length * Math.max(1, distinctDaysCount);
  var totalKitDaysUsed = perKit.reduce(function(sum, k) { return sum + k.activeDaysUsed; }, 0);
  var overallAvUtilPct = Math.min(100, round2((totalKitDaysUsed / totalKitSlots) * 100));

  // 9. Operational monitoring (current live queue)
  var today = todayIstDate();
  var activeBookingsAll = allBookings.filter(function(b) {
    return b['Status'] !== 'Cancelled' && b['Status'] !== 'Rejected' && b['Status'] !== 'Expired';
  });
  var allocBookingIds = {};
  allAllocs.forEach(function(a) { allocBookingIds[a['Booking ID']] = true; });

  var operational = {
    todaysProgrammes: activeBookingsAll.filter(function(b) { return b['Date'] === today; }).length,
    upcomingProgrammes: activeBookingsAll.filter(function(b) { return b['Date'] > today; }).length,
    pendingConfirmations: allBookings.filter(function(b) { return b['Status'] === 'Reserved'; }).length,
    pendingAllocations: activeBookingsAll.filter(function(b) { return !b['AV Kit ID'] || !allocBookingIds[b['Booking ID']]; }).length,
    pendingCompletionReports: allBookings.filter(function(b) { return b['Status'] === 'Confirmed' && b['CompletionStatus'] !== 'Completed'; }).length,
    expiredReservations: allBookings.filter(function(b) { return b['Status'] === 'Expired'; }).length,
    exceptionsAwaitingApproval: allExceptions.filter(function(e) { return e['Status'] === 'Pending'; }).length
  };

  // 10. Automatic insights (strictly real calculations; empty if insufficient data)
  var insights = [];
  if (monthlyTrends.length >= 2) {
    var latestM = monthlyTrends[monthlyTrends.length - 1];
    if (latestM.momAttendanceGrowthPct !== null && latestM.reportedCount > 0) {
      var dir = latestM.momAttendanceGrowthPct >= 0 ? 'up' : 'down';
      insights.push({
        id: 'MOM_ATTENDANCE',
        severity: latestM.momAttendanceGrowthPct >= 0 ? 'positive' : 'warning',
        title: 'Monthly attendance ' + dir + ' ' + Math.abs(latestM.momAttendanceGrowthPct) + '%',
        detail: latestM.month + ' recorded ' + latestM.attendance + ' attendees (' + (latestM.momAttendanceChange >= 0 ? '+' : '') + latestM.momAttendanceChange + ' vs previous month).'
      });
    }
  }
  var aptComp = comparison.filter(function(c) { return c.programmeType === 'APT_SATSANG'; })[0];
  var projComp = comparison.filter(function(c) { return c.programmeType === 'PROJECTOR_SHOW'; })[0];
  if (aptComp && projComp && aptComp.completedReports > 0 && projComp.completedReports > 0 && aptComp.averageAttendance !== projComp.averageAttendance) {
    var higher = aptComp.averageAttendance > projComp.averageAttendance ? aptComp : projComp;
    var lower = aptComp.averageAttendance > projComp.averageAttendance ? projComp : aptComp;
    insights.push({
      id: 'TYPE_AVG_COMPARISON',
      severity: 'info',
      title: higher.label + ' leads average attendance',
      detail: higher.label + ' averages ' + higher.averageAttendance + ' per programme vs ' + lower.averageAttendance + ' for ' + lower.label + '.'
    });
  }
  if (topVenuesByProgrammes.length > 0 && topVenuesByProgrammes[0].programmes > 0) {
    var tv = topVenuesByProgrammes[0];
    insights.push({
      id: 'TOP_VENUE',
      severity: 'info',
      title: 'Most-used venue: ' + tv.venueName,
      detail: tv.programmes + ' programmes hosted in the selected period (' + tv.totalAttendance + ' reported attendees).'
    });
  }
  if (operational.pendingCompletionReports > 0) {
    insights.push({
      id: 'MISSING_REPORTS',
      severity: 'warning',
      title: operational.pendingCompletionReports + ' confirmed programme(s) awaiting completion reports',
      detail: 'Submit attendance reports to mark conducted programmes as Completed.'
    });
  }
  if (totalAssignments >= 3 && highestWorkload && avgAssignments > 0 && highestWorkload.assignments >= avgAssignments * 1.8) {
    insights.push({
      id: 'WORKLOAD_CONCENTRATION',
      severity: 'warning',
      title: 'Concentrated Sevarthi workload on ' + highestWorkload.name,
      detail: highestWorkload.name + ' has ' + highestWorkload.assignments + ' assignments vs team average of ' + avgAssignments + '.'
    });
  }

  var resultData = {
    lastRefreshedAt: nowIstIso(),
    filtersApplied: {
      preset: range.preset,
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
      programmeType: filterType,
      venueId: filterVenue,
      mahatma: filterMahatma
    },
    overview: overview,
    attendance: att,
    comparison: comparison,
    monthlyTrends: monthlyTrends,
    venues: {
      all: venueList,
      topByProgrammes: topVenuesByProgrammes,
      topByAttendance: topVenuesByAttendance
    },
    dayWise: dayBuckets,
    sevarthis: {
      activeCount: activeSevarthis.length,
      totalAssignments: totalAssignments,
      averageAssignments: avgAssignments,
      highestWorkload: highestWorkload,
      perPerson: perSevarthi,
      consecutiveWarnings: consecutiveWarnings,
      underutilised: underutilised
    },
    avKits: {
      totalKits: activeKits.length,
      totalAllocations: avBookings.length,
      overallUtilisationPct: overallAvUtilPct,
      distinctPeriodDays: distinctDaysCount,
      sameVenueReuseCount: sameVenueCount,
      transferCount: avScheduleData.transfers.filter(function(t) { return !t.sameVenue; }).length,
      conflictCount: avScheduleData.transfers.filter(function(t) { return !t.feasible; }).length,
      transferBufferMins: transferBuffer,
      perKit: perKit
    },
    operational: operational,
    insights: insights
  };

  try {
    cache.put(cacheKey, JSON.stringify(resultData), 300);
  } catch (e) {}

  return ok(resultData);
}

function handleGetAnalyticsReport(ss, payload) {
  return handleGetDashboard(ss, payload);
}

// ======================== AUDIT LOGS ========================

function writeAuditLog(ss, actor, action, entityType, entityId, summary, detailsObj) {
  appendRowByHeaders(ss, 'AuditLogs', {
    'Audit ID': generateId('AUD'),
    'IST Timestamp': nowIstIso(),
    'User ID': actor ? actor.userId : 'SYSTEM',
    'Name': actor ? actor.name : 'System',
    'Role': actor ? actor.role : 'SYSTEM',
    'Action': action,
    'Entity Type': entityType,
    'Entity ID': entityId,
    'Summary': summary,
    'Details JSON': JSON.stringify(detailsObj || {})
  });
}

function handleListAuditLogs(ss, payload) {
  var rows = readSheetObjects(ss, 'AuditLogs');
  if (payload) {
    if (payload.action) rows = rows.filter(function(r) { return r['Action'] === payload.action; });
    if (payload.entityType) rows = rows.filter(function(r) { return r['Entity Type'] === payload.entityType; });
    if (payload.search) {
      var q = String(payload.search).toLowerCase();
      rows = rows.filter(function(r) {
        return String(r['Summary'] || '').toLowerCase().indexOf(q) !== -1 ||
          String(r['Name'] || '').toLowerCase().indexOf(q) !== -1 ||
          String(r['Entity ID'] || '').toLowerCase().indexOf(q) !== -1;
      });
    }
  }
  rows.sort(function(a, b) { return a['IST Timestamp'] > b['IST Timestamp'] ? -1 : 1; });
  var page = Math.max(1, Number((payload && payload.page) || 1));
  var pageSize = Math.min(200, Math.max(1, Number((payload && payload.pageSize) || 50)));
  var total = rows.length;
  var paged = rows.slice((page - 1) * pageSize, page * pageSize).map(function(r) {
    return {
      auditId: r['Audit ID'],
      istTimestamp: r['IST Timestamp'],
      userId: r['User ID'],
      name: r['Name'],
      role: r['Role'],
      action: r['Action'],
      entityType: r['Entity Type'],
      entityId: r['Entity ID'],
      summary: r['Summary'],
      details: safeJsonParse(r['Details JSON'], {})
    };
  });
  return ok({ logs: paged, total: total, page: page, pageSize: pageSize });
}

function appendStatusHistory(ss, bookingId, prevStatus, newStatus, prevComp, newComp, reason, changedBy, changedAt) {
  appendRowByHeaders(ss, 'StatusHistory', {
    'History ID': generateId('STH'),
    'Booking ID': bookingId,
    'Previous Status': prevStatus || '',
    'New Status': newStatus || '',
    'Previous CompletionStatus': prevComp || '',
    'New CompletionStatus': newComp || '',
    'Reason': reason || '',
    'Changed By': changedBy,
    'Changed At': changedAt
  });
}

// ======================== SHEET DATA HELPERS ========================

function readSheetObjects(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function(h) { return String(h || '').trim(); });
  var result = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = { _rowIndex: r + 1 };
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      if (headers[c]) {
        obj[headers[c]] = row[c];
        if (row[c] !== '' && row[c] !== null && row[c] !== undefined) hasAny = true;
      }
    }
    if (hasAny) result.push(obj);
  }
  return result;
}

function appendRowByHeaders(ss, sheetName, obj) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) throw new Error('Missing sheet: ' + sheetName);
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var rowValues = headers.map(function(h) {
    var key = String(h || '').trim();
    return obj[key] !== undefined ? obj[key] : '';
  });
  sheet.appendRow(rowValues);
}

function updateRowByKey(ss, sheetName, keyColumn, keyValue, patch) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return false;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return false;
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function(h) { return String(h || '').trim(); });
  var keyIdx = headers.indexOf(keyColumn);
  if (keyIdx === -1) return false;

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][keyIdx]) === String(keyValue)) {
      var updatedRow = values[r].slice();
      Object.keys(patch).forEach(function(colName) {
        var cIdx = headers.indexOf(colName);
        if (cIdx !== -1) {
          updatedRow[cIdx] = patch[colName];
        }
      });
      sheet.getRange(r + 1, 1, 1, lastCol).setValues([updatedRow]);
      return true;
    }
  }
  return false;
}

// ======================== UTILITY HELPERS ========================

function nowIstIso() {
  return formatIstTimestamp(new Date());
}

function formatIstTimestamp(d) {
  return Utilities.formatDate(d, 'Asia/Kolkata', "yyyy-MM-dd'T'HH:mm:ss'+05:30'");
}

function todayIstDate() {
  return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
}

function generateId(prefix) {
  return prefix + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 12).toUpperCase();
}

function toBool(v) {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.toLowerCase() === 'true';
  return Boolean(v);
}

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  if (typeof str === 'object') return str;
  try { return JSON.parse(str); } catch (e) { return fallback; }
}

function indexBy(arr, key) {
  var map = {};
  arr.forEach(function(item) {
    if (item[key] !== undefined && item[key] !== '') {
      map[item[key]] = item;
    }
  });
  return map;
}

function parseTimeMins(hhmm) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return -1;
  var h = Number(m[1]), min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return -1;
  return h * 60 + min;
}

function timesOverlap(s1, e1, s2, e2) {
  return s1 < e2 && s2 < e1;
}

function parseDateMs(isoOrDate) {
  if (!isoOrDate) return 0;
  var ms = Date.parse(String(isoOrDate));
  return isNaN(ms) ? 0 : ms;
}

function parseYmdMs(ymd) {
  if (!ymd) return 0;
  var ms = Date.parse(ymd + 'T00:00:00Z');
  return isNaN(ms) ? 0 : ms;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function pad2(n) { return n < 10 ? '0' + n : String(n); }
function pad4(n) { return String(n).padStart(4, '0'); }
function round2(n) { return Math.round(n * 100) / 100; }

function computeRangeDaysCount(dateFrom, dateTo, bookings) {
  if (dateFrom && dateTo) {
    var diff = Math.round((parseYmdMs(dateTo) - parseYmdMs(dateFrom)) / 86400000) + 1;
    return Math.max(1, diff);
  }
  var unique = {};
  bookings.forEach(function(b) { if (b['Date']) unique[b['Date']] = true; });
  return Math.max(1, Object.keys(unique).length);
}

function csvEscape(val) {
  var s = String(val === undefined || val === null ? '' : val);
  if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}
