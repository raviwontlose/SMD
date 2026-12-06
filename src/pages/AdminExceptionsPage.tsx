import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Eye, X, XCircle } from 'lucide-react';
import { apiCall } from '../services/api';
import { AllocationOptionAvKit, AllocationOptionSevarthi, Booking, ExceptionApproval } from '../types/sevarthi';
import { useToast } from '../components/Toast';

export function AdminExceptionsPage() {
  const { showToast } = useToast();
  const [exceptions, setExceptions] = useState<ExceptionApproval[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [reviewData, setReviewData] = useState<{
    exception: ExceptionApproval;
    booking: Booking | null;
    feasibility: { sevarthis: AllocationOptionSevarthi[]; avKits: AllocationOptionAvKit[]; transferBufferMins: number } | null;
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');

  const loadExceptions = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{ exceptions: ExceptionApproval[] }>('exceptions.list', { status: statusFilter });
    setLoading(false);
    if (res.ok && res.data) setExceptions(res.data.exceptions);
  }, [statusFilter]);

  useEffect(() => {
    loadExceptions();
  }, [loadExceptions]);

  const openVerify = async (excId: string) => {
    setDecisionReason('');
    const res = await apiCall<{
      exception: ExceptionApproval;
      booking: Booking | null;
      feasibility: { sevarthis: AllocationOptionSevarthi[]; avKits: AllocationOptionAvKit[]; transferBufferMins: number } | null;
    }>('exceptions.verify', { exceptionId: excId });
    if (res.ok && res.data) {
      setReviewData(res.data);
    } else {
      showToast(res.error?.message || 'Unable to verify exception details.', 'error');
    }
  };

  const handleDecide = async (decision: 'Approved' | 'Rejected') => {
    if (!reviewData || !decisionReason.trim()) {
      showToast('Please enter a decision reason.', 'error');
      return;
    }
    const res = await apiCall('exceptions.decide', {
      exceptionId: reviewData.exception.exceptionId,
      decision,
      decisionReason: decisionReason.trim(),
    });
    if (res.ok) {
      showToast(`Exception ${decision.toLowerCase()}.`, 'success');
      setReviewData(null);
      loadExceptions();
    } else {
      showToast(res.error?.message || 'Failed to record decision.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-slate-900">Admin Exception Approvals</h2>
          <p className="text-xs text-slate-500">
            Verify live Sevarthi/AV Kit availability &amp; transfer feasibility before approving or rejecting.
          </p>
        </div>
        <select
          aria-label="Filter exceptions"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading exceptions...</div>
        ) : exceptions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No exception requests found.</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="text-left px-4 py-3 font-medium">Exception</th>
                <th className="text-left px-4 py-3 font-medium">Booking</th>
                <th className="text-left px-4 py-3 font-medium">Requested By</th>
                <th className="text-left px-4 py-3 font-medium">Reason</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {exceptions.map((ex) => (
                <tr key={ex.exceptionId}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{ex.requestType}</div>
                    <div className="font-mono-tabular text-slate-500">{ex.exceptionId}</div>
                  </td>
                  <td className="px-4 py-3 font-mono-tabular">{ex.bookingId || 'New / Capacity'}</td>
                  <td className="px-4 py-3">{ex.requestedBy}</td>
                  <td className="px-4 py-3 text-slate-700 max-w-xs">{ex.reason}</td>
                  <td className="px-4 py-3 font-medium">
                    <span
                      className={
                        ex.status === 'Approved'
                          ? 'text-emerald-700'
                          : ex.status === 'Rejected'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }
                    >
                      {ex.status}
                    </span>
                    {ex.decisionReason && <div className="text-[11px] text-slate-500">{ex.decisionReason}</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openVerify(ex.exceptionId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      <Eye className="w-3 h-3" />
                      Review &amp; Verify
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {reviewData && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col p-5 shadow-lg space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Verify Exception: {reviewData.exception.exceptionId}
              </h3>
              <button type="button" onClick={() => setReviewData(null)}><X className="w-4 h-4" /></button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                <div><strong>Type:</strong> {reviewData.exception.requestType}</div>
                <div><strong>Requested By:</strong> {reviewData.exception.requestedBy} at {reviewData.exception.requestedAt}</div>
                <div><strong>Operator Reason:</strong> {reviewData.exception.reason}</div>
              </div>

              {reviewData.booking && (
                <div className="p-3 rounded-lg border border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-900">Linked Booking: {reviewData.booking.bookingId}</div>
                  <div>{reviewData.booking.programmeType} · {reviewData.booking.date} · {reviewData.booking.startTime}–{reviewData.booking.endTime}</div>
                  <div>Venue: {reviewData.booking.venueName} ({reviewData.booking.area})</div>
                </div>
              )}

              {reviewData.feasibility && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-900 mb-1">AV Kit Feasibility</div>
                    {reviewData.feasibility.avKits.map((k) => (
                      <div key={k.avKitId} className="py-1 flex justify-between">
                        <span>{k.name}</span>
                        <span className={k.available ? 'text-emerald-700' : 'text-red-700'}>
                          {k.available ? 'Available' : 'Conflict'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200">
                    <div className="font-semibold text-slate-900 mb-1">Available Sevarthis</div>
                    {reviewData.feasibility.sevarthis.slice(0, 6).map((s) => (
                      <div key={s.sevarthiId} className="py-1 flex justify-between">
                        <span>{s.name}</span>
                        <span className={s.available ? 'text-emerald-700' : 'text-red-700'}>
                          {s.available ? 'Available' : 'Unavailable'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {reviewData.exception.status === 'Pending' ? (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Admin Decision Reason *</label>
                  <textarea
                    rows={2}
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="Enter reason for approval or rejection..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              ) : (
                <div className="p-3 rounded-lg border border-slate-200">
                  <strong>Decision ({reviewData.exception.status}):</strong> {reviewData.exception.decisionReason} — by{' '}
                  {reviewData.exception.reviewedBy}
                </div>
              )}
            </div>

            {reviewData.exception.status === 'Pending' && (
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => handleDecide('Rejected')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 text-red-700 text-xs font-medium hover:bg-red-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleDecide('Approved')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approve Exception
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
