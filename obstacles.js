/* Obstacle models, pooled spawning with fair patterns, and collision detection. */
(function () {
  const U = TR.utils, C = TR.CONFIG;

  /* hw = half width, hd = half depth, yMin/yMax = solid vertical range.
     'pass' says how to get past: jump, slide, or none (change lane). */
  const TYPES = TR.OBSTACLE_TYPES = {
    block:   { hw: 0.85, hd: 0.55, yMin: 0,    yMax: 1.05, pass: 'jump',  reason: 'You ran into a stone block.' },
    barrier: { hw: 1.0,  hd: 0.2,  yMin: 1.05, yMax: 2.5,  pass: 'slide', reason: 'You hit a wooden barrier. Slide under those.' },
    fire:    { hw: 0.8,  hd: 0.45, yMin: 0,    yMax: 0.8,  pass: 'jump',  reason: 'You ran into the fire.' },
    pillar:  { hw: 0.7,  hd: 0.6,  yMin: 0,    yMax: 5,    pass: 'none',  reason: 'You crashed into an ancient pillar.' },
    rock:    { hw: 0.75, hd: 0.6,  yMin: 0,    yMax: 2.2,  pass: 'none',  reason: 'A rolling rock flattened you.' },
    gap:     { hw: 4,    hd: 1.45, yMin: -9,   yMax: 0.02, pass: 'jump',  reason: 'You fell from the broken bridge.' }
  };

  function geometry(type) {
    const b = new U.Builder();
    if (type === 'block') {
      b.box(1.7, 1, 1.1, 0x9a917a, 0, 0.5, 0);
      b.box(1.8, 0.14, 1.2, 0x6e684f, 0, 1.0, 0);
      b.box(0.9, 0.4, 0.06, 0xd1a03a, 0, 0.55, 0.57);
      b.add(new THREE.IcosahedronGeometry(0.3, 0), 0x47772f, -0.6, 1.05, 0.2, 0, 0, 0, 1.3, .4, 1.3);
    } else if (type === 'barrier') {
      [-1.02, 1.02].forEach(x => b.cyl(0.11, 0.14, 2.6, 7, 0x5b3a1c, x, 1.3, 0));
      b.cyl(0.24, 0.24, 2.3, 9, 0x8a5a2b, 0, 1.35, 0, 0, 0, Math.PI / 2);
      b.cyl(0.17, 0.17, 2.3, 9, 0x76481f, 0, 1.95, 0, 0, 0, Math.PI / 2);
      for (let x = -0.8; x <= 0.81; x += 0.4) b.cyl(0, 0.09, 0.28, 5, 0xd8cba2, x, 1.05, 0, Math.PI, 0, 0);
      [-0.55, 0.55].forEach(x => b.box(0.12, 0.95, 0.52, 0xb5341f, x, 1.65, 0));
    } else if (type === 'fire') {
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        b.add(new THREE.DodecahedronGeometry(0.2, 0), 0x4c473a, Math.cos(a) * 0.72, 0.12, Math.sin(a) * 0.42);
      }
      b.cyl(0.11, 0.11, 1.3, 6, 0x3a2312, 0, 0.18, 0, 0, 0.5, Math.PI / 2);
      b.cyl(0.11, 0.11, 1.3, 6, 0x3a2312, 0, 0.26, 0, 0, -0.5, Math.PI / 2);
      b.box(1.1, 0.06, 0.6, 0xff6a14, 0, 0.06, 0);
    } else if (type === 'pillar') {
      b.box(1.4, 0.4, 1.3, 0x6e684f, 0, 0.2, 0);
      b.cyl(0.52, 0.6, 3.4, 9, 0xb0a580, 0, 2.0, 0);
      [1, 2.2, 3.4].forEach(y => b.cyl(0.66, 0.66, 0.18, 9, 0xd1a03a, 0, y, 0));
      b.box(1.4, 0.45, 1.3, 0x8d8564, 0, 3.9, 0);
      b.cyl(0.15, 0.5, 0.6, 5, 0x8d8564, 0.15, 4.35, 0, 0.2, 0, 0.3);
    } else if (type === 'rock') {
      const r = new THREE.DodecahedronGeometry(0.95, 1);
      b.add(r, 0x776a58, 0, 0, 0);
      for (let i = 0; i < 14; i++) {
        const v = new THREE.Vector3().randomDirection().multiplyScalar(0.82);
        b.add(new THREE.DodecahedronGeometry(U.rand(.14, .3), 0), U.pick([0x5f5445, 0x8a7c66, 0x4f6a36]), v.x, v.y, v.z);
      }
    } else {                                       // broken bridge dressing around the hole
      [-1, 1].forEach(end => {
        for (let x = -3.4; x <= 3.41; x += 0.75) {
          const len = U.rand(0.35, 1.0);
          b.box(0.6, 0.1, len, U.pick([0x8a5a2b, 0x6b431f]), x, -0.02, end * (2 - len / 2 + 0.15), end * U.rand(0, .12), U.rand(-.1, .1), 0);
        }
        [-3.55, 3.55].forEach(x => b.cyl(0.1, 0.12, 1.3, 6, 0x4b3018, x, 0.55, end * 2.15));
      });
      [-3.55, 3.55].forEach(x => {
        b.box(0.07, 0.07, 1.7, 0xc2a56a, x, 0.75, 1.35, 0.55, 0, 0);
        b.box(0.07, 0.07, 1.7, 0xc2a56a, x, 0.75, -1.35, -0.55, 0, 0);
      });
    }
    return b.build();
  }

  TR.Obstacles = class {
    constructor(scene, env, effects) {
      this.scene = scene; this.env = env; this.effects = effects;
      this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: env.grain });
      this.geos = {};
      Object.keys(TYPES).forEach(t => { this.geos[t] = geometry(t); });
      this.active = [];
      this.pool = {};
    }

    reset() {
      this.active.forEach(o => this.release(o));
      this.active.length = 0;
      this.nextZ = C.firstRowZ;
      this.rows = 0;
    }

    release(o) {
      o.mesh.visible = false;
      (this.pool[o.type] || (this.pool[o.type] = [])).push(o);
    }

    add(type, lane, z) {
      let o = this.pool[type] && this.pool[type].pop();
      if (!o) {
        const mesh = new THREE.Mesh(this.geos[type], this.mat);
        mesh.castShadow = type !== 'gap'; mesh.receiveShadow = true;
        this.scene.add(mesh);
        o = { type, mesh };
      }
      o.lane = lane;
      o.x = type === 'gap' ? 0 : C.lanes[lane];
      o.z = z; o.prevZ = z;
      o.mesh.visible = true;
      o.mesh.rotation.set(0, 0, 0);
      o.mesh.position.set(o.x, type === 'rock' ? 0.95 : 0, z);
      this.active.push(o);
      return o;
    }

    /* Decide what goes in the next row. Returns [{type, lane}] and always leaves a way through. */
    pattern(difficulty) {
      const lanes = [0, 1, 2].sort(() => Math.random() - 0.5);
      const solid = ['block', 'barrier', 'fire', 'pillar'];
      const r = Math.random();
      if (this.rows > 2 && r < 0.11) return [{ type: 'gap', lane: 1 }];
      if (this.rows > 4 && r < 0.22) return [{ type: 'rock', lane: lanes[0] }];
      if (this.rows > 6 && r < 0.22 + difficulty * 0.18) {
        const t = U.pick(['block', 'barrier', 'fire']);          // full-width wall: must jump or slide
        return lanes.map(lane => ({ type: t, lane }));
      }
      if (this.rows > 1 && Math.random() < 0.3 + difficulty * 0.45) {
        return [{ type: U.pick(solid), lane: lanes[0] }, { type: U.pick(solid), lane: lanes[1] }];
      }
      return [{ type: U.pick(solid), lane: lanes[0] }];
    }

    /* Spawns rows up to the horizon; onRow lets the coin system fill the space between. */
    spawn(speed, difficulty, onRow) {
      while (this.nextZ > C.spawnZ) {
        const items = this.pattern(difficulty);
        let z = this.nextZ;
        if (items[0].type === 'rock') z -= 13;          // rocks close in early, so leave room
        if (items[0].type === 'gap') z = this.env.openGap(z);
        items.forEach(it => this.add(it.type, it.lane, z));
        this.rows++;
        const spacing = U.clamp(speed * U.rand(1.0, 1.35) * (1 - difficulty * 0.18), 15, 34);
        onRow(z, items, spacing);
        this.nextZ = z - spacing;
      }
    }

    update(dt, scroll) {
      this.nextZ += scroll;
      for (let i = this.active.length - 1; i >= 0; i--) {
        const o = this.active[i];
        o.prevZ = o.z;
        o.z += scroll;
        if (o.type === 'rock' && o.z > -45) {
          const roll = scroll > 0 ? 5 * dt : 0;
          o.z += roll;
          o.mesh.rotation.x += (scroll + roll) / 0.95;
          if (Math.random() < dt * 14) this.effects.dust(o.x, 0.15, o.z - 0.6);
        }
        o.mesh.position.z = o.z;
        if (o.type === 'fire' && o.z > -60) {
          if (Math.random() < dt * 42) this.effects.fire(o.x + U.rand(-.5, .5), 0.3, o.z, 0.15, 1.15);
          if (Math.random() < dt * 4) this.effects.smoke(o.x, 1, o.z);
        }
        if (o.z > C.despawnZ) { this.release(o); this.active.splice(i, 1); }
      }
    }

    /* Swept box test: covers the whole distance moved this frame so nothing tunnels through. */
    check(player) {
      const P = C.player, { yMin, yMax } = player.bounds;
      for (const o of this.active) {
        const t = TYPES[o.type];
        const near = Math.min(o.prevZ, o.z) - t.hd, far = Math.max(o.prevZ, o.z) + t.hd;
        if (far < -P.halfDepth || near > P.halfDepth) continue;
        if (o.type === 'gap') { if (player.grounded) return o; continue; }
        if (Math.abs(player.x - o.x) >= t.hw + P.halfWidth - 0.12) continue;
        if (yMax > t.yMin && yMin < t.yMax) return o;
      }
      return null;
    }
  };
})();
