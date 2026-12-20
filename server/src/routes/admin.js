import express from 'express';
import { db } from '../db.js';
import { authRequired, adminRequired, publicUser } from '../auth.js';

const router = express.Router();
router.use(authRequired, adminRequired);

function log(adminId, action, target, details) {
  db.prepare('INSERT INTO admin_logs (admin_id, action, target, details) VALUES (?, ?, ?, ?)').run(adminId, action, target, details);
}

router.get('/stats', (req, res) => {
  const stats = {
    users: db.prepare('SELECT COUNT(*) c FROM users').get().c,
    teens: db.prepare("SELECT COUNT(*) c FROM users WHERE environment = 'teen'").get().c,
    adults: db.prepare("SELECT COUNT(*) c FROM users WHERE environment = 'adult'").get().c,
    premium: db.prepare('SELECT COUNT(*) c FROM users WHERE premium = 1').get().c,
    openReports: db.prepare("SELECT COUNT(*) c FROM reports WHERE status = 'open'").get().c,
    posts: db.prepare('SELECT COUNT(*) c FROM posts').get().c,
    groups: db.prepare('SELECT COUNT(*) c FROM groups').get().c,
    events: db.prepare('SELECT COUNT(*) c FROM events').get().c,
  };
  res.json({ stats });
});

router.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim();
  const rows = q
    ? db.prepare('SELECT * FROM users WHERE email LIKE ? OR display_name LIKE ? ORDER BY id DESC LIMIT 100').all(`%${q}%`, `%${q}%`)
    : db.prepare('SELECT * FROM users ORDER BY id DESC LIMIT 100').all();
  res.json({ users: rows.map(u => ({ ...publicUser(u), email: u.email, status: u.status })) });
});

router.post('/users/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!['active', 'suspended', 'banned'].includes(status)) return res.status(400).json({ error: 'Status inválido' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!target) return res.status(404).json({ error: 'Usuário não encontrado' });
  if (target.role === 'admin' && status !== 'active') return res.status(403).json({ error: 'Não é possível suspender um administrador' });
  db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, target.id);
  log(req.user.id, 'user_status', `user:${target.id}`, status);
  res.json({ ok: true });
});

router.post('/users/:id/premium', (req, res) => {
  const { premium, until } = req.body || {};
  db.prepare('UPDATE users SET premium = ?, premium_until = ? WHERE id = ?').run(premium ? 1 : 0, until || null, req.params.id);
  log(req.user.id, 'user_premium', `user:${req.params.id}`, String(!!premium));
  res.json({ ok: true });
});

router.get('/reports', (req, res) => {
  const rows = db.prepare('SELECT * FROM reports ORDER BY id DESC LIMIT 200').all();
  res.json({ reports: rows });
});

router.post('/reports/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!['open', 'reviewing', 'resolved', 'dismissed'].includes(status)) return res.status(400).json({ error: 'Status inválido' });
  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
  log(req.user.id, 'report_status', `report:${req.params.id}`, status);
  res.json({ ok: true });
});

router.get('/logs', (req, res) => {
  const rows = db.prepare('SELECT * FROM admin_logs ORDER BY id DESC LIMIT 200').all();
  res.json({ logs: rows });
});

export default router;
