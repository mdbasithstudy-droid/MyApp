import './env.js';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import authRoutes from './routes/auth.js';
import activityRoutes from './routes/activities.js';
import occurrenceRoutes from './routes/occurrences.js';
import categoryRoutes from './routes/categories.js';
import expenseRoutes from './routes/expenses.js';
import financeRoutes from './routes/finance.js';
import statsRoutes from './routes/stats.js';
import settingsRoutes from './routes/settings.js';
import { ApiError } from './lib/http.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/activities', activityRoutes);
app.use('/api/occurrences', occurrenceRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/settings', settingsRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint not found.' }));

// Serve the built client in production if it exists (local single-server run).
const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

// Central error handler — never leak internals to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error('[server error]', err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

// Export the app for serverless platforms (Vercel) and local embeddings.
export default app;

// On Vercel the platform provides the HTTP listener; only listen for local dev.
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 4000;
  app.listen(PORT, () => {
    console.log(`API server listening on http://localhost:${PORT}`);
  });
}
