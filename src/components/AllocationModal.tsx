import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ShieldAlert, X } from 'lucide-react';
import { apiCall } from '../services/api';
import { AllocationOptionAvKit, AllocationOptionSevarthi, Booking } from '../types/sevarthi';
import { useToast } from './Toast';

export function AllocationModal({
  open,
  booking,
  onClose,
  onSaved,
}: {
  open: boolean;
  booking: Booking | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sevarthis, setSevarthis] = useState<AllocationOptionSevarthi[]>([]);
  const [avKits, setAvKits] = useState<AllocationOptionAvKit[]>([]);
  const [transferBufferMins, setTransferBufferMins] = useState(60);
  const [selectedAvKitId, setSelectedAvKitId] = useState('');
  const [selectedSevarthis, setSelectedSevarthis] = useState<Record<string, 'POC' | 'Support'>>({});
  const [error, setError] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [requestingExc, setRequestingExc] = useState(false);
  const [sevarthiQuery, setSevarthiQuery] = useState('');

  useEffect(() => {
    if (!open || !booking) return;
    setError('');
    setSevarthiQuery('');
    setSelectedAvKitId(booking.avKitId || '');
    const initMap: Record<string, 'POC' | 'Support'> = {};
    (booking.allocatedSevarthis || []).forEach((s) => {
      initMap[s.sevarthiId] = s.roleLabel;
    });
    if (booking.sevarthiPocId && !initMap[booking.sevarthiPocId]) {
      initMap[booking.sevarthiPocId] = 'POC';
    }
    setSelectedSevarthis(initMap);

    let active = true;
    setLoading(true);
    apiCall<{
      sevarthis: AllocationOptionSevarthi[];
      avKits: AllocationOptionAvKit[];
      transferBufferMins: number;
    }>('allocations.options', { bookingId: booking.bookingId }).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok && res.data) {
        setSevarthis(res.data.sevarthis);
        setAvKits(res.data.avKits);
        setTransferBufferMins(res.data.transferBufferMins);
      } else {
        setError(res.error?.message || 'Failed to load allocation options.');
      }
    });
    return () => {
      active = false;
    };
  }, [open, booking]);

  if (!open || !booking) return null;

  const toggleSevarthi = (sid: string) => {
    setSelectedSevarthis((prev) => {
      const next = { ...prev };
      if (next[sid]) {
        delete next[sid];
      } else {
        const hasPoc = Object.values(next).includes('POC');
        next[sid] = hasPoc ? 'Support' : 'POC';
      }
      return next;
    });
  };

  const setRole = (sid: string, roleLabel: 'POC' | 'Support') => {
    setSelectedSevarthis((prev) => {
      const next = { ...prev };
      if (roleLabel === 'POC') {
        Object.keys(next).forEach((k) => {
          if (next[k] === 'POC') next[k] = 'Support';
        });
      }
      next[sid] = roleLabel;
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    const list = Object.entries(selectedSevarthis).map(([sevarthiId, roleLabel]) => ({
      sevarthiId,
      roleLabel,
    }));
    const res = await apiCall('allocations.save', {
      bookingId: booking.bookingId,
      avKitId: selectedAvKitId,
      sevarthis: list,
    });
    setSaving(false);
    if (res.ok) {
      showToast('Sevarthi and AV Kit allocations saved.', 'success');
      onSaved();
      onClose();
    } else {
      setError(res.error?.message || 'Failed to save allocations.');
    }
  };

  const handleRequestException = async (requestType: 'AV_TRANSFER_BUFFER' | 'SEVARTHI_CONFLICT') => {
    if (!exceptionReason.trim()) {
      setError('Enter a reason before requesting an exception.');
      return;
    }
    setRequestingExc(true);
    const res = await apiCall('exceptions.request', {
      bookingId: booking.bookingId,
      requestType,
      reason: exceptionReason.trim(),
      details: { avKitId: selectedAvKitId, sevarthis: Object.keys(selectedSevarthis) },
    });
    setRequestingExc(false);
    if (res.ok) {
      showToast('Exception request submitted for Admin approval.', 'success');
      setExceptionReason('');
    } else {
      setError(res.error?.message || 'Failed to submit exception.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Allocate Sevarthis and AV Kit">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Allocate Sevarthis &amp; AV Kit
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {booking.bookingId} · {booking.date} · {booking.startTime}–{booking.endTime} · {booking.venueName}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close allocation modal" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div role="alert" className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800 space-y-2">
              <p className="font-medium">{error}</p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={exceptionReason}
                  onChange={(e) => setExceptionReason(e.target.value)}
                  placeholder="Exception reason (e.g. nearby venue / emergency)"
                  className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs border border-red-300 rounded bg-white text-slate-900"
                />
                <button
                  type="button"
                  disabled={requestingExc}
                  onClick={() => handleRequestException('AV_TRANSFER_BUFFER')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-700 text-white text-xs font-medium hover:bg-amber-800"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Request AV Exception
                </button>
                <button
                  type="button"
                  disabled={requestingExc}
                  onClick={() => handleRequestException('SEVARTHI_CONFLICT')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-slate-800 text-white text-xs font-medium hover:bg-slate-900"
                >
                  Request Sevarthi Exception
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Checking live availability and transfer buffers...</div>
          ) : (
            <>
              {/* AV Kit Selection */}
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">AV Kit Selection</h3>
                  <span className="text-xs text-slate-500">Transfer buffer: {transferBufferMins} mins</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSelectedAvKitId('')}
                    className={`p-3 rounded-lg border text-left text-xs transition-colors ${
                      selectedAvKitId === '' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-medium text-slate-900">No AV Kit Assigned</div>
                    <div className="text-slate-500 mt-0.5">Leave unassigned for now</div>
                  </button>
                  {avKits.map((kit) => {
                    const isSelected = selectedAvKitId === kit.avKitId;
                    return (
                      <button
                        key={kit.avKitId}
                        type="button"
                        onClick={() => setSelectedAvKitId(kit.avKitId)}
                        className={`p-3 rounded-lg border text-left text-xs transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50'
                            : kit.available
                              ? 'border-slate-200 hover:bg-slate-50'
                              : 'border-amber-200 bg-amber-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{kit.name}</span>
                          {kit.sameVenuePreferred && (
                            <span className="text-emerald-700 font-medium">Same-venue preferred</span>
                          )}
                          {!kit.sameVenuePreferred && kit.available && (
                            <span className="text-emerald-700 font-medium">Available</span>
                          )}
                          {!kit.available && (
                            <span className="text-red-700 font-medium">Conflict</span>
                          )}
                        </div>
                        <p className="text-slate-500 mt-1">
                          {kit.conflictReason || kit.notes || 'Ready for allocation'}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Sevarthi Selection */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">Sevarthi Team Allocation</h3>
                  <div className="flex items-center gap-2">
                    <input
                      type="search"
                      value={sevarthiQuery}
                      onChange={(e) => setSevarthiQuery(e.target.value)}
                      placeholder="Search Sevarthi name or mobile..."
                      aria-label="Filter Sevarthis"
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded-lg w-48 sm:w-56"
                    />
                    <span className="text-xs text-slate-500">
                      Selected: {Object.keys(selectedSevarthis).length}
                    </span>
                  </div>
                </div>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                  {sevarthis
                    .filter((s) => {
                      const q = sevarthiQuery.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        s.name.toLowerCase().includes(q) ||
                        s.mobile.toLowerCase().includes(q)
                      );
                    })
                    .map((s) => {
                    const chosenRole = selectedSevarthis[s.sevarthiId];
                    const checked = Boolean(chosenRole);
                    return (
                      <div key={s.sevarthiId} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => toggleSevarthi(s.sevarthiId)}
                            aria-label={`Select ${s.name}`}
                            className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-blue-700 border-blue-700 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-slate-900">{s.name}</span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono-tabular text-slate-500">{s.mobile}</span>
                              {!s.available && (
                                <>
                                  <span className="text-slate-400">·</span>
                                  <span className="text-red-700 font-medium">{s.unavailableReason}</span>
                                </>
                              )}
                            </div>
                            <div className="text-slate-500 mt-0.5 font-mono-tabular">
                              Week: {s.stats.weeklyCount} · Month: {s.stats.monthlyCount} · All-time: {s.stats.allTimeCount} · Streak: {s.stats.consecutiveDays}d
                            </div>
                            {s.warnings.length > 0 && (
                              <div className="mt-1 inline-flex items-center gap-1 text-amber-700 font-medium">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                <span>{s.warnings.join(' · ')}</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {checked && (
                          <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                            <button
                              type="button"
                              onClick={() => setRole(s.sevarthiId, 'POC')}
                              className={`px-2.5 py-1 rounded border text-xs font-medium ${
                                chosenRole === 'POC'
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              POC
                            </button>
                            <button
                              type="button"
                              onClick={() => setRole(s.sevarthiId, 'Support')}
                              className={`px-2.5 py-1 rounded border text-xs font-medium ${
                                chosenRole === 'Support'
                                  ? 'bg-slate-800 text-white border-slate-800'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              Support
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Allocation'}
          </button>
        </div>
      </div>
    </div>
  );
}
