import { CheckCircle2, Clock, XCircle, AlertTriangle, RotateCcw } from 'lucide-react';
import { BookingStatus, CompletionStatus } from '../types/sevarthi';

export function BookingStatusLabel({ status }: { status: BookingStatus | string }) {
  switch (status) {
    case 'Confirmed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Confirmed
        </span>
      );
    case 'Reserved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Reserved
        </span>
      );
    case 'Cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Cancelled
        </span>
      );
    case 'Rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          Rejected
        </span>
      );
    case 'Expired':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 whitespace-nowrap">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          Expired
        </span>
      );
    default:
      return <span className="text-xs font-medium text-slate-600">{status}</span>;
  }
}

export function CompletionStatusLabel({ status }: { status: CompletionStatus | string }) {
  switch (status) {
    case 'Completed':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          Completed
        </span>
      );
    case 'ReportPending':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
          <Clock className="w-3.5 h-3.5 shrink-0" />
          Report Pending
        </span>
      );
    case 'Reopened':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 whitespace-nowrap">
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          Reopened
        </span>
      );
    default:
      return <span className="text-xs text-slate-500 whitespace-nowrap">Not Due</span>;
  }
}
