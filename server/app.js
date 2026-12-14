/* REST API + static hosting of the game. */
const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const { promisify } = require('node:util');
const openDatabase = require('./db');

const scrypt = promisify(crypto.scrypt);
const GAME_DIR = path.join(__dirname, '..');
const SESSION_MS = 30 * 24 * 3600 * 1000;
const RUN_MS = 6 * 3600 * 1000;
const MAX_SPEED = 32;          // must match speed.max in config.js
const COIN_VALUE = 10;         // must match coinValue in config.js
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/* Only these files are public. The server folder (and database) is never served. */
const PUBLIC_FILES = ['index.html', 'style.css', 'config.js', 'utils.js', 'audio.js', 'ui.js', 'animations.js',
  'effects.js', 'environment.js', 'player.js', 'obstacles.js', 'collectibles.js', 'camera.js', 'controls.js',
  'api.js', 'online.js', 'game.js', 'main.js'];

function rateLimit(max, windowMs) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    if (hits.size > 5000) hits.clear();
    let h = hits.get(req.ip);
    if (!h || now > h.reset) hits.set(req.ip, h = { count: 0, reset: now + windowMs });
    if (++h.count > max) return res.status(429).json({ error: 'Too many attempts. Wait a minute and try again.' });
    next();
  };
}

module.exports = function createApp({ dbFile, now = Date.now } = {}) {
  const db = openDatabase(dbFile);
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.use('/api', express.json({ limit: '2kb' }), (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const userStats = (id) => db.prepare(`
    SELECT COALESCE(MAX(score), 0) AS best, COUNT(finished_at) AS runs, COALESCE(SUM(coins), 0) AS totalCoins
    FROM runs WHERE user_id = ?`).get(id);

  function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now());
    db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha256(token), userId, now() + SESSION_MS);
    return token;
  }

  function auth(req, res, next) {
    const token = (req.get('authorization') || '').replace(/^Bearer /, '');
    const user = token && db.prepare(`
      SELECT users.id, users.username FROM sessions JOIN users ON users.id = sessions.user_id
      WHERE token_hash = ? AND expires_at > ?`).get(sha256(token), now());
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    req.user = user;
    req.token = token;
    next();
  }

  function credentials(req, res) {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || !/^[A-Za-z0-9_]{3,16}$/.test(username)) {
      res.status(400).json({ error: 'Username: 3 to 16 letters, numbers or underscores.' });
    } else if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
      res.status(400).json({ error: 'Password: 8 to 100 characters.' });
    } else return { username, password };
    return null;
  }

  const limiter = rateLimit(20, 60000);

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.post('/api/register', limiter, async (req, res) => {
    const c = credentials(req, res);
    if (!c) return;
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = (await scrypt(c.password, salt, 64)).toString('hex');
    try {
      const { lastInsertRowid } = db.prepare('INSERT INTO users (username, salt, hash, created_at) VALUES (?, ?, ?, ?)')
        .run(c.username, salt, hash, now());
      res.status(201).json({ username: c.username, token: createSession(Number(lastInsertRowid)) });
    } catch (e) {
      if (/UNIQUE/.test(e.message)) return res.status(409).json({ error: 'That username is taken.' });
      throw e;
    }
  });

  app.post('/api/login', limiter, async (req, res) => {
    const c = credentials(req, res);
    if (!c) return;
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(c.username);
    const hash = await scrypt(c.password, user ? user.salt : 'no-such-user', 64);
    if (!user || !crypto.timingSafeEqual(hash, Buffer.from(user.hash, 'hex'))) {
      return res.status(401).json({ error: 'Wrong username or password.' });
    }
    res.json({ username: user.username, token: createSession(user.id) });
  });

  app.post('/api/logout', auth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(req.token));
    res.json({ ok: true });
  });

  app.get('/api/me', auth, (req, res) => res.json({ username: req.user.username, ...userStats(req.user.id) }));

  app.post('/api/runs', auth, (req, res) => {
    db.prepare('DELETE FROM runs WHERE finished_at IS NULL AND started_at < ?').run(now() - RUN_MS);
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO runs (id, user_id, started_at) VALUES (?, ?, ?)').run(id, req.user.id, now());
    res.status(201).json({ runId: id });
  });

  /* The server computes the score and rejects results that are physically impossible. */
  app.post('/api/runs/:id/finish', auth, (req, res) => {
    const { distance, coins } = req.body || {};
    if (!Number.isInteger(distance) || !Number.isInteger(coins) || distance < 0 || coins < 0) {
      return res.status(400).json({ error: 'distance and coins must be whole numbers.' });
    }
    const run = db.prepare('SELECT * FROM runs WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
    if (!run) return res.status(404).json({ error: 'Run not found.' });
    if (run.finished_at !== null) return res.status(409).json({ error: 'Run already submitted.' });
    const seconds = (now() - run.started_at) / 1000;
    if (now() - run.started_at > RUN_MS || distance > seconds * MAX_SPEED + 20 || coins > distance / 1.2 + 10) {
      return res.status(422).json({ error: 'Score rejected.' });
    }
    const score = distance + coins * COIN_VALUE;
    db.prepare('UPDATE runs SET finished_at = ?, distance = ?, coins = ?, score = ? WHERE id = ?')
      .run(now(), distance, coins, score, run.id);
    const { best } = userStats(req.user.id);
    const { above } = db.prepare(
      'SELECT COUNT(*) AS above FROM (SELECT MAX(score) AS s FROM runs GROUP BY user_id) WHERE s > ?').get(best);
    res.json({ score, best, rank: above + 1 });
  });

  app.get('/api/leaderboard', (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const entries = db.prepare(`
      SELECT users.username, MAX(runs.score) AS score
      FROM runs JOIN users ON users.id = runs.user_id
      WHERE runs.score IS NOT NULL
      GROUP BY users.id ORDER BY score DESC, MIN(runs.finished_at) LIMIT ?`).all(limit);
    res.json({ entries });
  });

  app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown endpoint.' }));

  // --- the game itself ---
  app.use('/libs', express.static(path.join(GAME_DIR, 'libs')));
  app.use('/assets', express.static(path.join(GAME_DIR, 'assets')));
  app.get('/', (req, res) => res.sendFile(path.join(GAME_DIR, 'index.html')));
  PUBLIC_FILES.forEach(f => app.get('/' + f, (req, res) => res.sendFile(path.join(GAME_DIR, f))));

  app.use((req, res) => res.status(404).send('Not found'));
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Server error.' : 'Bad request.' });
  });

  app.locals.db = db;
  return app;
};
