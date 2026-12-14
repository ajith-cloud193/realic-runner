/* Pooled GPU particles: fire, smoke, dust, sparks, mist. */
(function () {
  const vertex = `
    attribute float size; attribute float alpha; attribute vec3 tint;
    varying float vAlpha; varying vec3 vTint;
    uniform float scale;
    void main() {
      vAlpha = alpha; vTint = tint;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = size * scale / max(1.0, -mv.z);
      gl_Position = projectionMatrix * mv;
    }`;
  const fragment = `
    uniform sampler2D map;
    varying float vAlpha; varying vec3 vTint;
    void main() {
      float a = texture2D(map, gl_PointCoord).a * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vTint, a);
    }`;

  class Pool {
    constructor(scene, count, blending, map) {
      this.count = count; this.cursor = 0;
      this.p = Array.from({ length: count }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), s0: 0, s1: 0, a: 1, g: 0, world: true }));
      const geo = new THREE.BufferGeometry();
      const attr = (n) => new THREE.BufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('position', attr(3));
      geo.setAttribute('tint', attr(3));
      geo.setAttribute('size', attr(1));
      geo.setAttribute('alpha', attr(1));
      this.geo = geo;
      this.mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, scale: { value: 500 } },
        vertexShader: vertex, fragmentShader: fragment,
        transparent: true, depthWrite: false, blending
      });
      this.points = new THREE.Points(geo, this.mat);
      this.points.frustumCulled = false;
      scene.add(this.points);
    }
    emit(o) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % this.count;
      const p = this.p[i];
      p.life = p.max = o.life;
      p.v.set(o.vx || 0, o.vy || 0, o.vz || 0);
      p.s0 = o.size; p.s1 = o.end === undefined ? o.size : o.end;
      p.a = o.alpha === undefined ? 1 : o.alpha;
      p.g = o.gravity || 0;
      p.world = o.world !== false;
      this.geo.attributes.position.setXYZ(i, o.x, o.y, o.z);
      const c = o.color;
      this.geo.attributes.tint.setXYZ(i, c[0], c[1], c[2]);
    }
    update(dt, scroll) {
      const pos = this.geo.attributes.position, size = this.geo.attributes.size, alpha = this.geo.attributes.alpha;
      for (let i = 0; i < this.count; i++) {
        const p = this.p[i];
        if (p.life <= 0) { alpha.array[i] = 0; size.array[i] = 0; continue; }
        p.life -= dt;
        const k = Math.max(0, p.life / p.max);
        p.v.y -= p.g * dt;
        pos.array[i * 3] += p.v.x * dt;
        pos.array[i * 3 + 1] += p.v.y * dt;
        pos.array[i * 3 + 2] += p.v.z * dt + (p.world ? scroll : 0);
        size.array[i] = p.s1 + (p.s0 - p.s1) * k;
        alpha.array[i] = p.a * Math.min(1, k * 1.6);
      }
      pos.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
      this.geo.attributes.tint.needsUpdate = true;
    }
    clear() { this.p.forEach(p => { p.life = 0; }); }
  }

  const { rand } = TR.utils;

  TR.Effects = class {
    constructor(scene) {
      const n = TR.CONFIG.quality.particles, map = TR.utils.glowTexture();
      this.glow = new Pool(scene, n, THREE.AdditiveBlending, map);
      this.soft = new Pool(scene, Math.floor(n * 0.6), THREE.NormalBlending, map);
    }
    resize(height) { this.glow.mat.uniforms.scale.value = this.soft.mat.uniforms.scale.value = height * 0.9; }
    fire(x, y, z, spread = 0.12, size = 0.55) {
      this.glow.emit({ x: x + rand(-spread, spread), y, z: z + rand(-spread, spread), vx: rand(-.2, .2), vy: rand(0.9, 2), life: rand(.3, .65),
        size, end: 0.05, color: Math.random() < 0.5 ? [1, 0.45, 0.06] : [1, 0.72, 0.18], alpha: 0.85 });
    }
    smoke(x, y, z) {
      this.soft.emit({ x, y, z, vx: rand(-.3, .3), vy: rand(.6, 1.3), life: rand(1, 1.8), size: .4, end: 1.5, color: [0.12, 0.11, 0.1], alpha: 0.35 });
    }
    dust(x, y, z) {
      this.soft.emit({ x: x + rand(-.25, .25), y, z: z + rand(-.1, .3), vx: rand(-.6, .6), vy: rand(.2, .9), life: rand(.3, .6), size: .25, end: .9, color: [0.55, 0.47, 0.3], alpha: 0.45 });
    }
    mist(x, y, z) {
      this.soft.emit({ x: x + rand(-.5, .5), y: y + rand(0, .6), z: z + rand(-2, 2), vy: rand(.2, .9), vx: rand(-.4, .4), life: rand(1, 2), size: 1.2, end: 3.2, color: [0.85, 0.93, 0.92], alpha: 0.3 });
    }
    burst(x, y, z, color, count = 14, power = 3) {
      for (let i = 0; i < count; i++) {
        this.glow.emit({ x, y, z, vx: rand(-power, power), vy: rand(-power * 0.3, power), vz: rand(-power, power),
          life: rand(.25, .6), size: .32, end: .04, color, gravity: 6, world: false });
      }
    }
    update(dt, scroll) { this.glow.update(dt, scroll); this.soft.update(dt, scroll); }
    clear() { this.glow.clear(); this.soft.clear(); }
  };
})();
