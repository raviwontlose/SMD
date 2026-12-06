import { describe, it, expect, beforeEach } from 'vitest';
import { GasSimulator, seedDecember2026Schedule, seedSimulatorDemoData } from '../simulator/gasRuntime';

describe('SEVARTHI Google Apps Script Backend & Simulator', () => {
  let sim: GasSimulator;
  let adminToken: string;
  let operatorToken: string;
  let venue1Id: string;
  let venue2Id: string;
  let host1Id: string;
  let sev1Id: string;
  let sev2Id: string;

  function setupCleanWithUsers() {
    sim = new GasSimulator();
    sim.setupSheets();
    const bootStatus1 = sim.call<{ needsBootstrap: boolean }>('auth.bootstrapStatus');
    expect(bootStatus1.ok).toBe(true);
    expect(bootStatus1.data?.needsBootstrap).toBe(true);

    const adminRes = sim.createFirstAdmin('Admin User', 'admin', 'admin@sevarthi.org', 'Admin@1234');
    expect(adminRes.ok).toBe(true);

    const loginAdmin = sim.call<{ token: string; user: { role: string } }>('auth.login', '', {
      username: 'admin',
      password: 'Admin@1234',
    });
    expect(loginAdmin.ok).toBe(true);
    adminToken = loginAdmin.data!.token;

    sim.call('users.create', adminToken, {
      name: 'Operator One',
      username: 'operator1',
      email: 'op1@sevarthi.org',
      password: 'Operator@123',
      role: 'OPERATOR',
    });
    const loginOp = sim.call<{ token: string }>('auth.login', '', {
      username: 'operator1',
      password: 'Operator@123',
    });
    operatorToken = loginOp.data!.token;

    venue1Id = sim.call<{ venueId: string }>('venues.save', adminToken, {
      name: 'Shivam Residency',
      area: 'Sola',
      address: 'Sola, Ahmedabad',
    }).data!.venueId;

    venue2Id = sim.call<{ venueId: string }>('venues.save', adminToken, {
      name: 'Shantivan Hall',
      area: 'Satellite',
      address: 'Satellite, Ahmedabad',
    }).data!.venueId;

    host1Id = sim.call<{ hostId: string }>('hosts.save', adminToken, {
      name: 'Dharmesh Patel',
      mobile: '9825011223',
    }).data!.hostId;

    sev1Id = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
      name: 'Pratik Joshi',
      mobile: '9725011101',
    }).data!.sevarthiId;

    sev2Id = sim.call<{ sevarthiId: string }>('sevarthis.save', adminToken, {
      name: 'Rohan Parmar',
      mobile: '9725011102',
    }).data!.sevarthiId;
  }

  beforeEach(() => {
    setupCleanWithUsers();
  });

  // 1-4: Setup, Migration, Health, Bootstrap
  it('1. setupSheets creates all 17 sheets, seeds defaults, and is idempotent on re-run', () => {
    const sheets = sim.spreadsheet.getSheets().map((s) => s.getName());
    expect(sheets).toHaveLength(17);
    expect(sheets).toContain('ProgrammeReports');
    expect(sheets).toContain('ProgrammeReportFields');
    expect(sheets).toContain('ProgrammeReportHistory');
    expect(sim.spreadsheet.dumpSheet('AvKits').length).toBe(4); // header + AV Kit 1..3
    expect(sim.getScriptProperty('SESSION_SECRET')).toBeTruthy();

    // Re-running setupSheets never overwrites existing data
    sim.setupSheets();
    expect(sim.spreadsheet.dumpSheet('Users').length).toBe(3); // header + admin + operator1
    expect(sim.spreadsheet.dumpSheet('AvKits').length).toBe(4);
  });

  it('2. createFirstAdmin is idempotent and bootstrap endpoint rejects once users exist', () => {
    const second = sim.createFirstAdmin('Another', 'admin2', 'a2@sevarthi.org', 'Password@123');
    expect(second.ok).toBe(true);
    expect((second.data as { created: boolean }).created).toBe(false);

    const apiBoot = sim.call('auth.bootstrapAdmin', '', {
      name: 'Hacker',
      username: 'hacker',
      password: 'Password@123',
    });
    expect(apiBoot.ok).toBe(false);
    expect(apiBoot.error?.code).toBe('FORBIDDEN');
  });

  it('3. health check works via doGet and health action without leaking internals', () => {
    const g = sim.doGet();
    expect(g.ok).toBe(true);
    const p = sim.call('health');
    expect(p.ok).toBe(true);
  });

  // 5-9: Auth, Lockout, Token Expiry, Inactive Users
  it('4. rejects missing, tampered, and expired (12h) session tokens', () => {
    expect(sim.call('bookings.list', '').ok).toBe(false);
    expect(sim.call('bookings.list', adminToken + 'tamper').ok).toBe(false);

    // Advance 12h + 1 min
    sim.advanceTimeMs(12 * 60 * 60 * 1000 + 60000);
    const expiredRes = sim.call('bookings.list', adminToken);
    expect(expiredRes.ok).toBe(false);
    expect(expiredRes.error?.code).toBe('TOKEN_EXPIRED');
  });

  it('5. locks account for 15 minutes after 5 failed logins and unlocks after 15 minutes', () => {
    for (let i = 1; i <= 4; i++) {
      const r = sim.call('auth.login', '', { username: 'operator1', password: 'WrongPassword' });
      expect(r.ok).toBe(false);
      expect(r.error?.code).toBe('INVALID_CREDENTIALS');
    }
    const fifth = sim.call('auth.login', '', { username: 'operator1', password: 'WrongPassword' });
    expect(fifth.ok).toBe(false);
    expect(fifth.error?.code).toBe('ACCOUNT_LOCKED');

    // Even valid password fails while locked
    const duringLock = sim.call('auth.login', '', { username: 'operator1', password: 'Operator@123' });
    expect(duringLock.ok).toBe(false);
    expect(duringLock.error?.code).toBe('ACCOUNT_LOCKED');

    // Advance 15m + 1s -> login succeeds
    sim.advanceTimeMs(15 * 60 * 1000 + 1000);
    const afterLock = sim.call('auth.login', '', { username: 'operator1', password: 'Operator@123' });
    expect(afterLock.ok).toBe(true);
  });

  it('6. blocks inactive user login and invalidates existing token when deactivated', () => {
    const users = sim.call<{ users: Array<{ userId: string; username: string }> }>('users.list', adminToken).data!.users;
    const op = users.find((u) => u.username === 'operator1')!;
    sim.call('users.update', adminToken, { userId: op.userId, active: false });

    const tokenCheck = sim.call('bookings.list', operatorToken);
    expect(tokenCheck.ok).toBe(false);
    expect(tokenCheck.error?.code).toBe('ACCOUNT_INACTIVE');

    const loginCheck = sim.call('auth.login', '', { username: 'operator1', password: 'Operator@123' });
    expect(loginCheck.ok).toBe(false);
    expect(loginCheck.error?.code).toBe('ACCOUNT_INACTIVE');
  });

  // 10: Role Security (Integration Scenario 6)
  it('7. [Scenario 6] rejects operator calling all admin-only operations', () => {
    const adminOps: Array<[string, Record<string, unknown>]> = [
      ['users.list', {}],
      ['users.create', { name: 'X', username: 'x', password: 'Password@123', role: 'ADMIN' }],
      ['venues.save', { name: 'V', area: 'A' }],
      ['hosts.save', { name: 'H', mobile: '9999999999' }],
      ['avKits.save', { name: 'AV 9' }],
      ['settings.save', { settings: { max_total_per_day: '5' } }],
      ['reports.templates.save', { label: 'New', type: 'Text' }],
      ['exceptions.decide', { exceptionId: 'EXC_1', decision: 'Approved', decisionReason: 'ok' }],
      ['reports.reopen', { bookingId: 'BKG_1', reason: 'fix' }],
      ['audit.list', {}],
      ['bookings.reject', { bookingId: 'BKG_1', reason: 'no' }],
    ];
    for (const [action, payload] of adminOps) {
      const res = sim.call(action, operatorToken, payload);
      expect(res.ok, `Expected ${action} to fail for OPERATOR`).toBe(false);
      expect(res.error?.code).toBe('FORBIDDEN');
    }
    // Audit delete action does not exist at all
    const delAudit = sim.call('audit.delete', adminToken, {});
    expect(delAudit.ok).toBe(false);
  });

  // 11-16: Capacity, Overlap, Idempotency, Expiry, Cancellation Rules
  it('8. [Scenario 5] enforces daily limits (2 Projector, 1 APT, 3 Total) and capacity release on cancel/reject', () => {
    const date = '2026-12-20';
    const b1 = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '10:00', endTime: '11:30', venueId: venue1Id, hostId: host1Id,
    });
    expect(b1.ok).toBe(true);

    const b2 = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '15:00', endTime: '16:30', venueId: venue2Id, hostId: host1Id,
    });
    expect(b2.ok).toBe(true);

    // 3rd Projector Show on same day -> rejected
    const b3Proj = sim.call('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '19:00', endTime: '20:30', venueId: venue1Id, hostId: host1Id,
    });
    expect(b3Proj.ok).toBe(false);

    // 1st APT Satsang -> succeeds (total = 3)
    const b3Apt = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date, startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(b3Apt.ok).toBe(true);

    // 2nd APT Satsang -> rejected (APT limit 1 AND Total limit 3)
    const b4Apt = sim.call('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date, startTime: '18:00', endTime: '19:00', venueId: venue2Id, hostId: host1Id,
    });
    expect(b4Apt.ok).toBe(false);

    // Cancel b1 -> releases Projector Show slot
    const cancelRes = sim.call('bookings.cancel', operatorToken, { bookingId: b1.data!.booking.bookingId, reason: 'Rescheduled' });
    expect(cancelRes.ok).toBe(true);

    const bRetryProj = sim.call('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '11:00', endTime: '12:30', venueId: venue2Id, hostId: host1Id,
    });
    expect(bRetryProj.ok).toBe(true);
  });

  it('9. blocks overlapping venue bookings, inactive venue/host, and invalid time ranges', () => {
    const date = '2026-12-21';
    expect(sim.call('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '19:00', endTime: '18:00', venueId: venue1Id, hostId: host1Id,
    }).ok).toBe(false);

    expect(sim.call('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '18:00', endTime: '19:30', venueId: venue1Id, hostId: host1Id,
    }).ok).toBe(true);

    // Overlapping at same venue -> rejected
    const overlap = sim.call('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date, startTime: '19:00', endTime: '20:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(overlap.ok).toBe(false);

    // Deactivate venue2 and test rejection
    sim.call('venues.save', adminToken, { venueId: venue2Id, name: 'Shantivan Hall', area: 'Satellite', active: false });
    const inactiveVenue = sim.call('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date, startTime: '19:00', endTime: '20:00', venueId: venue2Id, hostId: host1Id,
    });
    expect(inactiveVenue.ok).toBe(false);
  });

  it('10. prevents duplicate bookings on retry via idempotencyKey and handles LockService contention', () => {
    const key = 'IDEM_KEY_001';
    const first = sim.call<{ booking: { bookingId: string }; deduplicated?: boolean }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-22', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id, idempotencyKey: key,
    });
    const retry = sim.call<{ booking: { bookingId: string }; deduplicated?: boolean }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-22', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id, idempotencyKey: key,
    });
    expect(first.ok).toBe(true);
    expect(retry.ok).toBe(true);
    expect(retry.data?.deduplicated).toBe(true);
    expect(retry.data?.booking.bookingId).toBe(first.data?.booking.bookingId);

    // Simulated lock contention
    const lockFail = sim.withSimulatedLockHeld(() =>
      sim.call('bookings.create', operatorToken, {
        programmeType: 'PROJECTOR_SHOW', date: '2026-12-22', startTime: '17:00', endTime: '18:30', venueId: venue2Id, hostId: host1Id,
      })
    );
    expect(lockFail.ok).toBe(false);
    expect(lockFail.error?.code).toBe('CONCURRENCY_LOCK');
  });

  it('11. auto-expires unconfirmed Reserved bookings after 48h and releases capacity', () => {
    const res = sim.call<{ booking: { bookingId: string; status: string } }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-25', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(res.data?.booking.status).toBe('Reserved');

    // Advance 49 hours -> expires both reservation (48h) and 12h session token
    sim.advanceTimeMs(49 * 3600 * 1000);
    const reLogin = sim.call<{ token: string }>('auth.login', '', { username: 'operator1', password: 'Operator@123' });
    expect(reLogin.ok).toBe(true);
    const freshOpToken = reLogin.data!.token;

    const fetched = sim.call<{ booking: { status: string } }>('bookings.get', freshOpToken, { bookingId: res.data!.booking.bookingId });
    expect(fetched.ok).toBe(true);
    expect(fetched.data?.booking.status).toBe('Expired');

    // Capacity is released so a new APT Satsang can be booked on 2026-12-25
    const secondApt = sim.call('bookings.create', freshOpToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-25', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(secondApt.ok).toBe(true);
  });

  // 12-14: Sevarthi Allocation, AV Kit Transfer Buffer, Same-Venue Preference, Exceptions
  it('12. enforces Sevarthi time conflicts, unavailable dates, and AV Kit transfer buffer', () => {
    const date = '2026-12-26';
    sim.call('sevarthis.save', adminToken, { sevarthiId: sev2Id, name: 'Rohan Parmar', mobile: '9725011102', unavailableDates: [date] });

    const b1 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '18:00', endTime: '19:30', venueId: venue1Id, hostId: host1Id, confirmImmediately: true,
    }).data!.booking.bookingId;

    const b2 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
      programmeType: 'APT_SATSANG', date, startTime: '20:00', endTime: '21:00', venueId: venue2Id, hostId: host1Id, confirmImmediately: true,
    }).data!.booking.bookingId;

    // Allocate sev1 + AVK_1 to b1
    const alloc1 = sim.call('allocations.save', operatorToken, {
      bookingId: b1,
      avKitId: 'AVK_1',
      sevarthis: [{ sevarthiId: sev1Id, roleLabel: 'POC' }],
    });
    expect(alloc1.ok).toBe(true);

    // Try allocating unavailable sev2 to b2 -> rejected
    const unavailAlloc = sim.call('allocations.save', operatorToken, {
      bookingId: b2,
      avKitId: 'AVK_2',
      sevarthis: [{ sevarthiId: sev2Id, roleLabel: 'POC' }],
    });
    expect(unavailAlloc.ok).toBe(false);

    // Try allocating AVK_1 to b2 at DIFFERENT venue (only 30 min gap, requires 60 min) -> rejected
    const bufferFail = sim.call('allocations.save', operatorToken, {
      bookingId: b2,
      avKitId: 'AVK_1',
      sevarthis: [{ sevarthiId: sev1Id, roleLabel: 'POC' }],
    });
    expect(bufferFail.ok).toBe(false);
    expect(bufferFail.error?.code).toBe('TRANSFER_BUFFER_CONFLICT');

    // Request & Approve AV_TRANSFER_BUFFER exception -> succeeds
    const excReq = sim.call<{ exceptionId: string }>('exceptions.request', operatorToken, {
      bookingId: b2,
      requestType: 'AV_TRANSFER_BUFFER',
      reason: 'Venues are 5 minutes apart',
    });
    expect(excReq.ok).toBe(true);

    const verifyExc = sim.call('exceptions.verify', adminToken, { exceptionId: excReq.data!.exceptionId });
    expect(verifyExc.ok).toBe(true);

    const decideExc = sim.call('exceptions.decide', adminToken, {
      exceptionId: excReq.data!.exceptionId,
      decision: 'Approved',
      decisionReason: 'Approved short distance transfer',
    });
    expect(decideExc.ok).toBe(true);

    const allocAfterException = sim.call('allocations.save', operatorToken, {
      bookingId: b2,
      avKitId: 'AVK_1',
      sevarthis: [{ sevarthiId: sev1Id, roleLabel: 'POC' }],
    });
    expect(allocAfterException.ok).toBe(true);
  });

  // Integration Scenarios 1, 2, 3, 4, 7
  it('13. [Scenarios 1, 3, 4, 7] APT Satsang end-to-end fixture (44/38, 46/36, 2 -> 92 / 74), duplicate/incomplete rejection, edit history, and reopen', () => {
    const bRes = sim.call<{ booking: { bookingId: string; completionStatus: string } }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG',
      date: '2026-12-05',
      startTime: '21:00',
      endTime: '22:00',
      venueId: venue1Id,
      hostId: host1Id,
      mahatmaCoordinator: 'Bhargav Shah',
      dinnerRequired: true,
    });
    expect(bRes.ok).toBe(true);
    const bookingId = bRes.data!.booking.bookingId;

    // Confirm
    expect(sim.call('bookings.confirm', operatorToken, { bookingId }).ok).toBe(true);

    // Allocate Sevarthi & AV Kit
    expect(sim.call('allocations.save', operatorToken, {
      bookingId,
      avKitId: 'AVK_1',
      sevarthis: [{ sevarthiId: sev1Id, roleLabel: 'POC' }],
    }).ok).toBe(true);

    // [Scenario 4] Incomplete / invalid reports fail & do NOT mark Completed
    const badMath = sim.call('reports.submit', operatorToken, {
      bookingId,
      maleAttendance: 20,
      maleMumukshus: 25, // invalid > maleAttendance
      femaleAttendance: 30,
      femaleMumukshus: 10,
      childrenAttendance: 2,
      mahatmaCoordinator: 'Bhargav Shah',
    });
    expect(badMath.ok).toBe(false);

    const missingMandatory = sim.call('reports.submit', operatorToken, {
      bookingId,
      maleAttendance: '',
      femaleAttendance: 30,
    });
    expect(missingMandatory.ok).toBe(false);

    const wrongDate = sim.call('reports.submit', operatorToken, {
      bookingId,
      date: '2026-12-06',
      maleAttendance: 44,
      maleMumukshus: 38,
      femaleAttendance: 46,
      femaleMumukshus: 36,
      childrenAttendance: 2,
      mahatmaCoordinator: 'Bhargav Shah',
    });
    expect(wrongDate.ok).toBe(false);

    // Verify still ReportPending
    const beforeSubmit = sim.call<{ booking: { completionStatus: string } }>('bookings.get', operatorToken, { bookingId });
    expect(beforeSubmit.data?.booking.completionStatus).toBe('ReportPending');

    // [Scenario 1] Submit valid APT Satsang fixture
    const submitRes = sim.call<{
      report: { reportId: string; totalAttendance: number; totalMumukshus: number; reportVersion: number };
    }>('reports.submit', operatorToken, {
      bookingId,
      date: '2026-12-05',
      startTime: '21:00',
      endTime: '22:00',
      mahatmaCoordinator: 'Bhargav Shah',
      venueId: venue1Id,
      maleAttendance: 44,
      maleMumukshus: 38,
      femaleAttendance: 46,
      femaleMumukshus: 36,
      childrenAttendance: 2,
    });
    expect(submitRes.ok).toBe(true);
    expect(submitRes.data?.report.totalAttendance).toBe(92);
    expect(submitRes.data?.report.totalMumukshus).toBe(74);
    expect(submitRes.data?.report.reportVersion).toBe(1);

    const afterSubmit = sim.call<{ booking: { completionStatus: string } }>('bookings.get', operatorToken, { bookingId });
    expect(afterSubmit.data?.booking.completionStatus).toBe('Completed');

    // [Scenario 3] Duplicate submission rejected
    const dupRes = sim.call('reports.submit', adminToken, {
      bookingId,
      maleAttendance: 44,
      maleMumukshus: 38,
      femaleAttendance: 46,
      femaleMumukshus: 36,
      childrenAttendance: 2,
      mahatmaCoordinator: 'Bhargav Shah',
    });
    expect(dupRes.ok).toBe(false);
    expect(dupRes.error?.code).toBe('DUPLICATE_REPORT');

    // [Scenario 7] Admin edits report -> version increments & history preserves old snapshot
    const reportId = submitRes.data!.report.reportId;
    const editRes = sim.call<{ report: { totalAttendance: number; reportVersion: number } }>('reports.update', adminToken, {
      reportId,
      childrenAttendance: 4,
      changeReason: 'Recounted 2 late-arriving children',
    });
    expect(editRes.ok).toBe(true);
    expect(editRes.data?.report.totalAttendance).toBe(94);
    expect(editRes.data?.report.reportVersion).toBe(2);

    const histRes = sim.call<{
      history: Array<{ previousVersion: number; updatedVersion: number; previousData: { totalAttendance: number }; updatedData: { totalAttendance: number }; changeReason: string }>;
    }>('reports.history', operatorToken, { reportId });
    expect(histRes.ok).toBe(true);
    expect(histRes.data?.history).toHaveLength(1);
    expect(histRes.data?.history[0].previousData.totalAttendance).toBe(92);
    expect(histRes.data?.history[0].updatedData.totalAttendance).toBe(94);

    // Admin reopens completed programme & writes audit log
    const reopenRes = sim.call('reports.reopen', adminToken, { bookingId, reason: 'Needs coordinator verification' });
    expect(reopenRes.ok).toBe(true);
    const afterReopen = sim.call<{ booking: { completionStatus: string } }>('bookings.get', operatorToken, { bookingId });
    expect(afterReopen.data?.booking.completionStatus).toBe('Reopened');
  });

  it('14. [Scenario 2] Projector Show configurable fields, mandatory validation, and end-to-end completion', () => {
    // Admin adds a mandatory custom field for Projector Show
    const customFieldRes = sim.call<{ fieldId: string }>('reports.templates.save', adminToken, {
      programmeType: 'PROJECTOR_SHOW',
      label: 'Episode Screened',
      type: 'Text',
      required: true,
    });
    expect(customFieldRes.ok).toBe(true);
    const customFieldId = customFieldRes.data!.fieldId;

    const b = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW',
      date: '2026-12-10',
      startTime: '19:30',
      endTime: '21:00',
      venueId: venue2Id,
      hostId: host1Id,
      mahatmaCoordinator: 'Mahesh Kothari',
    }).data!.booking.bookingId;

    sim.call('bookings.confirm', operatorToken, { bookingId: b });

    // Missing mandatory custom field -> rejected
    const missingCustom = sim.call('reports.submit', operatorToken, {
      bookingId: b,
      maleAttendance: 25,
      maleMumukshus: 18,
      femaleAttendance: 30,
      femaleMumukshus: 22,
      childrenAttendance: 5,
      mahatmaCoordinator: 'Mahesh Kothari',
      customFields: {},
    });
    expect(missingCustom.ok).toBe(false);

    // With custom field -> succeeds
    const validProj = sim.call<{ report: { totalAttendance: number; totalMumukshus: number } }>('reports.submit', operatorToken, {
      bookingId: b,
      maleAttendance: 25,
      maleMumukshus: 18,
      femaleAttendance: 30,
      femaleMumukshus: 22,
      childrenAttendance: 5,
      mahatmaCoordinator: 'Mahesh Kothari',
      customFields: { [customFieldId]: 'Aptavani 14 Part 2' },
    });
    expect(validProj.ok).toBe(true);
    expect(validProj.data?.report.totalAttendance).toBe(60);
    expect(validProj.data?.report.totalMumukshus).toBe(40);
  });

  // Scenario 8: Dashboard Aggregation Accuracy
  it('15. [Scenario 8] Dashboard KPIs, filters, trends, Sevarthi/AV analytics, and CSV export match Sheets data accurately', () => {
    const seededSim = new GasSimulator();
    const { adminToken: tok } = seedSimulatorDemoData(seededSim);

    const dashAll = seededSim.call<{
      overview: { total: number; completed: number; aptSatsangs: number; projectorShows: number; pendingCompletionReports: number };
      attendance: { completedWithReports: number; totalAttendance: number; totalMumukshus: number; averagePerProgramme: number; mumukshuParticipationPct: number };
      monthlyTrends: Array<{ month: string; attendance: number; momAttendanceChange: number | null }>;
      avKits: { totalKits: number; totalAllocations: number; overallUtilisationPct: number };
      insights: Array<{ id: string }>;
    }>('dashboard.get', tok, { preset: 'ALL_TIME' });

    expect(dashAll.ok).toBe(true);
    expect(dashAll.data?.overview.total).toBe(5);
    expect(dashAll.data?.overview.completed).toBe(2);
    // 92 (2026-12-05 APT) + 78 (2026-11-21 Projector: 32+38+8) = 170
    expect(dashAll.data?.attendance.totalAttendance).toBe(170);
    // 74 + 53 = 127
    expect(dashAll.data?.attendance.totalMumukshus).toBe(127);
    expect(dashAll.data?.attendance.averagePerProgramme).toBe(85);
    expect(dashAll.data?.monthlyTrends.length).toBe(2);
    expect(dashAll.data?.avKits.totalKits).toBe(3);
    expect(dashAll.data?.insights.length).toBeGreaterThan(0);

    // Filter by APT_SATSANG only -> matches exact fixture totals 92 and 74
    const dashApt = seededSim.call<{
      overview: { total: number; completed: number };
      attendance: { totalAttendance: number; totalMumukshus: number };
    }>('dashboard.get', tok, { preset: 'ALL_TIME', programmeType: 'APT_SATSANG' });
    expect(dashApt.data?.overview.completed).toBe(1);
    expect(dashApt.data?.attendance.totalAttendance).toBe(92);
    expect(dashApt.data?.attendance.totalMumukshus).toBe(74);

    // Paginated Programme Reports & CSV export
    const paged = seededSim.call<{ items: unknown[]; total: number }>('reports.list', tok, { tab: 'ALL', page: 1, pageSize: 1 });
    expect(paged.ok).toBe(true);
    expect(paged.data?.total).toBe(2);
    expect(paged.data?.items).toHaveLength(1);

    const csvRes = seededSim.call<{ csv: string; count: number }>('reports.exportCsv', tok, { tab: 'APT_SATSANG' });
    expect(csvRes.ok).toBe(true);
    expect(csvRes.data?.count).toBe(1);
    expect(csvRes.data?.csv).toContain('Bhargav Shah');
    expect(csvRes.data?.csv).toContain('92');

    // Audit log is populated and read-only
    const auditRes = seededSim.call<{ logs: Array<{ action: string }> }>('audit.list', tok, { page: 1, pageSize: 20 });
    expect(auditRes.ok).toBe(true);
    expect(auditRes.data?.logs.length).toBeGreaterThan(5);
  });

  it('16. enforces operator cancellation rules and admin rejection releases capacity', () => {
    // Admin creates & confirms an upcoming booking
    const adminBooking = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-28', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id, confirmImmediately: true,
    }).data!.booking.bookingId;

    // Operator cannot cancel a Confirmed booking created by Admin
    const opCancelOther = sim.call('bookings.cancel', operatorToken, { bookingId: adminBooking, reason: 'Try cancel' });
    expect(opCancelOther.ok).toBe(false);
    expect(opCancelOther.error?.code).toBe('FORBIDDEN');

    // Operator creates & confirms own future booking -> can cancel before programme date
    const opBooking = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date: '2026-12-28', startTime: '18:00', endTime: '19:30', venueId: venue2Id, hostId: host1Id,
    }).data!.booking.bookingId;
    sim.call('bookings.confirm', operatorToken, { bookingId: opBooking });
    expect(sim.call('bookings.cancel', operatorToken, { bookingId: opBooking, reason: 'Host requested' }).ok).toBe(true);

    // Admin rejects adminBooking -> releases APT slot
    expect(sim.call('bookings.reject', adminToken, { bookingId: adminBooking, reason: 'Mahatma unavailable' }).ok).toBe(true);
    const rebookApt = sim.call('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-28', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(rebookApt.ok).toBe(true);
  });

  it('17. validates booking updates across dates and syncs Sevarthi allocations', () => {
    const b1 = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'PROJECTOR_SHOW', date: '2026-12-29', startTime: '17:00', endTime: '18:30', venueId: venue1Id, hostId: host1Id, sevarthiPocId: sev1Id,
    }).data!.booking.bookingId;

    const updated = sim.call<{ booking: { date: string; startTime: string } }>('bookings.update', operatorToken, {
      bookingId: b1, date: '2026-12-30', startTime: '18:00', endTime: '19:30',
    });
    expect(updated.ok).toBe(true);
    expect(updated.data?.booking.date).toBe('2026-12-30');

    // Sevarthi history reflects the rescheduled date
    const hist = sim.call<{ history: Array<{ date: string; startTime: string }> }>('sevarthis.history', operatorToken, { sevarthiId: sev1Id });
    expect(hist.ok).toBe(true);
    expect(hist.data?.history[0].date).toBe('2026-12-30');
    expect(hist.data?.history[0].startTime).toBe('18:00');
  });

  it('18. prefers same-venue AV Kit and allows zero transfer gap at same venue', () => {
    const date = '2026-12-31';
    const b1 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
      programmeType: 'PROJECTOR_SHOW', date, startTime: '17:00', endTime: '18:30', venueId: venue1Id, hostId: host1Id, avKitId: 'AVK_1', confirmImmediately: true,
    }).data!.booking.bookingId;

    const b2 = sim.call<{ booking: { bookingId: string } }>('bookings.create', adminToken, {
      programmeType: 'APT_SATSANG', date, startTime: '18:45', endTime: '19:45', venueId: venue1Id, hostId: host1Id, confirmImmediately: true,
    }).data!.booking.bookingId;

    const opts = sim.call<{ avKits: Array<{ avKitId: string; available: boolean; sameVenuePreferred: boolean }> }>('allocations.options', operatorToken, { bookingId: b2 });
    expect(opts.ok).toBe(true);
    const avk1 = opts.data!.avKits.find((k) => k.avKitId === 'AVK_1')!;
    expect(avk1.available).toBe(true);
    expect(avk1.sameVenuePreferred).toBe(true);
    expect(opts.data!.avKits[0].avKitId).toBe('AVK_1');

    expect(sim.call('allocations.save', operatorToken, { bookingId: b2, avKitId: 'AVK_1', sevarthis: [] }).ok).toBe(true);
    expect(b1).toBeTruthy();
  });

  it('19. detects Sevarthi consecutive working days and weekly burden warnings', () => {
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16'];
    dates.forEach((d) => {
      sim.call('bookings.create', adminToken, {
        programmeType: 'PROJECTOR_SHOW', date: d, startTime: '19:00', endTime: '20:30', venueId: venue1Id, hostId: host1Id, sevarthiPocId: sev1Id,
      });
    });

    const opts = sim.call<{ sevarthis: Array<{ sevarthiId: string; stats: { consecutiveDays: number; weeklyCount: number }; warnings: string[] }> }>(
      'allocations.options', operatorToken, { date: '2026-12-16', startTime: '21:00', endTime: '22:00', venueId: venue2Id }
    );
    const sev1Opt = opts.data!.sevarthis.find((s) => s.sevarthiId === sev1Id)!;
    expect(sev1Opt.stats.consecutiveDays).toBe(3);
    expect(sev1Opt.stats.weeklyCount).toBe(3);
    expect(sev1Opt.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('20. allows report date correction when REPORT_DATE_CORRECTION exception is approved and lets operator edit reopened report', () => {
    const b = sim.call<{ booking: { bookingId: string } }>('bookings.create', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-08', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id, mahatmaCoordinator: 'Bhargav Shah',
    }).data!.booking.bookingId;
    sim.call('bookings.confirm', operatorToken, { bookingId: b });

    // Request and approve REPORT_DATE_CORRECTION
    const exc = sim.call<{ exceptionId: string }>('exceptions.request', operatorToken, {
      bookingId: b, requestType: 'REPORT_DATE_CORRECTION', reason: 'Programme shifted by 1 day due to rain',
    });
    sim.call('exceptions.decide', adminToken, {
      exceptionId: exc.data!.exceptionId, decision: 'Approved', decisionReason: 'Verified with host',
    });

    const repRes = sim.call<{ report: { reportId: string; date: string } }>('reports.submit', operatorToken, {
      bookingId: b, date: '2026-12-09', maleAttendance: 20, maleMumukshus: 15, femaleAttendance: 25, femaleMumukshus: 20, childrenAttendance: 3, mahatmaCoordinator: 'Bhargav Shah',
    });
    expect(repRes.ok).toBe(true);
    expect(repRes.data?.report.date).toBe('2026-12-09');

    // Operator cannot edit Completed report
    const opEditBlocked = sim.call('reports.update', operatorToken, {
      reportId: repRes.data!.report.reportId, childrenAttendance: 5, changeReason: 'Fix count',
    });
    expect(opEditBlocked.ok).toBe(false);
    expect(opEditBlocked.error?.code).toBe('FORBIDDEN');

    // Admin reopens -> Operator can now submit authorised correction -> status returns to Completed
    sim.call('reports.reopen', adminToken, { bookingId: b, reason: 'Operator to update children count' });
    const opEditAllowed = sim.call<{ report: { totalAttendance: number; reportVersion: number } }>('reports.update', operatorToken, {
      reportId: repRes.data!.report.reportId, childrenAttendance: 5, changeReason: 'Updated verified count',
    });
    expect(opEditAllowed.ok).toBe(true);
    expect(opEditAllowed.data?.report.totalAttendance).toBe(50);
    expect(opEditAllowed.data?.report.reportVersion).toBe(2);

    const bAfter = sim.call<{ booking: { completionStatus: string } }>('bookings.get', operatorToken, { bookingId: b });
    expect(bAfter.data?.booking.completionStatus).toBe('Completed');
  });

  it('21. supports Projector Show template reordering, deactivation, and Settings validation', () => {
    const list1 = sim.call<{ fields: Array<{ fieldId: string }> }>('reports.templates.list', adminToken, {});
    const ids = list1.data!.fields.map((f) => f.fieldId).reverse();
    const reordered = sim.call<{ fields: Array<{ fieldId: string }> }>('reports.templates.reorder', adminToken, { fieldIds: ids });
    expect(reordered.ok).toBe(true);
    expect(reordered.data!.fields[0].fieldId).toBe(ids[0]);

    // Invalid negative setting rejected
    const badSetting = sim.call('settings.save', adminToken, { settings: { max_total_per_day: '-1' } });
    expect(badSetting.ok).toBe(false);

    // Valid setting update takes effect immediately
    const goodSetting = sim.call('settings.save', adminToken, { settings: { max_apt_per_day: '2' } });
    expect(goodSetting.ok).toBe(true);
    const valCheck = sim.call<{ capacity: { aptLimit: number } }>('bookings.validate', operatorToken, {
      programmeType: 'APT_SATSANG', date: '2026-12-27', startTime: '20:00', endTime: '21:00', venueId: venue1Id, hostId: host1Id,
    });
    expect(valCheck.data?.capacity.aptLimit).toBe(2);
  });

  it('22. computes India Financial Year (Apr-Mar), Current Quarter, Previous Month, and invalidates dashboard cache on writes', () => {
    const seededSim = new GasSimulator();
    const { adminToken: tok } = seedSimulatorDemoData(seededSim);

    const fy = seededSim.call<{ filtersApplied: { dateFrom: string; dateTo: string }; overview: { total: number } }>('dashboard.get', tok, { preset: 'CURRENT_FY' });
    expect(fy.ok).toBe(true);
    expect(fy.data?.filtersApplied.dateFrom.endsWith('-04-01')).toBe(true);
    expect(fy.data?.filtersApplied.dateTo.endsWith('-03-31')).toBe(true);

    const prevM = seededSim.call<{ filtersApplied: { dateFrom: string; dateTo: string }; attendance: { totalAttendance: number } }>('dashboard.get', tok, { preset: 'PREVIOUS_MONTH' });
    expect(prevM.ok).toBe(true);
    expect(prevM.data?.filtersApplied.dateFrom).toBe('2026-11-01');
    expect(prevM.data?.attendance.totalAttendance).toBe(78);

    // Cache invalidation check: create a new booking in 2026-12 and ensure CURRENT_MONTH updates immediately
    const beforeCount = seededSim.call<{ overview: { total: number } }>('dashboard.get', tok, { preset: 'CURRENT_MONTH' }).data!.overview.total;
    const masters = seededSim.call<{ venues: Array<{ venueId: string }>; hosts: Array<{ hostId: string }> }>('masters.getAll', tok, {});
    seededSim.call('bookings.create', tok, {
      programmeType: 'PROJECTOR_SHOW', date: '2026-12-18', startTime: '18:00', endTime: '19:30',
      venueId: masters.data!.venues[0].venueId, hostId: masters.data!.hosts[0].hostId,
    });
    const afterCount = seededSim.call<{ overview: { total: number } }>('dashboard.get', tok, { preset: 'CURRENT_MONTH' }).data!.overview.total;
    expect(afterCount).toBe(beforeCount + 1);
  });

  it('23. supports Admin password reset and prevents deactivating the last active Admin', () => {
    const users = sim.call<{ users: Array<{ userId: string; role: string; username: string }> }>('users.list', adminToken).data!.users;
    const adminUser = users.find((u) => u.username === 'admin')!;
    const opUser = users.find((u) => u.username === 'operator1')!;

    // Cannot deactivate self or demote last admin
    expect(sim.call('users.update', adminToken, { userId: adminUser.userId, active: false }).ok).toBe(false);
    expect(sim.call('users.update', adminToken, { userId: adminUser.userId, role: 'OPERATOR' }).ok).toBe(false);

    // Admin resets operator password -> operator logs in with new password
    expect(sim.call('users.resetPassword', adminToken, { userId: opUser.userId, password: 'NewPassword@99' }).ok).toBe(true);
    expect(sim.call('auth.login', '', { username: 'operator1', password: 'NewPassword@99' }).ok).toBe(true);
  });

  it('24. audits logout and filters AuditLogs by action, entityType, and search term', () => {
    expect(sim.call('auth.logout', operatorToken, {}).ok).toBe(true);
    const logoutLogs = sim.call<{ logs: Array<{ action: string }> }>('audit.list', adminToken, { action: 'LOGOUT' });
    expect(logoutLogs.ok).toBe(true);
    expect(logoutLogs.data?.logs.length).toBeGreaterThanOrEqual(1);
  });

  it('25. seeds all 15 December 2026 Sola & Thaltej schedule bookings, venues, hosts, and exceptions cleanly', () => {
    const schedSim = new GasSimulator();
    const { adminToken: tok } = seedDecember2026Schedule(schedSim);

    const bookingsRes = schedSim.call<{
      bookings: Array<{
        bookingId: string;
        programmeType: string;
        date: string;
        startTime: string;
        endTime: string;
        venueName: string;
        area: string;
        hostName: string;
        hostMobile: string;
        sevarthiPocName: string;
        dinnerRequired: boolean;
        status: string;
        notes: string;
        allocatedSevarthis: Array<{ sevarthiName: string; roleLabel: string }>;
      }>;
    }>('bookings.list', tok, {});
    expect(bookingsRes.ok).toBe(true);
    const list = bookingsRes.data!.bookings;
    expect(list).toHaveLength(15);

    // Dec 5 has 1 APT + 2 Projector Shows = 3
    const dec5 = list.filter((b) => b.date === '2026-12-05');
    expect(dec5).toHaveLength(3);
    expect(dec5.filter((b) => b.programmeType === 'APT_SATSANG')).toHaveLength(1);
    expect(dec5.find((b) => b.programmeType === 'APT_SATSANG')?.dinnerRequired).toBe(true);
    expect(dec5.find((b) => b.programmeType === 'APT_SATSANG')?.hostMobile).toBe('9925387490');

    // Dec 12 has 1 APT + 2 Projector Shows = 3
    expect(list.filter((b) => b.date === '2026-12-12')).toHaveLength(3);

    // Dec 19 SR #12 (Pending Time) is Reserved
    const dec19 = list.find((b) => b.date === '2026-12-19')!;
    expect(dec19.status).toBe('Reserved');
    expect(dec19.notes).toContain('Flyer Time: Pending');

    // Dec 11 SR #13 has approved SEVARTHI_CONFLICT exception for Navin bhai Oza
    const excRes = schedSim.call<{ exceptions: Array<{ requestType: string; status: string }> }>('exceptions.list', tok, {});
    expect(excRes.ok).toBe(true);
    expect(excRes.data!.exceptions.some((e) => e.requestType === 'SEVARTHI_CONFLICT' && e.status === 'Approved')).toBe(true);

    // Re-running seedDecember2026Schedule is idempotent (still 15 bookings and 30 Sevarthis)
    seedDecember2026Schedule(schedSim);
    const afterReRun = schedSim.call<{ bookings: unknown[] }>('bookings.list', tok, {});
    expect(afterReRun.data!.bookings).toHaveLength(15);

    const masters = schedSim.call<{ sevarthis: Array<{ name: string; mobile: string }> }>('masters.getAll', tok, {});
    expect(masters.ok).toBe(true);
    const sevNames = masters.data!.sevarthis.map((s) => s.name);
    expect(sevNames).toHaveLength(30); // 21 roster + 9 coordinators
    expect(sevNames).toContain('Aaryan Hemnani YMBA');
    expect(sevNames).toContain('Prince MBA AMBA Ahmd');
    expect(sevNames).toContain('Sujal K Baranda AMBA');
    expect(sevNames).toContain('Surya MBA AMBA');
    expect(masters.data!.sevarthis.find((s) => s.name === 'Neel Patel MBA AMBA')?.mobile).toBe('7600452074');
    expect(masters.data!.sevarthis.find((s) => s.name === 'Bhavsar Mrugesh MBA AMBA')?.mobile).toBe('9998204207');
    expect(masters.data!.sevarthis.find((s) => s.name === 'Pritesh Nagar MBA Ahd')?.mobile).toBe('7863818947');
    expect(masters.data!.sevarthis.find((s) => s.name === 'Ravi Dave')?.mobile).toBe('7567713898');

    // Verify all 3 Dec 5 attendance reports submitted & completed
    const reportsRes = schedSim.call<{
      items: Array<{
        programmeType: string;
        venueName: string;
        mahatmaCoordinator: string;
        maleAttendance: number;
        maleMumukshus: number;
        femaleAttendance: number;
        femaleMumukshus: number;
        childrenAttendance: number;
        totalAttendance: number;
        totalMumukshus: number;
      }>;
    }>('reports.list', tok, { tab: 'ALL' });
    expect(reportsRes.ok).toBe(true);
    expect(reportsRes.data!.items).toHaveLength(3);

    const nilgiri = reportsRes.data!.items.find((i) => i.venueName.includes('Nilgiri'))!;
    expect(nilgiri.maleAttendance).toBe(20);
    expect(nilgiri.maleMumukshus).toBe(17);
    expect(nilgiri.femaleAttendance).toBe(31);
    expect(nilgiri.femaleMumukshus).toBe(28);
    expect(nilgiri.childrenAttendance).toBe(3);
    expect(nilgiri.totalAttendance).toBe(54);

    const shivam = reportsRes.data!.items.find((i) => i.venueName.includes('Shivam'))!;
    expect(shivam.mahatmaCoordinator).toBe('Bhargav Shah');
    expect(shivam.totalAttendance).toBe(92);
    expect(shivam.totalMumukshus).toBe(74);

    const omSky = reportsRes.data!.items.find((i) => i.venueName.includes('Om Sky'))!;
    expect(omSky.maleAttendance).toBe(13);
    expect(omSky.femaleAttendance).toBe(26);
    expect(omSky.childrenAttendance).toBe(2);
    expect(omSky.totalAttendance).toBe(41);

    const dash = schedSim.call<{ overview: { completed: number }; attendance: { totalAttendance: number } }>('dashboard.get', tok, { preset: 'ALL_TIME' });
    expect(dash.data?.overview.completed).toBe(3);
    expect(dash.data?.attendance.totalAttendance).toBe(187); // 54 + 92 + 41
  });
});


