import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { apiCall } from '../services/api';
import { AvKit } from '../types/sevarthi';
import { BookingStatusLabel } from '../components/StatusText';
import { formatLongDate, formatProgrammeType, formatTime12h } from '../utils/formatters';

interface ScheduleRow {
  bookingId: string;
  avKitId: string;
  avKitName: string;
  programmeType: string;
  date: string;
  startTime: string;
  endTime: string;
  venueId: string;
  venueName: string;
  area: string;
  status: string;
}

interface TransferCheck {
  avKitId: string;
  avKitName: string;
  date: string;
  fromBookingId: string;
  fromVenue: string;
  toBookingId: string;
  toVenue: string;
  sameVenue: boolean;
  overlapConflict: boolean;
  gapMins: number;
  feasible: boolean;
}

export function AvKitSchedulePage() {
  const [avKits, setAvKits] = useState<AvKit[]>([]);
  const [schedule, setSchedule] = useState<ScheduleRow[]>([]);
  const [transfers, setTransfers] = useState<TransferCheck[]>([]);
  const [transferBufferMins, setTransferBufferMins] = useState(60);
  const [viewMode, setViewMode] = useState<'programme' | 'venue' | 'kit'>('kit');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{
      avKits: AvKit[];
      schedule: ScheduleRow[];
      transfers: TransferCheck[];
      transferBufferMins: number;
    }>('allocations.avSchedule', { dateFrom, dateTo });
    setLoading(false);
    if (res.ok && res.data) {
      setAvKits(res.data.avKits);
      setSchedule(res.data.schedule);
      setTransfers(res.data.transfers);
      setTransferBufferMins(res.data.transferBufferMins);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const venuesGrouped = schedule.reduce<Record<string, ScheduleRow[]>>((acc, item) => {
    const key = `${item.venueName} (${item.area})`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              ['kit', 'Kit-wise'],
              ['programme', 'Programme-wise'],
              ['venue', 'Venue-wise'],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                  viewMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <input
            type="date"
            aria-label="Filter from date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono-tabular"
          />
          <input
            type="date"
            aria-label="Filter to date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono-tabular"
          />
        </div>
        <span className="text-xs text-slate-500 font-mono-tabular">
          Required Transfer Buffer: {transferBufferMins} mins
        </span>
      </div>

      {/* Transfer & Conflict Checks */}
      {transfers.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <h2 className="font-display text-sm font-semibold text-slate-900">Same-Day Transfer Feasibility &amp; Conflicts</h2>
          <div className="divide-y divide-slate-100 text-xs">
            {transfers.map((t, i) => (
              <div key={`${t.fromBookingId}-${t.toBookingId}-${i}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{t.avKitName}</span> · {formatLongDate(t.date)} ·{' '}
                  {t.fromVenue} ({t.fromBookingId}) → {t.toVenue} ({t.toBookingId})
                </div>
                {t.feasible ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.sameVenue ? 'Same Venue (0 min transfer)' : `Feasible (${t.gapMins} min gap)`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-red-700 font-medium">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.overlapConflict ? 'Overlapping Allocation Conflict' : `Buffer Violation (${t.gapMins} min gap)`}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {loading ? (
        <div className="p-8 text-center text-sm text-slate-500 bg-white border border-slate-200 rounded-xl">
          Loading AV Kit schedule...
        </div>
      ) : viewMode === 'kit' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {avKits.map((kit) => {
            const kitRows = schedule.filter((s) => s.avKitId === kit.avKitId);
            return (
              <section key={kit.avKitId} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="pb-2 border-b border-slate-200">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900">{kit.name}</h3>
                    <span className="text-xs font-mono-tabular text-slate-500">{kitRows.length} booking(s)</span>
                  </div>
                  {kit.notes && <p className="text-xs text-slate-500 mt-0.5">{kit.notes}</p>}
                </div>
                {kitRows.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No active allocations.</p>
                ) : (
                  <div className="space-y-2.5">
                    {kitRows.map((r) => (
                      <div key={r.bookingId} className="p-2.5 rounded-lg border border-slate-200 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{formatLongDate(r.date)}</span>
                          <BookingStatusLabel status={r.status} />
                        </div>
                        <div className="font-mono-tabular text-slate-600">
                          {formatTime12h(r.startTime)} – {formatTime12h(r.endTime)}
                        </div>
                        <div className="text-slate-700">{formatProgrammeType(r.programmeType)}</div>
                        <div className="text-slate-500">{r.venueName} ({r.area})</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : viewMode === 'venue' ? (
        <div className="space-y-4">
          {Object.keys(venuesGrouped).length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 bg-white border border-slate-200 rounded-xl">
              No venue allocations found.
            </div>
          ) : (
            Object.entries(venuesGrouped).map(([venueLabel, rows]) => (
              <section key={venueLabel} className="bg-white border border-slate-200 rounded-xl p-4">
                <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">{venueLabel}</h3>
                <div className="divide-y divide-slate-100 text-xs">
                  {rows.map((r) => (
                    <div key={r.bookingId} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-medium text-slate-900">{r.avKitName}</span> · {formatLongDate(r.date)} ·{' '}
                        {formatTime12h(r.startTime)}–{formatTime12h(r.endTime)} · {formatProgrammeType(r.programmeType)}
                      </div>
                      <BookingStatusLabel status={r.status} />
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">AV Kit</th>
                <th className="text-left px-4 py-3 font-medium">Date &amp; Time</th>
                <th className="text-left px-4 py-3 font-medium">Programme</th>
                <th className="text-left px-4 py-3 font-medium">Venue</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {schedule.map((r) => (
                <tr key={r.bookingId}>
                  <td className="px-4 py-3 font-semibold text-slate-900">{r.avKitName}</td>
                  <td className="px-4 py-3 font-mono-tabular">
                    {formatLongDate(r.date)} · {formatTime12h(r.startTime)}–{formatTime12h(r.endTime)}
                  </td>
                  <td className="px-4 py-3">{formatProgrammeType(r.programmeType)}</td>
                  <td className="px-4 py-3">{r.venueName} ({r.area})</td>
                  <td className="px-4 py-3"><BookingStatusLabel status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
