import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiCall } from '../services/api';
import { DashboardData, DashboardFilterState } from '../types/sevarthi';
import { downloadCsvFile } from '../utils/formatters';
import { useToast } from '../components/Toast';

export function ReportsAnalyticsPage() {
  const { showToast } = useToast();
  const [preset, setPreset] = useState<DashboardFilterState['preset']>('ALL_TIME');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiCall<DashboardData>('dashboard.analyticsReport', { preset }).then((res) => {
      if (!active) return;
      setLoading(false);
      if (res.ok && res.data) setData(res.data);
    });
    return () => {
      active = false;
    };
  }, [preset]);

  const exportFullReportCsv = () => {
    if (!data) return;
    const rows = [
      ['Category', 'Item', 'Metric 1', 'Metric 2', 'Metric 3'],
      ...data.monthlyTrends.map((m) => ['Monthly', m.month, `Bookings:${m.count}`, `Attendance:${m.attendance}`, `Mumukshus:${m.mumukshus}`]),
      ...data.venues.all.map((v) => ['Venue', `${v.venueName} (${v.area})`, `Programmes:${v.programmes}`, `Attendance:${v.totalAttendance}`, `Avg:${v.averageAttendance}`]),
      ...data.sevarthis.perPerson.map((s) => ['Sevarthi', s.name, `Assignments:${s.assignments}`, `Weekly:${s.weeklyCount}`, `Streak:${s.consecutiveDays}`]),
      ...data.avKits.perKit.map((k) => ['AV Kit', k.name, `Allocations:${k.allocationCount}`, `ActiveDays:${k.activeDaysUsed}`, `UtilPct:${k.utilisationRatePct}%`]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadCsvFile('sevarthi-analytics-report.csv', csv);
    showToast('Analytics CSV downloaded.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <label htmlFor="ra-preset" className="text-xs font-medium text-slate-700">
            Reporting Window
          </label>
          <select
            id="ra-preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as DashboardFilterState['preset'])}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="CURRENT_MONTH">Current Month</option>
            <option value="PREVIOUS_MONTH">Previous Month</option>
            <option value="CURRENT_QUARTER">Current Quarter</option>
            <option value="CURRENT_FY">Current Financial Year (Apr–Mar)</option>
            <option value="CALENDAR_YEAR">Calendar Year</option>
            <option value="ALL_TIME">All Time</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportFullReportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export Full CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Report
          </button>
        </div>
      </div>

      {loading || !data ? (
        <div className="p-8 text-center text-sm text-slate-500 bg-white border border-slate-200 rounded-xl">
          Generating reports...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Booking & Operational Report */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">Booking &amp; Operational Status Report</h2>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs font-mono-tabular">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">Total: {data.overview.total}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">Confirmed: {data.overview.confirmed}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">Completed: {data.overview.completed}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">Cancelled/Rejected: {data.overview.cancelled + data.overview.rejected}</div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">Expired/Pending: {data.overview.expired} / {data.operational.pendingCompletionReports}</div>
            </div>
          </section>

          {/* Venue Breakdown Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">Venue-wise Performance Report</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 font-medium">Venue</th>
                    <th className="text-left py-2 font-medium">Area</th>
                    <th className="text-right py-2 font-medium">Programmes</th>
                    <th className="text-right py-2 font-medium">Reported</th>
                    <th className="text-right py-2 font-medium">Total Attendance</th>
                    <th className="text-right py-2 font-medium">Avg Attendance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.venues.all.map((v) => (
                    <tr key={v.venueId}>
                      <td className="py-2 font-medium text-slate-900">{v.venueName}</td>
                      <td className="py-2 text-slate-600">{v.area}</td>
                      <td className="py-2 text-right font-mono-tabular">{v.programmes}</td>
                      <td className="py-2 text-right font-mono-tabular">{v.reportedCount}</td>
                      <td className="py-2 text-right font-mono-tabular">{v.totalAttendance}</td>
                      <td className="py-2 text-right font-mono-tabular">{v.averageAttendance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Sevarthi & AV Kit Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">Sevarthi Workload Report</h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 font-medium">Sevarthi</th>
                    <th className="text-right py-2 font-medium">Period</th>
                    <th className="text-right py-2 font-medium">7d</th>
                    <th className="text-right py-2 font-medium">Streak</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.sevarthis.perPerson.map((s) => (
                    <tr key={s.sevarthiId}>
                      <td className="py-2 font-medium text-slate-900">{s.name}</td>
                      <td className="py-2 text-right font-mono-tabular">{s.assignments}</td>
                      <td className="py-2 text-right font-mono-tabular">{s.weeklyCount}</td>
                      <td className="py-2 text-right font-mono-tabular">{s.consecutiveDays}d</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <h2 className="font-display text-sm font-semibold text-slate-900 mb-3">AV Kit Utilisation Report</h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-2 font-medium">AV Kit</th>
                    <th className="text-right py-2 font-medium">Allocations</th>
                    <th className="text-right py-2 font-medium">Active Days</th>
                    <th className="text-right py-2 font-medium">Utilisation %</th>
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
        </div>
      )}
    </div>
  );
}
