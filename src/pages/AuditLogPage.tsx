import React, { useCallback, useEffect, useState } from 'react';
import { apiCall } from '../services/api';
import { AuditLogItem } from '../types/sevarthi';

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [loading, setLoading] = useState(true);
  const pageSize = 50;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    const res = await apiCall<{ logs: AuditLogItem[]; total: number }>('audit.list', {
      page,
      pageSize,
      search,
      entityType,
    });
    setLoading(false);
    if (res.ok && res.data) {
      setLogs(res.data.logs);
      setTotal(res.data.total);
    }
  }, [page, search, entityType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search user, entity ID, or summary..."
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg min-w-[220px]"
          />
          <select
            aria-label="Filter entity type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Entities</option>
            <option value="User">User</option>
            <option value="Booking">Booking</option>
            <option value="ProgrammeReport">ProgrammeReport</option>
            <option value="Exception">Exception</option>
            <option value="Venue">Venue</option>
            <option value="Host">Host</option>
            <option value="Sevarthi">Sevarthi</option>
            <option value="AvKit">AvKit</option>
            <option value="Settings">Settings</option>
          </select>
        </div>
        <span className="text-xs text-slate-500">Append-only audit trail ({total} records)</span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <th className="text-left px-4 py-3 font-medium">IST Timestamp</th>
                    <th className="text-left px-4 py-3 font-medium">Actor</th>
                    <th className="text-left px-4 py-3 font-medium">Action</th>
                    <th className="text-left px-4 py-3 font-medium">Entity</th>
                    <th className="text-left px-4 py-3 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {logs.map((log) => (
                    <tr key={log.auditId}>
                      <td className="px-4 py-2.5 font-mono-tabular whitespace-nowrap text-slate-600">{log.istTimestamp}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <span className="font-medium text-slate-900">{log.name}</span> ·{' '}
                        <span className="text-slate-500">{log.role}</span>
                      </td>
                      <td className="px-4 py-2.5 font-mono-tabular font-medium text-slate-800">{log.action}</td>
                      <td className="px-4 py-2.5 font-mono-tabular text-slate-600">
                        {log.entityType} · {log.entityId}
                      </td>
                      <td className="px-4 py-2.5 text-slate-700">{log.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
              <span className="font-mono-tabular">
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40">
                  Previous
                </button>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="px-3 py-1 rounded border border-slate-200 disabled:opacity-40">
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
