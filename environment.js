/* Sky, lights, causeway, jungle, river, ruins, temple gate. Everything is recycled - the world never ends. */
(function () {
  const U = TR.utils;
  const TILE = 4, TILE_COUNT = 39, CHUNK = 24, CHUNK_COUNT = 7;
  const FOG = 0x9dbb9a;

  TR.Environment = class {
    constructor(scene, effects) {
      this.scene = scene; this.effects = effects;
      this.time = 0;
      scene.fog = new THREE.Fog(FOG, 32, 122);
      this.grain = U.grainTexture();
      this.mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: this.grain });
      this.glowMap = U.glowTexture();
      this.buildSky();
      this.buildLights();
      this.buildPath();
      this.buildRiver();
      this.buildChunks();
      this.buildGate();
      this.buildMountains();
      this.reset();
    }

    buildSky() {
      this.scene.background = U.canvasTexture(16, 512, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#2d5f7c');
        grad.addColorStop(0.22, '#8fb7ae');
        grad.addColorStop(0.36, '#f3d79a');
        grad.addColorStop(0.46, '#9dbb9a');
        grad.addColorStop(1, '#9dbb9a');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
      });
    }

    buildLights() {
      this.scene.add(new THREE.HemisphereLight(0xcfe8ff, 0x4a5a30, 1.5));
      const sun = new THREE.DirectionalLight(0xffdca0, 2.4);
      sun.position.set(-12, 20, 6);
      sun.target.position.set(0, 0, -12);
      sun.castShadow = true;
      sun.shadow.mapSize.set(TR.CONFIG.quality.shadowMap, TR.CONFIG.quality.shadowMap);
      const c = sun.shadow.camera;
      c.left = -16; c.right = 16; c.top = 30; c.bottom = -22; c.near = 1; c.far = 60;
      sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
      this.scene.add(sun, sun.target);
      this.torchLights = [];
      for (let i = 0; i < TR.CONFIG.quality.torchLights; i++) {
        const l = new THREE.PointLight(0xff8a2a, 26, 14, 1.8);
        this.scene.add(l);
        this.torchLights.push(l);
      }
    }

    buildPath() {
      const b = new U.Builder();
      b.box(8.2, 0.6, TILE - 0.04, 0xcdbb8e, 0, -0.3, 0);
      [-1, 1].forEach(s => {
        b.box(0.5, 0.3, TILE - 0.04, 0x8b805f, s * 3.85, 0.15, 0);
        b.box(0.62, 0.22, 0.8, 0x74704c, s * 3.85, 0.38, 0);
        b.box(0.3, 3.4, 0.9, 0x5f5a42, s * 3.6, -2.1, 0);      // causeway support
      });
      const geo = b.build();
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: U.flagstoneTexture() });
      this.tiles = [];
      for (let i = 0; i < TILE_COUNT; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.receiveShadow = true;
        this.scene.add(m);
        this.tiles.push(m);
      }
    }

    buildRiver() {
      this.riverTex = U.waterTexture('#1d6a68', '190,240,225');
      this.riverTex.repeat.set(6, 14);
      const water = new THREE.Mesh(new THREE.PlaneGeometry(30, 260), new THREE.MeshLambertMaterial({ map: this.riverTex }));
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, -3.4, -100);
      this.scene.add(water);
      this.fallTex = U.waterTexture('#7fc4c6', '255,255,255');
      this.fallTex.repeat.set(2, 1.5);
      this.fallMat = new THREE.MeshBasicMaterial({ map: this.fallTex, transparent: true, opacity: 0.9 });
    }

    tree(b, x, z) {
      const h = U.rand(3.5, 7.5), y = -3;
      b.cyl(0.18, 0.36, h, 6, 0x5a3d24, x, y + h / 2, z, 0, 0, U.rand(-.08, .08));
      const leaf = new THREE.IcosahedronGeometry(1, 0);
      const greens = [0x2f6b2c, 0x3f8236, 0x255a2e, 0x5a8f2f];
      for (let i = 0; i < 4; i++) {
        const r = U.rand(0.9, 1.8);
        b.add(leaf, U.pick(greens), x + U.rand(-1, 1), y + h + U.rand(-.6, 1), z + U.rand(-1, 1),
          U.rand(0, 3), U.rand(0, 3), 0, r, r * 0.7, r);
      }
    }

    pillar(b, x, z, height) {
      const y = -3.4;
      b.box(1.5, 0.6, 1.5, 0x6f6a50, x, y + 0.3, z);
      b.cyl(0.46, 0.56, height, 8, 0xa49a78, x, y + height / 2, z);
      for (let k = 1; k < height; k += 1.5) b.cyl(0.6, 0.6, 0.16, 8, 0x7b7457, x, y + k, z);
      if (height > 5.5) {
        b.box(1.35, 0.4, 1.35, 0x8d8564, x, y + height + 0.2, z);
        b.add(new THREE.IcosahedronGeometry(0.55, 0), 0x3f7d33, x + 0.3, y + height + 0.4, z, 0, 0, 0, 1.2, .5, 1.2);
      } else {
        b.cyl(0.2, 0.46, 0.7, 5, 0x938a69, x, y + height + 0.3, z, 0.3, 0, 0.2);   // broken top
      }
    }

    buildChunks() {
      this.chunks = [];
      const rock = new THREE.DodecahedronGeometry(1, 0);
      for (let i = 0; i < CHUNK_COUNT; i++) {
        const group = new THREE.Group(), b = new U.Builder();
        const flames = [], falls = [];
        const fallSide = i % 3 === 1 ? (i % 2 ? 1 : -1) : 0;
        [-1, 1].forEach(s => {
          b.box(34, 2, CHUNK, 0x3e5f2a, s * 27, -4, 0);                              // jungle floor
          for (let k = 0; k < 7; k++) {                                              // river bank rocks
            const r = U.rand(.6, 1.5);
            b.add(rock, U.pick([0x6d7358, 0x57603f, 0x7a7560]), s * U.rand(10, 12), -3.1, -12 + k * 3.6, U.rand(0, 3), U.rand(0, 3), 0, r, r * .7, r);
          }
          for (let k = 0; k < 6; k++) this.tree(b, s * U.rand(12, 17), -12 + k * 4 + U.rand(-1, 1));
          for (let k = 0; k < 5; k++) this.tree(b, s * U.rand(19, 30), -10 + k * 5 + U.rand(-1, 1));
          for (let k = 0; k < 8; k++) {                                              // bushes
            const r = U.rand(.5, 1.2);
            b.add(new THREE.IcosahedronGeometry(1, 0), U.pick([0x39732f, 0x4f8c38, 0x2c5b27]), s * U.rand(10.5, 15), -2.7, U.rand(-12, 12), 0, U.rand(0, 3), 0, r, r * .8, r);
          }
          this.pillar(b, s * 5.6, s * 4 + U.rand(-1, 1), U.rand(3, 8));
          this.pillar(b, s * 6.4, s * -6 + U.rand(-1, 1), U.rand(2.5, 7.5));
          // torch on the curb
          const tz = s * 6;
          b.cyl(0.09, 0.12, 1.7, 6, 0x4b3420, s * 4.25, 0.55, tz);
          b.cyl(0.26, 0.14, 0.3, 8, 0x8a6a22, s * 4.25, 1.5, tz);
          flames.push(new THREE.Vector3(s * 4.25, 1.75, tz));
          if (s === fallSide) {
            for (let k = 0; k < 5; k++) b.box(3, U.rand(10, 12), 4, U.pick([0x5c6048, 0x6b6a52]), s * U.rand(18.5, 19.5), 1, -8 + k * 4);
            const fall = new THREE.Mesh(new THREE.PlaneGeometry(6, 9), this.fallMat);
            fall.rotation.y = -s * Math.PI / 2;
            fall.position.set(s * 16.8, 0.6, 0);
            group.add(fall);
            falls.push(new THREE.Vector3(s * 16, -3, 0));
          }
        });
        const mesh = new THREE.Mesh(b.build(), this.mat);
        mesh.castShadow = true; mesh.receiveShadow = true;
        group.add(mesh);
        flames.forEach(f => {
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowMap, color: 0xff8c22, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: .8 }));
          glow.position.copy(f); glow.scale.set(1.8, 1.8, 1);
          group.add(glow);
        });
        this.scene.add(group);
        this.chunks.push({ group, flames, falls });
      }
    }

    buildGate() {
      const b = new U.Builder();
      const stone = 0x9c9270, dark = 0x6e6849, gold = 0xd9a63a;
      [-1, 1].forEach(s => {
        b.box(3.4, 12, 3.4, stone, s * 6.4, 2.6, 0);
        b.box(4, 0.8, 4, dark, s * 6.4, 0.4, 0);
        b.box(4, 0.6, 4, dark, s * 6.4, 6.6, 0);
        b.box(4.4, 0.8, 4.4, dark, s * 6.4, 8.9, 0);
        for (let k = 0; k < 4; k++) b.box(2.2, 0.8, 0.3, k % 2 ? gold : dark, s * 6.4, 1.6 + k * 1.3, 1.75);
        b.box(2.4, 1.6, 2.4, stone, s * 6.4, 10, 0);
        b.cyl(0, 1.6, 2, 4, gold, s * 6.4, 11.8, 0, 0, Math.PI / 4, 0);
      });
      b.box(10, 1.6, 3, stone, 0, 7.4, 0);
      b.box(11, 0.4, 3.4, gold, 0, 8.4, 0);
      [[9, 8.9], [7, 9.9], [5, 10.9], [3, 11.9]].forEach(([w, y], i) => b.box(w, 1, 2.8 - i * 0.3, i % 2 ? dark : stone, 0, y, 0));
      b.cyl(0.9, 0.9, 0.3, 16, gold, 0, 7.4, 1.6, Math.PI / 2, 0, 0);              // sun emblem
      b.cyl(0.45, 0.45, 0.4, 16, 0x7a2e1c, 0, 7.4, 1.65, Math.PI / 2, 0, 0);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        b.box(0.18, 0.5, 0.2, gold, Math.cos(a) * 1.25, 7.4 + Math.sin(a) * 1.25 * 0.62, 1.6, 0, 0, a - Math.PI / 2);
      }
      [-3.6, -1.9, 2.3, 4].forEach(x => {                                              // hanging vines
        const len = U.rand(.8, 2);
        b.box(0.12, len, 0.12, 0x3b7a2c, x, 6.6 - len / 2, 1.5);
        b.add(new THREE.IcosahedronGeometry(0.22, 0), 0x4f9436, x, 6.6 - len, 1.5);
      });
      this.gate = new THREE.Mesh(b.build(), this.mat);
      this.gate.castShadow = true; this.gate.receiveShadow = true;
      this.scene.add(this.gate);
      this.gateFlames = [new THREE.Vector3(-4.5, 4, 1.9), new THREE.Vector3(4.5, 4, 1.9)];
    }

    buildMountains() {
      const colors = [0x5e8274, 0x4b7062, 0x6f9484];
      const b = new U.Builder();
      for (let i = 0; i < 26; i++) {
        const side = i % 2 ? 1 : -1, h = U.rand(16, 36);
        const x = side * U.rand(26, 85), z = U.rand(-165, -100);
        b.cyl(0.5, U.rand(14, 24), h, 6, U.pick(colors), x, h / 2 - 6, z, 0, U.rand(0, 3), 0);
      }
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
      this.scene.add(new THREE.Mesh(b.build(), mat));
    }

    reset() {
      this.tiles.forEach((t, i) => { t.position.set(0, 0, 14 - i * TILE); t.visible = true; });
      this.chunks.forEach((c, i) => { c.group.position.z = 2 - i * CHUNK; });
      this.gate.position.set(0, 0, -30);
    }

    /* Hides the floor tile nearest z so the river shows through; returns the tile centre. */
    openGap(z) {
      let best = this.tiles[0];
      this.tiles.forEach(t => { if (Math.abs(t.position.z - z) < Math.abs(best.position.z - z)) best = t; });
      best.visible = false;
      return best.position.z;
    }

    update(dt, scroll) {
      this.time += dt;
      this.tiles.forEach(t => {
        t.position.z += scroll;
        if (t.position.z > 16) { t.position.z -= TILE * TILE_COUNT; t.visible = true; }
      });
      this.riverTex.offset.y = (this.riverTex.offset.y + dt * 0.06 + scroll / (260 / 14)) % 1;
      this.fallTex.offset.y = (this.fallTex.offset.y + dt * 0.9) % 1;

      this.gate.position.z += scroll;
      if (this.gate.position.z > 26) this.gate.position.z -= 520;

      const flames = this.nearFlames || (this.nearFlames = []);
      flames.length = 0;
      const emit = (x, y, z, size) => {
        if (z < -70 || z > 8) return;
        if (Math.random() < dt * (TR.isMobile ? 18 : 30)) this.effects.fire(x, y, z, 0.1, size);
        if (Math.random() < dt * 2.5) this.effects.smoke(x, y + 0.6, z);
        flames.push([x, y, z]);
      };
      this.chunks.forEach(c => {
        c.group.position.z += scroll;
        if (c.group.position.z > CHUNK + 6) c.group.position.z -= CHUNK * CHUNK_COUNT;
        const gz = c.group.position.z;
        c.flames.forEach(f => emit(f.x, f.y, f.z + gz, 0.5));
        c.falls.forEach(f => { if (gz > -90 && Math.random() < dt * 9) this.effects.mist(f.x, f.y, f.z + gz); });
      });
      this.gateFlames.forEach(f => emit(f.x, f.y, f.z + this.gate.position.z, 0.9));

      // the few real lights jump to the torches closest to the runner
      flames.sort((a, b) => Math.abs(a[2] + 5) - Math.abs(b[2] + 5));
      this.torchLights.forEach((l, i) => {
        const f = flames[i];
        if (f) l.position.set(f[0] * 0.85, f[1] + 0.2, f[2]);
        l.intensity = f ? 24 + Math.sin(this.time * 17 + i * 3) * 4 + Math.random() * 3 : 0;
      });
    }
  };
})();
