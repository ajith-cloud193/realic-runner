/* Sign-in and leaderboard panels. All server text is inserted with textContent. */
(function () {
  const $ = (id) => document.getElementById(id);

  TR.online = {
    get open() { return !$('screen-account').classList.contains('hidden') || !$('screen-board').classList.contains('hidden'); },

    async init() {
      $('btn-account').addEventListener('click', (e) => { e.currentTarget.blur(); this.showAccount(); });
      $('btn-board').addEventListener('click', (e) => { e.currentTarget.blur(); this.showBoard(); });
      document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => this.close()));
      $('account-form').addEventListener('submit', (e) => { e.preventDefault(); this.submit(e.submitter?.value || 'login'); });
      $('btn-signout').addEventListener('click', async () => { await TR.api.signOut(); this.close(); });
      window.addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.open) this.close(); });
      TR.api.onChange = () => this.refresh();
      if (await TR.api.init()) {
        $('online-bar').classList.remove('hidden');
        this.refresh();
      }
    },

    refresh() { $('btn-account').textContent = TR.api.user || 'Sign in'; },

    close() {
      $('screen-account').classList.add('hidden');
      $('screen-board').classList.add('hidden');
      $('account-password').value = '';
    },

    async showAccount() {
      const signedIn = !!TR.api.user;
      $('account-error').textContent = '';
      $('account-title').textContent = signedIn ? TR.api.user : 'Sign in';
      $('account-form').classList.toggle('hidden', signedIn);
      $('account-profile').classList.toggle('hidden', !signedIn);
      $('screen-account').classList.remove('hidden');
      if (!signedIn) return;
      try {
        const me = await TR.api.me();
        $('me-best').textContent = me.best;
        $('me-runs').textContent = me.runs;
        $('me-coins').textContent = me.totalCoins;
      } catch (e) {
        if (!TR.api.user) return this.showAccount();
        $('account-error').textContent = e.message;
      }
    },

    async submit(mode) {
      const buttons = $('account-form').querySelectorAll('button');
      buttons.forEach(b => { b.disabled = true; });
      $('account-error').textContent = '';
      try {
        await TR.api.signIn(mode, $('account-username').value.trim(), $('account-password').value);
        this.close();
      } catch (e) {
        $('account-error').textContent = e.message;
      } finally {
        buttons.forEach(b => { b.disabled = false; });
      }
    },

    async showBoard() {
      const list = $('board-list'), note = $('board-note');
      list.replaceChildren();
      note.textContent = 'Loading...';
      $('screen-board').classList.remove('hidden');
      try {
        const { entries } = await TR.api.leaderboard();
        note.textContent = entries.length ? '' : 'No scores yet. Sign in and set the first one.';
        list.replaceChildren(...entries.map((entry) => {
          const li = document.createElement('li');
          const name = document.createElement('span'), score = document.createElement('b');
          name.textContent = entry.username;
          score.textContent = entry.score;
          if (entry.username === TR.api.user) li.className = 'me';
          li.append(name, score);
          return li;
        }));
      } catch (e) {
        note.textContent = e.message;
      }
    }
  };
})();
