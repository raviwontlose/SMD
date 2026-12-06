import { Booking, ProgrammeReport, ProgrammeTypeCode } from '../types/sevarthi';

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function formatLongDate(ymd: string): string {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '—';
  const [y, m, d] = ymd.split('-');
  return `${d} ${MONTHS_FULL[Number(m) - 1]} ${y}`;
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return hhmm || '—';
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${mStr} ${suffix}`;
}

export function formatProgrammeType(code: ProgrammeTypeCode | string): string {
  if (code === 'APT_SATSANG') return 'APT Satsang';
  if (code === 'PROJECTOR_SHOW') return 'Projector Show';
  return code;
}

export function todayIstYmd(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '01';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function downloadCsvFile(filename: string, csvText: string): void {
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function renderTemplate(template: string, vars: Record<string, string | number>): string {
  let out = template || '';
  Object.keys(vars).forEach((k) => {
    out = out.split(`{{${k}}}`).join(String(vars[k] ?? ''));
  });
  return out;
}

export function buildAptReportWhatsAppMessage(
  report: ProgrammeReport,
  template?: string
): string {
  const defaultTpl = [
    'Aptputra Satsang',
    'Date: {{date}}',
    'Time: {{timeRange}}',
    'Mahatma: {{mahatma}}',
    'Venue: {{venue}}',
    'Attendance Details:',
    'Male: {{male}} ({{maleMumukshus}})',
    'Female: {{female}} ({{femaleMumukshus}})',
    'Children: {{children}}',
    'Total Attendance: {{total}}',
    'Total Mumukshus: {{totalMumukshus}}',
  ].join('\n');

  const venueDisplay = report.area ? `${report.venueName}, ${report.area}` : report.venueName;
  return renderTemplate(template || defaultTpl, {
    date: formatLongDate(report.date),
    timeRange: `${formatTime12h(report.startTime)} to ${formatTime12h(report.endTime)}`,
    mahatma: report.mahatmaCoordinator,
    venue: venueDisplay,
    male: report.maleAttendance,
    maleMumukshus: `${report.maleMumukshus} Mumukshus`,
    female: report.femaleAttendance,
    femaleMumukshus: `${report.femaleMumukshus} Mumukshus`,
    children: report.childrenAttendance,
    total: report.totalAttendance,
    totalMumukshus: report.totalMumukshus,
  });
}

export function buildBookingWhatsAppDraft(
  kind: 'sevarthi' | 'host' | 'daily',
  booking: Booking | Booking[],
  template?: string,
  sevarthiName?: string
): string {
  if (kind === 'daily' && Array.isArray(booking)) {
    const dateStr = booking[0]?.date ? formatLongDate(booking[0].date) : '—';
    const lines = booking.map(
      (b, idx) =>
        `${idx + 1}. ${formatProgrammeType(b.programmeType)} · ${formatTime12h(b.startTime)}–${formatTime12h(b.endTime)} · ${b.venueName} (${b.area}) · POC: ${b.sevarthiPocName || 'Unassigned'} · AV: ${b.avKitName || 'Unassigned'} [${b.status}]`
    );
    const tpl = template || 'Daily Programme Schedule ({{date}}):\n{{scheduleLines}}';
    return renderTemplate(tpl, {
      date: dateStr,
      scheduleLines: lines.length > 0 ? lines.join('\n') : 'No active programmes scheduled.',
    });
  }

  const b = Array.isArray(booking) ? booking[0] : booking;
  if (!b) return '';

  if (kind === 'host') {
    const tpl =
      template ||
      'Jai Sachidanand {{hostName}},\nYour {{programmeType}} is {{status}}.\nDate: {{date}}\nTime: {{startTime}} to {{endTime}}\nVenue: {{venueName}}, {{area}}\nSevarthi POC: {{pocName}}\nAV Kit: {{avKitName}}';
    return renderTemplate(tpl, {
      hostName: b.hostName,
      programmeType: formatProgrammeType(b.programmeType),
      status: b.status,
      date: formatLongDate(b.date),
      startTime: formatTime12h(b.startTime),
      endTime: formatTime12h(b.endTime),
      venueName: b.venueName,
      area: b.area,
      pocName: b.sevarthiPocName || 'TBD',
      avKitName: b.avKitName || 'TBD',
    });
  }

  const tpl =
    template ||
    'Jai Sachidanand {{sevarthiName}},\nProgramme: {{programmeType}}\nDate: {{date}}\nTime: {{startTime}} to {{endTime}}\nVenue: {{venueName}}, {{area}}\nHost: {{hostName}} ({{hostMobile}})\nSevarthi POC: {{pocName}}';
  return renderTemplate(tpl, {
    sevarthiName: sevarthiName || b.sevarthiPocName || 'Sevarthi',
    programmeType: formatProgrammeType(b.programmeType),
    date: formatLongDate(b.date),
    startTime: formatTime12h(b.startTime),
    endTime: formatTime12h(b.endTime),
    venueName: b.venueName,
    area: b.area,
    hostName: b.hostName,
    hostMobile: b.hostMobile,
    pocName: b.sevarthiPocName || 'TBD',
  });
}

export function buildWhatsAppUrl(message: string, phoneNumber?: string): string {
  const digits = String(phoneNumber || '').replace(/\D/g, '');
  const cleanPhone = digits.length === 10 ? `91${digits}` : digits;
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
