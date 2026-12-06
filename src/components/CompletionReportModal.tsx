import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Eye, X } from 'lucide-react';
import { apiCall } from '../services/api';
import { Booking, ProgrammeReport, ProgrammeReportField } from '../types/sevarthi';
import { formatLongDate, formatProgrammeType, formatTime12h } from '../utils/formatters';
import { useToast } from './Toast';

export function CompletionReportModal({
  open,
  booking,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  booking: Booking | null;
  onClose: () => void;
  onSubmitted: (report: ProgrammeReport) => void;
}) {
  const { showToast } = useToast();
  const [step, setStep] = useState<'form' | 'preview'>('form');
  const [fields, setFields] = useState<ProgrammeReportField[]>([]);
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [mahatma, setMahatma] = useState('');
  const [maleAttendance, setMaleAttendance] = useState('');
  const [maleMumukshus, setMaleMumukshus] = useState('');
  const [femaleAttendance, setFemaleAttendance] = useState('');
  const [femaleMumukshus, setFemaleMumukshus] = useState('');
  const [childrenAttendance, setChildrenAttendance] = useState('0');
  const [remarks, setRemarks] = useState('');
  const [customFields, setCustomFields] = useState<Record<string, string | number | boolean>>({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !booking) return;
    setStep('form');
    setError('');
    setDate(booking.date);
    setStartTime(booking.startTime);
    setEndTime(booking.endTime);
    setMahatma(booking.mahatmaCoordinator || '');
    setMaleAttendance('');
    setMaleMumukshus('');
    setFemaleAttendance('');
    setFemaleMumukshus('');
    setChildrenAttendance('0');
    setRemarks('');
    setCustomFields({});

    if (booking.programmeType === 'PROJECTOR_SHOW') {
      apiCall<{ fields: ProgrammeReportField[] }>('reports.templates.list', {
        programmeType: 'PROJECTOR_SHOW',
        activeOnly: true,
      }).then((res) => {
        if (res.ok && res.data) {
          setFields(res.data.fields);
        }
      });
    } else {
      setFields([]);
    }
  }, [open, booking]);

  if (!open || !booking) return null;

  const mAtt = Number(maleAttendance || 0);
  const fAtt = Number(femaleAttendance || 0);
  const cAtt = Number(childrenAttendance || 0);
  const mMum = Number(maleMumukshus || 0);
  const fMum = Number(femaleMumukshus || 0);

  const previewTotalAttendance =
    !isNaN(mAtt) && !isNaN(fAtt) && !isNaN(cAtt) ? mAtt + fAtt + cAtt : 0;
  const previewTotalMumukshus = !isNaN(mMum) && !isNaN(fMum) ? mMum + fMum : 0;

  const validateBeforePreview = (): boolean => {
    setError('');
    if (!date || !startTime || !endTime || !mahatma.trim()) {
      setError('Date, Start/End Time, and Mahatma / Coordinator are mandatory.');
      return false;
    }
    const checkInt = (val: string, label: string, required = true) => {
      if (val === '' && !required) return 0;
      if (val === '') return `${label} is required.`;
      const n = Number(val);
      if (!Number.isInteger(n) || n < 0) return `${label} must be a non-negative integer.`;
      return n;
    };
    const rMale = checkInt(maleAttendance, 'Male Attendance', true);
    const rFemale = checkInt(femaleAttendance, 'Female Attendance', true);
    const rChild = checkInt(childrenAttendance, 'Children Attendance', true);
    const rMMum = checkInt(maleMumukshus, 'Male Mumukshus', booking.programmeType === 'APT_SATSANG');
    const rFMum = checkInt(femaleMumukshus, 'Female Mumukshus', booking.programmeType === 'APT_SATSANG');

    const msgs = [rMale, rFemale, rChild, rMMum, rFMum].filter((v) => typeof v === 'string') as string[];
    if (msgs.length > 0) {
      setError(msgs.join(' '));
      return false;
    }
    if ((rMMum as number) > (rMale as number)) {
      setError('Male Mumukshus cannot exceed Male Attendance.');
      return false;
    }
    if ((rFMum as number) > (rFemale as number)) {
      setError('Female Mumukshus cannot exceed Female Attendance.');
      return false;
    }

    for (const f of fields) {
      if (f.required) {
        const val = customFields[f.fieldId];
        if (val === undefined || val === null || String(val).trim() === '') {
          setError(`Mandatory field "${f.label}" is required.`);
          return false;
        }
      }
    }
    return true;
  };

  const handleGoPreview = (e: React.FormEvent) => {
    e.preventDefault();
    if (validateBeforePreview()) {
      setStep('preview');
    }
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    setError('');
    const res = await apiCall<{ report: ProgrammeReport }>('reports.submit', {
      bookingId: booking.bookingId,
      date,
      startTime,
      endTime,
      mahatmaCoordinator: mahatma.trim(),
      venueId: booking.venueId,
      maleAttendance: Number(maleAttendance),
      maleMumukshus: maleMumukshus === '' ? 0 : Number(maleMumukshus),
      femaleAttendance: Number(femaleAttendance),
      femaleMumukshus: femaleMumukshus === '' ? 0 : Number(femaleMumukshus),
      childrenAttendance: childrenAttendance === '' ? 0 : Number(childrenAttendance),
      customFields,
      remarks,
    });
    setSubmitting(false);
    if (res.ok && res.data?.report) {
      showToast('Completion report saved. Programme marked Completed.', 'success');
      onSubmitted(res.data.report);
      onClose();
    } else {
      setError(res.error?.message || 'Submission failed.');
      setStep('form');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Submit Completion Report">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-lg">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {step === 'form' ? 'Submit Completion Report' : 'Preview & Confirm Completion Report'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatProgrammeType(booking.programmeType)} · {booking.bookingId} · {booking.venueName}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close report modal" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {error && (
            <div role="alert" className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {error}
            </div>
          )}

          {step === 'form' ? (
            <form id="completion-report-form" onSubmit={handleGoPreview} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="rep-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    id="rep-date"
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-start" className="block text-xs font-medium text-slate-700 mb-1">
                    Start Time
                  </label>
                  <input
                    id="rep-start"
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-end" className="block text-xs font-medium text-slate-700 mb-1">
                    End Time
                  </label>
                  <input
                    id="rep-end"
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
                  <label htmlFor="rep-mahatma" className="block text-xs font-medium text-slate-700 mb-1">
                    {booking.programmeType === 'APT_SATSANG' ? 'Mahatma Name *' : 'Coordinator / Mahatma *'}
                  </label>
                  <input
                    id="rep-mahatma"
                    type="text"
                    required
                    value={mahatma}
                    onChange={(e) => setMahatma(e.target.value)}
                    placeholder="e.g. Bhargav Shah"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Venue</label>
                  <input
                    type="text"
                    readOnly
                    value={`${booking.venueName}, ${booking.area}`}
                    className="w-full px-3 py-2 text-sm border border-slate-200 bg-slate-50 rounded-lg text-slate-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                <div>
                  <label htmlFor="rep-male" className="block text-xs font-medium text-slate-700 mb-1">
                    Male Attendance *
                  </label>
                  <input
                    id="rep-male"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={maleAttendance}
                    onChange={(e) => setMaleAttendance(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-male-mum" className="block text-xs font-medium text-slate-700 mb-1">
                    Male Mumukshus {booking.programmeType === 'APT_SATSANG' ? '*' : '(optional)'}
                  </label>
                  <input
                    id="rep-male-mum"
                    type="number"
                    min={0}
                    step={1}
                    required={booking.programmeType === 'APT_SATSANG'}
                    value={maleMumukshus}
                    onChange={(e) => setMaleMumukshus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-female" className="block text-xs font-medium text-slate-700 mb-1">
                    Female Attendance *
                  </label>
                  <input
                    id="rep-female"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={femaleAttendance}
                    onChange={(e) => setFemaleAttendance(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-female-mum" className="block text-xs font-medium text-slate-700 mb-1">
                    Female Mumukshus {booking.programmeType === 'APT_SATSANG' ? '*' : '(optional)'}
                  </label>
                  <input
                    id="rep-female-mum"
                    type="number"
                    min={0}
                    step={1}
                    required={booking.programmeType === 'APT_SATSANG'}
                    value={femaleMumukshus}
                    onChange={(e) => setFemaleMumukshus(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
                <div>
                  <label htmlFor="rep-children" className="block text-xs font-medium text-slate-700 mb-1">
                    Children Attendance *
                  </label>
                  <input
                    id="rep-children"
                    type="number"
                    min={0}
                    step={1}
                    required
                    value={childrenAttendance}
                    onChange={(e) => setChildrenAttendance(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
                  />
                </div>
              </div>

              {/* Read-only auto-calculated totals */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">Total Attendance (auto-calculated)</div>
                  <div className="text-xl font-bold font-mono-tabular text-slate-900 mt-0.5" data-testid="preview-total-attendance">
                    {previewTotalAttendance}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Total Mumukshus (auto-calculated)</div>
                  <div className="text-xl font-bold font-mono-tabular text-blue-700 mt-0.5" data-testid="preview-total-mumukshus">
                    {previewTotalMumukshus}
                  </div>
                </div>
              </div>

              {/* Dynamic Projector Show custom fields */}
              {fields.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-700">Projector Show Fields</h3>
                  {fields.map((f) => {
                    const val = customFields[f.fieldId] ?? '';
                    return (
                      <div key={f.fieldId}>
                        <label htmlFor={`cf-${f.fieldId}`} className="block text-xs font-medium text-slate-700 mb-1">
                          {f.label} {f.required ? '*' : ''}
                        </label>
                        {f.type === 'Multiline' ? (
                          <textarea
                            id={`cf-${f.fieldId}`}
                            rows={2}
                            required={f.required}
                            value={String(val)}
                            onChange={(e) => setCustomFields((p) => ({ ...p, [f.fieldId]: e.target.value }))}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        ) : f.type === 'Dropdown' ? (
                          <select
                            id={`cf-${f.fieldId}`}
                            required={f.required}
                            value={String(val)}
                            onChange={(e) => setCustomFields((p) => ({ ...p, [f.fieldId]: e.target.value }))}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">Select option...</option>
                            {f.dropdownOptions.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : f.type === 'Yes/No' ? (
                          <select
                            id={`cf-${f.fieldId}`}
                            required={f.required}
                            value={String(val)}
                            onChange={(e) => setCustomFields((p) => ({ ...p, [f.fieldId]: e.target.value }))}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            <option value="">Select...</option>
                            <option value="Yes">Yes</option>
                            <option value="No">No</option>
                          </select>
                        ) : (
                          <input
                            id={`cf-${f.fieldId}`}
                            type={f.type === 'Number' ? 'number' : f.type === 'Date' ? 'date' : 'text'}
                            required={f.required}
                            value={String(val)}
                            onChange={(e) => setCustomFields((p) => ({ ...p, [f.fieldId]: e.target.value }))}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <label htmlFor="rep-remarks" className="block text-xs font-medium text-slate-700 mb-1">
                  Remarks
                </label>
                <textarea
                  id="rep-remarks"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional programme notes or observations"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-2 text-sm">
                <div className="font-semibold text-slate-900">
                  {booking.programmeType === 'APT_SATSANG' ? 'APT PUTRA SATSANG' : 'PROJECTOR SHOW'}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500">Date:</span>{' '}
                    <span className="font-medium text-slate-900">{formatLongDate(date)}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Time:</span>{' '}
                    <span className="font-medium text-slate-900">
                      {formatTime12h(startTime)} to {formatTime12h(endTime)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">Mahatma:</span>{' '}
                    <span className="font-medium text-slate-900">{mahatma}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Venue:</span>{' '}
                    <span className="font-medium text-slate-900">
                      {booking.venueName}, {booking.area}
                    </span>
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono-tabular">
                  <div>Male: {maleAttendance} ({maleMumukshus || 0} Mumukshus)</div>
                  <div>Female: {femaleAttendance} ({femaleMumukshus || 0} Mumukshus)</div>
                  <div>Children: {childrenAttendance}</div>
                </div>
                <div className="pt-2 border-t border-slate-200 flex items-center gap-6 text-sm font-semibold font-mono-tabular">
                  <span>Total Attendance: {previewTotalAttendance}</span>
                  <span className="text-blue-700">Total Mumukshus: {previewTotalMumukshus}</span>
                </div>
                {remarks && <div className="text-xs text-slate-600 pt-1">Remarks: {remarks}</div>}
              </div>
              <p className="text-xs text-slate-600">
                Confirming submission will validate all totals on the backend, save the report permanently, and mark the programme as Completed.
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 flex items-center justify-between gap-2">
          {step === 'preview' ? (
            <>
              <button
                type="button"
                onClick={() => setStep('form')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Edit
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800 disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {submitting ? 'Submitting...' : 'Confirm & Mark Completed'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="completion-report-form"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview Report
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
