import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GasSimulator, seedDecember2026Schedule, seedSimulatorDemoData } from './simulator/gasRuntime';

const PORT = 3000;

async function startServer() {
  const app = express();
  app.use(express.text({ type: ['text/plain', 'application/json'], limit: '2mb' }));

  // Local Apps Script & Google Sheets Simulator pre-loaded with December 2026 schedule
  let simulator = new GasSimulator();
  seedDecember2026Schedule(simulator);

  app.get('/api/sim', (_req, res) => {
    const result = simulator.doGet();
    res.json(result);
  });

  app.post('/api/sim', (req, res) => {
    try {
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      const parsed = JSON.parse(raw || '{}');
      const action = String(parsed.action || '');
      const token = parsed.token ? String(parsed.token) : '';
      const payload = parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {};
      const result = simulator.call(action, token, payload);
      res.json(result);
    } catch {
      res.status(400).json({ ok: false, error: { code: 'BAD_REQUEST', message: 'Invalid simulator payload.' } });
    }
  });

  app.post('/api/sim/seed-schedule', (_req, res) => {
    simulator = new GasSimulator();
    seedDecember2026Schedule(simulator);
    res.json({ ok: true, data: { seeded: true, dataset: 'december-2026' } });
  });

  app.post('/api/sim/seed-demo', (_req, res) => {
    simulator = new GasSimulator();
    seedSimulatorDemoData(simulator);
    res.json({ ok: true, data: { seeded: true, dataset: 'demo' } });
  });

  app.post('/api/sim/reset', (_req, res) => {
    simulator = new GasSimulator();
    simulator.setupSheets();
    res.json({ ok: true, data: { reset: true } });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SEVARTHI server listening on http://localhost:${PORT}`);
  });
}

startServer();
