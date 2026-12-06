import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, X } from 'lucide-react';
import { useToast } from './Toast';
import { buildWhatsAppUrl } from '../utils/formatters';

export function WhatsAppModal({
  open,
  title,
  initialMessage,
  phoneNumber,
  onClose,
}: {
  open: boolean;
  title: string;
  initialMessage: string;
  phoneNumber?: string;
  onClose: () => void;
}) {
  const { showToast } = useToast();
  const [message, setMessage] = useState(initialMessage);
  const [phone, setPhone] = useState(phoneNumber || '');

  useEffect(() => {
    setMessage(initialMessage);
    setPhone(phoneNumber || '');
  }, [initialMessage, phoneNumber, open]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      showToast('WhatsApp draft copied to clipboard.', 'success');
    } catch {
      showToast('Copy failed. Please select and copy manually.', 'error');
    }
  };

  const handleOpenWhatsApp = () => {
    const url = buildWhatsAppUrl(message, phone);
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close modal" className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label htmlFor="wa-phone" className="block text-xs font-medium text-slate-700 mb-1">
            Recipient Mobile (optional — leave blank to choose contact in WhatsApp)
          </label>
          <input
            id="wa-phone"
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="e.g. 9825011223"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
          />
        </div>

        <div>
          <label htmlFor="wa-draft" className="block text-xs font-medium text-slate-700 mb-1">
            Editable Draft Message (never auto-sent)
          </label>
          <textarea
            id="wa-draft"
            rows={9}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Message
          </button>
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-medium hover:bg-emerald-800"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Open WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
