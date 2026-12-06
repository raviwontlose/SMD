import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, History, AlertTriangle, X, CalendarPlus, Users, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { apiCall } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AllocationOptionSevarthi, Booking, MastersBundle, Sevarthi } from '../types/sevarthi';
import { useToast } from '../components/Toast';
import { AllocationModal } from '../components/AllocationModal';
import { formatLongDate, formatProgrammeType, formatTime12h } from '../utils/formatters';

interface SevarthiHistoryItem {
  allocationId: string;
  bookingId: string;
  roleLabel: string;
  date: string;
  startTime: string;
  endTime: string;
  programmeType: string;
  venueName: string;
  bookingStatus: string;
}

export function SevarthiManagementPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [sevarthis, setSevarthis] = useState<Sevarthi[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Add/Edit Sevarthi modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [notes, setNotes] = useState('');
  const [unavailableDatesText, setUnavailableDatesText] = useState('');
  const [active, setActive] = useState(true);

  // History modal
  const [historyTarget, setHistoryTarget] = useState<Sevarthi | null>(null);
  const [historyRows, setHistoryRows] = useState<SevarthiHistoryItem[]>([]);
  const [historyStats, setHistoryStats] = useState<{
    weeklyCount: number;
    monthlyCount: number;
    allTimeCount: number;
    consecutiveDays: number;
  } | null>(null);

  // Assign Sevarthi to Booking modal
  const [assignTarget, setAssignTarget] = useState<Sevarthi | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [assignRole, setAssignRole] = useState<'POC' | 'Support'>('Support');
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [targetAvailability, setTargetAvailability] = useState<AllocationOptionSevarthi | null>(null);
  const [assignError, setAssignError] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [exceptionReason, setExceptionReason] = useState('');
  const [requestingExc, setRequestingExc] = useState(false);

  // Full Team & AV Kit Allocator modal (for any booking)
  const [fullAllocBooking, setFullAllocBooking] = useState<Booking | null>(null);
  const [quickBookingSelectId, setQuickBookingSelectId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    const [mRes, bRes] = await Promise.all([
      apiCall<MastersBundle>('masters.getAll', {}),
      apiCall<{ bookings: Booking[] }>('bookings.list', {}),
    ]);
    setLoading(false);
    if (mRes.ok && mRes.data) {
      setSevarthis(mRes.data.sevarthis);
    }
    if (bRes.ok && bRes.data) {
      setBookings(bRes.data.bookings);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeBookings = useMemo(() => {
    return bookings
      .filter((b) => (b.status === 'Reserved' || b.status === 'Confirmed') && b.completionStatus !== 'Completed')
      .sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.startTime < b.startTime ? -1 : 1));
  }, [bookings]);

  const bookingsBySevarthi = useMemo(() => {
    const map: Record<string, Booking[]> = {};
    bookings
      .filter((b) => b.status === 'Reserved' || b.status === 'Confirmed')
      .forEach((b) => {
        const seen = new Set<string>();
        (b.allocatedSevarthis || []).forEach((a) => {
          if (!seen.has(a.sevarthiId)) {
            seen.add(a.sevarthiId);
            if (!map[a.sevarthiId]) map[a.sevarthiId] = [];
            map[a.sevarthiId].push(b);
          }
        });
        if (b.sevarthiPocId && !seen.has(b.sevarthiPocId)) {
          if (!map[b.sevarthiPocId]) map[b.sevarthiPocId] = [];
          map[b.sevarthiPocId].push(b);
        }
      });
    return map;
  }, [bookings]);

  const filteredSevarthis = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sevarthis;
    return sevarthis.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.mobile.toLowerCase().includes(q) ||
        (s.notes || '').toLowerCase().includes(q)
    );
  }, [sevarthis, searchQuery]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setMobile('');
    setNotes('');
    setUnavailableDatesText('');
    setActive(true);
    setFormOpen(true);
  };

  const openEdit = (s: Sevarthi) => {
    setEditingId(s.sevarthiId);
    setName(s.name);
    setMobile(s.mobile);
    setNotes(s.notes);
    setUnavailableDatesText((s.unavailableDates || []).join(', '));
    setActive(s.active);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const unavailableDates = unavailableDatesText
      .split(',')
      .map((d) => d.trim())
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const res = await apiCall('sevarthis.save', {
      sevarthiId: editingId || undefined,
      name,
      mobile,
      notes,
      unavailableDates,
      active,
    });
    if (res.ok) {
      showToast(editingId ? 'Sevarthi updated.' : 'Sevarthi added.', 'success');
      setFormOpen(false);
      loadData();
    } else {
      showToast(res.error?.message || 'Unable to save Sevarthi.', 'error');
    }
  };

  const openHistory = async (s: Sevarthi) => {
    setHistoryTarget(s);
    const res = await apiCall<{
      history: SevarthiHistoryItem[];
      stats: { weeklyCount: number; monthlyCount: number; allTimeCount: number; consecutiveDays: number };
    }>('sevarthis.history', { sevarthiId: s.sevarthiId });
    if (res.ok && res.data) {
      setHistoryRows(res.data.history);
      setHistoryStats(res.data.stats);
    }
  };

  const checkAvailabilityForBooking = useCallback(async (sevarthiId: string, bookingId: string) => {
    if (!bookingId) {
      setTargetAvailability(null);
      return;
    }
    setCheckingAvail(true);
    setAssignError('');
    const res = await apiCall<{ sevarthis: AllocationOptionSevarthi[] }>('allocations.options', { bookingId });
    setCheckingAvail(false);
    if (res.ok && res.data) {
      const opt = res.data.sevarthis.find((x) => x.sevarthiId === sevarthiId) || null;
      setTargetAvailability(opt);
    }
  }, []);

  const openAssignModal = (s: Sevarthi) => {
    setAssignTarget(s);
    setAssignError('');
    setExceptionReason('');
    setTargetAvailability(null);
    const firstBooking = activeBookings[0] || null;
    const initBid = firstBooking ? firstBooking.bookingId : '';
    setSelectedBookingId(initBid);
    if (firstBooking) {
      const already = (firstBooking.allocatedSevarthis || []).find((a) => a.sevarthiId === s.sevarthiId);
      const hasPoc =
        Boolean(firstBooking.sevarthiPocId) ||
        (firstBooking.allocatedSevarthis || []).some((a) => a.roleLabel === 'POC');
      setAssignRole(already ? already.roleLabel : hasPoc ? 'Support' : 'POC');
      checkAvailabilityForBooking(s.sevarthiId, initBid);
    }
  };

  const handleSelectBookingInAssign = (bookingId: string) => {
    setSelectedBookingId(bookingId);
    if (!assignTarget) return;
    const b = activeBookings.find((x) => x.bookingId === bookingId);
    if (b) {
      const already = (b.allocatedSevarthis || []).find((a) => a.sevarthiId === assignTarget.sevarthiId);
      const hasPoc = Boolean(b.sevarthiPocId) || (b.allocatedSevarthis || []).some((a) => a.roleLabel === 'POC');
      setAssignRole(already ? already.roleLabel : hasPoc ? 'Support' : 'POC');
    }
    checkAvailabilityForBooking(assignTarget.sevarthiId, bookingId);
  };

  const selectedBookingObj = useMemo(
    () => activeBookings.find((b) => b.bookingId === selectedBookingId) || null,
    [activeBookings, selectedBookingId]
  );

  const isAlreadyOnSelectedBooking = useMemo(() => {
    if (!assignTarget || !selectedBookingObj) return false;
    return (
      selectedBookingObj.sevarthiPocId === assignTarget.sevarthiId ||
      (selectedBookingObj.allocatedSevarthis || []).some((a) => a.sevarthiId === assignTarget.sevarthiId)
    );
  }, [assignTarget, selectedBookingObj]);

  const handleAssignToBooking = async () => {
    if (!assignTarget || !selectedBookingObj) return;
    setAssigning(true);
    setAssignError('');

    const currentTeam: Array<{ sevarthiId: string; roleLabel: 'POC' | 'Support' }> = [];
    (selectedBookingObj.allocatedSevarthis || []).forEach((a) => {
      if (a.sevarthiId !== assignTarget.sevarthiId) {
        currentTeam.push({
          sevarthiId: a.sevarthiId,
          roleLabel: assignRole === 'POC' && a.roleLabel === 'POC' ? 'Support' : a.roleLabel,
        });
      }
    });
    if (
      selectedBookingObj.sevarthiPocId &&
      selectedBookingObj.sevarthiPocId !== assignTarget.sevarthiId &&
      !currentTeam.some((c) => c.sevarthiId === selectedBookingObj.sevarthiPocId)
    ) {
      currentTeam.push({
        sevarthiId: selectedBookingObj.sevarthiPocId,
        roleLabel: assignRole === 'POC' ? 'Support' : 'POC',
      });
    }
    currentTeam.push({ sevarthiId: assignTarget.sevarthiId, roleLabel: assignRole });

    const res = await apiCall('allocations.save', {
      bookingId: selectedBookingObj.bookingId,
      avKitId: selectedBookingObj.avKitId,
      sevarthis: currentTeam,
    });
    setAssigning(false);

    if (res.ok) {
      showToast(`${assignTarget.name} assigned to ${selectedBookingObj.venueName} as ${assignRole}.`, 'success');
      setAssignTarget(null);
      loadData();
    } else {
      setAssignError(res.error?.message || 'Unable to assign Sevarthi to booking.');
    }
  };

  const handleUnassignFromBooking = async () => {
    if (!assignTarget || !selectedBookingObj) return;
    setAssigning(true);
    setAssignError('');

    const nextTeam = (selectedBookingObj.allocatedSevarthis || [])
      .filter((a) => a.sevarthiId !== assignTarget.sevarthiId)
      .map((a) => ({ sevarthiId: a.sevarthiId, roleLabel: a.roleLabel }));

    const res = await apiCall('allocations.save', {
      bookingId: selectedBookingObj.bookingId,
      avKitId: selectedBookingObj.avKitId,
      sevarthis: nextTeam,
    });
    setAssigning(false);

    if (res.ok) {
      showToast(`${assignTarget.name} removed from ${selectedBookingObj.venueName}.`, 'success');
      setAssignTarget(null);
      loadData();
    } else {
      setAssignError(res.error?.message || 'Unable to remove Sevarthi from booking.');
    }
  };

  const handleRequestConflictException = async () => {
    if (!selectedBookingObj || !assignTarget || !exceptionReason.trim()) {
      setAssignError('Enter a reason before requesting a Sevarthi conflict exception.');
      return;
    }
    setRequestingExc(true);
    const res = await apiCall('exceptions.request', {
      bookingId: selectedBookingObj.bookingId,
      requestType: 'SEVARTHI_CONFLICT',
      reason: exceptionReason.trim(),
      details: { sevarthiId: assignTarget.sevarthiId, sevarthiName: assignTarget.name },
    });
    setRequestingExc(false);
    if (res.ok) {
      showToast('Sevarthi conflict exception submitted for Admin approval.', 'success');
      setExceptionReason('');
    } else {
      setAssignError(res.error?.message || 'Unable to submit exception.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Quick Booking Team Allocator */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-semibold text-slate-900">Sevarthi Roster &amp; Booking Allocation</h2>
            <p className="text-xs text-slate-500">
              Assign Sevarthis against active bookings, check time conflicts &amp; workload, or manage availability.
            </p>
          </div>
          {user?.role === 'ADMIN' && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Add Sevarthi
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Sevarthi by name, group, or mobile..."
            aria-label="Search Sevarthis"
            className="flex-1 min-w-[220px] px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />

          {activeBookings.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Select booking to allocate team"
                value={quickBookingSelectId}
                onChange={(e) => setQuickBookingSelectId(e.target.value)}
                className="px-3 py-2 text-xs border border-slate-300 rounded-lg max-w-[300px]"
              >
                <option value="">Select active booking to allocate team...</option>
                {activeBookings.map((b) => (
                  <option key={b.bookingId} value={b.bookingId}>
                    {b.date} · {b.venueName} ({b.allocatedSevarthis.length} Sevarthis)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!quickBookingSelectId}
                onClick={() => {
                  const b = activeBookings.find((x) => x.bookingId === quickBookingSelectId);
                  if (b) setFullAllocBooking(b);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-medium hover:bg-blue-100 disabled:opacity-50"
              >
                <Users className="w-3.5 h-3.5" />
                Allocate Team &amp; AV Kit
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Sevarthi Roster Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading Sevarthis...</div>
        ) : filteredSevarthis.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No matching Sevarthis found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="text-left px-4 py-3 font-medium">Name</th>
                  <th className="text-left px-4 py-3 font-medium">Mobile</th>
                  <th className="text-left px-4 py-3 font-medium">Active Assignments</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-left px-4 py-3 font-medium">Unavailable Dates</th>
                  <th className="text-left px-4 py-3 font-medium">Notes</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSevarthis.map((s) => {
                  const assignedList = bookingsBySevarthi[s.sevarthiId] || [];
                  return (
                    <tr key={s.sevarthiId}>
                      <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-700">{s.mobile}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {assignedList.length === 0 ? (
                          <span className="text-slate-400">Unassigned</span>
                        ) : (
                          <div>
                            <span className="font-semibold text-blue-800">{assignedList.length} booking(s)</span>
                            <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                              {assignedList.map((b) => `${b.date.slice(5)} ${b.venueName}`).join(', ')}
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={s.active ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                          {s.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-slate-600">
                        {s.unavailableDates.length > 0 ? s.unavailableDates.join(', ') : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-[200px]">{s.notes || '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {s.active && activeBookings.length > 0 && (
                            <button
                              type="button"
                              onClick={() => openAssignModal(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 text-white hover:bg-blue-800 font-medium"
                            >
                              <CalendarPlus className="w-3 h-3" />
                              Assign to Booking
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openHistory(s)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                          >
                            <History className="w-3 h-3" />
                            Workload
                          </button>
                          {user?.role === 'ADMIN' && (
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assign Sevarthi to Booking Modal */}
      {assignTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Assign ${assignTarget.name} to Booking`}
        >
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-lg">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Assign {assignTarget.name} to Booking
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select an upcoming booking, verify availability, and assign as POC or Support.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTarget(null)}
                aria-label="Close assign modal"
                className="p-1 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {assignError && (
                <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-800 space-y-2">
                  <p className="font-medium">{assignError}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={exceptionReason}
                      onChange={(e) => setExceptionReason(e.target.value)}
                      placeholder="Reason to request conflict exception"
                      className="flex-1 min-w-[180px] px-2.5 py-1.5 text-xs border border-red-300 rounded bg-white text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={requestingExc}
                      onClick={handleRequestConflictException}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 text-white font-medium"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      Request Sevarthi Exception
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="assign-booking-select" className="block font-semibold text-slate-700 mb-1.5">
                  Select Booking *
                </label>
                <select
                  id="assign-booking-select"
                  value={selectedBookingId}
                  onChange={(e) => handleSelectBookingInAssign(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {activeBookings.map((b) => (
                    <option key={b.bookingId} value={b.bookingId}>
                      {formatLongDate(b.date)} · {formatTime12h(b.startTime)}–{formatTime12h(b.endTime)} · {b.venueName} ({formatProgrammeType(b.programmeType)})
                    </option>
                  ))}
                </select>
              </div>

              {selectedBookingObj && (
                <div className="border border-slate-200 rounded-lg p-3.5 bg-slate-50 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900">
                      {selectedBookingObj.venueName} · {selectedBookingObj.area}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const target = selectedBookingObj;
                        setAssignTarget(null);
                        setFullAllocBooking(target);
                      }}
                      className="text-blue-700 hover:underline font-medium"
                    >
                      Open Full Team &amp; AV Allocator →
                    </button>
                  </div>
                  <div className="text-slate-600">
                    Current Team:{' '}
                    {selectedBookingObj.allocatedSevarthis.length > 0
                      ? selectedBookingObj.allocatedSevarthis
                          .map((a) => `${a.sevarthiName} (${a.roleLabel})`)
                          .join(', ')
                      : selectedBookingObj.sevarthiPocName
                        ? `${selectedBookingObj.sevarthiPocName} (POC)`
                        : 'No Sevarthis assigned yet'}
                  </div>
                  <div className="text-slate-600">
                    AV Kit: {selectedBookingObj.avKitName || 'Unassigned'} · Status: {selectedBookingObj.status}
                  </div>
                </div>
              )}

              {checkingAvail ? (
                <div className="py-4 text-center text-slate-500">Checking live conflict &amp; workload status...</div>
              ) : targetAvailability ? (
                <div
                  className={`border rounded-lg p-3.5 space-y-1.5 ${
                    targetAvailability.available
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : 'border-red-200 bg-red-50/50'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold">
                    {targetAvailability.available ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                        <span className="text-emerald-800">Available for this booking slot</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-red-700" />
                        <span className="text-red-800">
                          Conflict / Unavailable: {targetAvailability.unavailableReason}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-slate-600 font-mono-tabular">
                    Workload: Week {targetAvailability.stats.weeklyCount} · Month {targetAvailability.stats.monthlyCount} · All-time {targetAvailability.stats.allTimeCount} · Streak {targetAvailability.stats.consecutiveDays}d
                  </div>
                  {targetAvailability.warnings.length > 0 && (
                    <div className="text-amber-800 flex items-center gap-1.5 font-medium">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{targetAvailability.warnings.join(' · ')}</span>
                    </div>
                  )}
                </div>
              ) : null}

              <div>
                <span className="block font-semibold text-slate-700 mb-1.5">Assignment Role</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setAssignRole('Support')}
                    className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium ${
                      assignRole === 'Support'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Support (On-site / Show Sevarthi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignRole('POC')}
                    className={`flex-1 py-2 px-3 rounded-lg border text-xs font-medium ${
                      assignRole === 'POC'
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    POC (Primary Point of Contact)
                  </button>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              {isAlreadyOnSelectedBooking ? (
                <button
                  type="button"
                  disabled={assigning}
                  onClick={handleUnassignFromBooking}
                  className="px-3.5 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                >
                  Remove from Booking
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAssignTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={assigning || !selectedBookingObj || checkingAvail}
                  onClick={handleAssignToBooking}
                  className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-60"
                >
                  {assigning ? 'Saving...' : isAlreadyOnSelectedBooking ? 'Update Role' : 'Confirm Assignment'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Full Booking Team & AV Kit Modal */}
      <AllocationModal
        open={Boolean(fullAllocBooking)}
        booking={fullAllocBooking}
        onClose={() => setFullAllocBooking(null)}
        onSaved={loadData}
      />

      {/* Add/Edit Sevarthi Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {editingId ? 'Edit Sevarthi' : 'Add Sevarthi'}
              </h3>
              <button type="button" onClick={() => setFormOpen(false)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Mobile *</label>
                <input
                  type="text"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Unavailable Dates (comma-separated YYYY-MM-DD)
                </label>
                <input
                  type="text"
                  value={unavailableDatesText}
                  onChange={(e) => setUnavailableDatesText(e.target.value)}
                  placeholder="2026-12-24, 2026-12-25"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="flex items-center gap-2 py-1">
                <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
                <span>Active</span>
              </label>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setFormOpen(false)} className="px-3.5 py-2 rounded-lg border border-slate-200">
                  Cancel
                </button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">
                  Save Sevarthi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Drawer */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col p-5 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Workload &amp; History: {historyTarget.name}
              </h3>
              <button type="button" onClick={() => setHistoryTarget(null)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            {historyStats && (
              <div className="grid grid-cols-4 gap-3 py-3 border-b border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">7-Day</div>
                  <div className="text-lg font-bold font-mono-tabular">{historyStats.weeklyCount}</div>
                </div>
                <div>
                  <div className="text-slate-500">Monthly</div>
                  <div className="text-lg font-bold font-mono-tabular">{historyStats.monthlyCount}</div>
                </div>
                <div>
                  <div className="text-slate-500">All-Time</div>
                  <div className="text-lg font-bold font-mono-tabular">{historyStats.allTimeCount}</div>
                </div>
                <div>
                  <div className="text-slate-500">Max Streak</div>
                  <div className="text-lg font-bold font-mono-tabular flex items-center gap-1">
                    {historyStats.consecutiveDays}d
                    {historyStats.consecutiveDays >= 3 && <AlertTriangle className="w-4 h-4 text-amber-600" />}
                  </div>
                </div>
              </div>
            )}
            <div className="flex-1 overflow-y-auto py-3 divide-y divide-slate-100 text-xs">
              {historyRows.length === 0 ? (
                <p className="text-slate-500 py-8 text-center">No active assignments recorded.</p>
              ) : (
                historyRows.map((h) => (
                  <div key={h.allocationId} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {formatLongDate(h.date)} · {h.startTime}–{h.endTime} · {h.roleLabel}
                      </div>
                      <div className="text-slate-600">
                        {h.programmeType} · {h.venueName} ({h.bookingId})
                      </div>
                    </div>
                    <span className="font-medium text-slate-700">{h.bookingStatus}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
