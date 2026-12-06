import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiCall } from '../services/api';
import { useToast } from '../components/Toast';

export function SettingsPage() {
  const { showToast } = useToast();
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiCall<{ map: Record<string, string> }>('settings.get', {}).then((res) => {
      setLoading(false);
      if (res.ok && res.data) setSettingsMap(res.data.map);
    });
  }, []);

  const updateKey = (k: string, v: string) => {
    setSettingsMap((prev) => ({ ...prev, [k]: v }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await apiCall('settings.save', { settings: settingsMap });
    setSaving(false);
    if (res.ok) {
      showToast('System settings saved.', 'success');
    } else {
      showToast(res.error?.message || 'Unable to save settings.', 'error');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500 bg-white border border-slate-200 rounded-xl">Loading settings...</div>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900">Capacity &amp; Operational Rules</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
          {[
            ['max_projector_per_day', 'Max Projector Shows / Day'],
            ['max_apt_per_day', 'Max APT Satsangs / Day'],
            ['max_total_per_day', 'Max Total Programmes / Day'],
            ['av_transfer_buffer_mins', 'AV Kit Transfer Buffer (mins)'],
            ['reservation_expiry_hours', 'Reservation Expiry (hours)'],
            ['sevarthi_weekly_warn_limit', 'Sevarthi Weekly Warning Limit'],
            ['sevarthi_consecutive_days_warn', 'Sevarthi Consecutive Days Warning'],
          ].map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`set-${key}`} className="block font-medium text-slate-700 mb-1">
                {label}
              </label>
              <input
                id={`set-${key}`}
                type="number"
                min={0}
                required
                value={settingsMap[key] || '0'}
                onChange={(e) => updateKey(key, e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-tabular"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold text-slate-900">WhatsApp Draft Templates</h2>
        <div className="space-y-4 text-xs">
          {[
            ['whatsapp_template_sevarthi', 'Individual Sevarthi Assignment Template'],
            ['whatsapp_template_daily', 'Combined Daily Schedule Template'],
            ['whatsapp_template_host', 'Host Confirmation Template'],
            ['whatsapp_template_apt_report', 'APT Satsang Attendance Report Template'],
          ].map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`set-${key}`} className="block font-medium text-slate-700 mb-1">
                {label}
              </label>
              <textarea
                id={`set-${key}`}
                rows={4}
                value={settingsMap[key] || ''}
                onChange={(e) => updateKey(key, e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              />
            </div>
          ))}
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-xs font-medium hover:bg-blue-800 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
