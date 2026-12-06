import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import vm from 'vm';

type CellValue = string | number | boolean;

export class SimRange {
  constructor(
    private sheet: SimSheet,
    private startRow: number,
    private startCol: number,
    private numRows: number,
    private numCols: number
  ) {}

  getValues(): CellValue[][] {
    const out: CellValue[][] = [];
    for (let r = 0; r < this.numRows; r++) {
      const rowArr: CellValue[] = [];
      const rowData = this.sheet.rows[this.startRow - 1 + r] || [];
      for (let c = 0; c < this.numCols; c++) {
        const val = rowData[this.startCol - 1 + c];
        rowArr.push(val !== undefined ? val : '');
      }
      out.push(rowArr);
    }
    return out;
  }

  setValues(values: CellValue[][]): void {
    for (let r = 0; r < values.length; r++) {
      const targetRowIdx = this.startRow - 1 + r;
      while (this.sheet.rows.length <= targetRowIdx) {
        this.sheet.rows.push([]);
      }
      for (let c = 0; c < values[r].length; c++) {
        const targetColIdx = this.startCol - 1 + c;
        while (this.sheet.rows[targetRowIdx].length <= targetColIdx) {
          this.sheet.rows[targetRowIdx].push('');
        }
        this.sheet.rows[targetRowIdx][targetColIdx] = values[r][c];
      }
    }
  }
}

export class SimSheet {
  public rows: CellValue[][] = [];

  constructor(private name: string) {}

  getName(): string {
    return this.name;
  }

  getLastRow(): number {
    return this.rows.length;
  }

  getLastColumn(): number {
    let max = 0;
    for (const row of this.rows) {
      if (row.length > max) max = row.length;
    }
    return max;
  }

  getRange(row: number, col: number, numRows = 1, numCols = 1): SimRange {
    return new SimRange(this, row, col, numRows, numCols);
  }

  appendRow(values: CellValue[]): void {
    this.rows.push(values.map((v) => (v === undefined || v === null ? '' : v)));
  }
}

export class SimSpreadsheet {
  private sheets: Map<string, SimSheet> = new Map();
  private sheetOrder: string[] = [];

  getSheetByName(name: string): SimSheet | null {
    return this.sheets.get(name) || null;
  }

  insertSheet(name: string): SimSheet {
    if (this.sheets.has(name)) return this.sheets.get(name)!;
    const sheet = new SimSheet(name);
    this.sheets.set(name, sheet);
    this.sheetOrder.push(name);
    return sheet;
  }

  getSheets(): SimSheet[] {
    return this.sheetOrder.map((n) => this.sheets.get(n)!);
  }

  dumpSheet(name: string): CellValue[][] {
    const s = this.sheets.get(name);
    return s ? s.rows.map((r) => [...r]) : [];
  }
}

function toSignedByteArray(buf: Buffer): number[] {
  const out: number[] = [];
  for (let i = 0; i < buf.length; i++) {
    const b = buf[i];
    out.push(b > 127 ? b - 256 : b);
  }
  return out;
}

function fromSignedByteArray(arr: number[] | string): Buffer {
  if (typeof arr === 'string') return Buffer.from(arr, 'utf8');
  return Buffer.from(arr.map((b) => (b < 0 ? b + 256 : b)));
}

export interface GasApiResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export class GasSimulator {
  public spreadsheet = new SimSpreadsheet();
  private scriptProperties = new Map<string, string>();
  private cacheStore = new Map<string, { value: string; expiresAt: number }>();
  private lockHeld = false;
  private timeOffsetMs = 0;
  private context: vm.Context;

  constructor(codePath?: string) {
    const resolvedPath = codePath || path.resolve(process.cwd(), 'gas/Code.gs');
    const code = fs.readFileSync(resolvedPath, 'utf8');
    const sim = this;

    // Custom Date proxy so simulated time advancement affects Date.now() and new Date() inside GAS
    const RealDate = Date;
    class SimDate extends RealDate {
      constructor(...args: unknown[]) {
        if (args.length === 0) {
          super(RealDate.now() + sim.timeOffsetMs);
        } else {
          // @ts-expect-error variadic Date constructor forwarding
          super(...args);
        }
      }
      static now(): number {
        return RealDate.now() + sim.timeOffsetMs;
      }
    }

    const sandbox: Record<string, unknown> = {
      console,
      JSON,
      Math,
      RegExp,
      Object,
      Array,
      String,
      Number,
      Boolean,
      Error,
      Date: SimDate,
      SpreadsheetApp: {
        getActiveSpreadsheet: () => sim.spreadsheet,
      },
      LockService: {
        getScriptLock: () => ({
          waitLock: (_timeoutMs: number) => {
            if (sim.lockHeld) {
              throw new Error('Lock timeout');
            }
            sim.lockHeld = true;
          },
          releaseLock: () => {
            sim.lockHeld = false;
          },
        }),
      },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (k: string) => sim.scriptProperties.get(k) ?? null,
          setProperty: (k: string, v: string) => {
            sim.scriptProperties.set(k, String(v));
          },
          getProperties: () => Object.fromEntries(sim.scriptProperties.entries()),
        }),
      },
      CacheService: {
        getScriptCache: () => ({
          get: (k: string) => {
            const entry = sim.cacheStore.get(k);
            if (!entry) return null;
            if (SimDate.now() > entry.expiresAt) {
              sim.cacheStore.delete(k);
              return null;
            }
            return entry.value;
          },
          put: (k: string, v: string, ttlSec = 600) => {
            sim.cacheStore.set(k, { value: String(v), expiresAt: SimDate.now() + ttlSec * 1000 });
          },
          remove: (k: string) => {
            sim.cacheStore.delete(k);
          },
        }),
      },
      ContentService: {
        MimeType: { JSON: 'JSON' },
        createTextOutput: (text: string) => {
          let mime = 'TEXT';
          return {
            setMimeType: (m: string) => {
              mime = m;
              return {
                getContent: () => text,
                getMimeType: () => mime,
              };
            },
            getContent: () => text,
          };
        },
      },
      Utilities: {
        DigestAlgorithm: { SHA_256: 'SHA_256' },
        getUuid: () => crypto.randomUUID(),
        computeDigest: (_alg: string, input: string | number[]) => {
          const buf = fromSignedByteArray(input);
          const hash = crypto.createHash('sha256').update(buf).digest();
          return toSignedByteArray(hash);
        },
        computeHmacSha256Signature: (value: string, key: string) => {
          const mac = crypto.createHmac('sha256', Buffer.from(key, 'utf8')).update(Buffer.from(value, 'utf8')).digest();
          return toSignedByteArray(mac);
        },
        base64EncodeWebSafe: (bytes: number[] | string) => {
          const buf = fromSignedByteArray(bytes);
          return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
        },
        base64Decode: (str: string) => {
          const buf = Buffer.from(str, 'base64');
          return toSignedByteArray(buf);
        },
        newBlob: (data: string | number[]) => ({
          getBytes: () => toSignedByteArray(fromSignedByteArray(data)),
          getDataAsString: () => fromSignedByteArray(data).toString('utf8'),
        }),
        formatDate: (date: Date, timeZone: string, format: string) => {
          const d = new RealDate(date.getTime());
          const tz = timeZone || 'Asia/Kolkata';
          const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: tz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          }).formatToParts(d);
          const get = (t: string) => parts.find((p) => p.type === t)?.value || '00';
          const yyyy = get('year');
          const MM = get('month');
          const dd = get('day');
          const hh = get('hour') === '24' ? '00' : get('hour');
          const mm = get('minute');
          const ss = get('second');
          if (format === 'yyyy-MM-dd') return `${yyyy}-${MM}-${dd}`;
          return `${yyyy}-${MM}-${dd}T${hh}:${mm}:${ss}+05:30`;
        },
      },
    };

    this.context = vm.createContext(sandbox);
    vm.runInContext(code, this.context);
  }

  advanceTimeMs(ms: number): void {
    this.timeOffsetMs += ms;
  }

  resetTimeOffset(): void {
    this.timeOffsetMs = 0;
  }

  setupSheets(): GasApiResponse {
    return vm.runInContext('setupSheets()', this.context) as GasApiResponse;
  }

  createFirstAdmin(name: string, username: string, email: string, password: string): GasApiResponse {
    const fn = this.context.createFirstAdmin as (n: string, u: string, e: string, p: string) => GasApiResponse;
    return fn(name, username, email, password);
  }

  doGet(): GasApiResponse {
    const fn = this.context.doGet as (e: unknown) => { getContent: () => string };
    const out = fn({});
    return JSON.parse(out.getContent()) as GasApiResponse;
  }

  call<T = unknown>(action: string, token = '', payload: Record<string, unknown> = {}): GasApiResponse<T> {
    const fn = this.context.doPost as (e: { postData: { contents: string } }) => { getContent: () => string };
    const out = fn({
      postData: {
        contents: JSON.stringify({ action, token, payload }),
      },
    });
    return JSON.parse(out.getContent()) as GasApiResponse<T>;
  }

  getScriptProperty(key: string): string | null {
    return this.scriptProperties.get(key) ?? null;
  }

  /**
   * Simulates lock contention to verify concurrency protection.
   */
  withSimulatedLockHeld<T>(fn: () => T): T {
    this.lockHeld = true;
    try {
      return fn();
    } finally {
      this.lockHeld = false;
    }
  }
}

/**
 * Populates a simulator instance with realistic masters & sample records (including the PDF reference fixture).
 * Used strictly for automated integration tests and optional local simulator preview seeding.
 */
export function seedSimulatorDemoData(sim: GasSimulator): { adminToken: string; operatorToken: string } {
  sim.setupSheets();
  sim.createFirstAdmin('System Administrator', 'admin', 'admin@sevarthi.org', 'Admin@1234');
  const loginRes = sim.call<{ token: string }>('auth.login', '', { username: 'admin', password: 'Admin@1234' });
  const adminToken = loginRes.data!.token;

  sim.call('users.create', adminToken, {
    name: 'Karan Mehta',
    username: 'operator',
    email: 'operator@sevarthi.org',
    password: 'Operator@123',
    role: 'OPERATOR',
  });
  const opLogin = sim.call<{ token: string }>('auth.login', '', { username: 'operator', password: 'Operator@123' });
  const operatorToken = opLogin.data!.token;

  // Venues
  const v1 = sim.call<{ venueId: string }>('venues.save', adminToken, {
    name: 'Shivam Residency',
    area: 'Sola',
    address: 'Sola Road, Ahmedabad',
    contactPerson: 'Rajesh Patel',
    googleMapsUrl: 'https://maps.google.com/?q=Sola+Ahmedabad',
  }).data!.venueId;

  const v2 = sim.call<{ venueId: string }>('venues.save', adminToken, {
    name: 'Shantivan Hall',
    area: 'Satellite',
    address: '100ft Road, Satellite, Ahmedabad',
    contactPerson: 'Nilesh Shah',
  }).data!.venueId;

  const v3 = sim.call<{ venueId: string }>('venues.save', adminToken, {
    name: 'Param Dham Courtyard',
    area: 'Navrangpura',
    address: 'CG Road, Navrangpura, Ahmedabad',
    contactPerson: 'Mitesh Desai',
  }).data!.venueId;

  // Hosts
  const h1 = sim.call<{ hostId: string }>('hosts.save', adminToken, {
    name: 'Dharmeshbhai Patel',
    mobile: '9825011223',
    addressNotes: 'Shivam Residency Committee',
  }).data!.hostId;

  const h2 = sim.call<{ hostId: string }>('hosts.save', adminToken, {
    name: 'Sonalben Desai',
    mobile: '9898044556',
    addressNotes: 'Satellite Satsang Mandal',
  }).data!.hostId;

  // Sevarthis
  const s1 = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
    name: 'Pratik Joshi',
    mobile: '9725011101',
    notes: 'Senior AV & APT Coordinator',
  }).data!.sevarthiId;

  const s2 = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
    name: 'Rohan Parmar',
    mobile: '9725011102',
    notes: 'Projector & Sound Lead',
  }).data!.sevarthiId;

  const s3 = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
    name: 'Aakash Trivedi',
    mobile: '9725011103',
    notes: 'Venue Setup Support',
  }).data!.sevarthiId;

  const s4 = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
    name: 'Hardik Pandya',
    mobile: '9725011104',
    notes: 'Weekend Sevarthi',
  }).data!.sevarthiId;

  // Reference APT Satsang fixture (2026-12-05, Bhargav Shah, Shivam Residency Sola, 44/38, 46/36, 2 => 92 / 74)
  const b1 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
    programmeType: 'APT_SATSANG',
    date: '2026-12-05',
    startTime: '21:00',
    endTime: '22:00',
    venueId: v1,
    hostId: h1,
    sevarthiPocId: s1,
    avKitId: 'AVK_1',
    mahatmaCoordinator: 'Bhargav Shah',
    dinnerRequired: true,
    notes: 'APT Putra Satsang',
    confirmImmediately: true,
  }).data!.booking.bookingId;

  sim.call('allocations.save', adminToken, {
    bookingId: b1,
    avKitId: 'AVK_1',
    sevarthis: [
      { sevarthiId: s1, roleLabel: 'POC' },
      { sevarthiId: s3, roleLabel: 'Support' },
    ],
  });

  sim.call('reports.submit', adminToken, {
    bookingId: b1,
    date: '2026-12-05',
    startTime: '21:00',
    endTime: '22:00',
    mahatmaCoordinator: 'Bhargav Shah',
    venueId: v1,
    maleAttendance: 44,
    maleMumukshus: 38,
    femaleAttendance: 46,
    femaleMumukshus: 36,
    childrenAttendance: 2,
    remarks: 'Peaceful evening satsang with strong youth turnout.',
  });

  // Historical November Projector Show (completed)
  const b2 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
    programmeType: 'PROJECTOR_SHOW',
    date: '2026-11-21',
    startTime: '19:30',
    endTime: '21:00',
    venueId: v2,
    hostId: h2,
    sevarthiPocId: s2,
    avKitId: 'AVK_2',
    mahatmaCoordinator: 'Pujya Deepakbhai Video',
    notes: 'Community Projector Show',
    confirmImmediately: true,
  }).data!.booking.bookingId;

  sim.call('reports.submit', adminToken, {
    bookingId: b2,
    date: '2026-11-21',
    startTime: '19:30',
    endTime: '21:00',
    mahatmaCoordinator: 'Pujya Deepakbhai Video',
    venueId: v2,
    maleAttendance: 32,
    maleMumukshus: 24,
    femaleAttendance: 38,
    femaleMumukshus: 29,
    childrenAttendance: 8,
    customFields: {
      PRF_PROJ_TOPIC: 'Harmony in Family Life',
      PRF_PROJ_MUMUKSHU_COUNT: '53 Mumukshus attended',
      PRF_PROJ_AV_QUALITY: 'Smooth',
    },
    remarks: 'Smooth audio/video projection.',
  });

  // Pending completion report (Confirmed, conducted yesterday or today)
  sim.call('bookings.create', operatorToken, {
    programmeType: 'PROJECTOR_SHOW',
    date: '2026-12-04',
    startTime: '20:00',
    endTime: '21:30',
    venueId: v3,
    hostId: h2,
    sevarthiPocId: s2,
    avKitId: 'AVK_3',
    mahatmaCoordinator: 'Maheshbhai Kothari',
    notes: 'Awaiting post-programme attendance report',
  });

  // Upcoming Reserved & Confirmed bookings
  const b4 = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
    programmeType: 'PROJECTOR_SHOW',
    date: '2026-12-12',
    startTime: '19:00',
    endTime: '20:30',
    venueId: v1,
    hostId: h1,
    sevarthiPocId: s1,
    avKitId: 'AVK_1',
    mahatmaCoordinator: 'Nirav Amin',
    notes: 'Weekend show at Sola',
  }).data!.booking.bookingId;
  sim.call('bookings.confirm', adminToken, { bookingId: b4, reason: 'Host confirmed venue access' });

  sim.call('bookings.create', operatorToken, {
    programmeType: 'APT_SATSANG',
    date: '2026-12-19',
    startTime: '20:30',
    endTime: '21:30',
    venueId: v2,
    hostId: h2,
    sevarthiPocId: s4,
    avKitId: 'AVK_2',
    mahatmaCoordinator: 'Bhargav Shah',
    dinnerRequired: true,
    notes: 'Reserved pending final host confirmation',
  });

  return { adminToken, operatorToken };
}

/**
 * Seeds the 15 real December 2026 programme bookings (Sola & Thaltej), venues, hosts, and Sevarthis.
 */
export function seedDecember2026Schedule(sim: GasSimulator): { adminToken: string; operatorToken: string } {
  sim.setupSheets();
  sim.createFirstAdmin('System Administrator', 'admin', 'admin@sevarthi.org', 'Admin@1234');
  const loginRes = sim.call<{ token: string }>('auth.login', '', { username: 'admin', password: 'Admin@1234' });
  const adminToken = loginRes.data!.token;

  const usersList = sim.call<{ users: Array<{ username: string }> }>('users.list', adminToken).data?.users || [];
  if (!usersList.some((u) => u.username === 'operator')) {
    sim.call('users.create', adminToken, {
      name: 'Schedule Operator',
      username: 'operator',
      email: 'operator@sevarthi.org',
      password: 'Operator@123',
      role: 'OPERATOR',
    });
  }
  const opLogin = sim.call<{ token: string }>('auth.login', '', { username: 'operator', password: 'Operator@123' });
  const operatorToken = opLogin.data!.token;

  const existingMasters = sim.call<{
    sevarthis: Array<{ sevarthiId: string; name: string }>;
    hosts: Array<{ hostId: string; name: string; mobile: string }>;
    venues: Array<{ venueId: string; name: string }>;
  }>('masters.getAll', adminToken, {}).data!;

  const sevarthiIdByName: Record<string, string> = {};
  existingMasters.sevarthis.forEach((s) => { sevarthiIdByName[s.name.toLowerCase()] = s.sevarthiId; });
  const hostIdByKey: Record<string, string> = {};
  existingMasters.hosts.forEach((h) => { hostIdByKey[(h.name + '|' + h.mobile).toLowerCase()] = h.hostId; });
  const venueIdByName: Record<string, string> = {};
  existingMasters.venues.forEach((v) => { venueIdByName[v.name.toLowerCase()] = v.venueId; });

  const ensureSevarthi = (name: string, mobile: string, notes: string): string => {
    const key = name.trim().toLowerCase();
    if (sevarthiIdByName[key]) return sevarthiIdByName[key];
    const cleanMobile = mobile.trim() || 'Pending';
    const res = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, { name: name.trim(), mobile: cleanMobile, notes, active: true });
    if (!res.ok || !res.data) {
      throw new Error(`Failed to save Sevarthi ${name}: ${res.error?.message}`);
    }
    const id = res.data.sevarthiId;
    sevarthiIdByName[key] = id;
    return id;
  };

  const ensureHost = (name: string, mobile: string, addressNotes: string): string => {
    const key = (name.trim() + '|' + mobile.trim()).toLowerCase();
    if (hostIdByKey[key]) return hostIdByKey[key];
    const res = sim.call<{ hostId: string }>('hosts.save', adminToken, { name: name.trim(), mobile: mobile.trim() || 'Pending', addressNotes, active: true });
    if (!res.ok || !res.data) {
      throw new Error(`Failed to save Host ${name}: ${res.error?.message}`);
    }
    const id = res.data.hostId;
    hostIdByKey[key] = id;
    return id;
  };

  const ensureVenue = (name: string, area: string, address: string, contactPerson: string, googleMapsUrl: string): string => {
    const key = name.trim().toLowerCase();
    if (venueIdByName[key]) return venueIdByName[key];
    const res = sim.call<{ venueId: string }>('venues.save', adminToken, {
      name: name.trim(),
      area: area.trim(),
      address: address.trim(),
      contactPerson: contactPerson.trim(),
      googleMapsUrl: googleMapsUrl.trim(),
      active: true,
    });
    if (!res.ok || !res.data) {
      throw new Error(`Failed to save Venue ${name}: ${res.error?.message}`);
    }
    const id = res.data.venueId;
    venueIdByName[key] = id;
    return id;
  };

  const rosterSevarthis = [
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
    { name: 'Ravi Dave', mobile: '7567713898', notes: 'Show POC (present at programme)' },
  ];

  for (const s of rosterSevarthis) {
    ensureSevarthi(s.name, s.mobile, s.notes);
  }

  const rows = [
    {
      sr: 1,
      programmeType: 'APT_SATSANG',
      area: 'Sola',
      sevarthiPoc: 'Bhargavbhai Shah',
      hostName: 'Ashish Desai',
      hostMobile: '9925387490',
      venueName: 'Shivam Residency (E-302)',
      address: 'E-302, શિવમ રેસીડેન્સી ગણેશ મેરીડીયન ની પાછળ, વિશ્વાસ સીટી 1, એસ જી હાઇવે, સોલા 380061',
      mapsUrl: 'https://maps.app.goo.gl/qmrH8Zm2KCdq1UXn7',
      showPocName: 'Neel Patel MBA AMBA',
      showPocMobile: '7600452074',
      date: '2026-12-05',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: true,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 2,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Bhaveshbhai Patel',
      hostName: 'Bhaveshbhai Patel',
      hostMobile: '9426177511',
      venueName: 'Nilgiri Apartment (Common Plot)',
      address: 'કોમન પ્લોટ, નીલગીરી એપાર્ટમેન્ટ, સુદર્શન પ્રાઇમ ની સામે, સાઈબાબા મંદિરની પાસે, સોલા ભાગવત રોડ, સોલા 380061',
      mapsUrl: 'https://maps.app.goo.gl/Yf58mhoNuEBPoeZJA',
      showPocName: 'Bhavsar Mrugesh MBA AMBA',
      showPocMobile: '9998204207',
      date: '2026-12-05',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_2',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 3,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Janakbhai Panchal',
      hostName: 'Janakbhai Panchal',
      hostMobile: '9979877741',
      venueName: 'Om Sky Flat',
      address: 'ઓમ સ્કાય ફ્લેટ, અનુષ્ઠાન બંગલો એ બાજુ મા, રેલવે ટ્રેક પાસે, સોલા, સાયન્સ સિટી.',
      mapsUrl: 'https://maps.app.goo.gl/x4nE8gym3tugZYL57',
      showPocName: 'Pritesh Nagar MBA Ahd',
      showPocMobile: '7863818947',
      date: '2026-12-05',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_3',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 4,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Thaltej',
      sevarthiPoc: 'Suresh bhai Patel',
      hostName: 'Dineshbhai Thakkar',
      hostMobile: '9825288117',
      venueName: 'Shivganesh-1',
      address: 'શિવગણેશ-1, ઝાયડસ હોસ્પિટલ રોડ, થલતેજ, અમદાવાદ',
      mapsUrl: 'https://maps.app.goo.gl/dZx7rSxVPhJc5YL48?g_st=iw',
      showPocName: 'Ravi Dave',
      showPocMobile: '7567713898',
      date: '2026-12-06',
      startTime: '20:00',
      endTime: '21:30',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 7,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Vijay Patel',
      hostMobile: '9375560600',
      venueName: 'Sagar Sangeet Complex 2',
      address: 'સાગર સંગીત કોમ્પ્લેક્સ 2, સાગર સંગીત ચાર રસ્તા, રિલાયન્સ માર્ટ પાસે, સાયન્સ સિટી',
      mapsUrl: 'https://maps.app.goo.gl/WABX5fvLbcBXP5kA8',
      showPocName: 'Neel Patel MBA AMBA',
      showPocMobile: '7600452074',
      date: '2026-12-07',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 8,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Vikas Patel',
      hostMobile: '9726960239',
      venueName: 'Serenity Lavish Apartment',
      address: 'સેરેનિટી લેવિશ એપાર્ટમેન્ટ, કેપિટલ-૨ ની સામે, સાયન્સ સિટી મેઈન રોડ',
      mapsUrl: 'https://maps.app.goo.gl/fvU5Mx5wDxcTQLQR6',
      showPocName: 'Neel Patel MBA AMBA',
      showPocMobile: '7600452074',
      date: '2026-12-10',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 14,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Amrutbhai K. Patel',
      hostName: 'Kanubhai Patel',
      hostMobile: '9725066050',
      venueName: 'Satva Apartment',
      address: 'સત્વ એપાર્ટમેન્ટ, સામે. શાલિન હોસ્પિટલ, સાયન્સ સિટી, સોલા',
      mapsUrl: 'https://maps.app.goo.gl/Q4Jmef1GpwYDN16w7',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-10',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_2',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 9,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Mayur Patel',
      hostMobile: '9426617464',
      venueName: 'Sagar Sangeet - 3',
      address: 'સાગર સંગીત - ૩, મારુતિ વર્કશોપ પાસે, સોલા સાયન્સ સિટી રોડ',
      mapsUrl: 'https://maps.app.goo.gl/icQAC4R2btaxe9ZS8',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-11',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 13,
      programmeType: 'APT_SATSANG',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Hashmukh Patel',
      hostMobile: '9427601910',
      venueName: 'Hir Asha Apartments',
      address: 'હિર આશા એપાર્ટમેન્ટ્સ, સાગર સંગીત કોમ્પ્લેક્સની સામે, સોલા ગામ પાસે',
      mapsUrl: 'https://maps.app.goo.gl/72md3ZZHy5TMHtZn8',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-11',
      startTime: '20:45',
      endTime: '22:15',
      dinnerRequired: false,
      avKitId: 'AVK_2',
      confirmImmediately: true,
      timePending: false,
      allowOverlapException: true,
    },
    {
      sr: 15,
      programmeType: 'APT_SATSANG',
      area: 'Sola',
      sevarthiPoc: 'Vijay Modi',
      hostName: 'Gandhi Saheb',
      hostMobile: '6352526478',
      venueName: 'Suramya Gold Flat',
      address: 'સુરમ્ય ગોલ્ડ ફ્લેટ, પંચામૃત બંગલાની બાજુમાં, સાયન્સ સિટી, સોલા',
      mapsUrl: 'https://maps.app.goo.gl/4SSxf4dvorNGPc6D9',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-12',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 10,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Rajeshbhai P Patel',
      hostName: 'Parthiv Patel',
      hostMobile: '9426518394',
      venueName: 'Oram Sky',
      address: 'ઓરમ સ્કાય, સિલ્વર રેસિડેન્સીની પાછળ, એમ્પાયર બિઝનેસ હબની સામે, સાયન્સ સિટી રોડ, સોલા, અમદાવાદ',
      mapsUrl: 'https://maps.app.goo.gl/Adnec1Ra8bcxFuvt5',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-12',
      startTime: '20:00',
      endTime: '21:30',
      dinnerRequired: false,
      avKitId: 'AVK_2',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 6,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Bhavesh Patel',
      hostName: 'Sanjay Raval',
      hostMobile: '9712075566',
      venueName: 'Viva Savoy',
      address: 'વિવા સવોય, ભાગવત વિદ્યાપીઠની પાછળ, સપ્તપદી પાર્ટી પ્લોટ પાસે, સોલા ભાગવત, સોલા-380060',
      mapsUrl: 'https://maps.app.goo.gl/u1XNeHbbkf9ahAYi8?g_st=iw',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-12',
      startTime: '20:00',
      endTime: '21:30',
      dinnerRequired: false,
      avKitId: 'AVK_3',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 11,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Jashvant Patel',
      hostMobile: '9908396706',
      venueName: 'Park View Eden',
      address: 'પાર્ક વ્યૂ ઈડન, શાલિન હોસ્પિટલની સામે, સોલા સાયન્સ સિટી રોડ',
      mapsUrl: 'https://maps.app.goo.gl/xosu9DmS1aZrLBo77',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-17',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
    {
      sr: 12,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Sola',
      sevarthiPoc: 'Navin bhai Oza',
      hostName: 'Alpesh Desai',
      hostMobile: '9909034030',
      venueName: 'Everest Empire Apartments',
      address: 'એવરેસ્ટ એમ્પાયર એપાર્ટમેન્ટ્સ, 42 પાર્કવ્યૂની સામે, સાયન્સ સિટી',
      mapsUrl: 'https://maps.app.goo.gl/GqP76DUxSezVswZG9',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-19',
      startTime: '20:30',
      endTime: '22:00',
      dinnerRequired: false,
      avKitId: '',
      confirmImmediately: false,
      timePending: true,
    },
    {
      sr: 5,
      programmeType: 'PROJECTOR_SHOW',
      area: 'Thaltej',
      sevarthiPoc: 'Suresh bhai Patel',
      hostName: 'Ashvin Patel',
      hostMobile: '9879313930',
      venueName: 'Shivganesh-2',
      address: 'શિવગણેશ-2, ઝાયડસ હોસ્પિટલ રોડ, થલતેજ, અમદાવાદ',
      mapsUrl: 'https://maps.app.goo.gl/UnjzL8StkFEvM3sM6?g_st=iw',
      showPocName: '',
      showPocMobile: '',
      date: '2026-12-20',
      startTime: '20:15',
      endTime: '21:45',
      dinnerRequired: false,
      avKitId: 'AVK_1',
      confirmImmediately: true,
      timePending: false,
    },
  ];

  for (const r of rows) {
    const venueId = ensureVenue(r.venueName, r.area, r.address, r.hostName, r.mapsUrl);
    const hostId = ensureHost(r.hostName, r.hostMobile, r.venueName + ', ' + r.area);
    const pocMobile = r.sevarthiPoc === r.hostName ? r.hostMobile : 'Pending';
    const pocId = ensureSevarthi(r.sevarthiPoc, pocMobile, 'Sevarthi POC (' + r.area + ')');
    const showPocId = r.showPocName
      ? ensureSevarthi(r.showPocName, r.showPocMobile, 'Show POC (present at programme)')
      : '';

    const noteParts = [`SR #${r.sr}`, `Sevarthi POC: ${r.sevarthiPoc}`];
    if (r.showPocName) {
      noteParts.push(`Show POC: ${r.showPocName} (${r.showPocMobile})`);
    } else {
      noteParts.push('Show POC: To be assigned');
    }
    if (r.timePending) {
      noteParts.push('Flyer Time: Pending (tentative 08:30 - 10:00 PM)');
    }
    if (r.programmeType === 'APT_SATSANG') {
      noteParts.push(`Dinner: ${r.dinnerRequired ? 'Yes' : 'No/Pending'}`);
    }

    const createRes = sim.call<{ booking: { bookingId: string }; deduplicated?: boolean }>('bookings.create', adminToken, {
      idempotencyKey: `DEC2026_SR_${r.sr}`,
      programmeType: r.programmeType,
      date: r.date,
      startTime: r.startTime,
      endTime: r.endTime,
      venueId,
      hostId,
      sevarthiPocId: r.allowOverlapException ? '' : pocId,
      avKitId: r.avKitId,
      dinnerRequired: r.dinnerRequired,
      notes: noteParts.join(' | '),
      confirmImmediately: r.confirmImmediately,
    });

    if (!createRes.ok || !createRes.data) {
      throw new Error(`Failed to seed SR #${r.sr}: ${createRes.error?.message}`);
    }

    if (createRes.data.deduplicated) continue;

    const bookingId = createRes.data.booking.bookingId;

    if (r.allowOverlapException) {
      const excRes = sim.call<{ exceptionId: string }>('exceptions.request', adminToken, {
        bookingId,
        requestType: 'SEVARTHI_CONFLICT',
        reason: `SR #${r.sr}: ${r.sevarthiPoc} coordinates two overlapping Dec 11 Sola programmes pending on-site Show POC assignment.`,
      });
      if (excRes.ok && excRes.data?.exceptionId) {
        sim.call('exceptions.decide', adminToken, {
          exceptionId: excRes.data.exceptionId,
          decision: 'Approved',
          decisionReason: 'Approved coordinator overlap; assign on-site Show POC before Dec 11.',
        });
      }
      sim.call('allocations.save', adminToken, {
        bookingId,
        avKitId: r.avKitId,
        sevarthis: [{ sevarthiId: pocId, roleLabel: 'POC' }],
      });
    } else if (showPocId) {
      sim.call('allocations.save', adminToken, {
        bookingId,
        avKitId: r.avKitId,
        sevarthis: [
          { sevarthiId: pocId, roleLabel: 'POC' },
          { sevarthiId: showPocId, roleLabel: 'Support' },
        ],
      });
    }

    if (r.sr === 1) {
      sim.call('reports.submit', adminToken, {
        bookingId,
        date: '2026-12-05',
        startTime: '21:00',
        endTime: '22:00',
        mahatmaCoordinator: 'Bhargav Shah',
        venueId,
        maleAttendance: 44,
        maleMumukshus: 38,
        femaleAttendance: 46,
        femaleMumukshus: 36,
        childrenAttendance: 2,
        remarks: 'Brothers: 44 (38 Mumukshu / 6 Mahatma) | Sisters: 46 (36 Mumukshu / 10 Mahatma) | Children: 2 | Total Mumukshu: 74 | Total Mahatma: 16* | Total Attendance: 92',
      });
    } else if (r.sr === 2) {
      sim.call('reports.submit', adminToken, {
        bookingId,
        date: '2026-12-05',
        startTime: '20:30',
        endTime: '22:00',
        mahatmaCoordinator: 'Bhaveshbhai Patel',
        venueId,
        maleAttendance: 20,
        maleMumukshus: 17,
        femaleAttendance: 31,
        femaleMumukshus: 28,
        childrenAttendance: 3,
        customFields: {
          PRF_PROJ_TOPIC: 'Projector Show at Nilgiri Apartment, Sola (Aptaputra / Mahatma: —)',
          PRF_PROJ_MUMUKSHU_COUNT: '48 Mumukshus (17 Male + 28 Female + 3 Children) | Total Mahatma: 6 (3M / 3F)',
          PRF_PROJ_AV_QUALITY: 'Smooth',
        },
        remarks: 'Brothers: 20 (17 Mumukshu / 3 Mahatma) | Sisters: 31 (28 Mumukshu / 3 Mahatma) | Children: 3 (3 Mumukshu) | Total Mumukshu: 48 | Total Mahatma: 6 | Total Attendance: 54',
      });
    } else if (r.sr === 3) {
      sim.call('reports.submit', adminToken, {
        bookingId,
        date: '2026-12-05',
        startTime: '20:30',
        endTime: '22:00',
        mahatmaCoordinator: 'Janakbhai Panchal',
        venueId,
        maleAttendance: 13,
        maleMumukshus: 7,
        femaleAttendance: 26,
        femaleMumukshus: 18,
        childrenAttendance: 2,
        customFields: {
          PRF_PROJ_TOPIC: 'Projector Show at Om Sky Flat, Sola (Aptaputra / Mahatma: —)',
          PRF_PROJ_MUMUKSHU_COUNT: '27 Mumukshus (7 Male + 18 Female + 2 Children) | Total Mahatma: 14 (6M / 8F)',
          PRF_PROJ_AV_QUALITY: 'Smooth',
        },
        remarks: 'Brothers: 13 (7 Mumukshu / 6 Mahatma) | Sisters: 26 (18 Mumukshu / 8 Mahatma) | Children: 2 (2 Mumukshu) | Total Mumukshu: 27 | Total Mahatma: 14 | Total Attendance: 41',
      });
    }
  }

  return { adminToken, operatorToken };
}

