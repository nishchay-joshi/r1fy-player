// Runs before Spotify: keeps a handle on its media element (it is never added to the page), for the speed setting.
(() => {
  let last = null;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { last = this; return play.apply(this, a); };
  window.__r1media = () => last;
})();
