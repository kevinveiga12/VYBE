import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import authRoutes from './routes/auth.js';
import socialRoutes from './routes/social.js';
import adminRoutes from './routes/admin.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'vybe', version: '1.0.0' }));

app.use('/api/auth', authRoutes);
app.use('/api', socialRoutes);
app.use('/api/admin', adminRoutes);

// Bootstrap do administrador principal: só funciona com VYBE_ADMIN_BOOTSTRAP_TOKEN definido
app.post('/api/bootstrap/admin', (req, res) => {
  const token = process.env.VYBE_ADMIN_BOOTSTRAP_TOKEN;
  if (!token) return res.status(503).json({ error: 'Bootstrap não configurado' });
  if (req.headers['x-bootstrap-token'] !== token) return res.status(403).json({ error: 'Token inválido' });
  const email = (process.env.VYBE_ADMIN_EMAIL || 'veigakevin71@gmail.com').toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'Cadastre primeiro a conta com este e-mail' });
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user.id);
  res.json({ ok: true, userId: user.id });
});

// Servir o frontend buildado (web/dist) quando existir
const dist = path.join(__dirname, '..', '..', 'web', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('[vybe] erro:', err.message);
  res.status(500).json({ error: 'Erro interno' });
});

const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => console.log(`[vybe] rodando na porta ${PORT}`));
}

export default app;
