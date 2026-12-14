/* Keyboard + touch swipe input. Emits: left, right, up, down, pause, confirm, mute. */
(function () {
  const KEYS = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Space: 'up',
    KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
    KeyP: 'pause', Escape: 'pause', Enter: 'confirm', KeyM: 'mute'
  };
  const SWIPE = 26;     // pixels

  TR.Controls = class {
    constructor(onAction) {
      window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT') return;       // let people type
        const action = KEYS[e.code];
        if (!action) return;
        // let a focused button handle Enter/Space itself
        if ((e.code === 'Enter' || e.code === 'Space') && e.target.tagName === 'BUTTON') return;
        e.preventDefault();
        if (!e.repeat) onAction(action);
      });

      let start = null;
      window.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, .stone-panel')) return;
        start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      });
      window.addEventListener('pointermove', (e) => {
        if (!start || e.pointerId !== start.id) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
        onAction(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
        start = null;       // one action per swipe, fired as soon as it is recognised
      });
      const end = () => { start = null; };
      window.addEventListener('pointerup', end);
      window.addEventListener('pointercancel', end);
      window.addEventListener('contextmenu', (e) => e.preventDefault());
      // stop Android pull-to-refresh / scrolling while swiping
      document.addEventListener('touchmove', (e) => { if (!e.target.closest('.stone-panel')) e.preventDefault(); }, { passive: false });
    }
  };
})();
