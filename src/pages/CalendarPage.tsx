import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, MessageSquare, Users, CheckCircle2, FileCheck2 } from 'lucide-react';
import { apiCall } from '../services/api';
import { Booking } from '../types/sevarthi';
import { BookingStatusLabel, CompletionStatusLabel } from '../components/StatusText';
import { AllocationModal } from '../components/AllocationModal';
import { CompletionReportModal } from '../components/CompletionReportModal';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { buildBookingWhatsAppDraft, formatLongDate, formatProgrammeType, formatTime12h, todayIstYmd } from '../utils/formatters';
import { useToast } from '../components/Toast';

type ViewMode = 'month' | 'week' | 'day';

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function CalendarPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [viewMode, setViewMode] = useState<ViewMode>('month');
  const [selectedDate, setSelectedDate] = useState<string>(todayIstYmd());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [limits, setLimits] = useState({ maxProjectorPerDay: 2, maxAptPerDay: 1, maxTotalPerDay: 3 });
  const [loading, setLoading] = useState(true);
  const [allocBooking, setAllocBooking] = useState<Booking | null>(null);
  const [reportBooking, setReportBooking] = useState<Booking | null>(null);
  const [waState, setWaState] = useState<{ open: boolean; title: string; message: string; phone?: string }>({
    open: false,
    title: '',
    message: '',
  });

  const loadBookings = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{ bookings: Booking[]; limits: { maxProjectorPerDay: number; maxAptPerDay: number; maxTotalPerDay: number } }>(
      'bookings.list',
      {}
    );
    setLoading(false);
    if (res.ok && res.data) {
      setBookings(res.data.bookings);
      setLimits(res.data.limits);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const activeOnDate = (ymd: string) =>
    bookings.filter((b) => b.date === ymd && (b.status === 'Reserved' || b.status === 'Confirmed'));

  const dayBookings = bookings.filter((b) => b.date === selectedDate);
  const dayActive = activeOnDate(selectedDate);
  const projUsed = dayActive.filter((b) => b.programmeType === 'PROJECTOR_SHOW').length;
  const aptUsed = dayActive.filter((b) => b.programmeType === 'APT_SATSANG').length;
  const totalUsed = dayActive.length;

  const shiftPeriod = (dir: -1 | 1) => {
    if (viewMode === 'day') {
      setSelectedDate(addDaysYmd(selectedDate, dir));
    } else if (viewMode === 'week') {
      setSelectedDate(addDaysYmd(selectedDate, dir * 7));
    } else {
      const [y, m] = selectedDate.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1 + dir, 1));
      setSelectedDate(next.toISOString().slice(0, 10));
    }
  };

  // Build month grid cells
  const [curYear, curMonth] = selectedDate.split('-').map(Number);
  const firstDayDow = new Date(Date.UTC(curYear, curMonth - 1, 1)).getUTCDay();
  const daysInCurMonth = new Date(Date.UTC(curYear, curMonth, 0)).getUTCDate();
  const monthCells: Array<{ ymd: string; day: number } | null> = [];
  for (let i = 0; i < firstDayDow; i++) monthCells.push(null);
  for (let d = 1; d <= daysInCurMonth; d++) {
    monthCells.push({
      ymd: `${curYear}-${String(curMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      day: d,
    });
  }

  // Week days around selectedDate
  const selDow = new Date(`${selectedDate}T12:00:00Z`).getUTCDay();
  const weekStart = addDaysYmd(selectedDate, -selDow);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDaysYmd(weekStart, i));

  const handleConfirm = async (b: Booking) => {
    const res = await apiCall('bookings.confirm', { bookingId: b.bookingId });
    if (res.ok) {
      showToast('Booking confirmed.', 'success');
      loadBookings();
    } else {
      showToast(res.error?.message || 'Confirm failed.', 'error');
    }
  };

  const handleCancel = async (b: Booking) => {
    const res = await apiCall('bookings.cancel', { bookingId: b.bookingId, reason: 'Cancelled from Calendar' });
    if (res.ok) {
      showToast('Booking cancelled.', 'success');
      loadBookings();
    } else {
      showToast(res.error?.message || 'Cancel failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Calendar Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            aria-label="Previous"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayIstYmd())}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            aria-label="Next"
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <input
            type="date"
            aria-label="Select date"
            value={selectedDate}
            onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono-tabular"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(['month', 'week', 'day'] as ViewMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors ${
                viewMode === mode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Main Calendar Grid */}
        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-4">
          {viewMode === 'month' && (
            <div>
              <div className="text-sm font-semibold text-slate-900 mb-3">
                {formatLongDate(`${curYear}-${String(curMonth).padStart(2, '0')}-01`).replace(/^01 /, '')}
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-slate-500 pb-2">
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                  <div key={d}>{d}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell, idx) => {
                  if (!cell) return <div key={`empty-${idx}`} className="min-h-[78px] bg-slate-50/40 rounded-lg" />;
                  const items = activeOnDate(cell.ymd);
                  const isSelected = cell.ymd === selectedDate;
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      onClick={() => setSelectedDate(cell.ymd)}
                      className={`min-h-[78px] p-1.5 rounded-lg border text-left flex flex-col justify-between transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`text-xs font-mono-tabular ${isSelected ? 'font-bold text-blue-700' : 'text-slate-700'}`}>
                        {cell.day}
                      </span>
                      {items.length > 0 && (
                        <div className="space-y-0.5 w-full">
                          {items.slice(0, 2).map((b) => (
                            <div
                              key={b.bookingId}
                              className={`text-[10px] truncate px-1 py-0.5 rounded ${
                                b.programmeType === 'APT_SATSANG' ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-800'
                              }`}
                            >
                              {b.startTime} {b.programmeType === 'APT_SATSANG' ? 'APT' : 'Proj'}
                            </div>
                          ))}
                          {items.length > 2 && (
                            <div className="text-[10px] text-slate-500 font-mono-tabular">+{items.length - 2} more</div>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'week' && (
            <div className="space-y-2">
              {weekDays.map((ymd) => {
                const items = bookings.filter((b) => b.date === ymd);
                const isSelected = ymd === selectedDate;
                return (
                  <div
                    key={ymd}
                    onClick={() => setSelectedDate(ymd)}
                    className={`p-3 rounded-lg border cursor-pointer ${
                      isSelected ? 'border-blue-600 bg-blue-50/30' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-900 mb-1">
                      <span>{formatLongDate(ymd)}</span>
                      <span className="font-mono-tabular text-slate-500">{items.length} booking(s)</span>
                    </div>
                    {items.length > 0 && (
                      <div className="space-y-1">
                        {items.map((b) => (
                          <div key={b.bookingId} className="text-xs text-slate-700 flex items-center justify-between">
                            <span>
                              {formatTime12h(b.startTime)} · {formatProgrammeType(b.programmeType)} · {b.venueName}
                            </span>
                            <BookingStatusLabel status={b.status} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'day' && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">{formatLongDate(selectedDate)}</h3>
              {dayBookings.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">No programmes scheduled on this date.</p>
              ) : (
                dayBookings.map((b) => (
                  <div key={b.bookingId} className="p-3.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
                    <div className="text-xs space-y-1">
                      <div className="font-semibold text-slate-900">
                        {formatProgrammeType(b.programmeType)} · {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)}
                      </div>
                      <div className="text-slate-600">
                        {b.venueName}, {b.area} · Host: {b.hostName}
                      </div>
                    </div>
                    <BookingStatusLabel status={b.status} />
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Daily Booking & Capacity Side Panel */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900">{formatLongDate(selectedDate)}</h2>
              <p className="text-xs text-slate-500 font-mono-tabular mt-0.5">
                Remaining: Proj {Math.max(0, limits.maxProjectorPerDay - projUsed)}/{limits.maxProjectorPerDay} · APT{' '}
                {Math.max(0, limits.maxAptPerDay - aptUsed)}/{limits.maxAptPerDay} · Total{' '}
                {Math.max(0, limits.maxTotalPerDay - totalUsed)}/{limits.maxTotalPerDay}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/bookings?new=1&date=${selectedDate}`)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Book
            </button>
          </div>

          {dayActive.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setWaState({
                  open: true,
                  title: `Daily Schedule WhatsApp Draft (${formatLongDate(selectedDate)})`,
                  message: buildBookingWhatsAppDraft('daily', dayActive),
                })
              }
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Combined Daily WhatsApp Draft
            </button>
          )}

          {loading ? (
            <p className="text-xs text-slate-500 py-6 text-center">Loading schedule...</p>
          ) : dayBookings.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-xs text-slate-500 mb-3">No bookings on {formatLongDate(selectedDate)}.</p>
              <button
                type="button"
                onClick={() => navigate(`/bookings?new=1&date=${selectedDate}`)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Create Booking on This Date
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {dayBookings.map((b) => (
                <div key={b.bookingId} className="p-3 rounded-lg border border-slate-200 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">{formatProgrammeType(b.programmeType)}</div>
                      <div className="font-mono-tabular text-slate-500">
                        {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}
                      </div>
                    </div>
                    <div className="text-right space-y-0.5">
                      <BookingStatusLabel status={b.status} />
                      <div>
                        <CompletionStatusLabel status={b.completionStatus} />
                      </div>
                    </div>
                  </div>
                  <div className="text-slate-600 space-y-0.5">
                    <div>Venue: {b.venueName} ({b.area})</div>
                    <div>Host: {b.hostName} ({b.hostMobile})</div>
                    <div>POC: {b.sevarthiPocName || 'Unassigned'} · AV: {b.avKitName || 'Unassigned'}</div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => navigate(`/bookings?edit=${b.bookingId}`)}
                      className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      View / Edit
                    </button>
                    {(b.status === 'Reserved' || b.status === 'Confirmed') && (
                      <button
                        type="button"
                        onClick={() => setAllocBooking(b)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                      >
                        <Users className="w-3 h-3" />
                        Allocate
                      </button>
                    )}
                    {b.status === 'Reserved' && (
                      <button
                        type="button"
                        onClick={() => handleConfirm(b)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Confirm
                      </button>
                    )}
                    {b.status === 'Confirmed' && b.completionStatus !== 'Completed' && (
                      <button
                        type="button"
                        onClick={() => setReportBooking(b)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-700 text-white hover:bg-blue-800"
                      >
                        <FileCheck2 className="w-3 h-3" />
                        Complete Report
                      </button>
                    )}
                    {(b.status === 'Reserved' || b.status === 'Confirmed') && b.completionStatus !== 'Completed' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(b)}
                        className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setWaState({
                          open: true,
                          title: `Host Confirmation Draft (${b.hostName})`,
                          message: buildBookingWhatsAppDraft('host', b),
                          phone: b.hostMobile,
                        })
                      }
                      className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      WhatsApp
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <AllocationModal
        open={Boolean(allocBooking)}
        booking={allocBooking}
        onClose={() => setAllocBooking(null)}
        onSaved={loadBookings}
      />
      <CompletionReportModal
        open={Boolean(reportBooking)}
        booking={reportBooking}
        onClose={() => setReportBooking(null)}
        onSubmitted={() => loadBookings()}
      />
      <WhatsAppModal
        open={waState.open}
        title={waState.title}
        initialMessage={waState.message}
        phoneNumber={waState.phone}
        onClose={() => setWaState((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}
