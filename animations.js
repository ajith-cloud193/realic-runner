/* Joint poses for the runner. Every state returns target angles; player.js blends towards them.
   Sign convention (runner faces -Z): limb +x = swing forward, torso -x = lean forward. */
(function () {
  const base = () => ({
    hipY: 0.92, torsoX: 0, torsoY: 0, headX: 0, bodyX: 0, bodyZ: 0,
    armL: 0, armR: 0, armLz: -0.12, armRz: 0.12, elbowL: 0.2, elbowR: 0.2,
    legL: 0, legR: 0, kneeL: 0, kneeR: 0
  });

  TR.animations = {
    idle(t) {
      const p = base(), b = Math.sin(t * 2.2);
      p.hipY += b * 0.012; p.torsoX = -0.04 + b * 0.015;
      p.armL = b * 0.04; p.armR = -b * 0.04;
      return p;
    },
    run(phase) {
      const p = base(), s = Math.sin(phase), c = Math.cos(phase);
      p.hipY = 0.9 + Math.abs(c) * 0.09;
      p.torsoX = -0.22; p.torsoY = s * 0.14; p.headX = 0.14;
      p.legL = s * 0.95 + 0.1; p.legR = -s * 0.95 + 0.1;
      p.kneeL = -(0.25 + Math.max(0, c) * 1.45); p.kneeR = -(0.25 + Math.max(0, -c) * 1.45);
      p.armL = -s * 0.95; p.armR = s * 0.95;
      p.elbowL = 1.35; p.elbowR = 1.35;
      return p;
    },
    jump(vy) {
      const p = base(), rising = vy > 0;
      p.torsoX = -0.18; p.headX = 0.1;
      p.legL = rising ? 1.25 : 0.6; p.kneeL = rising ? -1.7 : -0.7;
      p.legR = rising ? -0.25 : 0.35; p.kneeR = rising ? -1.2 : -0.5;
      p.armL = rising ? 2.3 : 1.2; p.armR = rising ? 2.0 : 1.0;
      p.armLz = -0.45; p.armRz = 0.45; p.elbowL = 0.5; p.elbowR = 0.5;
      return p;
    },
    slide() {
      const p = base();
      p.hipY = 0.3; p.torsoX = 1.15; p.headX = -0.75;
      p.legL = 1.55; p.legR = 1.25; p.kneeL = -0.15; p.kneeR = -0.95;
      p.armL = -0.5; p.armR = 0.9; p.armLz = -0.7; p.armRz = 0.5; p.elbowL = 0.3; p.elbowR = 0.6;
      return p;
    },
    fall(t) {
      const p = base(), s = Math.sin(t * 18);
      p.torsoX = -0.4; p.bodyX = -Math.min(1.1, t * 1.6);
      p.armL = 2.6 + s * 0.5; p.armR = 2.6 - s * 0.5; p.armLz = -0.7; p.armRz = 0.7;
      p.legL = s * 0.8; p.legR = -s * 0.8; p.kneeL = -0.9; p.kneeR = -0.9;
      return p;
    },
    hit(t) {
      const p = base(), k = Math.min(1, t * 2.4);
      p.bodyX = 1.45 * k * k;                 // topple backwards
      p.hipY = 0.92 - 0.55 * k * k;
      p.torsoX = 0.2; p.headX = -0.4;
      p.armL = 1.8; p.armR = 1.5; p.armLz = -1.0; p.armRz = 1.0; p.elbowL = 0.6; p.elbowR = 0.4;
      p.legL = 0.7; p.legR = 0.2; p.kneeL = -0.8; p.kneeR = -0.3;
      return p;
    }
  };
})();
