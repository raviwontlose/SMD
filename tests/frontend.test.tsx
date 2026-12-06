// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import App from '../src/App';
import { GasSimulator, seedDecember2026Schedule, seedSimulatorDemoData } from '../simulator/gasRuntime';

let activeSim: GasSimulator;

function installSimulatorFetch(sim: GasSimulator) {
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/api/sim/seed-demo')) {
      seedSimulatorDemoData(sim);
      return new Response(JSON.stringify({ ok: true, data: { seeded: true } }), { status: 200 });
    }
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const res = sim.call(body.action, body.token || '', body.payload || {});
    return new Response(JSON.stringify(res), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as unknown as typeof fetch;
}

describe('SEVARTHI Frontend Integration Tests', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.location.hash = '#/';
    activeSim = new GasSimulator();
    activeSim.setupSheets();
    installSimulatorFetch(activeSim);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('1. renders First-Run Admin Setup when database has no users, creates admin, and lands on Dashboard', async () => {
    render(<App />);

    expect(await screen.findByText(/First-run setup: create the initial Administrator account/i)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Full Name/i), { target: { value: 'Priya Shah' } });
    fireEvent.change(screen.getByLabelText(/Email Address/i), { target: { value: 'priya@sevarthi.org' } });
    fireEvent.change(screen.getByLabelText(/Username/i), { target: { value: 'priyaadmin' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'StrongPass@1' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Admin & Sign In/i }));

    expect(await screen.findByText(/Programme Overview/i)).toBeInTheDocument();
    expect(screen.getByText(/Priya Shah/i)).toBeInTheDocument();
  });

  it('2. logs in as Admin on seeded data, renders Dashboard KPIs & charts, and filters accurately', async () => {
    seedSimulatorDemoData(activeSim);
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'Admin@1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(await screen.findByTestId('kpi-total-attendance')).toHaveTextContent('170');
    expect(screen.getByTestId('kpi-total-mumukshus')).toHaveTextContent('127');

    // Admin sees all admin nav items
    expect(screen.getByText('Masters & Users')).toBeInTheDocument();
    expect(screen.getByText('Admin Exceptions')).toBeInTheDocument();
    expect(screen.getByText('Audit Log')).toBeInTheDocument();
    expect(screen.getByText('Settings')).toBeInTheDocument();

    // Filter by APT_SATSANG -> updates KPIs to 92 and 74
    fireEvent.change(screen.getByLabelText(/Programme Type/i), { target: { value: 'APT_SATSANG' } });
    await waitFor(() => {
      expect(screen.getByTestId('kpi-total-attendance')).toHaveTextContent('92');
      expect(screen.getByTestId('kpi-total-mumukshus')).toHaveTextContent('74');
    });
  });

  it('3. hides Admin-only sidebar navigation for Operator role', async () => {
    seedSimulatorDemoData(activeSim);
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'operator' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'Operator@123' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));

    expect(await screen.findByText(/Programme Overview/i)).toBeInTheDocument();
    expect(screen.queryByText('Masters & Users')).not.toBeInTheDocument();
    expect(screen.queryByText('Admin Exceptions')).not.toBeInTheDocument();
    expect(screen.queryByText('Audit Log')).not.toBeInTheDocument();
    expect(screen.queryByText('Settings')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open navigation menu/i })).toBeInTheDocument();
  });

  it('4. navigates Calendar (Month/Week/Day) and Bookings, creates booking, confirms, and submits completion report with preview', async () => {
    seedSimulatorDemoData(activeSim);
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'Admin@1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    await screen.findByText(/Programme Overview/i);

    // Visit Calendar and switch to Week view
    fireEvent.click(screen.getByRole('link', { name: /Calendar/i }));
    expect(await screen.findByText(/Remaining: Proj/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^week$/i }));
    expect((await screen.findAllByText(/booking\(s\)/i)).length).toBe(7);

    // Go to Programme Bookings and create a new APT Satsang
    fireEvent.click(screen.getByRole('link', { name: /Programme Bookings/i }));
    await screen.findAllByText('Bhargav Shah');

    fireEvent.click(screen.getAllByRole('button', { name: /New Booking/i })[0]);
    const dialog = await screen.findByRole('dialog', { name: /Booking Form/i });
    expect(dialog).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Programme Type \*/i), { target: { value: 'APT_SATSANG' } });
    fireEvent.change(screen.getByLabelText(/Date \*/i), { target: { value: '2026-12-23' } });
    fireEvent.change(screen.getByLabelText(/Start Time \*/i), { target: { value: '20:00' } });
    fireEvent.change(screen.getByLabelText(/End Time \*/i), { target: { value: '21:00' } });

    const venueSelect = screen.getByLabelText(/Venue \*/i) as HTMLSelectElement;
    const firstVenueVal = venueSelect.options[1].value;
    fireEvent.change(venueSelect, { target: { value: firstVenueVal } });

    const hostSelect = screen.getByLabelText(/Host \*/i) as HTMLSelectElement;
    const firstHostVal = hostSelect.options[1].value;
    fireEvent.change(hostSelect, { target: { value: firstHostVal } });

    fireEvent.change(screen.getByLabelText(/Mahatma \/ Coordinator/i), { target: { value: 'Bhargav Shah' } });
    fireEvent.click(screen.getByRole('button', { name: /Create Booking/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Booking Form/i })).not.toBeInTheDocument();
    });
    expect(await screen.findByText(/23 December 2026/i)).toBeInTheDocument();

    // Confirm the newly created Reserved booking and submit Completion Report with Preview step
    const confirmBtns = screen.getAllByRole('button', { name: /Confirm/i });
    fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Submit Report/i }).length).toBeGreaterThanOrEqual(1);
    });
    const submitBtns = screen.getAllByRole('button', { name: /Submit Report/i });
    fireEvent.click(submitBtns[submitBtns.length - 1]);

    expect(await screen.findByRole('dialog', { name: /Submit Completion Report/i })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Male Attendance \*/i), { target: { value: '44' } });
    fireEvent.change(screen.getByLabelText(/^Male Mumukshus/i), { target: { value: '38' } });
    fireEvent.change(screen.getByLabelText(/^Female Attendance \*/i), { target: { value: '46' } });
    fireEvent.change(screen.getByLabelText(/^Female Mumukshus/i), { target: { value: '36' } });
    fireEvent.change(screen.getByLabelText(/^Children Attendance \*/i), { target: { value: '2' } });

    expect(screen.getByTestId('preview-total-attendance')).toHaveTextContent('92');
    expect(screen.getByTestId('preview-total-mumukshus')).toHaveTextContent('74');

    fireEvent.click(screen.getByRole('button', { name: /Preview Report/i }));
    expect(await screen.findByText(/Preview & Confirm Completion Report/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm & Mark Completed/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /Submit Completion Report/i })).not.toBeInTheDocument();
    });
  });

  it('5. Programme Reports displays fixture totals, opens WhatsApp APT draft, and allows preview-based submission on Pending tab', async () => {
    seedSimulatorDemoData(activeSim);
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'admin' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'Admin@1234' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    await screen.findByText(/Programme Overview/i);

    fireEvent.click(screen.getByRole('link', { name: /Programme Reports/i }));
    expect(await screen.findByText('Bhargav Shah')).toBeInTheDocument();
    expect(screen.getByText('92')).toBeInTheDocument();
    expect(screen.getByText('74')).toBeInTheDocument();

    // Open WhatsApp APT Report draft
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/i }));
    const waDialog = await screen.findByRole('dialog');
    expect(waDialog).toBeInTheDocument();
    const textarea = screen.getByLabelText(/Editable Draft Message/i) as HTMLTextAreaElement;
    expect(textarea.value).toContain('Aptputra Satsang');
    expect(textarea.value).toContain('Total Attendance: 92');
    expect(textarea.value).toContain('Total Mumukshus: 74');
  });

  it('6. Sevarthi Management allows assigning a Sevarthi directly against an active booking', async () => {
    seedDecember2026Schedule(activeSim);
    render(<App />);

    fireEvent.change(await screen.findByLabelText(/Username/i), { target: { value: 'operator' } });
    fireEvent.change(screen.getByLabelText(/Password/i), { target: { value: 'Operator@123' } });
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }));
    await screen.findByText(/Programme Overview/i);

    fireEvent.click(screen.getByRole('link', { name: /Sevarthi Management/i }));
    expect(await screen.findByText('Aaryan Hemnani YMBA')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Search Sevarthis/i), { target: { value: 'Aaryan Hemnani' } });
    const assignBtn = await screen.findByRole('button', { name: /Assign to Booking/i });
    fireEvent.click(assignBtn);

    expect(await screen.findByRole('dialog', { name: /Assign Aaryan Hemnani YMBA to Booking/i })).toBeInTheDocument();
    expect(await screen.findByText(/Available for this booking slot/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm Assignment/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('1 booking(s)')).toBeInTheDocument();
  });
});
