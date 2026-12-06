import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, CheckCircle2, Users, FileCheck2, MessageSquare, ShieldAlert, X, RotateCcw } from 'lucide-react';
import { apiCall } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Booking, MastersBundle, ProgrammeTypeCode } from '../types/sevarthi';
import { BookingStatusLabel, CompletionStatusLabel } from '../components/StatusText';
import { AllocationModal } from '../components/AllocationModal';
import { CompletionReportModal } from '../components/CompletionReportModal';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { buildBookingWhatsAppDraft, formatLongDate, formatProgrammeType, formatTime12h, todayIstYmd } from '../utils/formatters';
import { useToast } from '../components/Toast';

export function BookingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [masters, setMasters] = useState<MastersBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [typeFilter, setTypeFilter] = useState(searchParams.get('type') || '');
  const [search, setSearch] = useState('');

  // Form Modal State
  const [formOpen, setFormOpen] = useState(false);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [programmeType, setProgrammeType] = useState<ProgrammeTypeCode>('PROJECTOR_SHOW');
  const [date, setDate] = useState(todayIstYmd());
  const [startTime, setStartTime] = useState('19:30');
  const [endTime, setEndTime] = useState('21:00');
  const [venueId, setVenueId] = useState('');
  const [hostId, setHostId] = useState('');
  const [sevarthiPocId, setSevarthiPocId] = useState('');
  const [avKitId, setAvKitId] = useState('');
  const [mahatmaCoordinator, setMahatmaCoordinator] = useState('');
  const [dinnerRequired, setDinnerRequired] = useState(false);
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [formWarnings, setFormWarnings] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');

  // Quick-add host state (ADMIN only)
  const [quickHostOpen, setQuickHostOpen] = useState(false);
  const [qhName, setQhName] = useState('');
  const [qhMobile, setQhMobile] = useState('');

  // Action Modals
  const [allocBooking, setAllocBooking] = useState<Booking | null>(null);
  const [reportBooking, setReportBooking] = useState<Booking | null>(null);
  const [waState, setWaState] = useState<{ open: boolean; title: string; message: string; phone?: string }>({
    open: false,
    title: '',
    message: '',
  });
  const [exceptionBooking, setExceptionBooking] = useState<Booking | null>(null);
  const [exceptionReason, setExceptionReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    const [bRes, mRes] = await Promise.all([
      apiCall<{ bookings: Booking[] }>('bookings.list', {}),
      apiCall<MastersBundle>('masters.getAll', {}),
    ]);
    setLoading(false);
    if (bRes.ok && bRes.data) setBookings(bRes.data.bookings);
    if (mRes.ok && mRes.data) setMasters(mRes.data);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreateForm = useCallback((prefillDate?: string) => {
    setEditingBookingId(null);
    setProgrammeType('PROJECTOR_SHOW');
    setDate(prefillDate || todayIstYmd());
    setStartTime('19:30');
    setEndTime('21:00');
    setVenueId('');
    setHostId('');
    setSevarthiPocId('');
    setAvKitId('');
    setMahatmaCoordinator('');
    setDinnerRequired(false);
    setNotes('');
    setFormError('');
    setFormWarnings([]);
    setIdempotencyKey(`BKG_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
    setFormOpen(true);
  }, []);

  const openEditForm = useCallback((b: Booking) => {
    setEditingBookingId(b.bookingId);
    setProgrammeType(b.programmeType);
    setDate(b.date);
    setStartTime(b.startTime);
    setEndTime(b.endTime);
    setVenueId(b.venueId);
    setHostId(b.hostId);
    setSevarthiPocId(b.sevarthiPocId);
    setAvKitId(b.avKitId);
    setMahatmaCoordinator(b.mahatmaCoordinator);
    setDinnerRequired(b.dinnerRequired);
    setNotes(b.notes);
    setFormError('');
    setFormWarnings([]);
    setFormOpen(true);
  }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openCreateForm(searchParams.get('date') || undefined);
      setSearchParams({});
    } else if (searchParams.get('edit') && bookings.length > 0) {
      const target = bookings.find((b) => b.bookingId === searchParams.get('edit'));
      if (target) {
        openEditForm(target);
        setSearchParams({});
      }
    }
  }, [searchParams, bookings, openCreateForm, openEditForm, setSearchParams]);

  const selectedVenue = masters?.venues.find((v) => v.venueId === venueId);
  const selectedHost = masters?.hosts.find((h) => h.hostId === hostId);

  const handleValidate = async () => {
    setFormError('');
    setFormWarnings([]);
    const res = await apiCall<{ valid: boolean; errors: string[]; warnings: string[] }>('bookings.validate', {
      bookingId: editingBookingId || '',
      programmeType,
      date,
      startTime,
      endTime,
      venueId,
      hostId,
      sevarthiPocId,
      avKitId,
    });
    if (res.ok && res.data) {
      if (!res.data.valid) setFormError(res.data.errors.join(' '));
      else showToast('Validation passed. Slot is available.', 'success');
      setFormWarnings(res.data.warnings || []);
    } else {
      setFormError(res.error?.message || 'Validation check failed.');
    }
  };

  const handleSaveBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError('');
    const payload = {
      bookingId: editingBookingId || undefined,
      programmeType,
      date,
      startTime,
      endTime,
      venueId,
      hostId,
      sevarthiPocId,
      avKitId,
      mahatmaCoordinator,
      dinnerRequired: programmeType === 'APT_SATSANG' ? dinnerRequired : false,
      notes,
      idempotencyKey: editingBookingId ? undefined : idempotencyKey,
    };

    const res = await apiCall(editingBookingId ? 'bookings.update' : 'bookings.create', payload);
    setSaving(false);
    if (res.ok) {
      showToast(editingBookingId ? 'Booking updated.' : 'Booking created.', 'success');
      setFormOpen(false);
      loadData();
    } else {
      setFormError(res.error?.message || 'Unable to save booking.');
    }
  };

  const handleQuickAddHost = async () => {
    if (!qhName.trim() || !qhMobile.trim()) return;
    const res = await apiCall<{ hostId: string }>('hosts.save', { name: qhName.trim(), mobile: qhMobile.trim() });
    if (res.ok && res.data) {
      showToast('Host added to masters.', 'success');
      setQhName('');
      setQhMobile('');
      setQuickHostOpen(false);
      await loadData();
      setHostId(res.data.hostId);
    } else {
      showToast(res.error?.message || 'Failed to add host.', 'error');
    }
  };

  const handleConfirm = async (b: Booking) => {
    const res = await apiCall('bookings.confirm', { bookingId: b.bookingId });
    if (res.ok) {
      showToast('Booking confirmed.', 'success');
      loadData();
    } else {
      showToast(res.error?.message || 'Failed to confirm booking.', 'error');
    }
  };

  const handleCancel = async (b: Booking) => {
    const res = await apiCall('bookings.cancel', { bookingId: b.bookingId, reason: 'Cancelled by user' });
    if (res.ok) {
      showToast('Booking cancelled.', 'success');
      loadData();
    } else {
      showToast(res.error?.message || 'Cannot cancel booking.', 'error');
    }
  };

  const handleReject = async (b: Booking) => {
    const res = await apiCall('bookings.reject', { bookingId: b.bookingId, reason: 'Rejected by Admin' });
    if (res.ok) {
      showToast('Booking rejected.', 'success');
      loadData();
    } else {
      showToast(res.error?.message || 'Failed to reject booking.', 'error');
    }
  };

  const handleReopen = async (b: Booking) => {
    const res = await apiCall('reports.reopen', { bookingId: b.bookingId, reason: 'Reopened by Admin for correction' });
    if (res.ok) {
      showToast('Programme reopened for correction.', 'success');
      loadData();
    } else {
      showToast(res.error?.message || 'Failed to reopen.', 'error');
    }
  };

  const handleRequestCapacityException = async () => {
    if (!exceptionReason.trim()) return;
    const res = await apiCall('exceptions.request', {
      bookingId: exceptionBooking?.bookingId || '',
      requestType: 'CAPACITY_OVERRIDE',
      reason: exceptionReason.trim(),
      details: { date, programmeType, venueId },
    });
    if (res.ok) {
      showToast('Capacity exception submitted to Admin.', 'success');
      setExceptionBooking(null);
      setExceptionReason('');
    } else {
      showToast(res.error?.message || 'Failed to submit exception.', 'error');
    }
  };

  const filtered = bookings.filter((b) => {
    if (statusFilter && b.status !== statusFilter) return false;
    if (typeFilter && b.programmeType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        b.bookingId.toLowerCase().includes(q) ||
        b.venueName.toLowerCase().includes(q) ||
        b.hostName.toLowerCase().includes(q) ||
        b.mahatmaCoordinator.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, venue, host, Mahatma..."
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg min-w-[210px] flex-1 sm:flex-none"
          />
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Statuses</option>
            <option value="Reserved">Reserved</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Cancelled">Cancelled</option>
            <option value="Rejected">Rejected</option>
            <option value="Expired">Expired</option>
          </select>
          <select
            aria-label="Filter by programme type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Types</option>
            <option value="PROJECTOR_SHOW">Projector Show</option>
            <option value="APT_SATSANG">APT Satsang</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => openCreateForm()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          New Booking
        </button>
      </div>

      {/* Bookings Table / Cards */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading bookings...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm text-slate-600 mb-3">No programme bookings match the current filters.</p>
            <button
              type="button"
              onClick={() => openCreateForm()}
              className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800"
            >
              Create First Booking
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <th className="text-left px-4 py-3 font-medium">Programme</th>
                  <th className="text-left px-4 py-3 font-medium">Date &amp; Time</th>
                  <th className="text-left px-4 py-3 font-medium">Venue &amp; Host</th>
                  <th className="text-left px-4 py-3 font-medium">Resources</th>
                  <th className="text-left px-4 py-3 font-medium">Status</th>
                  <th className="text-right px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.map((b) => (
                  <tr key={b.bookingId} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{formatProgrammeType(b.programmeType)}</div>
                      <div className="font-mono-tabular text-slate-500">{b.bookingId}</div>
                      {b.mahatmaCoordinator && <div className="text-slate-600">{b.mahatmaCoordinator}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular whitespace-nowrap">
                      <div className="text-slate-900 font-medium">{formatLongDate(b.date)}</div>
                      <div className="text-slate-500">
                        {formatTime12h(b.startTime)} – {formatTime12h(b.endTime)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{b.venueName} · {b.area}</div>
                      <div className="text-slate-500">{b.hostName} ({b.hostMobile})</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">POC: {b.sevarthiPocName || 'Unassigned'}</div>
                      <div className="text-slate-500">AV: {b.avKitName || 'Unassigned'}</div>
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <div><BookingStatusLabel status={b.status} /></div>
                      <div><CompletionStatusLabel status={b.completionStatus} /></div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        {b.completionStatus !== 'Completed' && b.status !== 'Cancelled' && b.status !== 'Rejected' && b.status !== 'Expired' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditForm(b)}
                              className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setAllocBooking(b)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100"
                            >
                              <Users className="w-3 h-3" />
                              Allocate
                            </button>
                          </>
                        )}
                        {b.status === 'Reserved' && (
                          <button
                            type="button"
                            onClick={() => handleConfirm(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            Confirm
                          </button>
                        )}
                        {b.status === 'Confirmed' && b.completionStatus !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => setReportBooking(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-700 text-white hover:bg-blue-800"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            Submit Report
                          </button>
                        )}
                        {b.completionStatus === 'Completed' && user?.role === 'ADMIN' && (
                          <button
                            type="button"
                            onClick={() => handleReopen(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 text-blue-700 hover:bg-blue-50"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Reopen
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setWaState({
                              open: true,
                              title: `WhatsApp Draft (${b.bookingId})`,
                              message: buildBookingWhatsAppDraft('sevarthi', b),
                              phone: b.hostMobile,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <MessageSquare className="w-3 h-3" />
                          WhatsApp
                        </button>
                        {(b.status === 'Reserved' || b.status === 'Confirmed') && b.completionStatus !== 'Completed' && (
                          <button
                            type="button"
                            onClick={() => handleCancel(b)}
                            className="px-2.5 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        )}
                        {b.status === 'Reserved' && user?.role === 'ADMIN' && (
                          <button
                            type="button"
                            onClick={() => handleReject(b)}
                            className="px-2.5 py-1 rounded border border-red-300 text-red-800 hover:bg-red-50"
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Booking Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Booking Form">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-lg">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h2 className="font-display text-base font-semibold text-slate-900">
                {editingBookingId ? `Edit Booking (${editingBookingId})` : 'Create Programme Booking'}
              </h2>
              <button type="button" onClick={() => setFormOpen(false)} aria-label="Close booking form" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form id="booking-form" onSubmit={handleSaveBooking} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 flex items-start justify-between gap-2">
                  <span>{formError}</span>
                  <button
                    type="button"
                    onClick={() => setExceptionBooking({ bookingId: editingBookingId || '' } as Booking)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-700 text-white shrink-0 hover:bg-amber-800"
                  >
                    <ShieldAlert className="w-3 h-3" />
                    Request Exception
                  </button>
                </div>
              )}

              {formWarnings.length > 0 && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-800">
                  {formWarnings.join(' · ')}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-type" className="block text-xs font-medium text-slate-700 mb-1">
                    Programme Type *
                  </label>
                  <select
                    id="bk-type"
                    value={programmeType}
                    onChange={(e) => setProgrammeType(e.target.value as ProgrammeTypeCode)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="PROJECTOR_SHOW">Projector Show</option>
                    <option value="APT_SATSANG">APT Satsang</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="bk-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Date *
                  </label>
                  <input
                    id="bk-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-start" className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time *
                  </label>
                  <input
                    id="bk-start"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="bk-end" className="block text-xs font-medium text-slate-700 mb-1">
                    End Time *
                  </label>
                  <input
                    id="bk-end"
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-venue" className="block text-xs font-medium text-slate-700 mb-1">
                    Venue *
                  </label>
                  <select
                    id="bk-venue"
                    required
                    value={venueId}
                    onChange={(e) => setVenueId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select active venue...</option>
                    {(masters?.venues || []).filter((v) => v.active).map((v) => (
                      <option key={v.venueId} value={v.venueId}>
                        {v.name} ({v.area})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Area (auto-filled)</label>
                  <input
                    type="text"
                    readOnly
                    value={selectedVenue?.area || ''}
                    placeholder="Select venue first"
                    className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 rounded-lg text-slate-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="bk-host" className="block text-xs font-medium text-slate-700">
                      Host *
                    </label>
                    {user?.role === 'ADMIN' && (
                      <button
                        type="button"
                        onClick={() => setQuickHostOpen((p) => !p)}
                        className="text-[11px] font-medium text-blue-700 hover:underline"
                      >
                        {quickHostOpen ? 'Close Quick-Add' : '+ Quick-add Host'}
                      </button>
                    )}
                  </div>
                  <select
                    id="bk-host"
                    required
                    value={hostId}
                    onChange={(e) => setHostId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Select active host...</option>
                    {(masters?.hosts || []).filter((h) => h.active).map((h) => (
                      <option key={h.hostId} value={h.hostId}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Host Mobile (auto-filled)</label>
                  <input
                    type="text"
                    readOnly
                    value={selectedHost?.mobile || ''}
                    placeholder="Select host first"
                    className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 rounded-lg font-mono-tabular text-slate-600"
                  />
                </div>
              </div>

              {quickHostOpen && user?.role === 'ADMIN' && (
                <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/40 flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[140px]">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">New Host Name</label>
                    <input
                      type="text"
                      value={qhName}
                      onChange={(e) => setQhName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div className="flex-1 min-w-[120px]">
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">Mobile</label>
                    <input
                      type="text"
                      value={qhMobile}
                      onChange={(e) => setQhMobile(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-mono-tabular"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleQuickAddHost}
                    className="px-3 py-1.5 rounded bg-blue-700 text-white text-xs font-medium hover:bg-blue-800"
                  >
                    Save Host
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bk-poc" className="block text-xs font-medium text-slate-700 mb-1">
                    Sevarthi POC (optional)
                  </label>
                  <select
                    id="bk-poc"
                    value={sevarthiPocId}
                    onChange={(e) => setSevarthiPocId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Assign later</option>
                    {(masters?.sevarthis || []).filter((s) => s.active).map((s) => (
                      <option key={s.sevarthiId} value={s.sevarthiId}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="bk-av" className="block text-xs font-medium text-slate-700 mb-1">
                    AV Kit (optional)
                  </label>
                  <select
                    id="bk-av"
                    value={avKitId}
                    onChange={(e) => setAvKitId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Assign later</option>
                    {(masters?.avKits || []).filter((k) => k.active).map((k) => (
                      <option key={k.avKitId} value={k.avKitId}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="bk-mahatma" className="block text-xs font-medium text-slate-700 mb-1">
                    Mahatma / Coordinator
                  </label>
                  <input
                    id="bk-mahatma"
                    type="text"
                    value={mahatmaCoordinator}
                    onChange={(e) => setMahatmaCoordinator(e.target.value)}
                    placeholder="e.g. Bhargav Shah"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                {programmeType === 'APT_SATSANG' && (
                  <label className="flex items-center gap-2 py-2 text-sm text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dinnerRequired}
                      onChange={(e) => setDinnerRequired(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-blue-700"
                    />
                    <span>Dinner Required (APT only)</span>
                  </label>
                )}
              </div>

              <div>
                <label htmlFor="bk-notes" className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <textarea
                  id="bk-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </form>

            <div className="px-5 py-3.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleValidate}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Check Capacity &amp; Conflicts
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="booking-form"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingBookingId ? 'Save Changes' : 'Create Booking'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Capacity Exception Request Modal */}
      {exceptionBooking && (
        <div className="fixed inset-0 z-[60] bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 space-y-4 shadow-lg">
            <h3 className="font-display text-base font-semibold text-slate-900">Request Capacity Override Exception</h3>
            <p className="text-xs text-slate-600">
              Operators cannot bypass daily booking limits. Submit a justification for Admin review.
            </p>
            <textarea
              rows={3}
              value={exceptionReason}
              onChange={(e) => setExceptionReason(e.target.value)}
              placeholder="Explain why an exception is required..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExceptionBooking(null)} className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium">
                Close
              </button>
              <button type="button" onClick={handleRequestCapacityException} className="px-3.5 py-2 rounded-lg bg-amber-700 text-white text-xs font-medium">
                Submit Exception Request
              </button>
            </div>
          </div>
        </div>
      )}

      <AllocationModal open={Boolean(allocBooking)} booking={allocBooking} onClose={() => setAllocBooking(null)} onSaved={loadData} />
      <CompletionReportModal open={Boolean(reportBooking)} booking={reportBooking} onClose={() => setReportBooking(null)} onSubmitted={() => loadData()} />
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
