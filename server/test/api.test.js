const test = require('node:test');
const assert = require('node:assert');
const createApp = require('../app');

test('API', async (t) => {
  let clock = 1_000_000;
  const app = createApp({ dbFile: ':memory:', now: () => clock });
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body, token) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: body && (typeof body === 'string' ? body : JSON.stringify(body))
    });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch (e) { data = text; }
    return { status: res.status, data };
  };
  let token;

  await t.test('register and validate input', async () => {
    assert.equal((await call('POST', '/api/register', { username: 'a', password: 'password123' })).status, 400);
    assert.equal((await call('POST', '/api/register', { username: 'ajith', password: 'short' })).status, 400);
    const ok = await call('POST', '/api/register', { username: 'ajith', password: 'password123' });
    assert.equal(ok.status, 201);
    token = ok.data.token;
    assert.equal((await call('POST', '/api/register', { username: 'AJITH', password: 'password123' })).status, 409);
    assert.equal((await call('POST', '/api/register', '{bad json')).status, 400);
    const row = app.locals.db.prepare('SELECT * FROM users').get();
    assert.ok(!JSON.stringify(row).includes('password123'), 'password must not be stored in plain text');
  });

  await t.test('login', async () => {
    assert.equal((await call('POST', '/api/login', { username: 'ajith', password: 'wrongpass1' })).status, 401);
    assert.equal((await call('POST', '/api/login', { username: 'nobody', password: 'wrongpass1' })).status, 401);
    assert.equal((await call('POST', '/api/login', { username: 'Ajith', password: 'password123' })).status, 200);
  });

  await t.test('runs: scoring, cheating, leaderboard', async () => {
    assert.equal((await call('POST', '/api/runs')).status, 401);
    const { runId } = (await call('POST', '/api/runs', {}, token)).data;
    clock += 10_000;
    const finish = (body, id = runId) => call('POST', `/api/runs/${id}/finish`, body, token);
    assert.equal((await finish({ distance: 99999, coins: 0 })).status, 422);
    assert.equal((await finish({ distance: 100, coins: 5000 })).status, 422);
    assert.equal((await finish({ distance: -1, coins: 0 })).status, 400);
    assert.deepEqual((await finish({ distance: 150, coins: 12 })).data, { score: 270, best: 270, rank: 1 });
    assert.equal((await finish({ distance: 150, coins: 12 })).status, 409);
    assert.deepEqual((await call('GET', '/api/leaderboard')).data.entries, [{ username: 'ajith', score: 270 }]);
    assert.equal((await call('GET', '/api/me', null, token)).data.totalCoins, 12);
  });

  await t.test('private files are not served', async () => {
    for (const url of ['/server/app.js', '/server/data.db', '/libs/../server/app.js', '/libs/%2e%2e/server/app.js', '/README.md']) {
      assert.equal((await call('GET', url)).status, 404, url);
    }
    assert.equal((await call('GET', '/')).status, 200);
  });

  await t.test('logout and expiry', async () => {
    await call('POST', '/api/logout', {}, token);
    assert.equal((await call('GET', '/api/me', null, token)).status, 401);
    const fresh = (await call('POST', '/api/login', { username: 'ajith', password: 'password123' })).data.token;
    clock += 31 * 24 * 3600 * 1000;
    assert.equal((await call('GET', '/api/me', null, fresh)).status, 401);
  });
});
