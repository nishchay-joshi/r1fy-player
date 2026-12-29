  /* ---------- lyrics: Spotify's own lyrics page, in large lines over the album's colors ---------- */
  // Spotify gets, times and scrolls the lyrics; only their look is ours. Its lines all have the test id "lyrics-line",
  // but the class that says which one is being sung is random and changes with every build. A line that can be clicked
  // to jump to it has a pointer cursor and the one being sung does not, so that tells them apart (once per class).
  // Lyrics without timing have no such line: they are shown in full, all alike.
  const LY_LINE = '[data-testid="lyrics-line"]', LY_FAR = 6, LY_WIDE = 860;
  const lyCursor = new Map();
  const lyJumps = n => {
    const k = n.className;
    if (!lyCursor.has(k)) lyCursor.set(k, getComputedStyle(n).cursor === 'pointer');
    return lyCursor.get(k);
  };
  const lyAttr = (n, k, v) => { if (n.getAttribute(k) !== v) n.setAttribute(k, v); };
  const onLyricsPage = () => /\/lyrics\/?$/.test(location.pathname);

  // the cover and the names beside the lyrics, when there is room
  const lySide = el('div', 'am-ly-side');
  const lyArt = el('img', 'am-ly-art', lySide);
  const lyTitle = el('div', 'am-ly-title', lySide);
  const lySub = el('div', 'am-ly-sub', lySide);
  lyArt.title = 'Open the player page';
  lyArt.addEventListener('click', () => setPage(true));

  let lyBox = null, lyWatch = null, lyRaf = 0, lyBack = [];
  const paintLyrics = () => {
    lyRaf = 0;
    if (!lyBox || !lyBox.isConnected) return;
    const lines = [...lyBox.querySelectorAll(':scope > ' + LY_LINE)];
    const timed = lines.some(lyJumps), on = timed ? lines.findIndex(n => !lyJumps(n)) : -1;
    lyAttr(lyBox, 'data-am-ly', !timed ? 'plain' : on < 0 ? 'wait' : 'timed');
    lines.forEach((n, i) => {
      lyAttr(n, 'data-am-at', on < 0 ? 'none' : i < on ? 'past' : i === on ? 'on' : 'next');
      const d = String(on < 0 ? 0 : Math.min(LY_FAR, Math.abs(i - on)));
      if (n.style.getPropertyValue('--am-d') !== d) n.style.setProperty('--am-d', d);
      const empty = !n.textContent.trim() || n.textContent.trim() === '♪';
      if (n.hasAttribute('data-am-rest') !== empty) n.toggleAttribute('data-am-rest', empty);
    });
  };
  const lyDrop = () => {
    if (lyWatch) lyWatch.disconnect();
    if (lyBox) {
      lyBox.removeAttribute('data-am-ly');
      for (const n of lyBox.querySelectorAll('[data-am-at]')) { n.removeAttribute('data-am-at'); n.removeAttribute('data-am-rest'); n.style.removeProperty('--am-d'); }
    }
    for (const n of lyBack) n.removeAttribute('data-am-lyback');
    lyBox = lyWatch = null; lyBack = [];
    lySide.remove();
    html.classList.remove('am-ly-wide');
  };
  // the loop calls this. The small lyrics card in the right panel is left as it is
  const syncLyrics = () => {
    const first = settings.lyBig && [...document.querySelectorAll(LY_LINE)].find(n => !n.closest(SP_RIGHT));
    const box = first ? first.parentElement : null;
    if (box !== lyBox) {
      lyDrop();
      if (!box) return;
      lyBox = box;
      // the line being sung changes: at once, not on the next tick
      lyWatch = new MutationObserver(() => { if (!lyRaf) lyRaf = requestAnimationFrame(paintLyrics); });
      lyWatch.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    if (!lyBox) return;
    paintLyrics();
    html.classList.toggle('am-ly-blur', !!settings.lyBlur);
    lyAttr(lyBox, 'data-am-size', String(settings.lySize));
    // Spotify paints the page in a flat color of its own: gone while our background is on
    const back = [];
    if (look.bg !== 'default') for (let n = lyBox; n && n.id !== 'main-view' && n.id !== 'lyrics-cinema' && n !== document.body; n = n.parentElement) {
      const c = getComputedStyle(n);
      if (n.hasAttribute('data-am-lyback') || c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none') { back.push(n); lyAttr(n, 'data-am-lyback', ''); }
    }
    for (const n of lyBack) if (!back.includes(n)) n.removeAttribute('data-am-lyback');
    lyBack = back;
    // the cover beside them
    const main = document.getElementById('main-view'), m = navigator.mediaSession.metadata;
    const wide = !!settings.lyArt && !!main && main.contains(lyBox) && main.clientWidth >= LY_WIDE && !!artOf(m);
    html.classList.toggle('am-ly-wide', wide);
    if (!wide) { lySide.remove(); return; }
    if (lySide.parentNode !== main) main.append(lySide);
    const src = hqSpotify(artOf(m));
    if (lyArt.getAttribute('src') !== src) lyArt.src = src;
    if (lyTitle.textContent !== m.title) lyTitle.textContent = m.title;
    if (lySub.textContent !== m.artist) lySub.textContent = m.artist;
  };

  const lyStyle = el('style', null, document.head);
  lyStyle.textContent = `
    [data-am-lyback] { background: transparent !important; }
    [data-am-ly] { --am-lys: clamp(26px, 3vw, 46px); padding-bottom: 30vh; }
    [data-am-ly][data-am-size="0"] { --am-lys: clamp(20px, 2.1vw, 32px); }
    [data-am-ly][data-am-size="2"] { --am-lys: clamp(32px, 4vw, 64px); }
    [data-am-ly] > ${LY_LINE} { color: #fff !important; font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif) !important;
      font-size: var(--am-lys) !important; font-weight: 800 !important; line-height: 1.22 !important; letter-spacing: -.02em; text-align: start;
      text-decoration: none !important; margin: 0 0 .62em !important; padding: 0 !important; transform-origin: 0 50%;
      scroll-margin-bottom: 22vh;             /* Spotify scrolls the line to the middle: with this it sits a little above it */
      transition: opacity .45s ease, filter .45s ease, transform .55s cubic-bezier(.2, .9, .25, 1); }
    [data-am-ly] > ${LY_LINE}:dir(rtl) { transform-origin: 100% 50%; }
    [data-am-ly="plain"] > ${LY_LINE} { font-size: calc(var(--am-lys) * .72) !important; font-weight: 700 !important; opacity: .92; }
    [data-am-ly="wait"] > ${LY_LINE} { opacity: .4; }
    [data-am-ly="timed"] > [data-am-at="on"] { opacity: 1; transform: none; text-shadow: 0 2px 30px rgb(0 0 0 / .25); }
    [data-am-ly="timed"] > [data-am-at="next"] { opacity: calc(.5 - var(--am-d, 0) * .045); transform: scale(.965); }
    [data-am-ly="timed"] > [data-am-at="past"] { opacity: calc(.34 - var(--am-d, 0) * .035); transform: scale(.965); }
    html.am-ly-blur [data-am-ly="timed"] > :is([data-am-at="next"], [data-am-at="past"]) { filter: blur(calc((var(--am-d, 0) - .4) * .7px)); }
    /* pointing at the lyrics: all of them can be read, to look for a line and click it */
    [data-am-ly="timed"]:hover > :is([data-am-at="next"], [data-am-at="past"]) { filter: none; opacity: .5; }
    [data-am-ly="timed"]:hover > :is([data-am-at="next"], [data-am-at="past"]):hover { opacity: .9; }
    /* a part without words: three dots that breathe, instead of an empty line */
    [data-am-ly="timed"] > [data-am-rest] > * { display: none !important; }
    [data-am-ly="timed"] > [data-am-rest]:not([data-am-at="on"]) { height: .35em; margin: 0 !important; }
    [data-am-ly="timed"] > [data-am-rest][data-am-at="on"]::before { content: ""; display: block; width: 2.1em; height: .5em; margin: .35em 0;
      background: radial-gradient(circle closest-side, #fff 88%, transparent) 0 50% / .7em .5em repeat-x; animation: am-ly-rest 2.4s ease-in-out infinite;
      transform-origin: 0 50%; }
    @keyframes am-ly-rest { 0%, 100% { opacity: .35; transform: scale(.88); } 50% { opacity: 1; transform: none; } }
    [data-am-ly] > :not(${LY_LINE}) p { color: rgb(255 255 255 / .5) !important; }

    .am-ly-side { position: absolute; z-index: 1; left: 0; top: 0; bottom: 0; width: 38%; box-sizing: border-box; padding: 0 56px 0 48px;
      display: flex; flex-direction: column; justify-content: center; gap: 4px; pointer-events: none; color: #fff;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); }
    .am-ly-art { width: min(100%, 56vh); aspect-ratio: 1; object-fit: cover; border-radius: 14px; box-shadow: 0 24px 60px rgb(0 0 0 / .45);
      margin-bottom: 18px; pointer-events: auto; cursor: pointer; transition: transform .3s ease; }
    .am-ly-art:hover { transform: scale(1.015); }
    .am-ly-title { font-size: clamp(18px, 1.7vw, 26px); font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; }
    .am-ly-sub { font-size: clamp(14px, 1.2vw, 18px); color: rgb(255 255 255 / .65); }
    html.am-ly-wide [data-am-ly] { box-sizing: border-box; margin-left: 34% !important; width: auto !important; }
    @media (prefers-reduced-motion: reduce) { [data-am-ly] > ${LY_LINE} { transition: none; } [data-am-ly] > [data-am-rest]::before { animation: none !important; } }
  `;
  const lyricsOff = () => { lyDrop(); cancelAnimationFrame(lyRaf); html.classList.remove('am-ly-blur'); lyStyle.remove(); };
