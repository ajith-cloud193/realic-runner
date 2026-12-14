/* Game states, scoring, difficulty and the main loop. */
(function () {
  const U = TR.utils, C = TR.CONFIG;
  const STEP = 1 / 60;

  TR.Game = class {
    constructor(canvas) {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      this.pixelRatio = Math.min(window.devicePixelRatio || 1, C.quality.pixelRatio);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      this.scene = new THREE.Scene();
      this.rig = new TR.CameraRig();
      this.effects = new TR.Effects(this.scene);
      this.env = new TR.Environment(this.scene, this.effects);
      this.player = new TR.Player(this.scene, this.effects);
      this.obstacles = new TR.Obstacles(this.scene, this.env, this.effects);
      this.coinField = new TR.Coins(this.scene, this.effects);

      this.best = Number(TR.store.get(C.storage.best, 0)) || 0;
      this.state = 'menu';

      TR.ui.init({
        start: () => this.start(),
        pause: () => this.pause(),
        resume: () => this.resume(),
        restart: () => this.restart(),
        menu: () => this.toMenu()
      });
      this.controls = new TR.Controls((a) => this.input(a));

      window.addEventListener('resize', () => this.resize());
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(); });
      window.addEventListener('blur', () => this.pause());
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.pause(); });

      this.resize();
      this.toMenu();
      TR.online.init();
      this.last = performance.now();
      this.slowFrames = 0;
      this.frame = this.frame.bind(this);
      requestAnimationFrame(this.frame);
    }

    resize() {
      const w = window.innerWidth, h = window.innerHeight;
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(w, h, false);
      this.rig.resize(w, h);
      this.effects.resize(h * this.pixelRatio);
    }

    resetRun() {
      gsap.globalTimeline.resume();
      this.env.reset();
      this.effects.clear();
      this.coinField.reset();
      this.obstacles.reset();
      this.player.reset();
      this.speed = C.speed.start;
      this.distance = 0;
      this.coins = 0;
      this.overTimer = 0;
      this.milestone = 500;
      this.acc = 0;
      TR.ui.setCoins(0);
      TR.ui.setScore(0);
      TR.ui.setBest(this.best);
    }

    get score() { return Math.floor(this.distance) + this.coins * C.coinValue; }

    toMenu() {
      this.resetRun();
      this.state = 'menu';
      this.speed = 0;
      this.rig.toMenu();
      TR.audio.stopMusic();
      TR.ui.hud(false);
      TR.ui.show('screen-start');
    }

    start() {
      if (this.state === 'playing') return;
      TR.audio.unlock();
      TR.audio.resume();
      this.resetRun();
      this.state = 'playing';
      this.run = TR.api.startRun();         // server notes when this run began
      this.player.start();
      this.rig.toChase();
      TR.audio.startMusic();
      TR.ui.show(null);
      TR.ui.hud(true);
      TR.ui.toast('Run!');
    }

    restart() {
      this.state = 'menu';
      TR.audio.stopMusic();
      this.start();
      this.rig.snapChase();
    }

    pause() {
      if (this.state !== 'playing') return;
      this.state = 'paused';
      gsap.globalTimeline.pause();
      TR.ui.show('screen-pause');
      gsap.globalTimeline.resume();          // UI fade still needs to run
      TR.audio.pause();
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this.last = performance.now();
      TR.audio.resume();
      TR.ui.show(null);
    }

    input(action) {
      if (action === 'mute') { TR.ui.toggleSound(); return; }
      if (action === 'pause') { if (this.state === 'paused') this.resume(); else this.pause(); return; }
      if (TR.online.open) return;           // a panel is covering the game
      if (action === 'confirm') {
        if (this.state === 'menu') this.start();
        else if (this.state === 'paused') this.resume();
        else if (this.state === 'over') this.restart();
        return;
      }
      if (this.state !== 'playing') return;
      if (action === 'left') this.player.move(-1);
      else if (action === 'right') this.player.move(1);
      else if (action === 'up') this.player.jump();
      else if (action === 'down') this.player.slide();
    }

    crash(obstacle) {
      this.state = 'dying';
      this.reason = TR.OBSTACLE_TYPES[obstacle.type].reason;
      this.overTimer = 1.35;
      if (obstacle.type === 'gap') {
        this.player.fall();
        TR.audio.play('fall');
        this.speed *= 0.25;
      } else {
        this.player.crash();
        TR.audio.play('crash');
        this.effects.burst(this.player.x, 1, -0.3, [1, 0.5, 0.2], 30, 5);
        this.rig.punch(0.35);
        TR.ui.flash();
        this.speed = -3;                 // bounce back
        if (navigator.vibrate) navigator.vibrate(180);
      }
    }

    finish() {
      this.state = 'over';
      this.speed = 0;
      const score = this.score, newBest = score > this.best;
      if (newBest) { this.best = score; TR.store.set(C.storage.best, score); }
      TR.ui.setBest(this.best);
      TR.ui.hud(false);
      TR.audio.stopMusic();
      TR.audio.play('over');
      TR.ui.gameOver({ score, coins: this.coins, distance: Math.floor(this.distance), best: this.best, newBest, reason: this.reason });
      this.submitScore(this.run, Math.floor(this.distance), this.coins);
    }

    async submitScore(run, distance, coins) {
      TR.ui.onlineStatus('');
      if (!TR.api.online) return;
      if (!TR.api.user) return TR.ui.onlineStatus('Sign in from the main menu to join the leaderboard.');
      TR.ui.onlineStatus('Saving score...');
      let message;
      try {
        const id = await run;
        if (!id) throw new Error('This run was not registered.');
        const result = await TR.api.finishRun(id, distance, coins);
        message = `Saved. Your global rank is #${result.rank}.`;
      } catch (e) {
        message = 'Score not saved: ' + e.message;
      }
      if (this.run === run) TR.ui.onlineStatus(message);   // ignore replies for older runs
    }

    update(dt) {
      if (this.state === 'paused') return;
      let scroll = 0;
      if (this.state === 'playing') {
        this.speed = Math.min(C.speed.max, this.speed + C.speed.accel * dt);
        scroll = this.speed * dt;
        this.distance += scroll;
      } else if (this.state === 'dying') {
        this.speed = U.damp(this.speed, 0, 6, dt);
        scroll = this.speed * dt;
        this.overTimer -= dt;
        if (this.overTimer <= 0) this.finish();
      }

      this.env.update(dt, scroll);
      this.player.update(dt, this.speed);
      this.obstacles.update(dt, scroll);
      const got = this.coinField.update(dt, scroll, this.player);
      if (got) {
        this.coins += got;
        TR.audio.play('coin');
        TR.ui.setCoins(this.coins, true);
      }

      if (this.state === 'playing') {
        const difficulty = U.clamp((this.speed - C.speed.start) / (C.speed.max - C.speed.start), 0, 1);
        this.obstacles.spawn(this.speed, difficulty, (z, items, spacing) => this.coinField.fillRow(z, items, spacing));
        const hit = this.obstacles.check(this.player);
        if (hit) this.crash(hit);
        TR.ui.setScore(this.score);
        if (this.distance >= this.milestone) { TR.ui.toast(this.milestone + ' m!'); this.milestone += 500; }
      }

      this.effects.update(dt, scroll);
      this.rig.update(dt, this.player, this.speed);
    }

    /* Fixed-size sub-steps keep physics identical on slow and fast screens. */
    frame(now) {
      requestAnimationFrame(this.frame);
      const elapsed = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (elapsed <= 0) return;
      let left = elapsed;
      while (left > 0.0001) {
        const dt = Math.min(STEP, left);
        this.update(dt);
        left -= dt;
      }
      this.renderer.render(this.scene, this.rig.camera);
      this.watchPerformance(elapsed);
    }

    /* Lower resolution automatically on weak phones. */
    watchPerformance(elapsed) {
      if (this.state !== 'playing') return;
      this.slowFrames = elapsed > 1 / 40 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1);
      if (this.slowFrames > 90 && this.pixelRatio > 0.8) {
        this.pixelRatio = Math.max(0.8, this.pixelRatio - 0.25);
        this.slowFrames = 0;
        this.resize();
      }
    }
  };
})();
