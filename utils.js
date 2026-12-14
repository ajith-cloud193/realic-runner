/* Math helpers, canvas textures and a geometry merger (keeps draw calls low). */
(function () {
  const U = TR.utils = {};

  U.rand = (a, b) => a + Math.random() * (b - a);
  U.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));

  U.canvasTexture = function (w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
  };

  function speckle(g, w, h, count, alpha) {
    for (let i = 0; i < count; i++) {
      g.fillStyle = Math.random() < 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha})`;
      g.fillRect(Math.random() * w, Math.random() * h, U.rand(1, 4), U.rand(1, 4));
    }
  }

  U.grainTexture = () => U.canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 900, 0.16);
  }, true);

  U.flagstoneTexture = () => U.canvasTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#3f3a2c'; g.fillRect(0, 0, w, h);
    const rows = 3, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = r % 2 ? -40 : 0;
      while (x < w) {
        const bw = U.rand(80, 140), l = U.rand(62, 78);
        g.fillStyle = `hsl(${U.rand(36, 48)}, ${U.rand(14, 26)}%, ${l}%)`;
        g.fillRect(x + 3, r * rh + 3, bw - 6, rh - 6);
        g.strokeStyle = 'rgba(255,245,210,.35)'; g.lineWidth = 2;
        g.strokeRect(x + 6, r * rh + 6, bw - 12, rh - 12);
        x += bw;
      }
    }
    speckle(g, w, h, 1800, 0.13);
    for (let i = 0; i < 22; i++) {                 // moss patches
      const x = Math.random() * w, y = Math.random() * h;
      for (let j = 0; j < 30; j++) {
        g.fillStyle = `rgba(${U.rand(50, 90)},${U.rand(100, 140)},45,.35)`;
        g.beginPath(); g.arc(x + U.rand(-18, 18), y + U.rand(-10, 10), U.rand(1, 5), 0, 7); g.fill();
      }
    }
  });

  U.glowTexture = () => U.canvasTexture(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });

  U.waterTexture = (base, streak) => U.canvasTexture(128, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${streak},${U.rand(0.08, 0.45)})`;
      const x = Math.random() * w, y = Math.random() * h, len = U.rand(8, 46);
      g.fillRect(x, y, U.rand(1, 3), len);
      g.fillRect(x, y - h, U.rand(1, 3), len);
    }
  }, true);

  /* Collects many primitives and merges them into ONE vertex-coloured geometry. */
  U.Builder = class {
    constructor() { this.parts = []; }
    add(geometry, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
        new THREE.Vector3(sx, sy, sz));
      g.applyMatrix4(m);
      this.parts.push({ g, c: new THREE.Color(color) });
      return this;
    }
    box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
    cyl(rt, rb, h, seg, color, x, y, z, rx, ry, rz) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, x, y, z, rx, ry, rz); }
    build() {
      let count = 0;
      this.parts.forEach(p => { count += p.g.attributes.position.count; });
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3),
            col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
      let o = 0;
      this.parts.forEach(({ g, c }) => {
        const n = g.attributes.position.count;
        pos.set(g.attributes.position.array, o * 3);
        nor.set(g.attributes.normal.array, o * 3);
        uv.set(g.attributes.uv.array, o * 2);
        for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], (o + i) * 3);
        o += n;
        g.dispose();
      });
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      out.setAttribute('color', new THREE.BufferAttribute(col, 3));
      out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      out.computeBoundingSphere();
      this.parts = [];
      return out;
    }
  };
})();
