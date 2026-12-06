import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, UserPlus, LogIn, Database } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isSimulatorMode, seedSimulatorDemo, seedSimulatorSchedule } from '../services/api';
import { useToast } from '../components/Toast';

export function LoginPage() {
  const { needsBootstrap, login, bootstrapAdmin, refreshBootstrapStatus } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const simMode = isSimulatorMode();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = needsBootstrap
        ? await bootstrapAdmin({ name, username, email, password })
        : await login(username, password);
      if (res.ok) {
        showToast(needsBootstrap ? 'Administrator account created.' : 'Signed in successfully.', 'success');
        navigate('/dashboard');
      } else {
        setError(res.message || 'Authentication failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedSchedule = async () => {
    setSeeding(true);
    setError('');
    try {
      const ok = await seedSimulatorSchedule();
      if (ok) {
        await refreshBootstrapStatus();
        showToast('December 2026 schedule loaded (15 bookings). Sign in with admin / Admin@1234.', 'success');
        setUsername('admin');
        setPassword('Admin@1234');
      } else {
        setError('Unable to load December 2026 schedule.');
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    setError('');
    try {
      const ok = await seedSimulatorDemo();
      if (ok) {
        await refreshBootstrapStatus();
        showToast('Sample dataset loaded. Sign in with admin / Admin@1234 or operator / Operator@123.', 'success');
        setUsername('admin');
        setPassword('Admin@1234');
      } else {
        setError('Unable to load simulator dataset.');
      }
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
        <div className="mb-6">
          <p className="text-xs font-medium text-blue-700 mb-1">Programme &amp; Venue Management</p>
          <h1 className="font-display text-2xl font-bold text-slate-900">SEVARTHI</h1>
          <p className="text-sm text-slate-600 mt-1">
            {needsBootstrap
              ? 'First-run setup: create the initial Administrator account.'
              : 'Sign in with your operator or administrator credentials.'}
          </p>
        </div>

        {error && (
          <div role="alert" className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {needsBootstrap && (
            <>
              <div>
                <label htmlFor="setup-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <input
                  id="setup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rajesh Patel"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
                />
              </div>
              <div>
                <label htmlFor="setup-email" className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <input
                  id="setup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.org"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
                />
              </div>
            </>
          )}

          <div>
            <label htmlFor="login-username" className="block text-xs font-medium text-slate-700 mb-1">
              Username
            </label>
            <input
              id="login-username"
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter username"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-slate-700 mb-1">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              minLength={needsBootstrap ? 8 : 1}
              autoComplete={needsBootstrap ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={needsBootstrap ? 'Minimum 8 characters' : 'Enter password'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus-visible:outline-2 focus-visible:outline-blue-600"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 disabled:opacity-60 transition-colors"
          >
            {needsBootstrap ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            <span>
              {submitting
                ? 'Authenticating...'
                : needsBootstrap
                  ? 'Create Admin & Sign In'
                  : 'Sign In'}
            </span>
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            12-hour signed session · 5-attempt lockout
          </span>
        </div>

        {simMode && needsBootstrap && (
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
            <p className="text-xs text-slate-600">
              Local simulator active (no external Apps Script URL set). Create your first admin above or load a simulator dataset:
            </p>
            <button
              type="button"
              onClick={handleSeedSchedule}
              disabled={seeding}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-blue-300 bg-blue-50 hover:bg-blue-100 text-xs font-medium text-blue-900 transition-colors"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Loading...' : 'Load December 2026 Schedule (15 Bookings)'}</span>
            </button>
            <button
              type="button"
              onClick={handleSeedDemo}
              disabled={seeding}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 transition-colors"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Loading...' : 'Load Reference Fixture Dataset'}</span>
            </button>
          </div>
        )}

        {simMode && !needsBootstrap && (
          <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
            <p className="text-xs text-slate-600">
              Simulator pre-loaded with the December 2026 schedule (15 programmes across Sola &amp; Thaltej). Sign in as <span className="font-medium text-slate-900">admin</span> / <span className="font-medium text-slate-900">Admin@1234</span> or <span className="font-medium text-slate-900">operator</span> / <span className="font-medium text-slate-900">Operator@123</span>.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setUsername('admin');
                  setPassword('Admin@1234');
                }}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800"
              >
                Fill Admin Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setUsername('operator');
                  setPassword('Operator@123');
                }}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800"
              >
                Fill Operator Login
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
