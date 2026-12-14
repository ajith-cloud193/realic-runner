
/* Talks to the backend. Stays switched off when the game is opened as a plain file. */
(function () {
  const TOKEN_KEY = 'relicRunner.token';
  let token = TR.store.get(TOKEN_KEY, '') || null;

  async function request(method, url, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch('/api' + url, {
        method,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
        body: body && JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 && url !== '/login') TR.api.forget();
      if (!res.ok) throw new Error(data.error || 'Request failed.');
      return data;
    } catch (e) {
      if (e.name === 'AbortError' || e.name === 'TypeError') throw new Error('Cannot reach the server.');
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  TR.api = {
    online: false,
    user: null,
    onChange: () => {},

    async init() {
      if (!/^https?:$/.test(location.protocol)) return false;
      try { this.online = (await request('GET', '/health')).ok === true; } catch (e) { this.online = false; }
      if (this.online && token) {
        try { this.user = (await request('GET', '/me')).username; } catch (e) { /* expired or unreachable */ }
      }
      return this.online;
    },

    async signIn(mode, username, password) {
      const data = await request('POST', mode === 'register' ? '/register' : '/login', { username, password });
      token = data.token;
      this.user = data.username;
      TR.store.set(TOKEN_KEY, token);
      this.onChange();
    },

    async signOut() {
      try { await request('POST', '/logout'); } catch (e) { /* sign out locally anyway */ }
      this.forget();
    },

    forget() {
      token = null;
      this.user = null;
      TR.store.set(TOKEN_KEY, '');
      this.onChange();
    },

    /* Resolves to a run id, or null for guests / offline play. */
    startRun() {
      if (!this.online || !this.user) return Promise.resolve(null);
      return request('POST', '/runs').then(d => d.runId, () => null);
    },
    finishRun(runId, distance, coins) { return request('POST', `/runs/${runId}/finish`, { distance, coins }); },
    leaderboard() { return request('GET', '/leaderboard?limit=10'); },
    me() { return request('GET', '/me'); }
  };
})();
