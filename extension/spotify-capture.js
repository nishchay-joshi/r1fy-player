// Runs before Spotify: keeps a handle on its media elements (the song's is never added to the page), for the speed, the
// sound and the visualiser. Spotify also plays silent looping clips beside some songs: those must not be taken for it.
(() => {
  const seen = [];                       // the last few that played, newest last
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) {
    const i = seen.indexOf(this);
    if (i >= 0) seen.splice(i, 1);
    seen.push(this);
    if (seen.length > 12) seen.shift();
    return play.apply(this, a);
  };
  const score = m => (m.muted || m.loop ? 0 : 8) + (m.mediaKeys ? 4 : 0) + (m.paused ? 0 : 2);
  window.__r1media = () => seen.reduce((best, m) => (best && score(best) > score(m) ? best : m), null);
})();
