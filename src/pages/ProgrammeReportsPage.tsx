import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Eye, History, MessageSquare, Pencil, Printer, RotateCcw, Plus, ArrowUp, ArrowDown, X } from 'lucide-react';
import { apiCall } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  Booking,
  CompletionStatus,
  MastersBundle,
  ProgrammeReport,
  ProgrammeReportField,
  ProgrammeReportHistoryItem,
  ReportFieldType,
} from '../types/sevarthi';
import { CompletionStatusLabel } from '../components/StatusText';
import { CompletionReportModal } from '../components/CompletionReportModal';
import { WhatsAppModal } from '../components/WhatsAppModal';
import { buildAptReportWhatsAppMessage, downloadCsvFile, formatLongDate, formatProgrammeType, formatTime12h } from '../utils/formatters';
import { useToast } from '../components/Toast';

type ReportTab = 'ALL' | 'APT_SATSANG' | 'PROJECTOR_SHOW' | 'PENDING' | 'TEMPLATES';

interface ReportListItem extends Partial<ProgrammeReport> {
  bookingId: string;
  programmeType: 'PROJECTOR_SHOW' | 'APT_SATSANG';
  date: string;
  startTime: string;
  endTime: string;
  mahatmaCoordinator: string;
  venueName: string;
  area: string;
  submissionStatus?: CompletionStatus;
}

export function ProgrammeReportsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const initialTab = (searchParams.get('tab') as ReportTab) || 'ALL';
  const [tab, setTab] = useState<ReportTab>(initialTab);
  const [items, setItems] = useState<ReportListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [loading, setLoading] = useState(true);

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [venueId, setVenueId] = useState('');
  const [mahatma, setMahatma] = useState('');
  const [masters, setMasters] = useState<MastersBundle | null>(null);
  const [aptTemplate, setAptTemplate] = useState<string>('');

  // Modals
  const [viewReport, setViewReport] = useState<ProgrammeReport | null>(null);
  const [editReport, setEditReport] = useState<ProgrammeReport | null>(null);
  const [editReason, setEditReason] = useState('');
  const [editMale, setEditMale] = useState('');
  const [editMaleMum, setEditMaleMum] = useState('');
  const [editFemale, setEditFemale] = useState('');
  const [editFemaleMum, setEditFemaleMum] = useState('');
  const [editChildren, setEditChildren] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  const [historyItems, setHistoryItems] = useState<ProgrammeReportHistoryItem[] | null>(null);
  const [pendingBookingToSubmit, setPendingBookingToSubmit] = useState<Booking | null>(null);
  const [waState, setWaState] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  // Template Builder (Admin)
  const [templateFields, setTemplateFields] = useState<ProgrammeReportField[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<ReportFieldType>('Text');
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldOptions, setNewFieldOptions] = useState('');

  useEffect(() => {
    apiCall<MastersBundle>('masters.getAll', {}).then((res) => {
      if (res.ok && res.data) setMasters(res.data);
    });
    apiCall<{ map: Record<string, string> }>('settings.get', {}).then((res) => {
      if (res.ok && res.data?.map?.whatsapp_template_apt_report) {
        setAptTemplate(res.data.map.whatsapp_template_apt_report);
      }
    });
  }, []);

  const loadReports = useCallback(async () => {
    if (tab === 'TEMPLATES') {
      setLoading(true);
      const res = await apiCall<{ fields: ProgrammeReportField[] }>('reports.templates.list', {
        programmeType: 'PROJECTOR_SHOW',
      });
      setLoading(false);
      if (res.ok && res.data) setTemplateFields(res.data.fields);
      return;
    }

    setLoading(true);
    const res = await apiCall<{ items: ReportListItem[]; total: number }>('reports.list', {
      tab,
      page,
      pageSize,
      dateFrom,
      dateTo,
      venueId,
      mahatma,
    });
    setLoading(false);
    if (res.ok && res.data) {
      setItems(res.data.items);
      setTotal(res.data.total);
    }
  }, [tab, page, dateFrom, dateTo, venueId, mahatma]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleOpenView = async (item: ReportListItem) => {
    if (!item.reportId) return;
    const res = await apiCall<{ report: ProgrammeReport }>('reports.get', { reportId: item.reportId });
    if (res.ok && res.data) setViewReport(res.data.report);
  };

  const handleOpenEdit = async (item: ReportListItem) => {
    if (!item.reportId) return;
    const res = await apiCall<{ report: ProgrammeReport }>('reports.get', { reportId: item.reportId });
    if (res.ok && res.data) {
      const r = res.data.report;
      setEditReport(r);
      setEditMale(String(r.maleAttendance));
      setEditMaleMum(String(r.maleMumukshus));
      setEditFemale(String(r.femaleAttendance));
      setEditFemaleMum(String(r.femaleMumukshus));
      setEditChildren(String(r.childrenAttendance));
      setEditRemarks(r.remarks);
      setEditReason('');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editReport) return;
    const res = await apiCall('reports.update', {
      reportId: editReport.reportId,
      maleAttendance: Number(editMale),
      maleMumukshus: Number(editMaleMum),
      femaleAttendance: Number(editFemale),
      femaleMumukshus: Number(editFemaleMum),
      childrenAttendance: Number(editChildren),
      remarks: editRemarks,
      changeReason: editReason,
    });
    if (res.ok) {
      showToast('Report updated and version history saved.', 'success');
      setEditReport(null);
      loadReports();
    } else {
      showToast(res.error?.message || 'Failed to update report.', 'error');
    }
  };

  const handleOpenHistory = async (item: ReportListItem) => {
    if (!item.reportId) return;
    const res = await apiCall<{ history: ProgrammeReportHistoryItem[] }>('reports.history', { reportId: item.reportId });
    if (res.ok && res.data) setHistoryItems(res.data.history);
  };

  const handleReopen = async (bookingId: string) => {
    const res = await apiCall('reports.reopen', {
      bookingId,
      reason: 'Reopened from Programme Reports by Admin',
    });
    if (res.ok) {
      showToast('Programme reopened for authorised correction.', 'success');
      loadReports();
    } else {
      showToast(res.error?.message || 'Unable to reopen programme.', 'error');
    }
  };

  const handleOpenPendingSubmit = async (bookingId: string) => {
    const res = await apiCall<{ booking: Booking }>('bookings.get', { bookingId });
    if (res.ok && res.data) setPendingBookingToSubmit(res.data.booking);
  };

  const handleExportCsv = async () => {
    const res = await apiCall<{ csv: string }>('reports.exportCsv', {
      tab: tab === 'TEMPLATES' ? 'ALL' : tab,
      dateFrom,
      dateTo,
      venueId,
      mahatma,
    });
    if (res.ok && res.data) {
      downloadCsvFile(`sevarthi-reports-${tab.toLowerCase()}.csv`, res.data.csv);
      showToast('Reports CSV downloaded.', 'success');
    }
  };

  const handleAddTemplateField = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiCall('reports.templates.save', {
      programmeType: 'PROJECTOR_SHOW',
      label: newFieldLabel,
      type: newFieldType,
      required: newFieldRequired,
      dropdownOptions: newFieldType === 'Dropdown' ? newFieldOptions.split(',').map((s) => s.trim()).filter(Boolean) : [],
    });
    if (res.ok) {
      showToast('Projector Show template field added.', 'success');
      setNewFieldLabel('');
      setNewFieldOptions('');
      loadReports();
    } else {
      showToast(res.error?.message || 'Failed to add field.', 'error');
    }
  };

  const handleToggleFieldActive = async (f: ProgrammeReportField) => {
    await apiCall('reports.templates.save', {
      fieldId: f.fieldId,
      programmeType: f.programmeType,
      label: f.label,
      type: f.type,
      required: f.required,
      displayOrder: f.displayOrder,
      dropdownOptions: f.dropdownOptions,
      active: !f.active,
    });
    loadReports();
  };

  const handleMoveField = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= templateFields.length) return;
    const copy = [...templateFields];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    await apiCall('reports.templates.reorder', { fieldIds: copy.map((f) => f.fieldId) });
    loadReports();
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      {/* Tabs & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              ['ALL', 'All'],
              ['APT_SATSANG', 'APT Satsang'],
              ['PROJECTOR_SHOW', 'Projector Show'],
              ['PENDING', 'Pending'],
              ...(user?.role === 'ADMIN' ? [['TEMPLATES', 'Projector Template']] : []),
            ] as Array<[ReportTab, string]>).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap ${
                  tab === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab !== 'TEMPLATES' && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          )}
        </div>

        {tab !== 'TEMPLATES' && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <input
              type="date"
              aria-label="Filter from date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono-tabular"
            />
            <input
              type="date"
              aria-label="Filter to date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg font-mono-tabular"
            />
            <select
              aria-label="Filter by venue"
              value={venueId}
              onChange={(e) => {
                setVenueId(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Venues</option>
              {(masters?.venues || []).map((v) => (
                <option key={v.venueId} value={v.venueId}>
                  {v.name} ({v.area})
                </option>
              ))}
            </select>
            <input
              type="text"
              value={mahatma}
              onChange={(e) => {
                setMahatma(e.target.value);
                setPage(1);
              }}
              placeholder="Mahatma / Coordinator..."
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg min-w-[180px]"
            />
          </div>
        )}
      </div>

      {/* Template Builder (Admin) */}
      {tab === 'TEMPLATES' && user?.role === 'ADMIN' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Projector Show Configurable Fields
            </h2>
            <div className="divide-y divide-slate-200 text-xs">
              {templateFields.map((f, idx) => (
                <div key={f.fieldId} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {f.label} {f.required && <span className="text-red-600">*</span>}
                    </div>
                    <div className="text-slate-500">
                      Type: {f.type} · Order: {f.displayOrder} · {f.active ? 'Active' : 'Inactive'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMoveField(idx, -1)}
                      aria-label="Move up"
                      className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveField(idx, 1)}
                      aria-label="Move down"
                      className="p-1.5 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFieldActive(f)}
                      className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                    >
                      {f.active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-slate-900 mb-3">Add Custom Field</h3>
            <form onSubmit={handleAddTemplateField} className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Field Label *</label>
                <input
                  type="text"
                  required
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Field Type</label>
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as ReportFieldType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {(['Text', 'Number', 'Date', 'Dropdown', 'Yes/No', 'Multiline'] as ReportFieldType[]).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              {newFieldType === 'Dropdown' && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Dropdown Options (comma-separated)</label>
                  <input
                    type="text"
                    value={newFieldOptions}
                    onChange={(e) => setNewFieldOptions(e.target.value)}
                    placeholder="Option 1, Option 2"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}
              <label className="flex items-center gap-2 py-1">
                <input type="checkbox" checked={newFieldRequired} onChange={(e) => setNewFieldRequired(e.target.checked)} />
                <span>Mandatory field</span>
              </label>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Reports Table */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading reports...</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">No records found for this tab and filter.</div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <th className="text-left px-4 py-3 font-medium">Programme</th>
                      <th className="text-left px-4 py-3 font-medium">Date &amp; Time</th>
                      <th className="text-left px-4 py-3 font-medium">Venue &amp; Mahatma</th>
                      <th className="text-right px-4 py-3 font-medium">Attendance</th>
                      <th className="text-right px-4 py-3 font-medium">Mumukshus</th>
                      <th className="text-left px-4 py-3 font-medium">Status</th>
                      <th className="text-right px-4 py-3 font-medium no-print">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {items.map((item) => (
                      <tr key={item.reportId || item.bookingId}>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{formatProgrammeType(item.programmeType)}</div>
                          <div className="font-mono-tabular text-slate-500">{item.reportId || item.bookingId}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular whitespace-nowrap">
                          <div>{formatLongDate(item.date)}</div>
                          <div className="text-slate-500">
                            {formatTime12h(item.startTime)}–{formatTime12h(item.endTime)}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-900">{item.venueName}</div>
                          <div className="text-slate-500">{item.mahatmaCoordinator}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular font-semibold text-slate-900">
                          {item.reportId ? item.totalAttendance : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-tabular text-blue-700 font-semibold">
                          {item.reportId ? item.totalMumukshus : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <CompletionStatusLabel status={item.submissionStatus || 'Completed'} />
                          {item.reportVersion ? (
                            <div className="text-[11px] font-mono-tabular text-slate-500">v{item.reportVersion}</div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-right no-print">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {item.reportId ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenView(item)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                                >
                                  <Eye className="w-3 h-3" />
                                  View
                                </button>
                                {(user?.role === 'ADMIN' || item.submissionStatus === 'Reopened') && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(item)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    Edit
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenHistory(item)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                                >
                                  <History className="w-3 h-3" />
                                  History
                                </button>
                                {item.programmeType === 'APT_SATSANG' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setWaState({
                                        open: true,
                                        title: 'APT Satsang Attendance WhatsApp Draft',
                                        message: buildAptReportWhatsAppMessage(item as ProgrammeReport, aptTemplate),
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 hover:bg-slate-50"
                                  >
                                    <MessageSquare className="w-3 h-3" />
                                    WhatsApp
                                  </button>
                                )}
                                {user?.role === 'ADMIN' && item.submissionStatus === 'Completed' && (
                                  <button
                                    type="button"
                                    onClick={() => handleReopen(item.bookingId)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 text-blue-700 hover:bg-blue-50"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    Reopen
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenPendingSubmit(item.bookingId)}
                                className="px-2.5 py-1 rounded bg-blue-700 text-white hover:bg-blue-800"
                              >
                                Submit Completion Report
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 no-print">
                <span className="font-mono-tabular">
                  Page {page} of {totalPages} ({total} total)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* View / Print Report Modal */}
      {viewReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                {formatProgrammeType(viewReport.programmeType)} Report ({viewReport.reportId})
              </h3>
              <button type="button" onClick={() => setViewReport(null)} className="p-1 text-slate-500 no-print">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-xs space-y-2">
              <div>Date: <span className="font-medium">{formatLongDate(viewReport.date)}</span> · {formatTime12h(viewReport.startTime)} to {formatTime12h(viewReport.endTime)}</div>
              <div>Mahatma / Coordinator: <span className="font-medium">{viewReport.mahatmaCoordinator}</span></div>
              <div>Venue: <span className="font-medium">{viewReport.venueName}, {viewReport.area}</span></div>
              <div className="pt-2 border-t border-slate-200 font-mono-tabular space-y-1">
                <div>Male: {viewReport.maleAttendance} ({viewReport.maleMumukshus} Mumukshus)</div>
                <div>Female: {viewReport.femaleAttendance} ({viewReport.femaleMumukshus} Mumukshus)</div>
                <div>Children: {viewReport.childrenAttendance}</div>
                <div className="font-bold text-sm pt-1">
                  Total Attendance: {viewReport.totalAttendance} · Total Mumukshus: {viewReport.totalMumukshus}
                </div>
              </div>
              {viewReport.remarks && <div className="pt-2 text-slate-600">Remarks: {viewReport.remarks}</div>}
              <div className="text-[11px] text-slate-400 pt-2">
                Version {viewReport.reportVersion} · Submitted by {viewReport.submittedBy}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
              <button type="button" onClick={() => setViewReport(null)} className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium">
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Report Modal */}
      {editReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Edit Report ({editReport.reportId} · v{editReport.reportVersion})
              </h3>
              <button type="button" onClick={() => setEditReport(null)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Male Attendance</label>
                  <input type="number" min={0} required value={editMale} onChange={(e) => setEditMale(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Male Mumukshus</label>
                  <input type="number" min={0} required value={editMaleMum} onChange={(e) => setEditMaleMum(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Female Attendance</label>
                  <input type="number" min={0} required value={editFemale} onChange={(e) => setEditFemale(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Female Mumukshus</label>
                  <input type="number" min={0} required value={editFemaleMum} onChange={(e) => setEditFemaleMum(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
                </div>
                <div>
                  <label className="block font-medium mb-1">Children Attendance</label>
                  <input type="number" min={0} required value={editChildren} onChange={(e) => setEditChildren(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono-tabular" />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Remarks</label>
                <textarea rows={2} value={editRemarks} onChange={(e) => setEditRemarks(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium mb-1">Change Reason *</label>
                <input type="text" required value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Explain correction reason..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button type="button" onClick={() => setEditReport(null)} className="px-3.5 py-2 rounded-lg border border-slate-200">Cancel</button>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-700 text-white font-medium">Save Version</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {historyItems && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col p-5 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">Report Version History</h3>
              <button type="button" onClick={() => setHistoryItems(null)} className="p-1 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 space-y-3 text-xs">
              {historyItems.length === 0 ? (
                <p className="text-slate-500 py-8 text-center">No edits recorded yet (original v1).</p>
              ) : (
                historyItems.map((h) => (
                  <div key={h.historyId} className="p-3 rounded-lg border border-slate-200 space-y-1">
                    <div className="font-semibold text-slate-900">
                      v{h.previousVersion} → v{h.updatedVersion} · {h.changedBy} · {h.changedAt}
                    </div>
                    <div className="text-slate-700">Reason: {h.changeReason}</div>
                    <div className="font-mono-tabular text-slate-600 pt-1">
                      Previous Total: {h.previousData.totalAttendance} (Mumukshus: {h.previousData.totalMumukshus}) → Updated Total:{' '}
                      {h.updatedData.totalAttendance} (Mumukshus: {h.updatedData.totalMumukshus})
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <CompletionReportModal
        open={Boolean(pendingBookingToSubmit)}
        booking={pendingBookingToSubmit}
        onClose={() => setPendingBookingToSubmit(null)}
        onSubmitted={() => loadReports()}
      />
      <WhatsAppModal
        open={waState.open}
        title={waState.title}
        initialMessage={waState.message}
        onClose={() => setWaState((p) => ({ ...p, open: false }))}
      />
    </div>
  );
}
