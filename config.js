/* Central tuning values. Change numbers here to adjust the feel of the game. */
window.TR = window.TR || {};

TR.isMobile = window.matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

TR.CONFIG = {
  lanes: [-2.2, 0, 2.2],
  speed: { start: 14, max: 32, accel: 0.18 },     // metres per second
  jumpVelocity: 10.5,
  gravity: 30,
  slideTime: 0.75,
  laneChangeRate: 16,                              // higher = snappier
  spawnZ: -125,                                    // where new things appear
  despawnZ: 14,
  firstRowZ: -48,
  coinValue: 10,
  player: { halfWidth: 0.36, halfDepth: 0.3, standHeight: 1.75, slideHeight: 0.75 },
  quality: {
    pixelRatio: TR.isMobile ? 1.5 : 2,
    shadowMap: TR.isMobile ? 1024 : 2048,
    particles: TR.isMobile ? 260 : 600,
    torchLights: TR.isMobile ? 1 : 2
  },
  storage: { best: 'relicRunner.best', muted: 'relicRunner.muted' }
};

/* localStorage can throw (private mode), so every access is guarded. */
TR.store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, String(value)); } catch (e) { /* storage unavailable */ }
  }
};
