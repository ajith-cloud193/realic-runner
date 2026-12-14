/* DOM screens and HUD. */
(function () {
  const $ = (id) => document.getElementById(id);
  const screens = ['screen-start', 'screen-pause', 'screen-over'];
  let lastScore = -1;

  TR.ui = {
    init(handlers) {
      const bind = (id, fn) => $(id).addEventListener('click', (e) => {
        e.currentTarget.blur();           // so Space doesn't re-press the button
        TR.audio.unlock();
        fn();
      });
      bind('btn-start', handlers.start);
      bind('btn-pause', handlers.pause);
      bind('btn-resume', handlers.resume);
      bind('btn-restart-pause', handlers.restart);
      bind('btn-restart', handlers.restart);
      bind('btn-menu-pause', handlers.menu);
      bind('btn-menu-over', handlers.menu);
      bind('btn-sound', () => this.toggleSound());
      this.syncSound();
    },
    toggleSound() { TR.audio.toggleMute(); this.syncSound(); },
    syncSound() {
      $('btn-sound').classList.toggle('muted', TR.audio.muted);
      $('btn-sound').setAttribute('aria-pressed', String(TR.audio.muted));
    },
    show(name) {
      screens.forEach(id => $(id).classList.toggle('hidden', id !== name));
      if (name) gsap.fromTo($(name), { opacity: 0 }, { opacity: 1, duration: 0.35 });
    },
    hud(visible) { $('hud').classList.toggle('hidden', !visible); },
    setScore(score) {
      if (score === lastScore) return;
      lastScore = score;
      $('hud-score').textContent = score;
    },
    setCoins(n, bump) {
      $('hud-coins').textContent = n;
      if (!bump) return;
      const panel = $('hud-coins').parentElement;
      panel.classList.remove('bump'); void panel.offsetWidth; panel.classList.add('bump');
    },
    setBest(n) { $('hud-best').textContent = n; $('menu-best').textContent = n; },
    toast(text) {
      const el = $('toast');
      el.textContent = text;
      gsap.killTweensOf(el);
      gsap.fromTo(el, { opacity: 0, y: 20, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'back.out(2)' });
      gsap.to(el, { opacity: 0, y: -16, delay: 1.1, duration: 0.4 });
    },
    flash() { gsap.fromTo($('flash'), { opacity: 0.6 }, { opacity: 0, duration: 0.6 }); },
    gameOver(data) {
      $('over-reason').textContent = data.reason;
      $('over-coins').textContent = data.coins;
      $('over-distance').textContent = data.distance + ' m';
      $('over-best').textContent = data.best;
      $('over-newbest').classList.toggle('hidden', !data.newBest);
      const counter = { v: 0 };
      gsap.to(counter, { v: data.score, duration: 0.8, ease: 'power2.out', onUpdate: () => { $('over-score').textContent = Math.round(counter.v); } });
      this.show('screen-over');
      gsap.fromTo('#screen-over .stone-panel', { scale: 0.8, y: 30 }, { scale: 1, y: 0, duration: 0.45, ease: 'back.out(1.7)' });
    },
    onlineStatus(text) { $('over-online').textContent = text; },
    error(message) {
      const box = $('error-box');
      box.textContent = message;
      box.classList.remove('hidden');
    }
  };
})();
