/* Entry point. */
(function () {
  if (!window.THREE || !window.gsap) {
    TR.ui.error('Could not load the game libraries. Keep the "libs" folder next to index.html.');
    return;
  }
  try {
    TR.game = new TR.Game(document.getElementById('game-canvas'));
  } catch (err) {
    console.error(err);
    TR.ui.error('This browser could not start WebGL. Try an up-to-date Chrome, Edge or Firefox with hardware acceleration on.');
  }
})();
