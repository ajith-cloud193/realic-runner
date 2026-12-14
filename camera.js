/* Smooth follow camera that stays framed on landscape and portrait screens. */
(function () {
  const U = TR.utils;

  TR.CameraRig = class {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
      this.look = new THREE.Vector3();
      this.shake = 0;
      this.blend = 0;           // 0 = menu shot, 1 = chase shot
      this.portrait = false;
    }

    resize(w, h) {
      this.camera.aspect = w / h;
      this.portrait = w < h;
      this.baseFov = this.portrait ? U.clamp(58 + (1 - w / h) * 34, 60, 80) : 60;
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
    }

    toChase() { gsap.to(this, { blend: 1, duration: 1.1, ease: 'power2.inOut' }); }
    toMenu() { gsap.killTweensOf(this); this.blend = 0; this.shake = 0; this.x = 0; }
    snapChase() { gsap.killTweensOf(this); this.blend = 1; this.shake = 0; }
    punch(amount) { this.shake = amount; }

    update(dt, player, speed) {
      const b = this.blend;
      this.x = U.damp(this.x || 0, player.x * 0.72, 7, dt);
      const jumpLift = Math.max(0, player.y) * 0.35;

      // menu: low hero angle looking up at the temple gate
      const mx = this.portrait ? 0.9 : 2.1, my = this.portrait ? 2.4 : 2.0, mz = this.portrait ? 7.2 : 4.6;
      // chase: behind and above the runner
      const cy = this.portrait ? 5.0 : 4.1, cz = this.portrait ? 7.6 : 6.4;

      this.camera.position.set(
        mx + (this.x - mx) * b,
        my + (cy + jumpLift - my) * b,
        mz + (cz - mz) * b);
      this.look.set(this.x * 0.85 * b, 2.5 + (1.1 + jumpLift - 2.5) * b, -14 + 7 * b);

      if (this.shake > 0.001) {
        this.camera.position.x += U.rand(-1, 1) * this.shake;
        this.camera.position.y += U.rand(-1, 1) * this.shake;
        this.shake = U.damp(this.shake, 0, 7, dt);
      }
      this.camera.lookAt(this.look);

      const fov = this.baseFov + Math.max(0, speed - TR.CONFIG.speed.start) * 0.4 * b;
      if (Math.abs(fov - this.camera.fov) > 0.05) {
        this.camera.fov = U.damp(this.camera.fov, fov, 3, dt);
        this.camera.updateProjectionMatrix();
      }
    }
  };
})();
