import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw, Download, Printer, RotateCcw, AlertTriangle, TrendingUp, Info, X } from 'lucide-react';
import { apiCall } from '../services/api';
import { DashboardData, DashboardFilterState, MastersBundle } from '../types/sevarthi';
import { DualBarSvgChart, HorizontalBarList } from '../components/Charts';
import { downloadCsvFile } from '../utils/formatters';
import { useToast } from '../components/Toast';

const INITIAL_FILTERS: DashboardFilterState = {
  preset: 'ALL_TIME',
  dateFrom: '',
  dateTo: '',
  programmeType: '',
  venueId: '',
  mahatma: '',
};

export function DashboardPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [filters, setFilters] = useState<DashboardFilterState>(INITIAL_FILTERS);
  const [data, setData] = useState<DashboardData | null>(null);
  const [masters, setMasters] = useState<MastersBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedVenueHistory, setSelectedVenueHistory] = useState<{ venueId: string; venueName: string } | null>(null);
  const [venueBookings, setVenueBookings] = useState<Array<{ bookingId: string; date: string; programmeType: string; status: string; mahatmaCoordinator: string }>>([]);

  const loadDashboard = useCallback(async (f: DashboardFilterState, forceRefresh = false) => {
    setLoading(true);
    setError('');
    const res = await apiCall<DashboardData>('dashboard.get', { ...f, forceRefresh });
    setLoading(false);
    if (res.ok && res.data) {
      setData(res.data);
    } else {
      setError(res.error?.message || 'Unable to load dashboard analytics.');
    }
  }, []);

  useEffect(() => {
    apiCall<MastersBundle>('masters.getAll', {}).then((res) => {
      if (res.ok && res.data) setMasters(res.data);
    });
  }, []);

  useEffect(() => {
    loadDashboard(filters, false);
  }, [filters, loadDashboard]);

  const handleOpenVenueHistory = async (venueId: string, venueName: string) => {
    setSelectedVenueHistory({ venueId, venueName });
    const res = await apiCall<{ bookings: Array<{ bookingId: string; date: string; programmeType: string; status: string; mahatmaCoordinator: string }> }>(
      'bookings.list',
      { venueId }
    );
    if (res.ok && res.data) {
      setVenueBookings(res.data.bookings);
    }
  };

  const handleExportDashboardCsv = () => {
    if (!data) return;
    const rows = [
      ['Section', 'Metric', 'Value'],
      ['Overview', 'Total Programmes', String(data.overview.total)],
      ['Overview', 'Projector Shows', String(data.overview.projectorShows)],
      ['Overview', 'APT Satsangs', String(data.overview.aptSatsangs)],
      ['Overview', 'Completed', String(data.overview.completed)],
      ['Overview', 'Confirmed', String(data.overview.confirmed)],
      ['Overview', 'Reserved', String(data.overview.reserved)],
      ['Overview', 'Cancelled', String(data.overview.cancelled)],
      ['Overview', 'Rejected', String(data.overview.rejected)],
      ['Overview', 'Expired', String(data.overview.expired)],
      ['Overview', 'Pending Completion Reports', String(data.overview.pendingCompletionReports)],
      ['Attendance', 'Total Attendance', String(data.attendance.totalAttendance)],
      ['Attendance', 'Total Mumukshus', String(data.attendance.totalMumukshus)],
      ['Attendance', 'Male', String(data.attendance.male)],
      ['Attendance', 'Female', String(data.attendance.female)],
      ['Attendance', 'Children', String(data.attendance.children)],
      ['Attendance', 'Average Per Programme', String(data.attendance.averagePerProgramme)],
      ['Attendance', 'Mumukshu Participation %', `${data.attendance.mumukshuParticipationPct}%`],
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadCsvFile(`sevarthi-dashboard-${data.filtersApplied.preset.toLowerCase()}.csv`, csv);
    showToast('Dashboard summary CSV downloaded.', 'success');
  };

  const handleExportAttendanceCsv = async () => {
    if (!data) return;
    const res = await apiCall<{ csv: string }>('reports.exportCsv', {
      dateFrom: data.filtersApplied.dateFrom,
      dateTo: data.filtersApplied.dateTo,
      programmeType: filters.programmeType,
      venueId: filters.venueId,
      mahatma: filters.mahatma,
    });
    if (res.ok && res.data) {
      downloadCsvFile('sevarthi-attendance-reports.csv', res.data.csv);
      showToast('Attendance reports CSV downloaded.', 'success');
    } else {
      showToast(res.error?.message || 'Export failed.', 'error');
    }
  };

  const pctOfTotal = (count: number) => {
    if (!data || data.overview.total === 0) return '0%';
    return `${Math.round((count / data.overview.total) * 100)}%`;
  };

  const kpiCards = data
    ? [
        { label: 'Total Programmes', value: data.overview.total, pct: '100%', path: '/bookings' },
        { label: 'Projector Shows', value: data.overview.projectorShows, pct: pctOfTotal(data.overview.projectorShows), path: '/bookings?type=PROJECTOR_SHOW' },
        { label: 'APT Satsangs', value: data.overview.aptSatsangs, pct: pctOfTotal(data.overview.aptSatsangs), path: '/bookings?type=APT_SATSANG' },
        { label: 'Completed', value: data.overview.completed, pct: pctOfTotal(data.overview.completed), path: '/reports?tab=ALL' },
        { label: 'Confirmed', value: data.overview.confirmed, pct: pctOfTotal(data.overview.confirmed), path: '/bookings?status=Confirmed' },
        { label: 'Reserved', value: data.overview.reserved, pct: pctOfTotal(data.overview.reserved), path: '/bookings?status=Reserved' },
        { label: 'Cancelled', value: data.overview.cancelled, pct: pctOfTotal(data.overview.cancelled), path: '/bookings?status=Cancelled' },
        { label: 'Rejected', value: data.overview.rejected, pct: pctOfTotal(data.overview.rejected), path: '/bookings?status=Rejected' },
        { label: 'Expired', value: data.overview.expired, pct: pctOfTotal(data.overview.expired), path: '/bookings?status=Expired' },
        { label: 'Pending Reports', value: data.overview.pendingCompletionReports, pct: pctOfTotal(data.overview.pendingCompletionReports), path: '/reports?tab=PENDING' },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Global Filter Bar & Actions */}
      <section className="bg-white border border-slate-200 rounded-xl p-4 no-print">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[170px] flex-1 sm:flex-none">
            <label htmlFor="dash-preset" className="block text-xs font-medium text-slate-600 mb-1">
              Period
            </label>
            <select
              id="dash-preset"
              value={filters.preset}
              onChange={(e) => setFilters((p) => ({ ...p, preset: e.target.value as DashboardFilterState['preset'] }))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="CURRENT_MONTH">Current Month</option>
              <option value="PREVIOUS_MONTH">Previous Month</option>
              <option value="CURRENT_QUARTER">Current Quarter</option>
              <option value="CURRENT_FY">Current Financial Year (Apr–Mar)</option>
              <option value="CALENDAR_YEAR">Calendar Year</option>
              <option value="ALL_TIME">All Time</option>
              <option value="CUSTOM">Custom Range</option>
            </select>
          </div>

          {filters.preset === 'CUSTOM' && (
            <>
              <div>
                <label htmlFor="dash-from" className="block text-xs font-medium text-slate-600 mb-1">
                  From
                </label>
                <input
                  id="dash-from"
                  type="date"
                  value={filters.dateFrom || ''}
                  onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
              <div>
                <label htmlFor="dash-to" className="block text-xs font-medium text-slate-600 mb-1">
                  To
                </label>
                <input
                  id="dash-to"
                  type="date"
                  value={filters.dateTo || ''}
                  onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
                  className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono-tabular"
                />
              </div>
            </>
          )}

          <div className="min-w-[140px]">
            <label htmlFor="dash-type" className="block text-xs font-medium text-slate-600 mb-1">
              Programme Type
            </label>
            <select
              id="dash-type"
              value={filters.programmeType || ''}
              onChange={(e) => setFilters((p) => ({ ...p, programmeType: e.target.value as DashboardFilterState['programmeType'] }))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Types</option>
              <option value="PROJECTOR_SHOW">Projector Show</option>
              <option value="APT_SATSANG">APT Satsang</option>
            </select>
          </div>

          <div className="min-w-[160px]">
            <label htmlFor="dash-venue" className="block text-xs font-medium text-slate-600 mb-1">
              Venue
            </label>
            <select
              id="dash-venue"
              value={filters.venueId || ''}
              onChange={(e) => setFilters((p) => ({ ...p, venueId: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Venues</option>
              {(masters?.venues || []).map((v) => (
                <option key={v.venueId} value={v.venueId}>
                  {v.name} ({v.area})
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-[160px] flex-1">
            <label htmlFor="dash-mahatma" className="block text-xs font-medium text-slate-600 mb-1">
              Mahatma / Coordinator
            </label>
            <input
              id="dash-mahatma"
              type="text"
              value={filters.mahatma || ''}
              onChange={(e) => setFilters((p) => ({ ...p, mahatma: e.target.value }))}
              placeholder="Filter by name..."
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilters(INITIAL_FILTERS)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={() => loadDashboard(filters, true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportDashboardCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Summary CSV
            </button>
            <button
              type="button"
              onClick={handleExportAttendanceCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Attendance CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
        {data && (
          <p className="text-[11px] text-slate-500 mt-2.5 font-mono-tabular">
            Window: {data.filtersApplied.dateFrom || 'Inception'} to {data.filtersApplied.dateTo || 'Latest'} · Last refreshed: {data.lastRefreshedAt}
          </p>
        )}
      </section>

      {error && (
        <div role="alert" className="p-4 rounded-xl border border-red-200 bg-red-50 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          {/* Print Header */}
          <div className="hidden print:block pb-4 border-b border-slate-300">
            <h1 className="text-xl font-bold">SEVARTHI Monthly Management Report</h1>
            <p className="text-xs text-slate-600">
              Period: {data.filtersApplied.dateFrom || 'All Time'} to {data.filtersApplied.dateTo || 'Latest'} · Generated {data.lastRefreshedAt}
            </p>
          </div>

          {/* 1. Programme Overview KPIs */}
          <section aria-labelledby="sec-overview">
            <h2 id="sec-overview" className="font-display text-sm font-semibold text-slate-900 mb-3">
              Programme Overview
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {kpiCards.map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => navigate(card.path)}
                  className="bg-white border border-slate-200 rounded-xl p-4 text-left hover:border-blue-400 transition-colors"
                >
                  <div className="text-xs text-slate-500 truncate">{card.label}</div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-2xl font-bold font-mono-tabular text-slate-900">{card.value}</span>
                    <span className="text-xs font-mono-tabular text-slate-500">{card.pct}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* 2. Attendance KPIs & 9. Operational Monitoring */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="font-display text-sm font-semibold text-slate-900">Attendance Summary (Submitted Reports Only)</h2>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  {data.attendance.completedWithReports} completed report(s)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-slate-500">Total Attendance</div>
                  <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1" data-testid="kpi-total-attendance">
                    {data.attendance.totalAttendance.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Total Mumukshus</div>
                  <div className="text-2xl font-bold font-mono-tabular text-blue-700 mt-1" data-testid="kpi-total-mumukshus">
                    {data.attendance.totalMumukshus.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Avg / Programme</div>
                  <div className="text-2xl font-bold font-mono-tabular text-slate-900 mt-1">
                    {data.attendance.averagePerProgramme}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Participation %</div>
                  <div className="text-2xl font-bold font-mono-tabular text-emerald-700 mt-1">
                    {data.attendance.mumukshuParticipationPct}%
                  </div>
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Male:</span>{' '}
                  <span className="font-semibold font-mono-tabular text-slate-900">{data.attendance.male}</span>
                </div>
                <div>
                  <span className="text-slate-500">Female:</span>{' '}
                  <span className="font-semibold font-mono-tabular text-slate-900">{data.attendance.female}</span>
                </div>
                <div>
                  <span className="text-slate-500">Children:</span>{' '}
                  <span className="font-semibold font-mono-tabular text-slate-900">{data.attendance.children}</span>
                </div>
              </div>
            </section>

            {/* 9. Operational Monitoring */}
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">Operational Monitoring</h2>
              <div className="divide-y divide-slate-100 text-xs">
                {[
                  { label: "Today's Programmes", count: data.operational.todaysProgrammes, to: '/calendar' },
                  { label: 'Upcoming Programmes', count: data.operational.upcomingProgrammes, to: '/bookings' },
                  { label: 'Pending Confirmations', count: data.operational.pendingConfirmations, to: '/bookings?status=Reserved' },
                  { label: 'Pending Sevarthi/AV Allocations', count: data.operational.pendingAllocations, to: '/bookings' },
                  { label: 'Pending Completion Reports', count: data.operational.pendingCompletionReports, to: '/reports?tab=PENDING' },
                  { label: 'Expired Reservations', count: data.operational.expiredReservations, to: '/bookings?status=Expired' },
                  { label: 'Exceptions Awaiting Approval', count: data.operational.exceptionsAwaitingApproval, to: '/exceptions' },
                ].map((op) => (
                  <button
                    key={op.label}
                    type="button"
                    onClick={() => navigate(op.to)}
                    className="w-full py-2 flex items-center justify-between hover:text-blue-700 text-left transition-colors"
                  >
                    <span className="text-slate-700">{op.label}</span>
                    <span className="font-mono-tabular font-semibold text-slate-900">{op.count}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* 10. Automatic Insights (only shown when real calculations exist) */}
          {data.insights.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">Automated Insights</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {data.insights.map((ins) => (
                  <div key={ins.id} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                    <div className="flex items-start gap-2">
                      {ins.severity === 'positive' && <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />}
                      {ins.severity === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />}
                      {ins.severity === 'info' && <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />}
                      <div>
                        <div className="text-xs font-semibold text-slate-900">{ins.title}</div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">{ins.detail}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Programme Comparison & 4. Monthly Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">Projector Show vs APT Satsang</h2>
              <DualBarSvgChart
                data={data.comparison.map((c) => ({ label: c.label, a: c.totalAttendance, b: c.totalMumukshus }))}
                seriesALabel="Total Attendance"
                seriesBLabel="Total Mumukshus"
              />
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="text-left py-2 font-medium">Type</th>
                      <th className="text-right py-2 font-medium">Bookings</th>
                      <th className="text-right py-2 font-medium">Avg Att.</th>
                      <th className="text-right py-2 font-medium">Part. %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.comparison.map((c) => (
                      <tr key={c.programmeType}>
                        <td className="py-2 font-medium text-slate-900">{c.label}</td>
                        <td className="py-2 text-right font-mono-tabular">{c.bookingCount}</td>
                        <td className="py-2 text-right font-mono-tabular">{c.averageAttendance}</td>
                        <td className="py-2 text-right font-mono-tabular">{c.participationPct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-4">Monthly Trends</h2>
              <DualBarSvgChart
                data={data.monthlyTrends.map((m) => ({ label: m.month, a: m.attendance, b: m.mumukshus }))}
                seriesALabel="Attendance"
                seriesBLabel="Mumukshus"
              />
              {data.monthlyTrends.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="text-left py-2 font-medium">Month</th>
                        <th className="text-right py-2 font-medium">Proj / APT</th>
                        <th className="text-right py-2 font-medium">Attendance</th>
                        <th className="text-right py-2 font-medium">MoM Growth</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.monthlyTrends.map((m) => (
                        <tr key={m.month}>
                          <td className="py-2 font-mono-tabular text-slate-900">{m.month}</td>
                          <td className="py-2 text-right font-mono-tabular">{m.projectorCount} / {m.aptCount}</td>
                          <td className="py-2 text-right font-mono-tabular">{m.attendance}</td>
                          <td className="py-2 text-right font-mono-tabular">
                            {m.momAttendanceGrowthPct === null ? '—' : `${m.momAttendanceGrowthPct > 0 ? '+' : ''}${m.momAttendanceGrowthPct}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* 5. Venue Analytics & 6. Day-wise Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-1">Top Venues (Click Venue for History)</h2>
              <p className="text-xs text-slate-500 mb-4">Top 5 by programme count and total attendance</p>
              <HorizontalBarList
                items={data.venues.topByProgrammes.map((v) => ({
                  label: `${v.venueName} (${v.area})`,
                  value: v.programmes,
                  hint: `${v.totalAttendance} att.`,
                }))}
                onItemClick={(_label, idx) => {
                  const v = data.venues.topByProgrammes[idx];
                  if (v) handleOpenVenueHistory(v.venueId, v.venueName);
                }}
              />
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-1">Day-wise Distribution</h2>
              <p className="text-xs text-slate-500 mb-4">Programmes &amp; attendance by weekday</p>
              <HorizontalBarList
                items={data.dayWise.map((d) => ({
                  label: d.weekday,
                  value: d.programmes,
                  hint: `${d.attendance} att. · Avg ${d.averageAttendance}`,
                }))}
                barColor="bg-emerald-600"
              />
            </section>
          </div>

          {/* 7. Sevarthi Analytics & 8. AV Kit Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">Sevarthi Workload Analytics</h2>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  Active: {data.sevarthis.activeCount} · Avg: {data.sevarthis.averageAssignments}
                </span>
              </div>
              <HorizontalBarList
                items={data.sevarthis.perPerson.slice(0, 8).map((s) => ({
                  label: s.name,
                  value: s.assignments,
                  hint: `Streak ${s.consecutiveDays}d${s.consecutiveWarning ? ' (Burden)' : ''}`,
                }))}
                onItemClick={() => navigate('/sevarthis')}
              />
              {data.sevarthis.underutilised.length > 0 && (
                <p className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-600">
                  Underutilised Sevarthis: {data.sevarthis.underutilised.map((u) => u.name).join(', ')}
                </p>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="font-display text-sm font-semibold text-slate-900">AV Kit Allocation vs Utilisation</h2>
                <span className="text-xs text-slate-500 font-mono-tabular">
                  Overall Util: {data.avKits.overallUtilisationPct}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 mb-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <div className="text-slate-500">Allocations</div>
                  <div className="text-base font-semibold font-mono-tabular text-slate-900">{data.avKits.totalAllocations}</div>
                </div>
                <div>
                  <div className="text-slate-500">Same-Venue Reuse</div>
                  <div className="text-base font-semibold font-mono-tabular text-emerald-700">{data.avKits.sameVenueReuseCount}</div>
                </div>
                <div>
                  <div className="text-slate-500">Transfers / Conflicts</div>
                  <div className="text-base font-semibold font-mono-tabular text-slate-900">
                    {data.avKits.transferCount} / {data.avKits.conflictCount}
                  </div>
                </div>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 font-medium">AV Kit</th>
                    <th className="text-right py-2 font-medium">Allocation Count</th>
                    <th className="text-right py-2 font-medium">Active Days</th>
                    <th className="text-right py-2 font-medium">Utilisation Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.avKits.perKit.map((k) => (
                    <tr key={k.avKitId}>
                      <td className="py-2 font-medium text-slate-900">{k.name}</td>
                      <td className="py-2 text-right font-mono-tabular">{k.allocationCount}</td>
                      <td className="py-2 text-right font-mono-tabular">{k.activeDaysUsed}</td>
                      <td className="py-2 text-right font-mono-tabular">{k.utilisationRatePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      ) : null}

      {/* Venue History Drill-down Modal */}
      {selectedVenueHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[80vh] flex flex-col p-5 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Venue History: {selectedVenueHistory.venueName}
              </h3>
              <button type="button" onClick={() => setSelectedVenueHistory(null)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 divide-y divide-slate-100 text-xs">
              {venueBookings.length === 0 ? (
                <p className="text-slate-500 py-6 text-center">No programmes recorded for this venue yet.</p>
              ) : (
                venueBookings.map((vb) => (
                  <div key={vb.bookingId} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-slate-900">{vb.bookingId} · {vb.programmeType}</div>
                      <div className="text-slate-500">{vb.date} · {vb.mahatmaCoordinator || 'No coordinator listed'}</div>
                    </div>
                    <span className="font-medium text-slate-700">{vb.status}</span>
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
