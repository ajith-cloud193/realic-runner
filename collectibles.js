/* Spinning gold coins with glow, trails and jump arcs. */
(function () {
  const U = TR.utils, C = TR.CONFIG;

  TR.Coins = class {
    constructor(scene, effects) {
      this.scene = scene; this.effects = effects;
      const b = new U.Builder();
      b.cyl(0.36, 0.36, 0.09, 20, 0xffc52e, 0, 0, 0, Math.PI / 2, 0, 0);
      b.add(new THREE.TorusGeometry(0.34, 0.045, 8, 24), 0xffe27a);
      b.box(0.14, 0.28, 0.13, 0xffe89a, 0, 0, 0, 0, 0, Math.PI / 4);
      this.geo = b.build();
      this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.3, emissive: 0x6b4300 });
      this.glowMat = new THREE.SpriteMaterial({ map: U.glowTexture(), color: 0xffc040, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 });
      this.active = []; this.pool = [];
      this.spin = 0;
    }

    reset() {
      this.active.forEach(c => this.release(c));
      this.active.length = 0;
    }

    release(c) {
      gsap.killTweensOf(c.mesh.position);
      gsap.killTweensOf(c.mesh.scale);
      c.mesh.visible = false;
      this.pool.push(c);
    }

    add(x, y, z) {
      let c = this.pool.pop();
      if (!c) {
        const mesh = new THREE.Mesh(this.geo, this.mat);
        const glow = new THREE.Sprite(this.glowMat);
        glow.scale.set(1.5, 1.5, 1);
        mesh.add(glow);
        mesh.castShadow = true;
        this.scene.add(mesh);
        c = { mesh };
      }
      c.mesh.visible = true;
      c.mesh.scale.set(1, 1, 1);
      c.mesh.position.set(x, y, z);
      c.taken = false;
      this.active.push(c);
    }

    /* Fill the stretch leading up to (and over) the obstacle row at rowZ. */
    fillRow(rowZ, items, spacing) {
      const blocked = {};
      items.forEach(it => { blocked[it.lane] = it.type; });
      const open = [0, 1, 2].filter(l => !blocked[l]);
      const jumpable = items.filter(it => TR.OBSTACLE_TYPES[it.type].pass === 'jump');
      if (Math.random() < 0.22) return;
      if (jumpable.length && (Math.random() < 0.6 || !open.length)) {
        const x = C.lanes[U.pick(jumpable).lane];
        for (let i = -3; i <= 3; i++) this.add(x, 1.0 + (1 - (i / 3.5) ** 2) * 1.3, rowZ + i * 1.35);
        return;
      }
      const lane = open.length ? U.pick(open) : items[0].lane;
      const x = C.lanes[lane];
      const low = blocked[lane] === 'barrier';
      const n = Math.min(7, Math.floor((spacing - 7) / 1.7));
      for (let i = 0; i < n; i++) this.add(x, low ? 0.55 : 0.95, rowZ + (low ? 0 : 3) + i * 1.7);
    }

    /* Returns the number of coins picked up this frame. */
    update(dt, scroll, player) {
      this.spin += dt * 4;
      let got = 0;
      const { yMin, yMax } = player.bounds;
      for (let i = this.active.length - 1; i >= 0; i--) {
        const c = this.active[i], p = c.mesh.position;
        if (c.taken) continue;
        const prev = p.z;
        p.z += scroll;
        c.mesh.rotation.y = this.spin + p.z * 0.25;
        if (player.alive && prev - 0.45 <= 0.3 && p.z + 0.45 >= -0.3 && Math.abs(p.x - player.x) < 0.9 && p.y > yMin - 0.4 && p.y < yMax + 0.35) {
          got++;
          this.collect(c);
        } else if (p.z > C.despawnZ) {
          this.release(c);
          this.active.splice(i, 1);
        }
      }
      return got;
    }

    collect(c) {
      c.taken = true;
      const p = c.mesh.position;
      this.effects.burst(p.x, p.y, p.z, [1, 0.82, 0.25], 10, 2.4);
      gsap.to(p, { y: p.y + 1.6, z: p.z - 0.5, duration: 0.28, ease: 'power2.out' });
      gsap.to(c.mesh.scale, { x: 0.05, y: 0.05, z: 0.05, duration: 0.28, ease: 'back.in(2)', onComplete: () => {
        const i = this.active.indexOf(c);
        if (i >= 0) { this.active.splice(i, 1); this.release(c); }
      } });
    }
  };
})();
