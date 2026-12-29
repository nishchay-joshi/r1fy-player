  /* ---------- Spotify hooks: reading / driving the web player ---------- */
  // Everything that knows Spotify's page is here and in pages.js. Spotify's class names change often, so these go by
  // data-testid and ARIA attributes. Run amDebug() in the console to see which are found.
  const $ = (sel, root = document) => root.querySelector(sel);
  const tid = (id, root) => $(`[data-testid="${id}"]`, root);
  const spBar = () => tid('now-playing-bar') || $('.Root__now-playing-bar');
  // Spotify's class names are random and change with every build. Its ids and test ids stay, so the parts of the page are
  // found by those: the grid that holds everything, the row its player bar sits in, and the panel on the right
  const SP_GRID = 'div:has(> #main-view)', SP_BAR_ROW = 'div:has(> [data-testid="now-playing-bar"])';
  const SP_RIGHT_CELL = SP_GRID + ' > div:has(#Desktop_PanelContainer_Id)';
  const SP_PANELS = `#main-view, #Desktop_LeftSidebar_Id > :first-child, ${SP_RIGHT_CELL} > div:has(#Desktop_PanelContainer_Id)`;
  const SP_RIGHT = '#Desktop_PanelContainer_Id, .Root__right-sidebar';
  // the song at the left of Spotify's bar: by its test id, else the smallest part of the bar with a link in it
  const spWidget = () => {
    const w = tid('now-playing-widget') || tid('now-playing-widget-v2');
    if (w) return w;
    const b = spBar(), a = b && $('a[href*="/artist/"], a[href*="/album/"], a[href*="/track/"], a[href*="/show/"], a[href*="/episode/"]', b);
    let n = a;
    while (n && n.parentElement !== b && !n.parentElement.querySelector('[data-testid="player-controls"]')) n = n.parentElement;
    return n || null;
  };
  const CTRL = { PlayPause: 'control-button-playpause', Next: 'control-button-skip-forward', Previous: 'control-button-skip-back',
    Repeat: 'control-button-repeat', Shuffle: 'control-button-shuffle' };
  const yt = name => tid(CTRL[name], spBar() || document) ||
    // shuffle has no test id in some builds: the button before "previous"
    (name === 'Shuffle' ? (tid(CTRL.Previous) || {}).previousElementSibling || null : null);
  const keepFound = find => {
    let n = null, at = 0;
    return () => {
      const now = performance.now();
      if ((n && !n.isConnected) || now - at > 1000) { n = find(); at = now; }
      return n;
    };
  };
  // React inputs ignore a plain value write: set it through the native setter, then fire the events
  const setRange = (input, val, commit = true) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(val));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    if (commit) input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const posInput = keepFound(() => $('[data-testid="playback-progressbar"] input[type="range"]'));
  const volInput = keepFound(() => $('[data-testid="volume-bar"] input[type="range"]'));
  const clock = s => String(s || '').trim().replace(/^-/, '').split(':').reduce((a, n) => a * 60 + (+n || 0), 0);
  const songTime = () => {
    const p = posInput();
    if (p && +p.max > 1000) return { cur: Math.min(+p.value, +p.max) / 1000, dur: +p.max / 1000 };   // milliseconds
    const a = tid('playback-position'), b = tid('playback-duration');
    if (!a || !b) return null;
    const cur = clock(a.textContent);
    let dur = clock(b.textContent);
    if (b.textContent.trim().startsWith('-')) dur += cur;            // "time left" mode
    return dur > 0 ? { cur: Math.min(cur, dur), dur } : null;
  };
  // click / drag on one of Spotify's bars, when it has no input to set
  const pointAt = (n, f) => {
    const r = n.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, button: 0, pointerId: 1, isPrimary: true, clientX: r.left + r.width * f, clientY: r.top + r.height / 2 };
    for (const [T, type] of [[PointerEvent, 'pointerdown'], [MouseEvent, 'mousedown'], [PointerEvent, 'pointerup'], [MouseEvent, 'mouseup'], [MouseEvent, 'click']])
      n.dispatchEvent(new T(type, o));
  };
  const seekSong = t => {
    const st = songTime();
    if (!st) return;
    t = Math.max(0, Math.min(st.dur, t));
    const p = posInput();
    if (p && +p.max > 1000) { setRange(p, Math.round(t * 1000)); return; }
    const bar_ = $('[data-testid="playback-progressbar"] [data-testid="progress-bar"]');
    if (bar_) pointAt(bar_, t / st.dur);
  };

  /* a stand-in for the <video> element the rest of the script reads. Spotify's audio element is not in the page, so
     play state, volume and mute come from its controls. The real element (kept by capture.js) is only used for speed. */
  const realMedia = () => (window.__r1media && window.__r1media()) || null;
  const volMax = i => +i.max || 1;
  let lastVol = .5;
  const media = {
    get paused() {
      const s = navigator.mediaSession.playbackState;
      if (s === 'playing') return false;
      if (s === 'paused') return true;
      const b = yt('PlayPause');
      return !b || !/pause/i.test(b.getAttribute('aria-label') || '');
    },
    get volume() { const i = volInput(); return i ? +i.value / volMax(i) : lastVol; },
    set volume(v) { const i = volInput(); lastVol = v; if (i) setRange(i, +(v * volMax(i)).toFixed(3)); },
    get muted() { const i = volInput(); return !!i && +i.value === 0; },
    set muted(m) { if (m !== this.muted) { const b = tid('volume-bar-toggle-mute-button'); if (b) b.click(); } },
    get currentTime() { const st = songTime(); return st ? st.cur : 0; },
    set currentTime(t) { seekSong(t); },
    get duration() { const st = songTime(); return st ? st.dur : NaN; },
    play() { if (this.paused) { const b = yt('PlayPause'); if (b) b.click(); } return Promise.resolve(); },
    pause() { if (!this.paused) { const b = yt('PlayPause'); if (b) b.click(); } },
    get playbackRate() { const m = realMedia(); return m ? m.playbackRate : 1; },
    set playbackRate(r) { const m = realMedia(); if (m) { m.defaultPlaybackRate = r; m.playbackRate = r; } },
    get preservesPitch() { const m = realMedia(); return m ? m.preservesPitch !== false : true; },
    set preservesPitch(p) { const m = realMedia(); if (m) m.preservesPitch = p; },
  };
  const video = () => (spWidget() || yt('PlayPause') ? media : null);
  const getVolume = () => { const v = video(); return v ? Math.round(v.volume * 100) : 100; };
  // live: mid-drag (both write through Spotify's own slider, so its state stays right)
  const setVolume = val => { media.volume = Math.max(0, Math.min(1, val / 100)); };

  /* links: the song's title link (to its album) and the artists */
  const spTitleLink = () => { const w = spWidget(); return w && (tid('context-item-link', w) || $('a[href^="/album/"], a[href*="/track/"]', w)); };
  const spArtistLinks = () => { const w = spWidget(); return w ? [...w.querySelectorAll('a[href^="/artist/"], a[href^="/show/"]')] : []; };
  const ytLinks = () => {
    const t = spTitleLink(), a = spArtistLinks();
    return t ? [...a, t] : a;
  };
  const idFrom = (href, kind) => { const m = decodeURIComponent(href || '').match(new RegExp(`(?:/|spotify:)${kind}[/:]([A-Za-z0-9]{22})`)); return m ? m[1] : ''; };
  const curVideoId = () => {                     // the playing track's id ('' when the page doesn't say)
    const w = spWidget();
    for (const a of w ? w.querySelectorAll('a[href]') : []) { const id = idFrom(a.getAttribute('href'), 'track'); if (id) return id; }
    return '';
  };

  /* like: Spotify's "add to Liked Songs" button beside the song */
  const LIKE_BTN = '[data-testid="add-button"], button[aria-checked]:not([data-testid^="control-button"], [role="switch"], [role="menuitemcheckbox"])';
  const ytLike = keepFound(() => {
    const w = spWidget(), b = spBar();
    if (w && $(LIKE_BTN, w)) return $(LIKE_BTN, w);
    const inBar = b && [...b.querySelectorAll(LIKE_BTN)].find(n => !n.closest('[data-testid="player-controls"]'));
    return inBar || [...document.querySelectorAll(SP_RIGHT)].map(p => $(LIKE_BTN, p)).find(Boolean) || null;
  });
  const isLiked = lk => !!lk && lk.getAttribute('aria-checked') === 'true';

  // shuffle and repeat, from the buttons: repeat is aria-checked false / true (all) / mixed (one)
  const ytQueueModes = () => {
    const r = yt('Repeat'), s = yt('Shuffle');
    if (!r && !s) return null;
    const rc = r && r.getAttribute('aria-checked');
    const sc = s && s.getAttribute('aria-checked');
    const sl = (s && s.getAttribute('aria-label')) || '';
    return { repeat: rc === 'mixed' ? 'ONE' : rc === 'true' ? 'ALL' : 'NONE',
      shuffle: sc != null ? sc !== 'false' : /^disable/i.test(sl) };
  };

  // Spotify's own lyrics / queue / device buttons
  const spBtn = id => tid(id, spBar() || document);

  // keys Spotify understands, when a button can't be found
  const key = (k, shift) => {
    const o = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, shiftKey: !!shift, ctrlKey: true, bubbles: true, cancelable: true };
    document.body.dispatchEvent(new KeyboardEvent('keydown', o));
  };

  window.amDebug = () => {
    const r = { PlayerBar: spBar(), Widget: spWidget(), Position: posInput(), Volume: volInput(), Like: ytLike(), Media: realMedia(),
      Lyrics: spBtn('lyrics-button'), Queue: spBtn('control-button-queue') };
    for (const n of Object.keys(CTRL)) r[n] = yt(n);
    console.table(Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v ? 'found' : 'MISSING'])));
    // everything the song part of Spotify's bar is made of, as text to send along with a bug report
    const say = n => n.tagName.toLowerCase() + ['data-testid', 'aria-label', 'aria-checked', 'href'].map(k => n.hasAttribute(k) ? ` ${k}="${n.getAttribute(k).slice(0, 60)}"` : '').join('');
    const b = spBar();
    return ['r1fy ' + VERSION, ...Object.entries(r).map(([k, v]) => (v ? 'ok       ' : 'MISSING  ') + k), '',
      ...(b ? [...b.querySelectorAll('[data-testid], button, a[href]')].map(say) : ['no player bar'])].join('\n');
  };
