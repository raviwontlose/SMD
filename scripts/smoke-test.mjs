#!/usr/bin/env node
/**
 * Live Deployment Smoke-Test Script for SEVARTHI Google Apps Script /exec endpoint.
 * Usage:
 *   APPS_SCRIPT_URL="https://script.google.com/macros/s/.../exec" \
 *   ADMIN_USER="admin" ADMIN_PASS="YourPassword" \
 *   node scripts/smoke-test.mjs
 */

const url = process.env.APPS_SCRIPT_URL || process.env.VITE_APPS_SCRIPT_URL;
const username = process.env.ADMIN_USER || '';
const password = process.env.ADMIN_PASS || '';

if (!url) {
  console.error('Missing APPS_SCRIPT_URL environment variable.');
  process.exit(1);
}

async function callGas(action, token = '', payload = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, payload }),
    redirect: 'follow',
  });
  const text = await res.text();
  return JSON.parse(text);
}

async function main() {
  console.log('1. Checking GET health endpoint...');
  const getRes = await fetch(url, { redirect: 'follow' });
  const getJson = await getRes.json();
  if (!getJson.ok) throw new Error('GET health failed');
  console.log('   OK:', getJson.data.status);

  console.log('2. Checking unauthenticated rejection on protected endpoint...');
  const unauth = await callGas('bookings.list', '', {});
  if (unauth.ok) throw new Error('Protected endpoint allowed unauthenticated request!');
  console.log('   OK: Rejected with', unauth.error?.code);

  console.log('3. Checking bootstrap status...');
  const boot = await callGas('auth.bootstrapStatus', '', {});
  console.log('   needsBootstrap:', boot.data?.needsBootstrap);

  if (username && password) {
    console.log('4. Signing in as', username, '...');
    const login = await callGas('auth.login', '', { username, password });
    if (!login.ok) throw new Error(`Login failed: ${login.error?.message}`);
    const token = login.data.token;
    console.log('   OK: Authenticated as', login.data.user.role);

    console.log('5. Verifying masters and dashboard aggregation...');
    const masters = await callGas('masters.getAll', token, {});
    const dash = await callGas('dashboard.get', token, { preset: 'ALL_TIME' });
    if (!masters.ok || !dash.ok) throw new Error('Protected endpoints failed');
    console.log('   OK: Venues:', masters.data.venues.length, '| Bookings:', dash.data.overview.total);
  } else {
    console.log('4-5. Skipped login checks (set ADMIN_USER and ADMIN_PASS to test authenticated endpoints).');
  }

  console.log('Smoke test completed successfully.');
}

main().catch((err) => {
  console.error('Smoke test failed:', err.message);
  process.exit(1);
});
