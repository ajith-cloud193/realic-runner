/* Jointed 3D explorer plus movement physics and state machine. */
(function () {
  const U = TR.utils, C = TR.CONFIG;

  TR.Player = class {
    constructor(scene, effects) {
      this.effects = effects;
      this.root = new THREE.Group();
      this.buildModel();
      scene.add(this.root);
      this.reset();
    }

    buildModel() {
      const mat = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
      const skin = mat(0xc98a5b), shirt = mat(0xd9c79a), pants = mat(0x4a5236), boots = mat(0x3a2414, 0.6),
            leather = mat(0x7a4a22, 0.6), hair = mat(0x20140c), scarf = mat(0xb5341f), gold = mat(0xe0ae3c, 0.35);
      const mesh = (geo, m, parent, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(geo, m);
        o.position.set(x, y, z);
        o.castShadow = true;
        parent.add(o);
        return o;
      };
      const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
      const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 4, 10);

      this.body = group(this.root, 0, 0, 0);
      this.hips = group(this.body, 0, 0.92, 0);
      mesh(new THREE.BoxGeometry(0.4, 0.2, 0.26), pants, this.hips);
      mesh(new THREE.BoxGeometry(0.43, 0.09, 0.29), leather, this.hips, 0, 0.1, 0);
      mesh(new THREE.BoxGeometry(0.1, 0.08, 0.02), gold, this.hips, 0, 0.1, -0.15);

      this.torso = group(this.hips, 0, 0.1, 0);
      const chest = mesh(capsule(0.22, 0.28), shirt, this.torso, 0, 0.32, 0);
      chest.scale.set(1.08, 1, 0.75);
      mesh(new THREE.BoxGeometry(0.34, 0.4, 0.17), leather, this.torso, 0, 0.34, 0.22);     // backpack
      mesh(new THREE.BoxGeometry(0.36, 0.12, 0.19), boots, this.torso, 0, 0.52, 0.22);
      mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 8), scarf, this.torso, 0, 0.62, 0.22).rotation.z = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.11, 0.045, 8, 14), scarf, this.torso, 0, 0.62, 0).rotation.x = Math.PI / 2;
      this.tail = group(this.torso, 0.08, 0.62, 0.1);
      mesh(new THREE.BoxGeometry(0.11, 0.03, 0.42), scarf, this.tail, 0, 0, 0.22);

      this.head = group(this.torso, 0, 0.7, 0);
      mesh(new THREE.SphereGeometry(0.17, 16, 12), skin, this.head, 0, 0.13, 0);
      mesh(new THREE.SphereGeometry(0.18, 16, 12, 0, Math.PI * 2, 0, 1.9), hair, this.head, 0, 0.14, 0.015);
      mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 18), leather, this.head, 0, 0.24, 0);
      mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.15, 16), leather, this.head, 0, 0.32, 0);
      mesh(new THREE.CylinderGeometry(0.183, 0.19, 0.04, 16), boots, this.head, 0, 0.27, 0);
      [-0.06, 0.06].forEach(x => mesh(new THREE.SphereGeometry(0.022, 8, 6), hair, this.head, x, 0.14, -0.165));

      const arm = (side) => {
        const shoulder = group(this.torso, side * 0.31, 0.52, 0);
        mesh(capsule(0.085, 0.2), shirt, shoulder, 0, -0.14, 0);
        const elbow = group(shoulder, 0, -0.3, 0);
        mesh(capsule(0.065, 0.2), skin, elbow, 0, -0.14, 0);
        mesh(new THREE.SphereGeometry(0.075, 10, 8), leather, elbow, 0, -0.31, 0);
        return { shoulder, elbow };
      };
      const leg = (side) => {
        const hip = group(this.hips, side * 0.13, -0.04, 0);
        mesh(capsule(0.11, 0.24), pants, hip, 0, -0.2, 0);
        const knee = group(hip, 0, -0.43, 0);
        mesh(capsule(0.085, 0.22), pants, knee, 0, -0.17, 0);
        mesh(new THREE.BoxGeometry(0.17, 0.16, 0.19), boots, knee, 0, -0.34, 0);
        mesh(new THREE.BoxGeometry(0.17, 0.1, 0.3), boots, knee, 0, -0.4, -0.05);
        return { hip, knee };
      };
      this.armL = arm(-1); this.armR = arm(1);
      this.legL = leg(-1); this.legR = leg(1);
    }

    reset() {
      this.lane = 1;
      this.y = 0; this.vy = 0;
      this.state = 'idle';
      this.stateTime = 0;
      this.slideLeft = 0;
      this.jumpBuffer = 0;
      this.queuedSlide = false;
      this.phase = 0;
      this.dustTimer = 0;
      this.root.position.set(0, 0, 0);
      this.root.rotation.set(0, 0, 0);
      this.pose = TR.animations.idle(0);
      this.applyPose();
    }

    get x() { return this.root.position.x; }
    get alive() { return this.state !== 'hit' && this.state !== 'fall'; }
    get grounded() { return this.y <= 0.001; }
    /* vertical collision extent */
    get bounds() {
      const h = this.state === 'slide' ? C.player.slideHeight : C.player.standHeight;
      return { yMin: this.y, yMax: this.y + h };
    }

    setState(s) { if (this.state !== s) { this.state = s; this.stateTime = 0; } }
    start() { this.setState('run'); }

    move(dir) {
      if (!this.alive) return;
      const next = U.clamp(this.lane + dir, 0, 2);
      if (next !== this.lane) { this.lane = next; TR.audio.play('lane'); }
    }

    jump() {
      if (!this.alive) return;
      if (!this.grounded) { this.jumpBuffer = 0.16; return; }   // remember an early press
      this.vy = C.jumpVelocity;
      this.y = 0.002;
      this.queuedSlide = false;
      this.setState('jump');
      TR.audio.play('jump');
      this.effects.dust(this.x, 0.1, 0);
    }

    slide() {
      if (!this.alive) return;
      if (!this.grounded) { this.vy = Math.min(this.vy, -14); this.queuedSlide = true; return; }  // fast drop
      this.slideLeft = C.slideTime;
      this.setState('slide');
      TR.audio.play('slide');
    }

    crash() { this.setState('hit'); this.vy = 4; }
    fall() { this.setState('fall'); this.vy = 2; }

    update(dt, speed) {
      this.stateTime += dt;
      const targetX = C.lanes[this.lane];
      if (this.alive) this.root.position.x = U.damp(this.root.position.x, targetX, C.laneChangeRate, dt);

      if (this.state === 'fall') {
        this.vy -= C.gravity * dt;
        this.y = Math.max(-5, this.y + this.vy * dt);
      } else if (this.y > 0 || this.vy > 0) {
        this.vy -= C.gravity * dt;
        this.y += this.vy * dt;
        if (this.y <= 0) {
          this.y = 0; this.vy = 0;
          if (this.state === 'jump') {
            this.setState('run');
            for (let i = 0; i < 6; i++) this.effects.dust(this.x, 0.08, 0);
            if (this.queuedSlide) { this.queuedSlide = false; this.slide(); }
            else if (this.jumpBuffer > 0) this.jump();
          }
        }
      }
      this.jumpBuffer -= dt;
      if (this.state === 'slide') {
        this.slideLeft -= dt;
        this.dustTimer -= dt;
        if (this.dustTimer <= 0) { this.dustTimer = 0.04; this.effects.dust(this.x, 0.08, 0.2); }
        if (this.slideLeft <= 0) this.setState('run');
      }

      let target;
      if (this.state === 'run') {
        const before = Math.floor(this.phase / Math.PI);
        this.phase += dt * (7 + speed * 0.33);
        if (Math.floor(this.phase / Math.PI) !== before) { TR.audio.play('step'); this.effects.dust(this.x, 0.05, 0.1); }
        target = TR.animations.run(this.phase);
      } else if (this.state === 'jump') target = TR.animations.jump(this.vy);
      else if (this.state === 'slide') target = TR.animations.slide();
      else if (this.state === 'fall') target = TR.animations.fall(this.stateTime);
      else if (this.state === 'hit') target = TR.animations.hit(this.stateTime);
      else target = TR.animations.idle(this.stateTime);

      for (const k in target) this.pose[k] = U.damp(this.pose[k], target[k], 18, dt);
      this.applyPose();

      this.root.position.y = this.y;
      // lean into lane changes
      const lean = this.alive ? (targetX - this.root.position.x) : 0;
      this.root.rotation.z = -lean * 0.1;
      this.root.rotation.y = -lean * 0.18;
      this.tail.rotation.x = -0.15 + Math.sin(this.phase * 1.7) * 0.25;
    }

    applyPose() {
      const p = this.pose;
      this.hips.position.y = p.hipY;
      this.body.rotation.set(p.bodyX, 0, p.bodyZ);
      this.torso.rotation.set(p.torsoX, p.torsoY, 0);
      this.head.rotation.x = p.headX;
      this.armL.shoulder.rotation.set(p.armL, 0, p.armLz);
      this.armR.shoulder.rotation.set(p.armR, 0, p.armRz);
      this.armL.elbow.rotation.x = p.elbowL;
      this.armR.elbow.rotation.x = p.elbowR;
      this.legL.hip.rotation.x = p.legL;
      this.legR.hip.rotation.x = p.legR;
      this.legL.knee.rotation.x = p.kneeL;
      this.legR.knee.rotation.x = p.kneeR;
    }
  };
})();
