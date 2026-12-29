// ==UserScript==
// @name         r1fy
// @namespace    r1fy
// @version      0.3.0
// @description  The r1ytm bar for the Spotify web player. A port of r1ytm by R1ftzy (MIT).
// @match        https://open.spotify.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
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
// r1fy: the r1ytm bar, for the Spotify web player
// Browser extension content script (Chrome + Firefox).
// Injected on https://open.spotify.com/* only.
(() => {
  'use strict';
  const VERSION = '0.3.0';
  const VERSION_NAME = '0.3.0';

  /* ---------- settings ---------- */
  const PLAYER_PAGE_BAR_SPACE = '88px';          // space the player page keeps free for the bar until it's measured (follows the bar size)
  const ANIM_MS = 700;                           // player page open / background fade-out duration
  const FADE_IN_MS = 280;                        // how fast the page comes back after closing the player
  const ANIM_EASE = 'cubic-bezier(.16, 1, .3, 1)'; // expo-out: fast start, long soft landing
  const SLIDE_FROM = '12vh';                     // how far from the bar's side the player page starts its slide
  const CLOSE_MS = 320;                          // player page close toward a top / left / right bar
  const CLOSE_EASE = 'cubic-bezier(.4, 0, 1, 1)'; // ease-in: leaves gently, then goes
  const POP_OPEN_MS = 560;                       // left / right bar: the player page grows out of the bar's art
  const POP_CLOSE_MS = 360;                      // ...and goes back into it
  const MINI_ART_FADE_MS = 450;                  // mobile: fade-in of Spotify's own mini art after the player page closes
  const MINI_ART_DELAY_MS = 400;                 // ...starting this long after the page reports closed
  const CIRCLE_DELAY_MS = 300;                   // art circle: the bar bounces this long after the player page starts to open
  const CIRCLE_BOUNCE_MS = 520;                  // ...the bounce away from the bar's edge and back
  const CIRCLE_BOUNCE_PX = 16;                   // ...how far it goes
  const CIRCLE_GROW_MS = 900;                    // ...the circle growing until it covers the page
  const CIRCLE_BLUR = 90;                        // ...how blurred the art is (px)
  const CIRCLE_SHRINK_MS = 650;                  // ...the circle shrinking back into the bar when the page closes
  const CIRCLE_CATCH_MS = 380;                   // ...the bar catching it (a small push into its edge and back)
  const CIRCLE_CATCH = 0.45;                     // ...how far, as a part of CIRCLE_BOUNCE_PX
  const CIRCLE_FADE_MS = 800;                    // ...fade to the next song's art
  const CIRCLE_SPIN_S = 40;                      // ...seconds per turn of the blurred art
  const VINYL_SPIN = [0, 40, 16, 1.8];           // vinyl: seconds per turn for the Spin choice (0 = still; 1.8 s = 33⅓ rpm)

  /* ---------- icons & helpers ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  const P = {
    rew: 'M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z',
    ff: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z',
    play: 'M8 5v14l11-7z',
    pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
    shuffle: 'M10.59 9.17 5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z',
    repeat: 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4z',
    more: 'M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z',
    heart: 'M16.5 3c-1.74 0-3.41.81-4.5 2.09C10.91 3.81 9.24 3 7.5 3 4.42 3 2 5.42 2 8.5c0 3.78 3.4 6.86 8.55 11.54L12 21.35l1.45-1.32C18.6 15.36 22 12.28 22 8.5 22 5.42 19.58 3 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87C13.46 5.99 14.96 5 16.5 5c2 0 3.5 1.5 3.5 3.5 0 2.89-3.14 5.74-7.9 10.05z',
    heartFill: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
    lyrics: 'M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H6l-2 2V4h16v12zM8 13h2l1-2V7H7v4h2zm5 0h2l1-2V7h-4v4h2z',
    queue: 'M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z',
    vol: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z',
    mute: 'M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4 9.91 6.09 12 8.18V4z',
    expand: 'M21 11V3h-8l3.29 3.29-10 10L3 13v8h8l-3.29-3.29 10-10z',
    shrink: 'M22 3.41 16.71 8.7 20 12h-8V4l3.29 3.29L20.59 2 22 3.41zM3.41 22l5.29-5.29L12 20v-8H4l3.29 3.29L2 20.59 3.41 22z',
  };
  const svg = d => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    s.append(p);
    return s;
  };
  // the idle mark: a filled circle, a ring and a play triangle
  const ytLogo = () => {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    const add = (tag, attrs) => {
      const e = document.createElementNS(NS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      s.append(e);
    };
    add('circle', { cx: 12, cy: 12, r: 11, class: 'am-logo-bg' });
    add('circle', { cx: 12, cy: 12, r: 6.2, fill: 'none', 'stroke-width': 1.4, class: 'am-logo-ring' });
    add('path', { d: 'M10.2 9.2v5.6L14.9 12z', class: 'am-logo-tri' });
    return s;
  };
  /* ---------- animation speed / off (Bar & menus > Animations) ---------- */
  // Every r1fy animation is scaled by one factor: 1 / speed, or 0 when animations are off (applySettings() in
  // settings-panel.js sets both). JS durations go through dur(); CSS durations through motionCss(), which every style
  // sheet made with el() runs through (below), so a new sheet is covered without doing anything.
  let motionK = 1, motionOff = false;
  const dur = ms => ms * motionK;
  // CSS: each time in a transition / animation declaration becomes calc(<time> * var(--am-k, 1)). Off: --am-k is a tiny
  // number, not 0, so transitionend / animation end states still happen. Endless animations (the spins) keep their own
  // speed and are paused while animations are off (--am-play).
  const MOTION_DECL = /((?:-webkit-)?(?:transition|animation)(?:-duration|-delay)?\s*:)([^;{}]*)/g;
  const motionCss = css => css.replace(MOTION_DECL, (all, prop, val) => /\binfinite\b/.test(val)
    ? `${all}; animation-play-state: var(--am-play, running)`
    : prop + val.replace(/(^|[\s,(])(\d*\.?\d+)(ms|s)\b/g, (m, pre, n, u) => `${pre}calc(${n}${u} * var(--am-k, 1))`));
  // a <style> made by el() rewrites what is put in it, and gives back what was put in (callers compare it to skip writes)
  const nodeText = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent');
  const motionStyle = e => Object.defineProperty(e, 'textContent', { configurable: true,
    get() { return this.amRaw !== undefined ? this.amRaw : nodeText.get.call(this); },
    set(v) { this.amRaw = String(v); nodeText.set.call(this, motionCss(this.amRaw)); } });
  const el = (tag, cls, parent) => {
    const e = document.createElement(tag);
    if (tag === 'style') motionStyle(e);
    if (cls) e.className = cls;
    if (parent) parent.append(e);
    return e;
  };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };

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
  /* ---------- the player page (ours: Spotify has none like it), lyrics, queue, hiding Spotify's bar ---------- */
  const reduceMotionMq = matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = { get matches() { return motionOff || reduceMotionMq.matches; } };
  let animatingUntil = 0;
  const mobileMq = matchMedia('(max-width: 700px)');
  const isMobile = () => mobileMq.matches;
  const isFullscreen = () => !!document.fullscreenElement;

  const ppEl = el('div', 'am-pp');
  const ppBg = el('div', 'am-pp-bg', ppEl);
  const ppMain = el('div', 'am-pp-main', ppEl);
  const ppArt = el('img', 'am-pp-art', ppMain);
  const ppTitle = el('div', 'am-pp-title', ppMain);
  const ppSub = el('div', 'am-pp-sub', ppMain);
  const ppClose = el('button', 'am-pp-x', ppEl);
  ppClose.title = 'Close';
  ppClose.append(svg('M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z'));

  let ppOpen = false;
  const playerPage = () => (ppOpen ? ppEl : null);
  const pageOpen = () => ppOpen;
  const stateOpen = () => ppOpen;
  const uiState = () => (ppOpen ? 'PLAYER_PAGE_OPEN' : 'PLAYER_BAR_ONLY');
  const sheetOpen = () => false;
  const slideFrom = () => posNow === 'top' ? `0 -${SLIDE_FROM}` : posNow === 'left' ? `-${SLIDE_FROM} 0`
    : posNow === 'right' ? `${SLIDE_FROM} 0` : `0 ${SLIDE_FROM}`;
  let ppAnim = null;
  const setPage = open => {
    if (open === ppOpen) return;
    ppOpen = open;
    html.classList.toggle('am-player-open', open);
    if (ppAnim) ppAnim.cancel();
    if (open) { if (!ppEl.isConnected) document.body.append(ppEl); syncPage(); }
    vinylPage(open);
    if (open) circleOpen(); else circleClose();
    if (reduceMotion.matches) { if (!open) ppEl.remove(); return; }
    const off = { opacity: 0, translate: slideFrom(), scale: '0.97' }, on = { opacity: 1, translate: '0 0', scale: '1' };
    animatingUntil = performance.now() + dur(ANIM_MS);
    ppAnim = ppEl.animate(open ? [off, on] : [on, off],
      { duration: dur(open ? ANIM_MS : CLOSE_MS), easing: open ? ANIM_EASE : CLOSE_EASE, fill: open ? 'none' : 'forwards' });
    if (!open) { const a = ppAnim; a.finished.then(() => { if (!ppOpen) { a.cancel(); ppEl.remove(); } }, () => {}); }
  };
  const togglePage = () => setPage(!ppOpen);
  ppClose.addEventListener('click', () => setPage(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && ppOpen && !menuEl && !setEl) setPage(false); });

  // the song on the page, from the media session (the loop calls this)
  const syncPage = () => {
    if (!ppOpen) return;
    const m = navigator.mediaSession.metadata;
    const src = hqFor(artOf(m));
    if (src && ppArt.getAttribute('src') !== src) { ppArt.src = src; ppBg.style.backgroundImage = `url("${src}")`; }
    const t = (m && m.title) || 'Nothing playing', s = m ? [m.artist, m.album].filter(Boolean).join(' · ') : '';
    if (ppTitle.textContent !== t) ppTitle.textContent = t;
    if (ppSub.textContent !== s) ppSub.textContent = s;
  };
  const artOf = m => (m && m.artwork && m.artwork.length ? m.artwork[m.artwork.length - 1].src : '');

  /* lyrics and queue are Spotify's own views: our page closes and its button is pressed */
  const LYRICS = ['lyrics-button'];
  const UPNEXT = ['control-button-queue'];
  const showTab = id => {
    setPage(false);
    const b = spBtn(id);
    if (b && !b.disabled) { b.click(); kickState(); }
    else toast(id === 'lyrics-button' ? 'No lyrics for this song' : 'Queue button not found');
  };
  const tabActive = id => {
    const b = spBtn(id);
    if (id === 'lyrics-button' && onLyricsPage()) return true;
    return !!b && (b.getAttribute('data-active') === 'true' || b.getAttribute('aria-pressed') === 'true');
  };

  /* hide Spotify's bar (it stays in the page: our buttons press its buttons) and keep the page clear of ours */
  // a new account: the profile picture shares a round holder with a "getting started" ring, which opens when pointed at
  const SP_PROFILE = '[data-testid="global-nav-bar"] div:has(> div + div > [data-testid="user-widget-link"]):not(:has([data-testid="whats-new-feed-button"], [data-testid="friend-activity-button"]))';
  const hideStyle = el('style', null, document.head);
  hideStyle.textContent = `
    ${SP_BAR_ROW}, .Root__now-playing-bar, [data-testid="now-playing-bar"] { height: 0 !important; min-height: 0 !important; overflow: hidden !important;
      opacity: 0 !important; pointer-events: none !important; margin: 0 !important; padding: 0 !important; }
    /* the logo keeps its place, so the search stays in the middle */
    html.am-no-logo [data-testid="global-nav-bar"] a[href="/"] { visibility: hidden; }
    html.am-no-install [data-testid="global-nav-bar"] a[href="/download"] { display: none !important; }
    html.am-no-news [data-testid="global-nav-bar"] [data-testid="whats-new-feed-button"],
    html.am-no-friends [data-testid="global-nav-bar"] [data-testid="friend-activity-button"],
    html.am-no-profile [data-testid="global-nav-bar"] [data-testid="user-widget-link"], html.am-no-profile ${SP_PROFILE},
    html.am-no-ring ${SP_PROFILE} > div:not(:has(> [data-testid="user-widget-link"])) { display: none !important; }
    html.am-no-ring ${SP_PROFILE} { width: 48px !important; background: none !important; }
    .am-pp { position: fixed; inset: 0; z-index: 99990; display: grid; place-items: center; overflow: hidden; background: #0d0d0f;
      color: #fff; font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); }
    .am-pp-bg { position: absolute; inset: -80px; background: center / cover no-repeat; filter: blur(70px) saturate(160%) brightness(.45); }
    .am-pp-main { position: relative; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 0 24px 90px;
      max-width: 100%; box-sizing: border-box; }
    .am-pp-art { width: min(52vh, 80vw); aspect-ratio: 1; object-fit: cover; border-radius: 16px; box-shadow: 0 30px 80px rgb(0 0 0 / .5);
      margin-bottom: 14px; }
    .am-pp-art:not([src]) { visibility: hidden; }
    .am-pp-title { font-size: clamp(20px, 3.2vh, 34px); font-weight: 700; text-align: center; }
    .am-pp-sub { font-size: 15px; color: rgb(255 255 255 / .6); text-align: center; }
    .am-pp-x { all: unset; position: absolute; top: 18px; left: 18px; width: 38px; height: 38px; display: grid; place-items: center;
      border-radius: 50%; cursor: pointer; background: rgb(255 255 255 / .1); z-index: 2; }
    .am-pp-x svg { width: 24px; height: 24px; fill: #fff; }
    html.am-pos-top .am-pp-x { top: auto; bottom: 18px; }
    html.am-pos-left .am-pp-x { left: auto; right: 18px; }
  `;
  const hideBase = () => {
    html.classList.toggle('am-fs', isFullscreen());
  };
  /* ---------- our popup: events. Spotify's own context menus get the same glass ---------- */
  // Spotify's menus (right-click, the "..." buttons) keep working as they are; only their look changes.
  const menuSkin = el('style', null, document.head);
  menuSkin.textContent = `
    #context-menu ul[role="menu"], [data-tippy-root] ul[role="menu"] {
      background: rgb(34 34 36 / var(--am-menu-a, .72)) !important;
      backdrop-filter: blur(var(--am-menu-blur, 40px)) saturate(190%); -webkit-backdrop-filter: blur(var(--am-menu-blur, 40px)) saturate(190%);
      border: 1px solid rgb(255 255 255 / .12) !important; border-radius: 16px !important; padding: 6px !important;
      box-shadow: 0 18px 50px rgb(0 0 0 / .45) !important; }
    #context-menu [role="menuitem"] { border-radius: 10px; }
  `;
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click']) {
    addEventListener(type, e => {
      if (!menuEl) return;
      if (menuEl.contains(e.target)) {
        if (e.target.closest('.am-menu-slide')) return;
        e.stopPropagation();
        if (type === 'pointerdown' || type === 'mousedown') e.preventDefault();
        if (type === 'click') {
          const b = e.target.closest('.am-menu-item');
          if (b && menuItemOf.has(b) && !b.classList.contains('am-menu-off')) pickMenuItem(menuItemOf.get(b), e);
        }
        return;
      }
      if (type === 'pointerdown' && !(menuAnchor && menuAnchor.contains(e.target))) closeMenu();
    }, true);
  }
  addEventListener('keydown', e => {
    if (!menuEl) return;
    const list = [...menuEl.querySelectorAll('.am-menu-item:not(.am-menu-off)')];
    const i = list.findIndex(b => b.classList.contains('am-kb'));
    const go = n => { list.forEach(b => b.classList.remove('am-kb')); list[(n + list.length) % list.length].classList.add('am-kb'); };
    if (e.key === 'Escape') closeMenu();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) go(i + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) go(i < 0 ? -1 : i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Enter' || e.key === ' ') { if (i >= 0) pickMenuItem(menuItemOf.get(list[i])); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  /* ---------- "more" menu: our own popup ---------- */
  // Our own popup with a fixed layout (Spotify's wording and icons). Liked songs / album / artist use the bar's hooks;
  // every other item runs the matching item of Spotify's own menu, which is opened invisibly for that.
  const MI = {   // [viewBox size, path] — Spotify's icons
    ai: [24, 'M12 2l1.9 5.6L19.5 9.5l-5.6 1.9L12 17l-1.9-5.6L4.5 9.5l5.6-1.9L12 2Zm7 11 .9 2.6 2.6.9-2.6.9L19 20l-.9-2.6-2.6-.9 2.6-.9L19 13ZM5 15l.7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7L5 15Z'],
    playNext: [24, 'M6 2.86V5H3a1 1 0 00-1 1v12a1 1 0 102 0V7h2v2.137a.5.5 0 00.748.434L13 5.998 6.748 2.426A.5.5 0 006 2.86ZM21 5h-5a1 1 0 100 2h5a1 1 0 100-2Zm0 6H9a1 1 0 000 2h12a1 1 0 000-2Zm0 6H9a1 1 0 000 2h12a1 1 0 000-2Z'],
    addQueue: [24, 'M21 6.998a1 1 0 100-2H9a1 1 0 000 2h12ZM6 21.138a.5.5 0 00.748.434L13 18l-6.252-3.573A.5.5 0 006 14.86V17H4V6a1 1 0 00-2 0v12a1 1 0 001 1h3v2.138Zm15-8.14a1 1 0 000-2H9a1 1 0 000 2h12Zm0 6a1 1 0 000-2h-5a1 1 0 000 2h5Z'],
    playlist: [18, 'M14.25 11.25A.75.75 0 0115 12v1.5h1.5a.75.75 0 010 1.5H15v1.5a.75.75 0 01-1.5 0V15H12a.75.75 0 010-1.5h1.5V12a.75.75 0 01.75-.75Zm-4.5 3H3a.75.75 0 010-1.5h6.75v1.5Zm5.25-6a.75.75 0 010 1.5H3a.75.75 0 010-1.5h12Zm0-4.5a.75.75 0 010 1.5H3a.75.75 0 010-1.5h12Z'],
    share: [18, 'M7.5 2.369v3.263c-4.394.18-6.529 3.25-6.733 9.795-.011.354.433.513.659.24 2.347-2.838 3.262-3.258 6.074-3.291v3.259a.75.75 0 001.235.572l8.515-7.205-8.515-7.205a.75.75 0 00-1.235.572ZM9 7.07V3.986l5.928 5.016L9 14.017v-3.159l-1.517.018c-1.452.017-2.69.127-3.898.768-.35.186-.683.41-1.01.67.266-1.46.687-2.543 1.222-3.32.797-1.156 1.956-1.789 3.765-1.863L9 7.07Z'],
    mix: [18, 'M3.166 3.161a.75.75 0 011.06 1.06 6.753 6.753 0 000 9.548.75.75 0 01-1.06 1.06 8.253 8.253 0 010-11.668Zm10.607 0a.75.75 0 011.061 0 8.251 8.251 0 010 11.668.75.75 0 01-1.06-1.06 6.752 6.752 0 000-9.547.75.75 0 010-1.06Zm-2.122 2.126a.75.75 0 011.06 0 5.25 5.25 0 010 7.424.75.75 0 01-1.06-1.06 3.75 3.75 0 000-5.303.75.75 0 010-1.06Zm-6.363-.004a.75.75 0 111.06 1.06 3.751 3.751 0 00-.813 4.088c.189.454.466.867.814 1.216a.75.75 0 01-1.06 1.06A5.253 5.253 0 013.75 8.995a5.252 5.252 0 011.538-3.712Zm5.962 3.712-3.75 2.25v-4.5l3.75 2.25Z'],
    album: [18, 'M9 .75a8.25 8.25 0 100 16.5A8.25 8.25 0 009 .75Zm0 1.5a6.75 6.75 0 110 13.5 6.75 6.75 0 010-13.5Zm3.182 3.038a.375.375 0 00-.048.47l.048.06.202.216c.39.444.687.96.877 1.519l.086.282.027.071a.375.375 0 00.709-.19l-.012-.074-.1-.33a5.299 5.299 0 00-1.023-1.773l-.236-.25-.059-.05a.376.376 0 00-.471.049Zm-1.06 1.061a.376.376 0 00-.049.472l.048.059.135.143c.26.296.458.64.585 1.013l.057.189.027.07a.376.376 0 00.697-.265 3.75 3.75 0 00-.802-1.5l-.169-.18-.058-.048a.375.375 0 00-.472.048M9 6.75a2.25 2.25 0 100 4.5 2.25 2.25 0 000-4.5Zm0 1.5a.75.75 0 110 1.5.75.75 0 010-1.5ZM5.643 9.512a.375.375 0 00-.278.384l.013.075.071.235c.158.466.407.896.73 1.266l.17.18.058.047a.376.376 0 00.52-.52l-.048-.058-.135-.144a3 3 0 01-.585-1.012l-.056-.189-.028-.07a.376.376 0 00-.432-.194Zm-1.449.387a.376.376 0 00-.265.46 5.25 5.25 0 001.123 2.102l.236.25.059.05a.376.376 0 00.52-.52l-.049-.06-.202-.215a4.5 4.5 0 01-.877-1.519l-.086-.282-.027-.071a.375.375 0 00-.432-.195Z'],
    artist: [18, 'M9 1.5A3.75 3.75 0 109 9a3.75 3.75 0 000-7.5ZM9 3a2.25 2.25 0 110 4.5A2.25 2.25 0 019 3Zm5.25 6.665v3.216a2.244 2.244 0 00-3 2.119 2.25 2.25 0 004.5 0v-3.226l1.96 1.177a.192.192 0 00.29-.164V11.48a.38.38 0 00-.18-.32l-3-1.815a.375.375 0 00-.57.32ZM9 9.75a6 6 0 00-6 6 .75.75 0 101.5 0 4.5 4.5 0 016.84-3.842l1.084-1.083A6 6 0 009 9.75Zm4.5 4.5a.75.75 0 110 1.5.75.75 0 010-1.5Z'],
    credits: [18, 'M13.5 2.249a3 3 0 00-2.435 1.253c.447.231.851.535 1.197.9A1.5 1.5 0 1113.5 6.75a.687.687 0 01-.065-.004 4.5 4.5 0 01.002 1.502l.063.002a3 3 0 000-6.001Zm-9 .002a3 3 0 100 6l.063-.002a4.5 4.5 0 010-1.502.913.913 0 01-.063.004 1.5 1.5 0 111.237-2.348 4.5 4.5 0 011.198-.9A3 3 0 004.5 2.251ZM9 4.5a3 3 0 100 6 3 3 0 000-6ZM9 6a1.5 1.5 0 110 3 1.5 1.5 0 010-3Zm4.5 2.999c-.087 0-.173.003-.26.008a4.5 4.5 0 01-1.049 1.664l.115.077.046-.02a3.003 3.003 0 014.148 2.771.75.75 0 101.5 0 4.503 4.503 0 00-4.5-4.5Zm-8.741.009a4.49 4.49 0 00-4.416 2.77A4.5 4.5 0 000 13.5a.75.75 0 101.5 0 3 3 0 014.148-2.771l.04.018.12-.076a4.497 4.497 0 01-1.049-1.663ZM9 11.25a4.5 4.5 0 00-4.5 4.5.75.75 0 101.5 0 3.001 3.001 0 016 0 .75.75 0 101.5 0 4.5 4.5 0 00-4.5-4.5Z'],
    library: [18, 'M14.25 1.5H3.75A1.5 1.5 0 002.25 3v12.665c0 .95 1.037 1.538 1.852 1.049L9 13.774l4.898 2.94a1.223 1.223 0 001.852-1.049V3a1.5 1.5 0 00-1.5-1.5ZM3.75 15.175V3h10.5v12.175l-4.864-2.918L9 12.025l-.386.232-4.864 2.918Z'],
    like: [18, 'm7.748.854.779.13a3 3 0 012.44 3.588L10.5 6.75h3.046a2.748 2.748 0 012.204 4.387l.015.066A2.862 2.862 0 0115 13.874v.033c0 .227-.037.452-.109.668l-.08.21a2.815 2.815 0 01-2.59 1.715H9.516l-.294-.005a9.002 9.002 0 01-3.918-1.041l-.256-.142-.204-.116a1.502 1.502 0 00-.55-.186L4.102 15H2.625l-.116-.006a1.126 1.126 0 01-1.003-1.005l-.006-.114v-4.5c0-.62.504-1.124 1.125-1.124h1.342a.75.75 0 00.66-.395l.048-.107 2.24-6.403a.75.75 0 01.833-.491ZM6.09 8.243A2.25 2.25 0 013.967 9.75H3v3.749h1.1a3 3 0 011.49.395l.202.116a7.503 7.503 0 003.724.99h2.703c.566 0 1.07-.363 1.248-.9a.61.61 0 00.032-.193v-.655l.44-.439a1.36 1.36 0 00.363-1.272l-.014-.065-.157-.675.413-.556a1.248 1.248 0 00-.999-1.995H10.5a1.501 1.501 0 01-1.467-1.815L9.5 4.257a1.5 1.5 0 00-1.22-1.794l-.157-.026L6.09 8.243Z'],
    download: [24, 'M12 2a1 1 0 00-1 1v11.586l-4.293-4.293a1 1 0 10-1.414 1.414L12 18.414l6.707-6.707a1 1 0 10-1.414-1.414L13 14.586V3a1 1 0 00-1-1Zm7 18H5a1 1 0 000 2h14a1 1 0 000-2Z'],
    pin: [18, 'M15.755 4.724 8.775.694 8.655.64a.637.637 0 00-.623 1.08l.105.075.55.318-2.545 4.409-1.289.345a1.13 1.13 0 00-.683.525l-.758 1.313a.563.563 0 00.206.769l7.108 4.104c.27.155.613.063.77-.206l.757-1.313c.15-.259.19-.566.113-.854l-.345-1.289 2.545-4.409.551.319.118.053c.24.08.508.008.676-.182l.075-.104a.64.64 0 00-.128-.794l-.103-.075ZM7.442 7.272 9.874 3.06l3.28 1.894-2.43 4.212a1.5 1.5 0 00-.15 1.138l.304 1.138-.213.368-5.484-3.166.212-.368 1.138-.305a1.5 1.5 0 00.911-.699Zm-2.079 9.09 2.545-4.41-1.47-.848-2.545 4.409-.113 1.893 1.583-1.044Z'],
    removeQueue: [18, 'M9 .75a8.25 8.25 0 100 16.5A8.25 8.25 0 009 .75Zm0 1.5a6.75 6.75 0 110 13.5 6.75 6.75 0 010-13.5Zm3 6H6a.75.75 0 000 1.5h6a.75.75 0 100-1.5Z'],
    dismissQueue: [18, 'M15.97 11.47a.75.75 0 111.06 1.06l-1.345 1.345 1.345 1.345a.75.75 0 11-1.06 1.06l-1.345-1.345-1.345 1.345a.75.75 0 11-1.06-1.06l1.345-1.345-1.345-1.345a.75.75 0 111.06-1.06l1.345 1.345 1.345-1.345Zm-5.47 2.78H3a.75.75 0 010-1.5h7.5v1.5Zm4.5-6a.75.75 0 010 1.5H3a.75.75 0 010-1.5h12Zm0-4.5a.75.75 0 010 1.5H3a.75.75 0 010-1.5h12Z'],
    report: [18, 'm3 2.25-.11.055c-.392.196-.64.597-.64 1.036v12.41a.75.75 0 101.5 0v-4.87a5.451 5.451 0 014.687.087L9 11.25l.357.166A6.701 6.701 0 0015 11.25l.11-.055c.343-.171.575-.5.628-.873l.012-.163V3.344a.908.908 0 00-1.313-.812 5.45 5.45 0 01-4.874 0L9 2.25a6.7 6.7 0 00-6 0Zm5.33 1.342.564.282a6.95 6.95 0 005.356.356v5.715a5.2 5.2 0 01-4.58-.037l-.564-.282A6.95 6.95 0 003.75 9.27V3.555a5.2 5.2 0 014.58.037Z'],
    stats: [18, 'M15.153 1.508 15 1.5H3A1.5 1.5 0 001.5 3v12l.008.153A1.5 1.5 0 003 16.5h12l.153-.008a1.5 1.5 0 001.34-1.339L16.5 15V3a1.5 1.5 0 00-1.347-1.492ZM3 15V3h12v12H3Zm6-9.75a.75.75 0 00-.75.75v6.75h1.5V6A.75.75 0 009 5.25ZM6 7.5a.75.75 0 00-.75.75v4.5h1.5v-4.5A.75.75 0 006 7.5ZM12 9a.75.75 0 00-.75.75v3h1.5v-3A.75.75 0 0012 9Z'],
    speed: [24, 'M20.38 8.57l-1.23 1.85a8 8 0 01-.22 7.58H5.07A8 8 0 0115.58 6.85l1.85-1.23A10 10 0 003.35 19a2 2 0 001.72 1h13.85a2 2 0 001.74-1 10 10 0 00-.27-10.44zm-9.79 6.84a2 2 0 002.83 0l5.66-8.49-8.49 5.66a2 2 0 000 2.83z'],
  };
  const menuIcon = ([size, d]) => {
    const s = svg(d);
    s.setAttribute('viewBox', `0 0 ${size} ${size}`);
    return s;
  };

  const shown = n => n.getClientRects().length > 0;
  const nextFrame = () => new Promise(r => { requestAnimationFrame(r); setTimeout(r, 50); });
  /* Spotify's menu for the playing song (right-click on it in Spotify's bar), used invisibly to run the actions */
  const spMenu = () => $('#context-menu [role="menu"], [data-tippy-root] [role="menu"]');
  const spMenuItem = re => [...(spMenu() ? spMenu().querySelectorAll('[role="menuitem"]') : [])].find(n => re.test(n.textContent.trim()));
  const spMenuShut = () => { for (const n of [document.activeElement, document.body]) if (n) n.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true })); };
  // opened on the song's title, else its cover or an artist: the first one that brings up a menu
  const openSpMenu = async w => {
    const at = moreBtn.getBoundingClientRect();
    const tries = [spTitleLink(), $('[data-testid="context-item-info-title"]', w), $('img', w), ...spArtistLinks().slice(0, 1), w.firstElementChild, w];
    for (const n of new Set(tries.filter(Boolean))) {
      n.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window, button: 2, buttons: 2,
        clientX: Math.max(8, at.left - 220), clientY: at.top }));
      const t0 = performance.now();
      while (!spMenu() && performance.now() - t0 < 500) await nextFrame();
      if (spMenu()) return true;
    }
    return false;
  };
  const hoverOver = n => {
    for (const t of ['pointerover', 'pointerenter', 'pointermove']) n.dispatchEvent(new PointerEvent(t, { bubbles: true, view: window }));
    for (const t of ['mouseover', 'mouseenter', 'mousemove']) n.dispatchEvent(new MouseEvent(t, { bubbles: true, view: window }));
  };
  const runSpItem = async (re, label) => {
    const w = spWidget();
    if (!w) { toast('Nothing is playing'); return; }
    html.classList.add('am-menu-proxy');
    let left = false;                      // Spotify's menu stays on screen (a list to pick from)
    try {
      if (!await openSpMenu(w)) { toast("Could not open Spotify's menu"); return; }
      let hit = null;
      const t0 = performance.now();
      while (!(hit = spMenuItem(re)) && performance.now() - t0 < 600) await nextFrame();      // some items come a moment later
      if (!hit) { toast('Spotify has no "' + label + '" for this song'); spMenuShut(); return; }
      if (hit.hasAttribute('aria-expanded') || hit.hasAttribute('aria-haspopup')) { left = true; html.classList.remove('am-menu-proxy'); hoverOver(hit); }
      else hit.click();
    } finally { if (!left) setTimeout(() => html.classList.remove('am-menu-proxy'), 250); }
  };

  // byline link indices: the album, and the first link that isn't the album (the artist)
  const artistIdx = () => ytLinks().findIndex((a, i) => i !== albumIdx && a !== spTitleLink());

  // tiles = quick actions on top; groups are separated by a line; the last group is shown quieter.
  // `re` items run Spotify's own menu item with a matching label (and take over its wording, e.g. "Remove from library").
  // the speed row: − value + inside the row; the menu stays open. − / + step by 0.05×; a click on the value goes back
  // to 1×; a click elsewhere on the row (or Enter) steps up and wraps around after 2×. Pointing at the row (or the
  // keyboard highlight) folds out a line under it, inside the row: a slider and a Keep pitch switch.
  // The slider goes from 0.5× to 2× in 0.01× steps and snaps to 1× near it. It is not an <input>: the menu keeps
  // pointer presses from the page (ytm-menus.js), which would stop a native slider from dragging, so it handles its own.
  const SPEED_MIN = 50, SPEED_MAX = 200, SPEED_STEP = 5, SPEED_SNAP = 3;
  const speedStepFrom = (s, d) => Math.max(SPEED_MIN, Math.min(SPEED_MAX,
    d > 0 ? Math.floor(s / SPEED_STEP) * SPEED_STEP + SPEED_STEP : Math.ceil(s / SPEED_STEP) * SPEED_STEP - SPEED_STEP));
  const speedSlider = (parent, onMove, hold) => {
    const sl = el('div', 'am-menu-slide', parent);
    const fillEl = el('div', 'am-menu-slide-fill', sl);
    el('div', 'am-menu-slide-one', sl).style.left = ((100 - SPEED_MIN) / (SPEED_MAX - SPEED_MIN) * 100) + '%';
    const knob = el('div', 'am-menu-slide-knob', sl);
    const show = () => {
      const p = (settings.speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN) * 100;
      fillEl.style.width = p + '%';
      knob.style.left = p + '%';
    };
    const at = e => {
      const r = sl.getBoundingClientRect();
      let v = Math.round(SPEED_MIN + Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (SPEED_MAX - SPEED_MIN));
      if (Math.abs(v - 100) <= SPEED_SNAP) v = 100;
      return v;
    };
    let dragging = false;
    sl.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      dragging = true;
      sl.setPointerCapture(e.pointerId);
      sl.classList.add('am-drag');
      hold(true);                            // stays folded out while dragging, even when the pointer leaves the row
      onMove(at(e), false);
    });
    sl.addEventListener('pointermove', e => { if (dragging) { e.stopPropagation(); onMove(at(e), false); } });
    const end = e => {
      if (!dragging) return;
      dragging = false;
      sl.classList.remove('am-drag');
      hold(false);
      e.stopPropagation();
      onMove(settings.speed, true);
    };
    sl.addEventListener('pointerup', end);
    sl.addEventListener('pointercancel', end);
    for (const t of ['click', 'mousedown', 'mouseup', 'touchstart', 'touchend']) sl.addEventListener(t, e => e.stopPropagation());
    // wheel on the slider: 0.01× a notch
    sl.addEventListener('wheel', e => {
      e.preventDefault(); e.stopPropagation();
      onMove(Math.max(SPEED_MIN, Math.min(SPEED_MAX, settings.speed + (e.deltaY < 0 ? 1 : -1))), true);
    }, { passive: false });
    show();
    return show;
  };
  const speedItem = () => {
    const it = { icon: 'speed', label: 'Speed', keep: true };
    it.extra = b => {
      b.classList.add('am-menu-speedrow');
      const box = el('span', 'am-menu-speed', b);
      const minus = el('span', 'am-menu-sbtn', box);
      minus.textContent = '−'; minus.dataset.d = '-1'; minus.title = 'Slower';
      const val = el('span', 'am-menu-sval', box);
      val.dataset.d = '0'; val.title = 'Normal speed';
      const plus = el('span', 'am-menu-sbtn', box);
      plus.textContent = '+'; plus.dataset.d = '1'; plus.title = 'Faster';
      // the fold-out line: slider + Keep pitch
      const more = el('div', 'am-menu-speedx', b);
      let showSlide = null;
      const pitch = el('span', 'am-menu-pitch', more);
      pitch.textContent = 'Keep pitch';
      pitch.title = 'Off: the pitch goes up and down with the speed (nightcore / slowed)';
      it.show = () => {
        val.textContent = fmtSpeed(settings.speed / 100);
        b.classList.toggle('am-on', settings.speed !== 100);
        pitch.classList.toggle('am-on', !!settings.keepPitch);
        if (showSlide) showSlide();
      };
      // while dragging: the speed follows at once; saved when let go
      showSlide = speedSlider(more, (v, save) => { setSpeed(v, !save); it.show(); }, on => more.classList.toggle('am-hold', on));
      more.prepend(more.lastChild);          // the slider first, the switch at the end
      it.show();
    };
    it.run = e => {
      const tg = e && e.target && e.target.closest ? e.target : null;
      if (tg && tg.closest('.am-menu-pitch')) {
        settings.keepPitch = settings.keepPitch ? 0 : 1;
        saveSettings();
        syncSpeed();
        it.show();
        return;
      }
      if (tg && tg.closest('.am-menu-speedx')) return;   // the gap around the slider: nothing
      const t = tg ? tg.closest('[data-d]') : null;
      const d = t ? +t.dataset.d : 1, s = settings.speed;
      let n;
      if (d === 0) n = 100;
      else if (d > 0) n = !t && s >= SPEED_MAX ? SPEED_MIN : speedStepFrom(s, 1);
      else n = speedStepFrom(s, -1);
      setSpeed(n);
      if (it.show) it.show();
    };
    return it;
  };
  const menuModel = () => {
    const liked = isLiked(ytLike());
    const item = (icon, label, run) => run instanceof RegExp ? { icon, label, run: () => runSpItem(run, label) } : { icon, label, run };
    return {
      tiles: [
        item('addQueue', 'Add to queue', /add to queue/i),
        item('playlist', 'Add to playlist', /add to playlist/i),
        item('share', 'Share', () => openCopyPopup(nowTarget(), true)),
      ],
      groups: [
        [
          item('mix', 'Song radio', /song radio/i),
          albumIdx >= 0 && item('album', 'Go to album', () => openLink(albumIdx)),
          artistIdx() >= 0 && item('artist', 'Go to artist', () => openLink(artistIdx())),
          item('credits', 'View credits', /credits/i),
        ],
        [ item('like', liked ? 'In your Liked Songs' : 'Add to Liked Songs', () => likeBtn.click()) ],
        [ speedItem() ],
        [ settings.aiMode ? aiMenuItem(aiNowIds()) : null ],
      ].map(g => g.filter(Boolean)),
    };
  };

  let menuEl = null, menuAnchor = null, menuTrigger = null;   // menuTrigger: Spotify's 3-dot button of an open row menu
  const menuItemOf = new WeakMap();         // our item element -> its model entry

  const closeMenu = () => {
    if (!menuEl) return;
    const m = menuEl;
    menuEl = null;
    if (menuAnchor) menuAnchor.classList.remove('am-open');
    menuAnchor = null;
    menuTrigger = null;
    m.classList.add('am-menu-out');
    setTimeout(() => m.remove(), dur(160));
  };

  // an item with keep (the speed row) runs with the menu still open; it gets the click to see which part was hit
  const pickMenuItem = (it, e) => {
    if (!it.keep) closeMenu();
    it.run(e);
  };

  // build and show a popup: model = { tiles, groups }, head = { title, sub, img } or null,
  // place(m) positions it; returns the list of rendered items
  const buildMenu = (anchor, model, head, place) => {
    const { tiles, groups } = model;
    const m = el('div', 'am-menu');
    m.setAttribute('role', 'menu');

    if (head && head.title) {
      const h = el('div', 'am-menu-head', m);
      const img = el('img', 'am-menu-art', h);
      img.alt = '';
      if (head.img) img.src = head.img;
      const tx = el('div', 'am-menu-meta', h);
      el('div', 'am-menu-title', tx).textContent = head.title;
      if (head.sub) el('div', 'am-menu-sub', tx).textContent = head.sub;
    }

    const all = [];
    const item = (parent, it, cls) => {
      const b = el('div', cls, parent);
      b.setAttribute('role', 'menuitem');
      el('span', 'am-menu-ic', b).append(it.svg ? it.svg.cloneNode(true) : menuIcon(MI[it.icon]));
      it.labelEl = el('span', 'am-menu-label', b);
      it.labelEl.textContent = it.label;
      if (it.extra) it.extra(b);
      it.el = b;
      menuItemOf.set(b, it);
      all.push(it);
    };
    if (tiles.length) {
      const row = el('div', 'am-menu-tiles', m);
      row.style.gridTemplateColumns = `repeat(${tiles.length}, minmax(0, 1fr))`;
      tiles.forEach(it => item(row, it, 'am-menu-item am-menu-tile'));
    }
    groups.forEach((g, gi) => {
      if (!g.length) return;
      if (m.querySelector('.am-menu-item')) el('div', 'am-menu-sep', m);
      const box = el('div', 'am-menu-group' + (gi === groups.length - 1 ? ' am-menu-quiet' : ''), m);
      g.forEach(it => item(box, it, 'am-menu-item am-menu-row'));
    });

    place(m);
    menuEl = m;
    menuAnchor = anchor;
    anchor.classList.add('am-open');
    return all;
  };

  // the bar's 3-dot: fixed layout, on the page side of the bar (above a bottom bar, below a top bar), right edge at
  // the button; too tall -> it scrolls
  const openMenu = anchor => {
    if (menuEl) { closeMenu(); return; }
    const meta = navigator.mediaSession.metadata;
    const head = meta && meta.title
      ? { title: meta.title, sub: [meta.artist, meta.album].filter(Boolean).join(' · '), img: art.src } : null;
    const place = m => {
      const br = bar.getBoundingClientRect(), down = posNow === 'top';
      if (posNow === 'left' || posNow === 'right') {
        // beside the rail / card, its middle on the bar's middle (the bar's center line), kept on screen
        m.style.maxHeight = (innerHeight - 16) + 'px';
        document.body.append(m);
        // the layout size (offsetWidth / offsetHeight): not changed by the open animation
        const b = anchor.getBoundingClientRect(), r = { width: m.offsetWidth, height: m.offsetHeight };
        const left = posNow === 'left' ? br.right + 10 : br.left - 10 - r.width;
        const top = Math.max(8, Math.min(innerHeight - r.height - 8, br.top + br.height / 2 - r.height / 2));
        m.style.left = Math.max(8, left) + 'px';
        m.style.top = top + 'px';
        m.style.transformOrigin = `${posNow === 'left' ? '0' : '100%'} ${Math.round(b.top + b.height / 2 - top)}px`;
        return;
      }
      if (down) {
        m.style.top = (br.bottom + 10) + 'px';
        m.style.maxHeight = Math.max(160, innerHeight - br.bottom - 10 - 8) + 'px';
        m.classList.add('am-menu-down');
      } else {
        m.style.bottom = (innerHeight - br.top + 10) + 'px';
        m.style.maxHeight = Math.max(160, br.top - 10 - 8) + 'px';
      }
      document.body.append(m);
      const b = anchor.getBoundingClientRect(), r = m.getBoundingClientRect();
      const left = Math.max(8, Math.min(innerWidth - r.width - 8, b.right - r.width + 8));
      m.style.left = left + 'px';
      m.style.transformOrigin = `${Math.round(b.left + b.width / 2 - left)}px ${down ? '0' : '100%'}`;
    };
    buildMenu(anchor, menuModel(), head, place);
  };

  /* ---------- styles ---------- */
  const styleEl = el('style', null, document.head);
  styleEl.textContent = `
    .am-bar { --am-inset: 16px; --am-h: 60px; --am-s: var(--am-size, 1);
      /* idle logo colors (for the red brand logo: #ff0000, #fff, #fff) */
      --am-logo-bg: rgb(255 255 255 / .45);
      --am-logo-ring: rgb(20 20 20 / .85);
      --am-logo-tri: rgb(20 20 20 / .85);
      position: fixed; left: var(--am-inset); right: var(--am-inset); bottom: 14px; z-index: 99999;
      height: calc(var(--am-h) * var(--am-s)); cursor: pointer;
      display: grid; grid-template-columns: 1fr minmax(0, 540px) 1fr; align-items: center; gap: 16px;
      padding: 0 18px; border-radius: calc(22px * var(--am-s)); color: #fff;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif);
      background: rgb(40 40 40 / var(--am-bar-a, .28));
      backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); -webkit-backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%);
      border: 1px solid rgb(255 255 255 / .12);
      box-shadow: 0 8px 32px rgb(0 0 0 / .3), inset 0 1px 0 rgb(255 255 255 / .08);
      transition: left .35s cubic-bezier(.2,.8,.2,1), right .35s cubic-bezier(.2,.8,.2,1),
                  height .35s cubic-bezier(.2,.8,.2,1), border-radius .35s, padding .35s,
                  opacity .25s ease, transform .25s ease; }

    /* refraction: blur, saturation and displacement all come from the SVG filter */
    html.am-refract .am-bar { backdrop-filter: url(#am-refract); -webkit-backdrop-filter: url(#am-refract); }

    /* hidden in fullscreen */
    .am-bar.am-hidden { opacity: 0; transform: translateY(24px); pointer-events: none; }

    /* compact: centered pill, max 860px wide */
    .am-bar.am-compact { --am-inset: max(16px, calc(50% - 430px)); --am-h: 56px;
      grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; padding: 0 12px; border-radius: calc(18px * var(--am-s)); }
    .am-bar.am-compact .am-btn { width: calc(30px * var(--am-s)); height: calc(30px * var(--am-s)); }
    .am-bar.am-compact .am-group { gap: 2px; }

    /* classic: YouTube Music's own order. The song on the left, the transport centered (its play button a circle),
       time / like / menu / the rest on the right, the progress bar along the top edge */
    .am-bar.am-classic { --am-h: 64px; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 16px; padding: 0 14px; }
    .am-classic .am-lcd { display: none; }
    .am-cl-left { grid-column: 1; min-width: 0; display: flex; align-items: center; gap: 12px; }
    .am-cl-left .am-info { padding-bottom: 0; }
    .am-classic > .am-left { grid-column: 2; gap: 8px; }
    .am-cl-right { grid-column: 3; justify-self: end; min-width: 0; display: flex; align-items: center; gap: 4px; }
    .am-classic .am-btn.am-big { width: calc(44px * var(--am-s)); height: calc(44px * var(--am-s)); border-radius: 50%;
      background: rgb(255 255 255 / .1); }
    .am-classic .am-btn.am-big:hover { background: rgb(255 255 255 / .18); }
    .am-classic > .am-track { left: calc(22px * var(--am-s)); right: calc(22px * var(--am-s)); top: -4px; bottom: auto; }
    html.am-dock .am-classic > .am-track { left: 0; right: 0; }
    .am-time { font-size: calc(12px * var(--am-s)); color: rgb(255 255 255 / .6); font-variant-numeric: tabular-nums;
      white-space: nowrap; margin-right: 8px; }
    .am-idle .am-time { display: none; }

    .am-group { display: flex; align-items: center; gap: 4px; }
    .am-left  { justify-self: start; }
    .am-right { justify-self: end; }

    .am-btn { all: unset; position: relative; cursor: pointer; width: calc(34px * var(--am-s, 1)); height: calc(34px * var(--am-s, 1));
      display: grid; place-items: center; border-radius: 9px; transition: background .15s; }
    .am-btn:hover { background: rgb(255 255 255 / .1); }
    .am-btn svg { width: calc(22px * var(--am-s, 1)); height: calc(22px * var(--am-s, 1)); fill: rgb(255 255 255 / .8); pointer-events: none; transition: fill .15s; }
    .am-btn.am-dim svg { width: calc(18px * var(--am-s, 1)); height: calc(18px * var(--am-s, 1)); fill: rgb(255 255 255 / .5); }
    .am-btn.am-big svg { width: calc(30px * var(--am-s, 1)); height: calc(30px * var(--am-s, 1)); fill: rgb(255 255 255 / .9); }
    .am-btn.am-mode svg { width: calc(16px * var(--am-s, 1)); height: calc(16px * var(--am-s, 1)); fill: rgb(255 255 255 / .45); }
    .am-btn.am-on svg { fill: #1ed760; }
    /* repeat one: the 1 in the middle of the loop icon (the button is the icon's box, the icon is centered in it) */
    .am-btn.am-one::after { content: "1"; position: absolute; left: 50%; top: 50%; translate: -50% -48%;
      font: 800 calc(7.5px * var(--am-s, 1))/1 system-ui; color: #1ed760; pointer-events: none; }
    .am-btn.am-open { background: rgb(255 255 255 / .14); }

    .am-menu-item.am-menu-off { opacity: .35; pointer-events: none; }
    .am-menu { --am-ms: var(--am-menu-size, 1);
      position: fixed; z-index: 100001; width: calc(288px * var(--am-ms)); max-height: calc(100vh - 16px); overflow-y: auto;
      box-sizing: border-box; padding: 6px; border-radius: 18px; color: #fff; outline: none;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); scrollbar-width: none;
      background: rgb(34 34 36 / var(--am-menu-a, .72));
      backdrop-filter: blur(var(--am-menu-blur, 40px)) saturate(190%); -webkit-backdrop-filter: blur(var(--am-menu-blur, 40px)) saturate(190%);
      border: 1px solid rgb(255 255 255 / .12);
      box-shadow: 0 18px 50px rgb(0 0 0 / .45), 0 2px 8px rgb(0 0 0 / .25), inset 0 1px 0 rgb(255 255 255 / .07);
      animation: am-menu-in .2s cubic-bezier(.2, .8, .2, 1); }
    .am-menu::-webkit-scrollbar { display: none; }
    /* in and out: a fade and a short slide, no scale. A blurred glass panel that changes size has its blur worked out
       again on every frame (and its text drawn again); moved, it is only put in another place. Like the settings panel */
    .am-menu.am-menu-down { animation-name: am-menu-in-down; }
    .am-menu.am-menu-out { opacity: 0; translate: 0 4px; pointer-events: none; transition: opacity .14s ease, translate .14s ease; }
    .am-menu.am-menu-down.am-menu-out { translate: 0 -4px; }
    @keyframes am-menu-in { from { opacity: 0; translate: 0 8px; } }
    @keyframes am-menu-in-down { from { opacity: 0; translate: 0 -8px; } }

    .am-menu-head { display: flex; align-items: center; gap: 11px; padding: 6px 8px 10px; }
    .am-menu-art { width: calc(42px * var(--am-ms)); height: calc(42px * var(--am-ms)); border-radius: 8px; object-fit: cover; flex-shrink: 0;
      background: rgb(255 255 255 / .08); box-shadow: 0 2px 8px rgb(0 0 0 / .3); }
    .am-menu-art:not([src]) { visibility: hidden; }
    .am-menu-meta { min-width: 0; }
    .am-menu-title, .am-menu-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .am-menu-title { font-size: calc(13.5px * var(--am-ms)); font-weight: 600; }
    .am-menu-sub { font-size: calc(12px * var(--am-ms)); color: rgb(255 255 255 / .55); margin-top: 1px; }

    .am-menu-item { all: unset; box-sizing: border-box; cursor: pointer; display: flex; align-items: center;
      color: rgb(255 255 255 / .92); transition: background .12s ease, color .12s ease; }
    .am-menu-item { -webkit-user-select: none; user-select: none; }
    .am-menu-item:hover, .am-menu-item.am-kb { background: rgb(255 255 255 / .1); color: #fff; }
    .am-menu-item:active { background: rgb(255 255 255 / .16); }
    .am-menu-item.am-kb { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .35); }
    .am-menu-ic { width: calc(20px * var(--am-ms)); height: calc(20px * var(--am-ms)); flex-shrink: 0; display: grid; place-items: center; color: rgb(255 255 255 / .75); }
    .am-menu-ic svg { width: calc(20px * var(--am-ms)) !important; height: calc(20px * var(--am-ms)) !important; display: block; fill: currentColor; }
    .am-menu-item:hover .am-menu-ic { color: #fff; }
    .am-menu-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
    /* the speed row: − value + on the right of the row */
    .am-menu-speed { display: flex; align-items: center; gap: 2px; margin-left: auto; padding-left: 8px; flex-shrink: 0; }
    .am-menu-sbtn, .am-menu-sval { display: grid; place-items: center; height: calc(26px * var(--am-ms)); border-radius: 8px;
      font-size: calc(13px * var(--am-ms)); font-variant-numeric: tabular-nums; transition: background .12s ease; }
    .am-menu-sbtn { width: calc(26px * var(--am-ms)); font-size: calc(16px * var(--am-ms)); color: rgb(255 255 255 / .8); }
    .am-menu-sval { min-width: calc(44px * var(--am-ms)); color: rgb(255 255 255 / .7); }
    .am-menu-item.am-on .am-menu-sval { color: #1ed760; font-weight: 600; }
    .am-menu-sbtn:hover, .am-menu-sval:hover { background: rgb(255 255 255 / .14); color: #fff; }
    /* the speed row folds out a line under the label while pointed at: a slider and a Keep pitch switch, lined up with the label */
    .am-menu-row.am-menu-speedrow { flex-wrap: wrap; height: auto; min-height: calc(36px * var(--am-ms)); align-content: center;
      padding-top: 5px; padding-bottom: 5px; row-gap: 0; }
    .am-menu-speedx { --am-ind: calc(20px * var(--am-ms) + 12px); box-sizing: border-box; flex: 0 0 auto; width: calc(100% - var(--am-ind));
      margin-left: var(--am-ind); display: flex; align-items: center; gap: 10px; max-height: 0; opacity: 0; overflow: hidden;
      transition: max-height .22s cubic-bezier(.2, .8, .2, 1), opacity .16s ease, padding .22s cubic-bezier(.2, .8, .2, 1); }
    .am-menu-speedrow:hover .am-menu-speedx, .am-menu-speedrow.am-kb .am-menu-speedx, .am-menu-speedx.am-hold {
      max-height: 40px; opacity: 1; padding: 4px 0 3px; }
    @media (hover: none) { .am-menu-speedx { max-height: 40px; opacity: 1; padding: 4px 0 3px; } }
    .am-menu-slide { position: relative; flex: 1 1 auto; min-width: 0; height: 18px; cursor: pointer; touch-action: none; }
    .am-menu-slide::before { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 4px; translate: 0 -50%;
      border-radius: 2px; background: rgb(255 255 255 / .18); }
    .am-menu-slide-fill { position: absolute; left: 0; top: 50%; height: 4px; translate: 0 -50%; border-radius: 2px; background: rgb(255 255 255 / .85); }
    .am-menu-item.am-on .am-menu-slide-fill { background: #1ed760; }
    .am-menu-slide-one { position: absolute; top: 50%; width: 2px; height: 10px; translate: -50% -50%; border-radius: 1px; background: rgb(255 255 255 / .45); }
    .am-menu-slide-knob { position: absolute; top: 50%; width: 12px; height: 12px; translate: -50% -50%; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .45); transition: scale .12s ease; }
    .am-menu-slide:hover .am-menu-slide-knob, .am-menu-slide.am-drag .am-menu-slide-knob { scale: 1.25; }
    .am-menu-pitch { flex-shrink: 0; padding: 3px 9px; border-radius: 999px; font-size: calc(11.5px * var(--am-ms));
      color: rgb(255 255 255 / .6); background: rgb(255 255 255 / .08); box-shadow: inset 0 0 0 1px rgb(255 255 255 / .12);
      transition: background .12s ease, color .12s ease; }
    .am-menu-pitch:hover { background: rgb(255 255 255 / .16); color: #fff; }
    .am-menu-pitch.am-on { color: #fff; background: rgb(30 215 96 / .3); box-shadow: inset 0 0 0 1px rgb(30 215 96 / .6); }
    /* the 3-dot button shows the speed while it is not 1× */
    .am-lcd-more[data-speed] { position: relative; overflow: visible; }
    .am-lcd-more[data-speed]::after { content: attr(data-speed); position: absolute; right: -2px; top: -3px; padding: 1px 4px;
      border-radius: 6px; font: 700 8.5px/1.3 system-ui, sans-serif; color: #fff; background: #1ed760; pointer-events: none; }

    .am-menu-tiles { display: grid; gap: 6px; padding: 2px 2px 6px; }
    .am-menu-tile { flex-direction: column; justify-content: center; gap: 6px; min-height: calc(64px * var(--am-ms)); padding: 8px 4px;
      border-radius: 12px; background: rgb(255 255 255 / .07); font-size: calc(11px * var(--am-ms)); line-height: 1.2; text-align: center; }
    .am-menu-tile .am-menu-label { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; }
    .am-menu-tile .am-menu-ic, .am-menu-tile .am-menu-ic svg { width: calc(22px * var(--am-ms)) !important; height: calc(22px * var(--am-ms)) !important; }

    .am-menu-row { width: 100%; gap: 12px; height: calc(36px * var(--am-ms)); padding: 0 10px; border-radius: 10px; font-size: calc(13.5px * var(--am-ms)); white-space: nowrap; }
    .am-menu-sep { height: 1px; margin: 5px 10px; background: rgb(255 255 255 / .09); }
    .am-menu-quiet .am-menu-row { height: calc(32px * var(--am-ms)); font-size: calc(12.5px * var(--am-ms)); color: rgb(255 255 255 / .6); }
    .am-menu-quiet .am-menu-ic, .am-menu-quiet .am-menu-ic svg { width: calc(17px * var(--am-ms)) !important; height: calc(17px * var(--am-ms)) !important; }
    .am-menu-quiet .am-menu-ic { color: rgb(255 255 255 / .45); }

    @media (prefers-reduced-motion: reduce) { .am-menu { animation: none; } .am-menu.am-menu-out { transition: none; } }

    .am-lcd { position: relative; min-width: 0; height: calc(52px * var(--am-s, 1)); display: flex; align-items: center; gap: 10px;
      padding: 0 12px 0 4px; border-radius: 11px; background: transparent; border: none; }
    .am-art { width: calc(44px * var(--am-s, 1)); height: calc(44px * var(--am-s, 1)); border-radius: var(--am-art-r, 8px); object-fit: cover; flex-shrink: 0; }
    .am-art:not([src]), .am-art[src=""] { visibility: hidden; }
    .am-info { min-width: 0; flex: 1; padding-bottom: 8px; }
    .am-title, .am-artist { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .am-title  { font-size: calc(13px * var(--am-s, 1)); font-weight: 600; }
    .am-artist { font-size: calc(12px * var(--am-s, 1)); color: rgb(255 255 255 / .55); }
    .am-sep { opacity: .6; }

    /* like + 3-dot buttons inside the now-playing area, same size as the other buttons, above the progress bar */
    .am-btn.am-lcd-btn { flex-shrink: 0; margin-bottom: 2px; }
    .am-btn.am-lcd-btn + .am-btn.am-lcd-btn { margin-left: -8px; }

    /* clickable names */
    .am-link { cursor: pointer; text-underline-offset: 2px; }
    .am-link:hover { text-decoration: underline; color: #fff; }
    .am-title.am-link { display: block; width: fit-content; max-width: 100%; }

    .am-track { position: absolute; left: calc(14px + 44px * var(--am-s, 1)); right: 12px; bottom: 2px; height: 9px; cursor: pointer; }
    .am-track::before { content: ""; position: absolute; inset: 3px 0; border-radius: 2px;
      background: rgb(255 255 255 / .15); }
    .am-fill { position: absolute; left: 0; top: 3px; height: 3px; width: 0; border-radius: 2px;
      background: rgb(255 255 255 / .75); }
    .am-track { touch-action: none; }

    /* easy progress bar: thicker with a knob while pointed at or dragged; a slightly taller (invisible) hover area */
    html.am-easy-track .am-track::after { content: ""; position: absolute; inset: -4px 0 -2px; }
    html.am-easy-track .am-track::before { transition: inset .18s ease, border-radius .18s ease, background .18s ease; }
    html.am-easy-track .am-fill { transition: top .18s ease, height .18s ease, border-radius .18s ease, background .18s ease; }
    html.am-easy-track .am-track:is(:hover, .am-drag)::before { inset: 0; border-radius: 5px; background: rgb(255 255 255 / .22); }
    html.am-easy-track .am-track:is(:hover, .am-drag) .am-fill { top: 0; height: 9px; border-radius: 5px; background: #fff; }
    html.am-easy-track .am-fill::after { content: ""; position: absolute; right: -7px; top: 50%; width: 14px; height: 14px;
      border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .45); translate: 0 -50%; scale: 0;
      transition: scale .18s ease; }
    html.am-easy-track .am-track:is(:hover, .am-drag) .am-fill::after { scale: 1; }

    /* idle state: nothing playing -> centered logo */
    .am-logo { display: none; margin: 0 auto; }
    .am-logo svg { width: calc(30px * var(--am-s, 1)); height: calc(30px * var(--am-s, 1)); display: block; }
    .am-logo .am-logo-bg   { fill: var(--am-logo-bg); }
    .am-logo .am-logo-ring { stroke: var(--am-logo-ring); }
    .am-logo .am-logo-tri  { fill: var(--am-logo-tri); }
    .am-idle .am-art, .am-idle .am-info, .am-idle .am-track, .am-idle .am-lcd-btn { display: none; }
    .am-idle .am-logo { display: block; }

    .am-vol { display: flex; align-items: center; }
    .am-vol input { width: 0; opacity: 0; margin: 0; accent-color: #fff; cursor: pointer;
      transition: width .2s ease, opacity .2s ease, margin .2s ease; }
    .am-vol:hover input, .am-vol:focus-within input, .am-vol.am-vol-on input { width: 90px; opacity: 1; margin-right: 6px; }
    .am-compact .am-vol:hover input, .am-compact .am-vol:focus-within input, .am-compact .am-vol.am-vol-on input { width: 70px; }
    /* the volume in %, between the slider and the button, shown with the slider */
    .am-vol-pct { width: 0; opacity: 0; overflow: hidden; white-space: nowrap; text-align: right; flex-shrink: 0;
      font-size: calc(11.5px * var(--am-s, 1)); font-variant-numeric: tabular-nums; color: rgb(255 255 255 / .7);
      transition: width .2s ease, opacity .2s ease; }
    .am-vol:is(:hover, :focus-within, .am-vol-on) .am-vol-pct { width: 3.3em; opacity: 1; }
    html:not(.am-show-volpct) .am-vol-pct { display: none !important; }     /* Bar & menus > Volume > Show volume % */

    /* mobile / narrow: only art, names, progress and heart (no transport, volume, mode or menu buttons) */
    @media (max-width: 700px) {
      .am-bar, .am-bar.am-compact { --am-inset: 10px; grid-template-columns: minmax(0, 1fr); gap: 0; padding: 0 8px; }
      .am-bar .am-left, .am-bar .am-right, .am-bar .am-lcd-more { display: none; }

    }
  `;

  /* ---------- build the bar ---------- */
  const bar = el('div', 'am-bar am-idle', document.body);
  bar.addEventListener('click', togglePage);

  const btn = (parent, icon, onClick, extra) => {
    const b = el('button', 'am-btn' + (extra ? ' ' + extra : ''), parent);
    b.append(svg(P[icon]));
    // kickState (sync-loop.js): the bar shows Spotify's new state as soon as Spotify has it, not on the next tick
    b.addEventListener('click', e => { e.stopPropagation(); perfClick(icon); onClick(b); kickState(); });
    return b;
  };
  const clickYt = name => () => {
    const t = yt(name);
    if (t) { t.click(); return; }
    console.warn('[am-bar] Spotify button not found, using fallback:', name);
    const v = video();
    if (name === 'PlayPause' && v) v.paused ? v.play() : v.pause();
    else if (name === 'Next') key('N', true);
    else if (name === 'Previous') key('P', true);
  };

  // left: transport
  const left = el('div', 'am-group am-left', bar);
  // shuffle can be a one-time reorder (no state to light up): a short press, so every click shows. A shuffle mode that
  // stays on lights the icon as well (syncState, from Spotify's store)
  const tapIcon = b => {
    const s = b.querySelector('svg');
    if (s && !reduceMotion.matches) s.animate([{ scale: '1' }, { scale: '.78', offset: .35 }, { scale: '1.08', offset: .7 }, { scale: '1' }],
      { duration: dur(320), easing: 'ease-out' });
  };
  const shuf = btn(left, 'shuffle', b => { clickYt('Shuffle')(); tapIcon(b); }, 'am-dim');
  btn(left, 'rew', clickYt('Previous'));
  const play = btn(left, 'play', clickYt('PlayPause'), 'am-big');
  const nextBtn = btn(left, 'ff', clickYt('Next'));
  const rep = btn(left, 'repeat', clickYt('Repeat'), 'am-dim');

  // center: now playing (or logo when idle)
  const lcd = el('div', 'am-lcd', bar);
  const logo = el('div', 'am-logo', lcd);
  logo.append(ytLogo());
  const art = el('img', 'am-art', lcd);
  const info = el('div', 'am-info', lcd);
  const title = el('div', 'am-title', info);
  const artist = el('div', 'am-artist', info);
  let lastLikeAt = 0;            // a like / unlike just now: Spotify's "Saved to liked music" toast is dropped (share.js)
  const likeBtn = btn(lcd, 'heart', () => {
    lastLikeAt = performance.now();
    // a liked song: Spotify's button opens its playlist list instead of taking the like away, but its menu can
    const t = ytLike(), on = isLiked(t);
    if (t && !on) t.click();
    else runSpItem(on ? /^remove from (your )?liked songs/i : /^(save|add) to (your )?liked songs|^remove from (your )?liked songs/i, 'Liked Songs');
  }, 'am-lcd-btn am-like');
  likeBtn.title = 'Like';
  const moreBtn = btn(lcd, 'more', b => openMenu(b), 'am-lcd-btn am-lcd-more');
  const track = el('div', 'am-track', lcd);
  const fill = el('div', 'am-fill', track);
  // click or drag to seek. While dragging only the fill follows the pointer; the song seeks once, on release
  let seeking = null;            // the position (0..1) being dragged to, null when not dragging
  const trackPos = e => {
    const r = track.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  };
  track.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (!songTime()) return;
    e.stopPropagation();
    track.setPointerCapture(e.pointerId);
    track.classList.add('am-drag');
    seeking = trackPos(e);
    fill.style.width = seeking * 100 + '%';
  });
  track.addEventListener('pointermove', e => {
    if (seeking === null) return;
    seeking = trackPos(e);
    fill.style.width = seeking * 100 + '%';
  });
  const endSeek = commit => {
    if (seeking === null) return;
    const st = songTime();
    if (commit && st) seekSong(seeking * st.dur);
    seeking = null;
    track.classList.remove('am-drag');
  };
  track.addEventListener('pointerup', () => endSeek(true));
  track.addEventListener('pointercancel', () => endSeek(false));
  track.addEventListener('click', e => e.stopPropagation());     // a click here must not open the player page

  /* ---------- clickable title / artists / album ---------- */
  let albumIdx = -1;      // index of the album link in Spotify's byline, -1 if none
  let bylineKey = '';

  const openLink = i => {
    const a = ytLinks()[i];
    if (a) a.click();
    else console.warn('[am-bar] byline link not found:', i);
  };
  const linkSpan = (text, i) => {
    const s = el('span', 'am-link', artist);
    s.textContent = text;
    s.addEventListener('click', e => { e.stopPropagation(); openLink(i); });
  };
  const sep = () => {
    const s = el('span', 'am-sep', artist);
    s.textContent = ' | ';
  };

  title.addEventListener('click', e => {
    if (albumIdx < 0) return;           // no album -> let the bar open the player
    e.stopPropagation();
    openLink(albumIdx);
  });

  const renderByline = m => {
    const links = ytLinks();
    const names = links.map(a => a.textContent.trim());
    const key = names.join('|') + '§' + (m.artist || '') + '§' + (m.album || '');
    if (key === bylineKey) return;
    bylineKey = key;
    albumIdx = links.findIndex(a => a === spTitleLink() && /\/album\//.test(a.getAttribute('href') || ''));
    artist.replaceChildren();
    const artists = links.map((a, i) => [a, i]).filter(([a]) => a !== spTitleLink());
    if (!artists.length) artist.textContent = m.artist || '';
    artists.forEach(([, i], n) => { if (n) artist.append(', '); linkSpan(names[i], i); });
    if (m.album && albumIdx >= 0) { sep(); linkSpan(m.album, albumIdx); }
    title.classList.toggle('am-link', albumIdx >= 0);
  };

  // right: lyrics, queue, volume, mode toggle
  const right = el('div', 'am-group am-right', bar);
  const lyricsBtn = btn(right, 'lyrics', () => showTab(...LYRICS));
  const queueBtn = btn(right, 'queue', () => showTab(...UPNEXT));

  const volWrap = el('div', 'am-vol', right);
  const volRange = el('input', null, volWrap);
  volRange.type = 'range';
  volRange.min = '0';
  volRange.max = '100';
  volRange.value = String(getVolume());
  volRange.addEventListener('input', () => { setVolume(+volRange.value); showVolPct(); });
  volRange.addEventListener('change', () => { setVolume(+volRange.value); showVolPct(); });   // let go: Spotify saves it
  volRange.addEventListener('click', e => e.stopPropagation());
  // the volume in %, shown with the slider (between the slider and the button)
  const volPct = el('span', 'am-vol-pct', volWrap);
  const showVolPct = () => {
    const v = video(), t = v && v.muted ? 'Muted' : volNow() + '%';
    if (volPct.textContent !== t) volPct.textContent = t;
  };
  const volBtn = btn(volWrap, 'vol', () => {
    const v = video();
    if (v) v.muted = !v.muted;
    showVolPct();
  });
  /* scroll on the volume button or slider: smooth, not in steps. Each wheel / trackpad movement moves a target in
     proportion to how far it scrolled (a big jump from one event is capped); the volume glides to the target, a bit
     each frame (it eases in, like a fader). During the glide the video's own volume is set directly (in fractions of
     a percent, so it doesn't step); YouTube Music's slider gets the final value once the glide settles, so its state
     (kept for the next song) stays right. The slider stays open for a moment after, and the page doesn't scroll. */
  const VOL_PER_PX = .08;                    // % of volume per pixel scrolled (a mouse wheel notch is ~100px: 8%)
  const VOL_MAX_EVENT = 160;                 // px: one event can't move it more than this (some mice send 240+)
  const VOL_GLIDE_MS = 90;                   // the time constant of the glide (about 3x this to settle)
  let volShowT = 0, volTarget = null, volCur = null, volRaf = 0, volLastT = 0;
  const volNow = () => volCur !== null ? Math.round(volCur) : getVolume();     // the % shown (mid-glide too)
  const volGlide = now => {
    const dt = Math.min(64, now - volLastT);
    volLastT = now;
    volCur += (volTarget - volCur) * (1 - Math.exp(-dt / Math.max(.001, dur(VOL_GLIDE_MS))));
    const v = video();
    if (Math.abs(volTarget - volCur) < .05) {
      volCur = null;
      volRaf = 0;
      setVolume(Math.round(volTarget));                  // settled: Spotify's own slider and state
      volRange.value = String(Math.round(volTarget));
      volTarget = null;
      showVolPct();
      return;
    }
    if (v) v.volume = Math.max(0, Math.min(1, volCur / 100));
    volRange.value = String(volCur);
    showVolPct();
    volRaf = requestAnimationFrame(volGlide);
  };
  volWrap.addEventListener('wheel', e => {
    e.preventDefault();
    e.stopPropagation();
    let d = (e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY) || -e.deltaX;
    d = Math.max(-VOL_MAX_EVENT, Math.min(VOL_MAX_EVENT, d));
    // scrolling down turns it up (Bar & menus > Volume > Invert scroll: down turns it down)
    const change = (settings.volInvert ? -d : d) * VOL_PER_PX;
    const v = video();
    if (volTarget === null) volTarget = volCur = getVolume();
    if (v && v.muted && change > 0) v.muted = false;     // turning it up while muted: unmute first
    volTarget = Math.max(0, Math.min(100, volTarget + change));
    if (!volRaf) { volLastT = performance.now(); volRaf = requestAnimationFrame(volGlide); }
    volWrap.classList.add('am-vol-on');
    clearTimeout(volShowT);
    volShowT = setTimeout(() => volWrap.classList.remove('am-vol-on'), 1200);
  }, { passive: false });

  /* bar layouts: full, compact (a centered pill) and classic (YouTube Music's own order: the song on the left, the
     transport in the middle, time / like / menu / volume on the right, the progress bar along the top edge).
     The bar's parts are put together in one of these forms (the same elements, only moved):
       normal   transport | now playing (art, names, like, menu, progress) | the rest      (full and compact)
       classic  song | transport | time, like, menu, the rest; progress along the top edge
       rail     upright, for the left / right positions: (account picture,) the art with the progress as an outline
                around it, like, transport, the rest, the menu at the bottom. Pointing at the art rolls a strip out
                of it onto the page, like tape: the names, the progress bar (horizontal, to drag) and the time
       card     a small card, for the left position in Spotify's expanded sidebar: art + names + menu, progress,
                transport, like + the rest
     A phone always gets the normal form (its own CSS is built on it). */
  const LAYOUTS = ['full', 'compact', 'classic'];
  const LAYOUT_NAMES = { full: 'Full bar', compact: 'Compact bar', classic: 'Classic bar' };
  const clLeft = el('div', 'am-cl-left'), clRight = el('div', 'am-cl-right');
  const rTop = el('div', 'am-rtop');
  // the tape (rail only): its own glass blob in the page, joined to the rail's edge (see flyShow below)
  const fly = el('div', 'am-fly', document.body), flyIn = el('div', 'am-fly-in', fly);
  // the art's progress outline: a rope wound once around the art (a rounded square). It is drawn by ropeD() below,
  // the same as the rope that unwinds into the progress bar when the tape comes out, so the two match exactly
  const SVGNS = 'http://www.w3.org/2000/svg';
  const artBox = el('div', 'am-artbox');
  const ring = document.createElementNS(SVGNS, 'svg');
  ring.setAttribute('class', 'am-ring');
  const svgPath = (parent, cls) => {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('class', cls);
    p.setAttribute('pathLength', '100');          // the progress is a share of the whole rope, however long it is
    parent.append(p);
    return p;
  };
  const ringBg = svgPath(ring, 'am-ring-bg'), ringFg = svgPath(ring, 'am-ring-fg');
  // an empty fixed SVG with one path (the tape's outline / shadow)
  const mkSvg = cls => {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('class', cls);
    s.append(document.createElementNS(SVGNS, 'path'));
    document.body.append(s);
    return s;
  };
  // right + Full: Spotify's account picture moves into the rail (a copy; a click opens Spotify's own account menu)
  const avatarBtn = el('button', 'am-btn am-avatar');
  const avatarImg = el('img', null, avatarBtn);
  avatarImg.alt = '';
  avatarBtn.title = 'Account';
  const cTop = el('div', 'am-ctop'), cBot = el('div', 'am-cbot');
  const timeEl = el('span', 'am-time');
  let layoutNow = 'full', formNow = 'normal';
  let vertForm = '';             // set by placeBar(): 'rail' / 'card' while the bar is on the left or right
  const FORMS = ['classic', 'rail', 'card'];
  // Full <-> Classic: the parts glide from where they were to their new place (the bar keeps its width, so both ends
  // are known). Measured before and after the move; each part is then pulled back and let go (translate only).
  // The progress bar and the time change shape, so they fade in instead.
  const LAYOUT_MOVE_MS = 380, LAYOUT_EASE = 'cubic-bezier(.2, .8, .2, 1)';
  const glide = move => {
    const parts = [art, info, logo, left, right, likeBtn, moreBtn];
    const before = parts.map(n => n.getBoundingClientRect());
    move();
    parts.forEach((n, i) => {
      const a = before[i], b = n.getBoundingClientRect();
      if (!a.width || !b.width) return;
      const dx = a.left - b.left, dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      n.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: dur(LAYOUT_MOVE_MS), easing: LAYOUT_EASE });
    });
    for (const n of [track, timeEl]) {
      if (n.isConnected) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur(LAYOUT_MOVE_MS), easing: 'ease-out', delay: dur(120), fill: 'backwards' });
    }
  };
  const syncLayoutDom = animate => {
    const form = isMobile() ? 'normal' : vertForm || (layoutNow === 'classic' ? 'classic' : 'normal');
    if (form === formNow) return;
    if (animate && !reduceMotion.matches && bar.offsetWidth) { glide(() => setForm(form)); return; }
    setForm(form);
  };
  const setForm = form => {
    flyHide(true);
    formNow = form;
    // the rail's volume slider stands upright (Firefox before writing-mode support needs the attribute)
    if (form === 'rail') volRange.setAttribute('orient', 'vertical'); else volRange.removeAttribute('orient');
    ring.dataset.key = '';                           // the outline is drawn again for the new place
    for (const f of FORMS) bar.classList.toggle('am-' + f, f === form);
    if (form === 'classic') {
      clLeft.replaceChildren(logo, art, info);
      clRight.replaceChildren(timeEl, likeBtn, moreBtn, right);
      bar.replaceChildren(clLeft, left, clRight, track);
    } else if (form === 'rail') {
      artBox.replaceChildren(art, ring);
      rTop.replaceChildren(avatarBtn, logo, artBox);
      flyIn.replaceChildren(track, info, timeEl);     // the progress bar on top: level with the art's low edge
      bar.replaceChildren(rTop, likeBtn, left, right, moreBtn);
    } else if (form === 'card') {
      cTop.replaceChildren(logo, art, info, moreBtn);
      cBot.replaceChildren(likeBtn, right);
      bar.replaceChildren(cTop, track, left, cBot);
    } else {
      lcd.replaceChildren(logo, art, info, likeBtn, moreBtn, track);
      bar.replaceChildren(left, lcd, right);
    }
  };

  /* the tape. Pointing at the rail's art makes a strip melt out of the rail onto the page.
     - One piece of glass: the rail's own background, border and shadow are switched off (always, not only while the
       tape is out), and one shape of our own (.am-fly) draws the rail and the strip together, with one outline
       (.am-fly-edge) and one shadow (.am-fly-shade). So there is no join to see, and no change when it opens.
     - The shape is redrawn on every frame from one number, t (0 = only the rail, 1 = the tape is out): the strip
       bulges out of the rail's edge as a soft drop (wide, round joins), stretches out with a small overshoot and
       settles (tighter joins). Closing runs t back to 0, so every in-between state is the same shape both ways.
     - The art's outline spins like a reel, and its low edge comes off as the progress bar: the bar starts as the
       outline's bottom edge under the art, then slides and stretches into its place in the strip. The names and
       the time fade in once the strip is out.
     Only the art and the strip itself open / keep it (not the rail's buttons); it stays a moment after the pointer
     leaves, and while dragging. */
  const FLY_W = 280, FLY_R = 14, FLY_RC = 16;     // the strip's width, its joins' radius, its far corners' radius
  const FLY_OPEN_MS = 680, FLY_CLOSE_MS = 420;
  const edge = mkSvg('am-fly-edge');
  // the shadow, the same as the bar's box-shadow (0 8px 32px black .3): the shape (.am-shade-s), moved down 8px and
  // blurred (.am-shade-b), and shown only outside the shape (.am-fly-shade's own clip, evenodd). Under the glass it
  // would show through and darken it (a box-shadow is only drawn outside the box too). Plain CSS, no SVG references:
  // those don't work on YouTube Music's page.
  const shade = el('div', 'am-fly-shade', document.body);
  const shadeS = el('div', 'am-shade-s', el('div', 'am-shade-b', shade));
  // the outline: like the rail's own 1px border, all of it inside the shape (shapePath's inset, below)
  const edgeP = edge.firstChild;
  // the rope while it unwinds: in window pixels, over everything of the bar and the tape
  const rope = mkSvg('am-rope');
  rope.firstChild.remove();
  const ropeBg = svgPath(rope, 'am-ring-bg'), ropeFg = svgPath(rope, 'am-ring-fg');
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const easeOut = v => 1 - Math.pow(1 - v, 3);
  const easeInOut = v => v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
  const springy = v => 1 - Math.exp(-4 * v) * Math.cos(6 * v) * (1 - v);      // 0 -> 1, a little past 1 on the way
  // the outline of rail + strip, in the shape box's own pixels. Drawn for the left rail (the rail's outer edge at
  // x = 0), mirrored for the right one. Corners: the rail's R, the joins r (concave), the strip's far corners rc.
  // e: the same outline moved e px inward (the corners keep their centers: convex ones get e smaller, the concave
  // joins e bigger). The outline is a 1px line at e = .5, so it covers exactly the shape's first pixel inside, where
  // the rail's own CSS border is. (An SVG clip to keep a wider line inside did not work on YouTube Music's page.)
  // sides (the outline only): a docked rail has its border on some sides only, and square corners. Then the outline
  // is open: only those sides, plus the strip.
  // The path is drawn in the shape's own frame: x = out from the bar's outer edge (0 .. Wr is the bar, past Wr the
  // strips), y = along the edge (0 .. rb). g.map turns a point into the box's pixels (left rail: as is; right rail:
  // mirrored; peek.js maps it onto a bottom / top bar too), g.flip says whether that map mirrors (arcs turn the
  // other way). Strips: { cy, w, h, r, rc }, any number, each one bulging out of the inner edge at cy. A strip too
  // close to the one before it (their joins would cross) is left out. flowExtra (peek.js): more strips for the rail.
  let flowExtra = null;
  const flowPath = (g, strips, e = 0, sides = null) => {
    const { Wr, rb, R } = g, rt = 0;
    const P = (x, y) => { const [a, b] = g.map(x, y); return a.toFixed(2) + ' ' + b.toFixed(2); };
    const A = (rad, sweep, x, y) => { rad = Math.max(0, rad).toFixed(2); return `A${rad} ${rad} 0 0 ${g.flip ? 1 - sweep : sweep} ${P(x, y)}`; };
    let strip = '', prev = -Infinity;                     // the low end of the strip before (with its join)
    for (const st of strips.filter(Boolean).sort((a, b) => a.cy - b.cy)) {
      const w = st.w, h = st.h, py0 = st.cy - h / 2, py1 = st.cy + h / 2;
      if (w < 2 * e + 1) continue;                         // no strip yet
      let r = Math.max(0, Math.min(st.r, w / 2, py0 - rt - R, rb - R - py1));     // the joins stay clear of the rail's corners
      if (py0 - r < prev) continue;                        // would run into the strip before it
      const rc = Math.max(0, Math.min(st.rc, w - r, h / 2));
      strip += `L${P(Wr - e, py0 - r)} ${A(r + e, 0, Wr + r, py0 + e)} L${P(Wr + w - rc, py0 + e)} ${A(rc - e, 1, Wr + w - e, py0 + rc)} ` +
        `L${P(Wr + w - e, py1 - rc)} ${A(rc - e, 1, Wr + w - rc, py1 - e)} L${P(Wr + r, py1 - e)} ${A(r + e, 0, Wr - e, py1 + r)} `;
      prev = py1 + r;
    }
    const rail = `M${P(e, rt + R)} ${A(R - e, 1, R, rt + e)} L${P(Wr - R, rt + e)} ${A(R - e, 1, Wr - e, rt + R)} `;
    const end = `L${P(Wr - e, rb - R)} ${A(R - e, 1, Wr - R, rb - e)} L${P(R, rb - e)} ${A(R - e, 1, e, rb - R)} Z`;
    if (!sides) return rail + strip + end;
    // open outline: each side a 1px line; where two meet, the corner pixel belongs to one of them only
    const { top, bottom, outer, inner } = sides;
    let d = '';
    if (top) d += `M${P(outer ? 1 : 0, e)} L${P(Wr - (inner ? 1 : 0), e)} `;
    if (bottom) d += `M${P(outer ? 1 : 0, rb - e)} L${P(Wr - (inner ? 1 : 0), rb - e)} `;
    if (outer) d += `M${P(e, 0)} L${P(e, rb)} `;
    if (inner) d += `M${P(Wr - e, top ? 1 : 0)} ${strip}L${P(Wr - e, rb - (bottom ? 1 : 0))}`;
    else if (strip) d += strip.replace(/^L/, 'M');
    return d;
  };
  // the rail + the tape's strip (and peek.js's strip, if any)
  const shapePath = (g, w, h, r, rc, e = 0, sides = null) =>
    flowPath(g, [{ cy: g.cy, w, h, r, rc }].concat(flowExtra ? flowExtra(g) : []), e, sides);
  /* the rope. The outline is a rope wound around a rounded square (box: x, y, size s, corner r) that doesn't turn,
     like a pulley that is fixed. Its free end leaves the square's low edge at D, going toward the page; pulling it
     drags the rest of the rope around the square and off at D, so the wound part gets shorter from its far end.
     ropeD(): the wound part (length `wound`, ending at D) and then a straight line to the point F. Drawn for the left
     rail (leaving to the right from the bottom-right corner), mirrored for the right one. */
  const pt = (x, y) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const ropeBox = (b, right) => {
    const { x, y, s, r } = b, cx = x + s / 2, X = v => right ? 2 * cx - v : v;
    const Q = Math.PI / 2, side = s - 2 * r;
    const line = (x0, y0, x1, y1) => ({ len: side, at: f => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f] });
    const arc = (ccx, ccy, a0) => ({ arc: true, len: Q * r, at: f => [ccx + r * Math.cos(a0 + Q * f), ccy + r * Math.sin(a0 + Q * f)] });
    // from D backward around the square (clockwise on screen): bottom, bottom-left, left, top-left, top, top-right,
    // right, bottom-right, back to D
    const segs = [line(x + s - r, y + s, x + r, y + s), arc(x + r, y + s - r, Q), line(x, y + s - r, x, y + r),
      arc(x + r, y + r, 2 * Q), line(x + r, y, x + s - r, y), arc(x + s - r, y + r, 3 * Q),
      line(x + s, y + r, x + s, y + s - r), arc(x + s - r, y + s - r, 0)];
    return { segs, X, len: segs.reduce((a, g) => a + g.len, 0), D: [X(x + s - r), y + s], r, right };
  };
  const ropeD = (rb, wound, F) => {
    if (wound <= .5) return null;
    const used = [];
    let left = Math.min(wound, rb.len);
    for (const g of rb.segs) {
      if (left <= 0) break;
      const f = Math.min(1, left / g.len);
      used.push([g, f]);
      left -= g.len * f;
    }
    // forward (from the rope's far end to D): each used piece backward, from its cut point to its start
    const [lg, lf] = used[used.length - 1];
    const c = lg.at(lf);
    let d = `M${pt(rb.X(c[0]), c[1])}`;
    const sweep = rb.right ? 1 : 0;              // forward is counterclockwise for the left rail
    for (let i = used.length - 1; i >= 0; i--) {
      const [g] = used[i], p0 = g.at(0);
      d += g.arc ? ` A${rb.r.toFixed(1)} ${rb.r.toFixed(1)} 0 0 ${sweep} ${pt(rb.X(p0[0]), p0[1])}` : ` L${pt(rb.X(p0[0]), p0[1])}`;
    }
    return d + (F ? ` L${pt(F[0], F[1])}` : '');
  };
  // the progress on the rope: the left rail fills from the rope's start, the right one from its end (so that once it
  // lies straight as the progress bar it fills from the left, like the bar itself). The end is placed with an offset,
  // not a zero-length dash: a zero-length dash still paints its line cap, a white dot at the rope's end.
  const setProgress = p => {
    p = Math.max(0, Math.min(100, p));
    for (const n of [ringFg, ropeFg]) {
      n.style.strokeDasharray = `${p} ${100 + p}`;
      n.style.strokeDashoffset = posNow === 'right' ? String(p - 100) : '0';
      n.style.visibility = p > .05 ? '' : 'hidden';
    }
  };
  // the outline's corner: around the art's corner (the line is 2.75px outside the art: the ring box is 4px bigger
  // all round, the line 1.25px inside it), so it runs parallel to the art's edge
  const ringR = () => (parseFloat(getComputedStyle(art).borderTopLeftRadius) || 8) + 2.75;
  // the outline at rest, in the ring's own pixels (the rope fully wound, nothing pulled out)
  const drawRing = () => {
    if (formNow !== 'rail') return;
    const s = artBox.offsetWidth + 8;                    // its own size (a rect would include the paused shrink)
    if (s <= 8) return;
    const key = s + (posNow === 'right' ? 'r' : 'l');
    if (ring.dataset.key === key) return;
    ring.dataset.key = key;
    ring.setAttribute('viewBox', `0 0 ${s} ${s}`);
    const rb = ropeBox({ x: 1.25, y: 1.25, s: s - 2.5, r: ringR() }, posNow === 'right');
    const d = ropeD(rb, rb.len, null);
    ringBg.setAttribute('d', d);
    ringFg.setAttribute('d', d);
  };

  let flyOn = false, flyTimer = 0, flyRaf = 0, flyT = 0, flyG = null;
  let railKey = '', railFollow = 0, railRaf = 0;
  // measure the rail, where the strip goes, where the progress bar starts (the art's low edge). Again whenever the
  // rail moves or changes size (railSync), and at the start of each opening.
  const flySetup = () => {
    const right = posNow === 'right', br = bar.getBoundingClientRect();
    const cs = getComputedStyle(bar), R = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, br.width / 2);
    const Wr = br.width, boxW = Wr + FLY_W + 40;             // 40: room for the overshoot
    flyIn.style.width = FLY_W + 'px';
    const H = flyIn.offsetHeight;
    // the ring (k: its shrink while paused, which its rect includes) and where the rope leaves it: its low edge
    const rr = ring.getBoundingClientRect(), k = rr.width / (artBox.offsetWidth + 8 || rr.width), s = rr.width - 2.5 * k;
    const ropeY = rr.top + 1.25 * k + s;
    // the strip placed so its progress bar's line is level with that edge (the rope goes straight across, no drop),
    // but clear of the rail's corners
    const lineOff = track.offsetTop + 4.5;                   // the bar's line is 3..6px of its 9px
    const cy = Math.max(R + FLY_R + H / 2, Math.min(br.height - R - FLY_R - H / 2, ropeY - br.top - lineOff + H / 2));
    // the sides with a border (all of them unless docked)
    const bw = k => parseFloat(cs['border' + k + 'Width']) > 0;
    const sides = { top: bw('Top'), bottom: bw('Bottom'), outer: bw(right ? 'Right' : 'Left'), inner: bw(right ? 'Left' : 'Right') };
    const g = { right, Wr, R, boxW, rb: br.height, W: FLY_W, H, h0: 18, cy, flip: right,
      map: right ? (x, y) => [boxW - x, y] : (x, y) => [x, y],
      sides: sides.top && sides.bottom && sides.outer && sides.inner ? null : sides,
      shadow: !!settings.barFloat };                          // a docked rail has no shadow
    const box = { left: (right ? br.right - boxW : br.left) + 'px', top: br.top + 'px', width: boxW + 'px', height: br.height + 'px' };
    for (const n of [fly, shade, edge]) Object.assign(n.style, box);
    flyIn.style.left = (right ? boxW - Wr - FLY_W : Wr) + 'px';
    flyIn.style.top = (cy - H / 2) + 'px';
    // the rope: around the ring (the same box as drawRing), out to the progress bar's line (its far end first, then
    // the near end slides from the art to the bar's start)
    g.rope = ropeBox({ x: rr.left + 1.25 * k, y: rr.top + 1.25 * k, s, r: ringR() * k }, right);
    const tr = track.getBoundingClientRect(), ty = tr.top + 4.5;           // the bar's line is 3..6px of its 9px
    g.near = [right ? tr.right : tr.left, ty];
    g.far = [right ? tr.left : tr.right, ty];
    flyG = g;
  };
  const flyDraw = t => {
    const g = flyG;
    if (!g) return;
    const w = g.W * springy(t), h = g.h0 + (g.H - g.h0) * easeOut(clamp01(t * 1.4));
    // the strip's far corners: the rail's own (the art's), so the whole shape has one corner size
    const rc = g.R || FLY_RC, jr = FLY_R + 22 * (1 - easeOut(t));
    const d = shapePath(g, Math.max(0, w), h, jr, rc);
    fly.style.clipPath = `path('${d}')`;
    edgeP.setAttribute('d', shapePath(g, Math.max(0, w), h, jr, rc, .5, g.sides));
    if (g.shadow) {
      shadeS.style.clipPath = `path('${d}')`;
      shade.style.clipPath = `path(evenodd, 'M-100 -100 H${(g.boxW + 100).toFixed(0)} V${(g.rb + 140).toFixed(0)} H-100 Z ${d}')`;
    }
    // the rope: first pulled off the art (the wound part runs out while the free end goes to the bar's far end),
    // then its near end slides from the art to the bar's start; at the end the real progress bar takes its place
    // One motion, not two: a single gentle ease over the whole travel (the free end's way out, then the near end's
    // slide), shared out by distance, so the speed carries straight from one part into the next (two eased parts
    // each slowed to a stop at the join: a hold). It ends with the tape itself, when the real progress bar takes over.
    const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    const L1 = Math.hypot(g.far[0] - g.rope.D[0], g.far[1] - g.rope.D[1]) || 1;
    const L2 = Math.hypot(g.near[0] - g.rope.D[0], g.near[1] - g.rope.D[1]);
    const x = clamp01((t - .04) / .96), dist = (.5 - Math.cos(Math.PI * x) / 2) * (L1 + L2);
    const u = Math.min(1, dist / L1), v = L2 ? clamp01((dist - L1) / L2) : 1;
    const F = lerp(g.rope.D, g.far, u);
    const wound = g.rope.len * (1 - u);
    const rd = ropeD(g.rope, wound, F) || `M${pt(...lerp(g.rope.D, g.near, v))} L${pt(F[0], F[1])}`;
    ropeBg.setAttribute('d', rd);
    ropeFg.setAttribute('d', rd);
    const done = t >= 1, moving = t > 0 && !done;
    rope.classList.toggle('am-fly-on', moving);
    rope.style.setProperty('--am-rope-w', (2.5 + .5 * t).toFixed(2) + 'px');
    ring.style.opacity = t > 0 ? '0' : '';
    track.style.opacity = done ? '' : '0';
    const a = String(clamp01((t - .45) / .35));
    info.style.opacity = a;
    timeEl.style.opacity = a;
  };
  const flyRun = (to, dur, done) => {
    cancelAnimationFrame(flyRaf);
    const from = flyT, t0 = performance.now();
    const step = now => {
      const k = clamp01((now - t0) / Math.max(1, dur));
      flyT = to > from ? from + (to - from) * k : from * (1 - easeInOut(k));
      flyDraw(flyT);
      if (k < 1) flyRaf = requestAnimationFrame(step);
      else { flyRaf = 0; if (done) done(); }
    };
    flyRaf = requestAnimationFrame(step);
  };
  // everything back to the bar's own look (another form, the bar hidden, amOff)
  const flyClear = () => {
    cancelAnimationFrame(flyRaf);
    cancelAnimationFrame(railRaf);
    flyRaf = 0; railRaf = 0; flyT = 0; flyG = null; railKey = '';
    bar.classList.remove('am-skinned');
    for (const n of [fly, shade, edge, rope]) n.classList.remove('am-fly-on');
    fly.style.clipPath = '';
    for (const n of [track, ring, info, timeEl]) n.style.opacity = '';
  };
  /* The rail always wears the shape, also while the tape is in (t = 0: the rail alone): one glass, outline and shadow
     in both states, so nothing changes when the tape comes out. The rail's own glass is off the whole time. */
  const railOn = () => formNow === 'rail' && bar.isConnected && !bar.classList.contains('am-hidden');
  const flyRest = () => {
    if (!railOn()) { flyOn = false; flyClear(); return; }
    // shown first (the strip can only be measured on screen), then shaped in the same frame, so the switch from the
    // rail's own glass to the shape can't be seen
    fly.classList.add('am-fly-on');
    edge.classList.add('am-fly-on');
    flySetup();
    shade.classList.toggle('am-fly-on', flyG.shadow);
    flyDraw(flyT);
    bar.classList.add('am-skinned');
  };
  // called by placeBar() (every tick, on resize, on a settings change): the shape follows the rail. After a change it
  // follows every frame for a moment, while the rail's own transitions (left, size) run.
  const railSync = () => {
    railRaf = 0;
    if (!railOn()) { if (flyG || flyOn) { flyOn = false; flyClear(); } return; }
    const r = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
    const key = [r.left, r.top, r.width, r.height, cs.borderTopLeftRadius, cs.borderTopWidth, cs.borderRightWidth,
      cs.borderBottomWidth, cs.borderLeftWidth, posNow, settings.barFloat, bar.classList.contains('am-idle')].join();
    if (key !== railKey || !flyG) {
      railKey = key;
      railFollow = performance.now() + 450;
      flyRest();
    }
    if (performance.now() < railFollow) railRaf = requestAnimationFrame(railSync);
  };
  const flyShow = () => {
    clearTimeout(flyTimer);
    if (flyOn || formNow !== 'rail' || bar.classList.contains('am-idle') || bar.classList.contains('am-hidden')) return;
    flyOn = true;
    if (!flyG || flyT === 0) flyRest();                     // reopened while closing: carry on from where it is
    if (reduceMotion.matches) { flyT = 1; flyDraw(1); return; }
    flyRun(1, dur(FLY_OPEN_MS * (1 - flyT * .6)));
  };
  // now === true: at once and all the way back to the bar's own look (the form is changing)
  const flyHide = now => {
    clearTimeout(flyTimer);
    if (!flyOn) { if (now === true && flyG) flyClear(); return; }
    flyOn = false;
    if (now === true) { flyClear(); return; }
    if (reduceMotion.matches) { flyT = 0; flyRest(); return; }
    flyRun(0, dur(FLY_CLOSE_MS * Math.max(.4, flyT)), () => { if (!flyOn) flyRest(); });
  };
  const flyLater = () => {
    clearTimeout(flyTimer);
    flyTimer = setTimeout(() => { if (seeking === null) flyHide(); }, 240);
  };
  artBox.addEventListener('pointerenter', flyShow);
  artBox.addEventListener('pointerleave', flyLater);
  flyIn.addEventListener('pointerenter', () => clearTimeout(flyTimer));
  flyIn.addEventListener('pointerleave', flyLater);
  flyIn.addEventListener('click', e => e.stopPropagation());
  track.addEventListener('pointerup', () => { if (formNow === 'rail' && !flyIn.matches(':hover')) flyLater(); });

  const mmss = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const nextLayout = () => LAYOUTS[(LAYOUTS.indexOf(layoutNow) + 1) % LAYOUTS.length];
  const applyMode = mode => {
    const was = layoutNow;
    layoutNow = LAYOUTS.includes(mode) ? mode : 'full';
    bar.classList.toggle('am-compact', layoutNow === 'compact');
    // glide only between full and classic (with compact the bar's own width change carries it)
    syncLayoutDom([was, layoutNow].sort().join() === 'classic,full');
    // the bar's own button goes to the next layout: full -> compact -> classic -> full
    const next = nextLayout();
    modeBtn.replaceChildren(svg(next === 'compact' ? P.shrink : P.expand));
    modeBtn.title = LAYOUT_NAMES[next];
    store.set('am-bar-layout', layoutNow);
  };
  const modeBtn = btn(right, 'shrink', () => { applyMode(nextLayout()); placeBar(); }, 'am-mode');
  // the old key ("am-bar-compact": 1 / 0) still counts until a layout is picked
  applyMode(store.get('am-bar-layout', store.get('am-bar-compact', '0') === '1' ? 'compact' : 'full'));

  /* ---------- settings (sidebar entry "r1fy" -> panel) ---------- */
  // Values live in localStorage ("am-settings") and are applied as CSS variables on <html>; the bar layout
  // (full / compact / classic) keeps its own key ("am-bar-layout") through applyMode().
  const ZEN_ENDS = [['None', 0], ['.', 1], [',', 2]];
  const SETTINGS = [
    { group: 'Bar & menus', sub: 'Transparency', key: 'barAlpha', label: 'Bar opacity', min: 0, max: 90, step: 1, def: 28, unit: '%',
      css: v => ['--am-bar-a', v / 100], scope: '.am-bar, .am-fly, .am-vis-glass' },
    { group: 'Bar & menus', sub: 'Transparency', key: 'barBlur', label: 'Bar blur', min: 0, max: 60, step: 1, def: 28, unit: 'px',
      css: v => ['--am-bar-blur', v + 'px'], scope: '.am-bar, .am-fly, .am-vis-glass' },
    { group: 'Bar & menus', sub: 'Transparency', key: 'menuAlpha', label: 'Menu opacity', min: 30, max: 98, step: 1, def: 72, unit: '%',
      css: v => ['--am-menu-a', v / 100], scope: '.am-menu' },
    { group: 'Bar & menus', sub: 'Transparency', key: 'menuBlur', label: 'Menu blur', min: 0, max: 80, step: 1, def: 40, unit: 'px',
      css: v => ['--am-menu-blur', v + 'px'], scope: '.am-menu, :root' },
    { group: 'Bar & menus', sub: 'Glass', key: 'refract', type: 'toggle', label: 'Refraction', min: 0, max: 1, def: 0,
      note: () => canRefract ? '' : 'Needs Chrome, Edge or Brave',
      disabled: () => !canRefract },
    { group: 'Bar & menus', sub: 'Glass', key: 'refractStrength', label: 'Refraction strength', min: 10, max: 200, step: 1, def: 90, unit: 'px',
      dep: 'refract' },
    { group: 'Bar & menus', sub: 'Size & position', key: 'barSize', label: 'Bar size', min: 80, max: 130, step: 5, def: 100, unit: '%',
      css: v => ['--am-size', v / 100], scope: '.am-bar' },
    { group: 'Bar & menus', sub: 'Size & position', key: 'menuSize', label: 'Menu size', min: 85, max: 125, step: 5, def: 100, unit: '%',
      css: v => ['--am-menu-size', v / 100], scope: '.am-menu' },
    { group: 'Bar & menus', sub: 'Size & position', key: 'barPos', type: 'choice', label: 'Position',
      options: [['Bottom', 0], ['Top', 1], ['Left', 2], ['Right', 3]],
      min: 0, max: 3, def: 0, change: () => { placeBar(); hideBase(); } },
    { group: 'Bar & menus', sub: 'Size & position', key: 'barFloat', type: 'toggle', label: 'Floating', min: 0, max: 1, def: 1,
      change: () => { placeBar(); hideBase(); } },
    { group: 'Bar & menus', sub: 'Size & position', key: 'easyTrack', type: 'toggle', label: 'Easy progress bar', min: 0, max: 1, def: 1 },
    // peek.js, autohide.js
    { group: 'Bar & menus', sub: 'Behavior', key: 'peek', type: 'toggle', label: 'Up-next peek', min: 0, max: 1, def: 1 },
    { group: 'Bar & menus', sub: 'Behavior', key: 'autoHide', type: 'toggle', label: 'Auto-hide', min: 0, max: 1, def: 0 },
    { group: 'Bar & menus', sub: 'Behavior', key: 'autoHideDelay', type: 'choice', label: 'Hide after',
      options: [['2 s', 2], ['4 s', 4], ['8 s', 8]], min: 2, max: 8, def: 4, dep: 'autoHide' },
    { group: 'Bar & menus', sub: 'Behavior', key: 'autoHideSong', type: 'toggle', label: 'Show on a new song', min: 0, max: 1, def: 1,
      dep: 'autoHide' },
    // lyrics.js
    { group: 'Lyrics', sub: 'Lyrics page', key: 'lyBig', type: 'toggle', label: 'Large lyrics', min: 0, max: 1, def: 1 },
    { group: 'Lyrics', sub: 'Lyrics page', key: 'lySize', type: 'choice', label: 'Text size',
      options: [['Small', 0], ['Medium', 1], ['Large', 2]], min: 0, max: 2, def: 1, dep: 'lyBig' },
    { group: 'Lyrics', sub: 'Lyrics page', key: 'lyBlur', type: 'toggle', label: 'Blur the other lines', min: 0, max: 1, def: 1, dep: 'lyBig' },
    { group: 'Lyrics', sub: 'Lyrics page', key: 'lyArt', type: 'toggle', label: 'Cover beside the lyrics', min: 0, max: 1, def: 1, dep: 'lyBig' },
    // every r1fy animation (helpers.js: motionK, dur(), motionCss()); applySettings() applies them. Shown on the Look
    // page (themes.js), so no group here
    { key: 'anim', type: 'toggle', label: 'Animations', min: 0, max: 1, def: 1 },
    { key: 'animSpeed', min: 50, max: 300, def: 100 },
    // at a song change (cover-melt.js, visualiser.js): shown on the Look page (themes.js)
    { key: 'coverMelt', min: 0, max: 1, def: 1 },
    { key: 'coverWater', min: 0, max: 1, def: 0 },
    { key: 'visBlend', min: 0, max: 1, def: 1 },
    // ai.js: AI songs (shown on its own page). aiMode: 0 off, 1 mark, 2 skip, 3 hide
    { key: 'aiMode', min: 0, max: 3, def: 1, change: () => { aiNowKey = ''; aiScanAll(); aiLoadLists(); } },
    { key: 'aiListMusic', min: 0, max: 1, def: 1, change: () => { aiScanAll(); aiLoadLists(); } },
    { key: 'aiListAis', min: 0, max: 1, def: 0, change: () => { aiScanAll(); aiLoadLists(); } },
    // playback speed (syncSpeed below). Kept in % so the steps stay whole numbers; shown as 1.25×
    // audio.js: the equalizer's pad and spatial sound, shown on the Sound page (no group here). change: import / reset
    { key: 'eqOn', min: 0, max: 1, def: 0, change: () => applySound() },
    { key: 'eqX', min: -5, max: 5, def: 0, change: () => applySound() },
    { key: 'eqY', min: -5, max: 5, def: 0, change: () => applySound() },
    { key: 'eqFocus', min: 0, max: 1, def: 0, change: () => applySound() },
    { key: 'spatialOn', min: 0, max: 1, def: 0, change: () => applySound() },
    { key: 'spatialWidth', min: 0, max: 100, def: 50, change: () => applySound() },
    { key: 'spatialRoom', min: 0, max: 100, def: 20, change: () => applySound() },
    { key: 'visBlend', min: 0, max: 1, def: 1 },
    // visualiser.js: its own section; its look changes at once (visRedo)
    { group: 'Visualiser', key: 'visualiser', type: 'toggle', label: 'Visualiser', min: 0, max: 1, def: 0,
      change: () => { applySound(); syncVis(); } },
    { group: 'Visualiser', key: 'visPlayerOnly', type: 'toggle', label: 'Only on the player page', min: 0, max: 1, def: 0,
      dep: 'visualiser', change: () => syncVis() },
    { group: 'Visualiser', key: 'visStyle', type: 'choice', label: 'Style',
      options: [['Bars', 0], ['Line', 1], ['Dots', 2], ['Matrix', 3]], min: 0, max: 3, def: 0, dep: 'visualiser', change: () => visRedo() },
    { group: 'Visualiser', key: 'visColor', type: 'choice', label: 'Color',
      options: [['White', 0], ['Album', 1], ['Rainbow', 2], ['Gradient', 6], ['Custom', 4], ['Glass', 5]], min: 0, max: 6, def: 0, dep: 'visualiser',
      change: () => visRedo() },
    { group: 'Visualiser', key: 'visCustom', type: 'color', label: 'Custom color', min: 0, max: 0xffffff, def: 0x22e06b,
      dep: () => !!settings.visualiser && settings.visColor === 4 },
    // Gradient: 2 to 8 colors (visGradN), kept as visG0..visG7 (the 'colors' row shows the first visGradN of them)
    { group: 'Visualiser', key: 'visGradN', type: 'colors', label: 'Gradient colors', min: 2, max: 8, def: 3,
      keys: ['visG0', 'visG1', 'visG2', 'visG3', 'visG4', 'visG5', 'visG6', 'visG7'],
      dep: () => !!settings.visualiser && settings.visColor === 6, change: () => visRedo() },
    ...[0xfa2d48, 0xff9f0a, 0x5e5ce6, 0x30d158, 0x64d2ff, 0xbf5af2, 0xffd60a, 0xffffff].map((def, i) =>
      ({ key: 'visG' + i, min: 0, max: 0xffffff, def })),
    { group: 'Visualiser', key: 'visArtN', label: 'Album colors', min: 1, max: 5, step: 1, def: 3, unit: '',
      dep: () => !!settings.visualiser && settings.visColor === 1, change: () => visRedo() },
    { group: 'Visualiser', key: 'visGradDir', type: 'choice', label: 'Gradient direction',
      options: [['Horizontal', 0], ['Vertical', 1]], min: 0, max: 1, def: 0, dep: () => visGradOn(), change: () => visRedo() },
    { group: 'Visualiser', key: 'visFlowMode', type: 'choice', label: 'Flow',
      options: [['Steady', 0], ['Wave', 1]], min: 0, max: 1, def: 0, dep: () => visGradOn(), change: () => visRedo() },
    { group: 'Visualiser', key: 'visFlow', label: 'Flow speed', min: 0, max: 10, step: 0.5, def: 3, unit: '',
      fmt: v => +v ? (+v).toFixed(1) : 'Still', dep: () => visGradOn() },
    { group: 'Visualiser', key: 'visBars', label: 'Count', min: 8, max: 160, step: 4, def: 64, unit: '', dep: 'visualiser' },
    // its most follows Count (lim): wider than a slot, the bars would overlap
    { group: 'Visualiser', key: 'visWidth', label: 'Width', min: 1, max: 40, step: 1, def: 10, unit: 'px',
      lim: () => visWidthMax(), dep: () => !!settings.visualiser && settings.visStyle !== 1 },
    { group: 'Visualiser', key: 'visHeight', label: 'Height', min: 20, max: 120, step: 2, def: 80, unit: 'px', dep: 'visualiser',
      change: () => visRedo() },
    { group: 'Visualiser', key: 'visOpacity', label: 'Opacity', min: 15, max: 100, step: 5, def: 100, unit: '%',
      dep: () => !!settings.visualiser && settings.visColor !== 5 },
    { group: 'Visualiser', key: 'visMirror', type: 'toggle', label: 'From the middle', min: 0, max: 1, def: 0, dep: 'visualiser',
      change: () => visRedo() },
    { group: 'Visualiser', key: 'visPin', type: 'toggle', label: 'Pin the ends', min: 0, max: 1, def: 1, dep: 'visualiser' },
    { group: 'Visualiser', key: 'visGlow', type: 'toggle', label: 'Glow', min: 0, max: 1, def: 0, dep: 'visualiser',
      change: () => visRedo() },
    { group: 'Visualiser', key: 'visSmooth', label: 'Smoothing', min: 0, max: 100, step: 5, def: 80, unit: '%', dep: 'visualiser' },
    { group: 'Visualiser', key: 'visShape', type: 'choice', label: 'Shape',
      options: [['None', 0], ['Monstercat', 1], ['Waves', 2]], min: 0, max: 2, def: 0, dep: 'visualiser',
      change: () => visRedo() },
    { group: 'Visualiser', key: 'visPeaks', type: 'choice', label: 'Peaks',
      options: [['Off', 0], ['Fall', 1], ['Fade', 2], ['Bounce', 3]], min: 0, max: 3, def: 0, dep: 'visualiser', change: () => visRedo() },
    { group: 'Visualiser', key: 'visGravity', label: 'Peak gravity', min: 1, max: 10, step: 0.2, def: 3.8, unit: '',
      fmt: v => (+v).toFixed(1), dep: () => !!settings.visualiser && (settings.visPeaks === 1 || settings.visPeaks === 3) },
    { group: 'Visualiser', key: 'visFps', type: 'choice', label: 'Frame rate',
      options: [['30', 30], ['60', 60], ['120', 120], ['Screen', 0]], min: 0, max: 120, def: 60, dep: 'visualiser' },
    { group: 'Sound', sub: 'Speed', key: 'speed', label: 'Speed', min: 50, max: 200, step: 1, def: 100, unit: '%',
      fmt: v => fmtSpeed(v / 100) },
    { group: 'Sound', sub: 'Speed', key: 'keepPitch', type: 'toggle', label: 'Keep pitch', min: 0, max: 1, def: 1 },
    // Misc, the last category of the panel (see LATE_GROUPS): YouTube Music's header, updates, experimental features.
    // Its cards show in this order (order of first appearance).
    { group: 'Misc', sub: 'Updates', key: 'whatsNew', type: 'toggle', label: "Show what's new after an update", min: 0, max: 1, def: 1 },
    // tour.js: the feature tour, after an update and on request
    { group: 'Misc', sub: 'Updates', key: 'tourAuto', type: 'toggle', label: 'Show the tour after updates', min: 0, max: 1, def: 1 },
    { group: 'Misc', sub: 'Updates', key: 'tourOpen', type: 'action', label: 'Take the tour', button: 'Start', min: 0, max: 0, def: 0,
      run: () => startTour() },
    // changelog.js: the "What's new" popup. An 'action' row is a button, it has no value of its own
    { group: 'Misc', sub: 'Updates', key: 'whatsNewOpen', type: 'action', label: "What's new", button: 'Open',
      min: 0, max: 0, def: 0, run: () => openWhatsNew() },
    // pages.js: Spotify's top bar
    { group: 'Misc', sub: 'Top bar', key: 'hideLogo', type: 'toggle', label: 'Hide the Spotify logo', min: 0, max: 1, def: 1 },
    { group: 'Misc', sub: 'Top bar', key: 'hideInstall', type: 'toggle', label: 'Hide Install App', min: 0, max: 1, def: 1 },
    { group: 'Misc', sub: 'Top bar', key: 'hideNews', type: 'toggle', label: 'Hide the bell (What\'s New)', min: 0, max: 1, def: 1 },
    { group: 'Misc', sub: 'Top bar', key: 'hideFriends', type: 'toggle', label: 'Hide friend activity', min: 0, max: 1, def: 1 },
    { group: 'Misc', sub: 'Top bar', key: 'noProfile', type: 'toggle', label: 'Hide your profile (log out, account)', min: 0, max: 1, def: 0 },
    { group: 'Misc', sub: 'Top bar', key: 'noRing', type: 'toggle', label: 'Hide the "getting started" ring', min: 0, max: 1, def: 1 },
    // title-links.js: the volume control (shown in Bar & menus, after Behavior)
    { group: 'Bar & menus', sub: 'Volume', key: 'volPct', type: 'toggle', label: 'Show volume %', min: 0, max: 1, def: 0 },
    { group: 'Bar & menus', sub: 'Volume', key: 'volInvert', type: 'toggle', label: 'Invert scroll', min: 0, max: 1, def: 0 },
    // share.js: the format "Copy link" uses (the others are one click further in the menu)
    { group: 'Misc', sub: 'Sharing', key: 'copyFormat', type: 'choice', label: 'Copy link as',
      options: [['Link', 0], ['Markdown', 1], ['URI', 2]], min: 0, max: 2, def: 0 },
    // backup.js: one file with every setting, to move them to another browser or device
    { group: 'Misc', sub: 'Backup', key: 'backupExport', type: 'action', label: 'Export settings', button: 'Export',
      min: 0, max: 0, def: 0, run: (b, note) => exportSettings(note) },
    { group: 'Misc', sub: 'Backup', key: 'backupImport', type: 'action', label: 'Import settings', button: 'Import',
      min: 0, max: 0, def: 0, run: (b, note) => importSettings(note),
      note: () => { const m = backupMsg; backupMsg = ''; return m || 'Replaces every setting with the ones in the file'; } },
    // vinyl.js
    // backup.js: every trace of r1fy on this browser, then a reload
    { group: 'Misc', sub: 'Your data', key: 'wipeAll', type: 'action', label: 'Remove all r1fy data', button: 'Remove',
      min: 0, max: 0, def: 0, run: (b, note) => wipeAll(b, note),
      note: () => 'Every setting, preset, font, background, shortcut and AI mark on this browser. The page reloads' },
    { group: 'Misc', sub: 'Experimental', key: 'vinyl', type: 'toggle', label: 'Vinyl', min: 0, max: 1, def: 0 },
    { group: 'Misc', sub: 'Experimental', key: 'vinylSpin', type: 'choice', label: 'Spin',
      options: [['Still', 0], ['Slow', 1], ['Medium', 2], ['33⅓ rpm', 3]], min: 0, max: 3, def: 1, dep: 'vinyl',
      css: v => ['--am-vinyl-dur', VINYL_SPIN[v] + 's'], scope: '.am-vinyl' },
    { group: 'Misc', sub: 'Experimental', key: 'popPage', type: 'toggle', label: 'Player page pop', min: 0, max: 1, def: 0 },
    // zen screen (zen.js reads these when zen opens); shown after Font / Background (see LATE_GROUPS).
    // A 'choice' is a row of segment buttons; its value is the number next to each label.
    { group: 'Zen', sub: 'Look', key: 'zenLayout', type: 'choice', label: 'Layout', options: [['Auto', 0], ['Wide', 1], ['4:3', 2]],
      min: 0, max: 2, def: 0 },
    { group: 'Zen', sub: 'Look', key: 'zenBigFont', type: 'choice', label: 'Title font', options: [['Serif', 0], ['Sans', 1], ['Yours', 2]],
      min: 0, max: 2, def: 0 },
    { group: 'Zen', sub: 'Look', key: 'zenSmallFont', type: 'choice', label: 'Text font', options: [['Sans', 0], ['Serif', 1], ['Yours', 2]],
      min: 0, max: 2, def: 0 },
    { group: 'Zen', sub: 'Show', key: 'zenGreeting', type: 'toggle', label: 'Greeting', min: 0, max: 1, def: 1 },
    { group: 'Zen', sub: 'Show', key: 'zenAlbum', type: 'toggle', label: 'Album', min: 0, max: 1, def: 1 },
    { group: 'Zen', sub: 'Show', key: 'zenArtist', type: 'toggle', label: 'Artist', min: 0, max: 1, def: 1 },
    // what each line ends with: 0 nothing, 1 a full stop, 2 a comma (not added when the text already ends in one).
    // zenDot is the artist's (it was an on / off "full stop" before, so a saved 1 still means a full stop)
    { group: 'Zen', sub: 'Line endings', key: 'zenHeadEnd', type: 'choice', label: 'Greeting ends with', options: ZEN_ENDS, min: 0, max: 2, def: 0, dep: 'zenGreeting' },
    { group: 'Zen', sub: 'Line endings', key: 'zenTitleEnd', type: 'choice', label: 'Title ends with', options: ZEN_ENDS, min: 0, max: 2, def: 0 },
    { group: 'Zen', sub: 'Line endings', key: 'zenAlbumEnd', type: 'choice', label: 'Album ends with', options: ZEN_ENDS, min: 0, max: 2, def: 0, dep: 'zenAlbum' },
    { group: 'Zen', sub: 'Line endings', key: 'zenDot', type: 'choice', label: 'Artist ends with', options: ZEN_ENDS, min: 0, max: 2, def: 1, dep: 'zenArtist' },
    { group: 'Zen', sub: 'Show', key: 'zenClock', type: 'toggle', label: 'Clock', min: 0, max: 1, def: 1 },
    // how this panel looks: categories on the side (1, Modern) or the original long list (0, Legacy). No group: it is
    // the switch in the panel's footer, not a row
    { key: 'setLayout', min: 0, max: 1, def: 1 },
    // hqart.js: shown on the Look page (themes.js)
    { key: 'hqArt', min: 0, max: 1, def: 0 },
    // art-circle.js: the effect when the player page opens; shown on the Look page (themes.js), under Art
    { key: 'artCircle', min: 0, max: 1, def: 0, change: () => syncCircle(acSrc) },   // art-circle.js: at once
  ];
  // A row's group is its category (a page in the Modern layout); sub splits a category into cards with a small
  // heading. Rows are gathered by group and sub wherever they are in the list, so order only matters inside a card.
  const LATE_GROUPS = ['Lyrics', 'Zen', 'Misc'];
  const OWN_GROUPS = ['Sound', 'Visualiser'];        // pages built by their own files; their rows from here go inside them        // these groups go at the end of the panel, after the look groups
  /* refraction ("liquid glass"): an SVG displacement filter in the bar's backdrop-filter. The map is drawn for the bar's
     exact size and rounded shape: near the edge every pixel samples the background a little further inside, so it
     bends like the rim of a glass pane. Only Chromium supports url() filters in backdrop-filter; elsewhere the toggle is off. */
  // CSS.supports() can't tell: Firefox accepts url() in backdrop-filter but then drops the whole filter (no blur at all).
  // Only Chromium renders it, and Chromium is the engine that has navigator.userAgentData with a "Chromium" brand.
  const canRefract = !!(navigator.userAgentData && navigator.userAgentData.brands &&
    navigator.userAgentData.brands.some(b => /chromium/i.test(b.brand)));
  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  };
  // no innerHTML: Spotify enforces Trusted Types
  const refractDefs = svgEl('svg', { 'aria-hidden': 'true', width: 0, height: 0 });
  refractDefs.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  // The whole look is done inside the filter (blur -> saturate -> displace), because Chrome drops CSS filter functions
  // chained after a url() in backdrop-filter. Red / green / blue are displaced by slightly different amounts and added
  // back together: the color split real glass shows at its rim.
  const refractFilter = svgEl('filter', { id: 'am-refract', x: 0, y: 0, width: 1, height: 1,
    'color-interpolation-filters': 'sRGB' }, svgEl('defs', {}, refractDefs));
  const refractBlur = svgEl('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: 28, edgeMode: 'duplicate', result: 'blur' }, refractFilter);
  svgEl('feColorMatrix', { in: 'blur', type: 'saturate', values: 2, result: 'sat' }, refractFilter);
  const refractMap = svgEl('feImage', { x: 0, y: 0, width: 1, height: 1, preserveAspectRatio: 'none', result: 'map' }, refractFilter);
  const CHANNELS = [['r', 1, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
                    ['g', 1.06, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
                    ['b', 1.12, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']];
  const refractDisps = CHANNELS.map(([c, k, m]) => {
    const dm = svgEl('feDisplacementMap', { in: 'sat', in2: 'map', scale: 90, xChannelSelector: 'R', yChannelSelector: 'G',
      result: 'd' + c }, refractFilter);
    svgEl('feColorMatrix', { in: 'd' + c, type: 'matrix', values: m, result: 'c' + c }, refractFilter);
    return [dm, k];
  });
  svgEl('feComposite', { in: 'cr', in2: 'cg', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0, result: 'rg' }, refractFilter);
  svgEl('feComposite', { in: 'rg', in2: 'cb', operator: 'arithmetic', k1: 0, k2: 1, k3: 1, k4: 0 }, refractFilter);
  document.body.append(refractDefs);

  /* The map is drawn at half size (REFRACT_MAP_SCALE; the feImage stretches it, and it is a smooth gradient), which is
     a quarter of the work. While the bar's size is changing (a transition, a slider drag) the last map is stretched to
     the new size at once, and drawn again only once the size has held for REFRACT_SETTLE_MS: drawing it is 5-30 ms of
     JavaScript, too much for every step. */
  const REFRACT_MAP_SCALE = 0.5, REFRACT_SETTLE_MS = 200;
  let refractKey = '', refractSeen = '', refractSeenAt = 0, refractTimer = 0;
  const updateRefractMap = () => {
    if (!settings.refract || !canRefract) return;
    const w = Math.round(bar.offsetWidth), h = Math.round(bar.offsetHeight);
    if (!w || !h) return;
    const rad = Math.min(parseFloat(getComputedStyle(bar).borderTopLeftRadius) || 0, w / 2, h / 2);
    const key = w + 'x' + h + 'r' + rad;
    if (key === refractKey) return;                     // only redraw when the bar's shape changed
    refractMap.setAttribute('width', w);                 // the last map, stretched to the new size for now
    refractMap.setAttribute('height', h);
    const now = performance.now();
    if (refractKey) {                                    // not the first map: wait until the size holds
      if (key !== refractSeen) { refractSeen = key; refractSeenAt = now; }
      if (now - refractSeenAt < REFRACT_SETTLE_MS) {
        clearTimeout(refractTimer);
        refractTimer = setTimeout(updateRefractMap, REFRACT_SETTLE_MS + 20);
        return;
      }
    }
    refractKey = key;
    const cw = Math.max(1, Math.ceil(w * REFRACT_MAP_SCALE)), ch = Math.max(1, Math.ceil(h * REFRACT_MAP_SCALE));
    const c = document.createElement('canvas');
    c.width = cw; c.height = ch;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(cw, ch), d = img.data;
    const edge = Math.max(8, Math.min(h * 0.6, 48));    // how far in from the rim the bending reaches
    const hw = w / 2, hh = h / 2;
    for (let cy = 0; cy < ch; cy++) {
      for (let cx = 0; cx < cw; cx++) {
        // this map pixel's center, in the bar's own pixels
        const x = (cx + 0.5) * w / cw, y = (cy + 0.5) * h / ch;
        // distance to the rounded-rect edge and the outward normal there
        const px = x - hw, py = y - hh;
        const qx = Math.abs(px) - (hw - rad), qy = Math.abs(py) - (hh - rad);
        let dist, nx, ny;
        if (qx > 0 && qy > 0) {
          const l = Math.hypot(qx, qy) || 1;
          dist = rad - l; nx = Math.sign(px) * qx / l; ny = Math.sign(py) * qy / l;
        } else if (qx > qy) { dist = rad - qx; nx = Math.sign(px); ny = 0; }
        else { dist = rad - qy; nx = 0; ny = Math.sign(py); }
        const t = Math.max(0, 1 - Math.max(0, dist) / edge), f = Math.pow(t, 1.6);
        // rim bend (sample inward, toward the center) + a faint convex lens over the whole surface
        const lx = -px / hw * 0.12, ly = -py / hh * 0.22;
        const vx = Math.max(-1, Math.min(1, -nx * f * 0.88 + lx));
        const vy = Math.max(-1, Math.min(1, -ny * f * 0.88 + ly));
        const i = (cy * cw + cx) * 4;
        d[i] = 128 + vx * 127;
        d[i + 1] = 128 + vy * 127;
        d[i + 2] = 128;
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    refractMap.setAttribute('href', c.toDataURL());
  };
  const applyRefraction = () => {
    const on = !!settings.refract && canRefract;
    document.documentElement.classList.toggle('am-refract', on);
    const setAttr = (n, a, v) => { if (n.getAttribute(a) !== v) n.setAttribute(a, v); };   // a changed filter repaints the bar
    for (const [dm, k] of refractDisps) setAttr(dm, 'scale', String(Math.round(settings.refractStrength * k)));
    setAttr(refractBlur, 'stdDeviation', String(settings.barBlur));      // the bar blur, now done inside the filter
    if (on) updateRefractMap();
  };

  const loadSettings = () => {
    let saved = {};
    try { saved = JSON.parse(store.get('am-settings', '{}')) || {}; } catch {}
    const out = {};
    for (const s of SETTINGS) {
      const v = Number(saved[s.key]);
      out[s.key] = Number.isFinite(v) ? Math.min(s.max, Math.max(s.min, v)) : s.def;
    }
    return out;
  };
  const settings = loadSettings();
  if (settings.visColor === 3) settings.visColor = 0;      // Pink (before 2.0) is gone
  /* playback speed and pitch, on Spotify's <video>. Spotify can set the rate back to 1 (a new song, a new video element), so
     the sync loop calls this every tick and sets it again. At 1× it lets go after setting 1 once, so it doesn't fight
     anything else that changes the speed. The 3-dot button shows the speed while it is not 1×. */
  const fmtSpeed = r => (Math.round(r * 100) / 100) + '×';
  let speedSet = 1;                      // the rate last put on the video
  const syncSpeed = () => {
    const want = settings.speed / 100;
    const v = video();
    if (v && (want !== 1 || speedSet !== 1)) {
      if (Math.abs(v.playbackRate - want) > .001) v.playbackRate = want;
      const pp = want === 1 || !!settings.keepPitch;
      if ('preservesPitch' in v && v.preservesPitch !== pp) v.preservesPitch = pp;
      speedSet = want;
    }
    const badge = want === 1 ? null : fmtSpeed(want);
    if (moreBtn.getAttribute('data-speed') !== badge) {
      if (badge) moreBtn.setAttribute('data-speed', badge); else moreBtn.removeAttribute('data-speed');
      moreBtn.title = badge ? 'More (speed ' + badge + ')' : '';
    }
  };
  // pct on a 1% grid (0.01×). live: while a slider is dragged, set it now and save once it is let go
  const setSpeed = (pct, live) => {
    settings.speed = Math.max(50, Math.min(200, Math.round(pct)));
    if (!live) saveSettings();
    syncSpeed();
  };
  /* speed: the values go in one small style sheet, each only on the elements that use it (s.scope), not on <html>.
     A custom property set on <html> is inherited by every element of Spotify's very big page, so every change (each step
     of a slider) made the browser restyle all of it. The sheet is only rewritten when a value really changed. */
  const setVars = el('style', null, document.head);
  const applySettings = () => {
    const by = new Map();
    for (const s of SETTINGS) {
      if (!s.css) continue;
      const [name, value] = s.css(settings[s.key]);
      by.set(s.scope, (by.get(s.scope) || '') + `${name}: ${value}; `);
    }
    // animations: one factor for every r1fy duration. On :root, so Spotify's own elements r1fy animates get it too; it
    // only changes when the setting does
    motionOff = !settings.anim;
    motionK = motionOff ? 0 : 100 / (settings.animSpeed || 100);
    const css = [...by].map(([sel, decl]) => `${sel} { ${decl}}`).join('\n') +
      `\n:root { --am-k: ${motionOff ? 0.001 : +motionK.toFixed(3)}; --am-play: ${motionOff ? 'paused' : 'running'}; }`;
    if (setVars.textContent !== css) setVars.textContent = css;
    syncSpeed();
    document.documentElement.classList.toggle('am-easy-track', !!settings.easyTrack);
    document.documentElement.classList.toggle('am-no-logo', !!settings.hideLogo);
    document.documentElement.classList.toggle('am-no-install', !!settings.hideInstall);
    document.documentElement.classList.toggle('am-no-news', !!settings.hideNews);
    document.documentElement.classList.toggle('am-no-friends', !!settings.hideFriends);
    document.documentElement.classList.toggle('am-no-profile', !!settings.noProfile);
    document.documentElement.classList.toggle('am-no-ring', !!settings.noRing);
    document.documentElement.classList.toggle('am-show-volpct', !!settings.volPct);
    document.documentElement.classList.toggle('am-dock', !settings.barFloat);
    applyRefraction();
  };
  const saveSettings = () => store.set('am-settings', JSON.stringify(settings));
  applySettings();

  const P_TUNE = 'M3 17v2h6v-2H3zM3 5v2h10V5H3zm10 16v-2h8v-2h-8v-2h-2v6h2zM7 9v2H3v2h4v2h2V9H7zm14 4v-2H11v2h10zm-6-4h2V7h4V5h-4V3h-2v6z';
  const P_CHEVRON = 'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z';
  const P_CLOSE = 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z';

  let setEl = null;
  let setCat = '';                     // Modern layout: the category shown (kept between openings)
  // the panel built again in place (after the layout setting changes), without the open animation
  const rebuildSettings = () => {
    if (!setEl) return;
    const old = setEl;
    setEl = null;
    old.remove();
    openSettings(true);
  };
  const closeSettings = () => {
    if (!setEl) return;
    const s = setEl;
    setEl = null;
    s.classList.add('am-set-out');
    setTimeout(() => s.remove(), dur(180));
  };
  const openSettings = quiet => {
    if (setEl) return;
    closeMenu();
    const back = el('div', 'am-set-back' + (quiet === true ? ' am-set-quiet' : ''), document.body);
    const p = el('div', 'am-set', back);
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'r1fy settings');

    const head = el('div', 'am-set-head', p);
    const lg = el('div', 'am-set-logo', head);
    lg.append(ytLogo());
    const ht = el('div', 'am-set-htext', head);
    el('div', 'am-set-title', ht).textContent = 'r1fy';
    tourHint(head);                                    // tour.js: "finish the tour", until it is done
    const x = el('button', 'am-set-x', head);
    x.title = 'Close';
    x.append(svg(P_CLOSE));
    x.addEventListener('click', closeSettings);

    const ranges = [], deps = [];
    // a row whose dep is off (or not available) is dimmed
    // dep: a setting's key (dimmed while it is off), or a function (dimmed while it gives false)
    const depOff = key => { if (typeof key === 'function') return !key(); const d = SETTINGS.find(x => x.key === key); return !settings[key] || !!(d && d.disabled && d.disabled()); };
    const showDeps = () => deps.forEach(([row, dep]) => row.classList.toggle('am-set-dim', depOff(dep)));
    const addRow = (s, section) => {
      if (s.type === 'choice') {
        const off = !!(s.disabled && s.disabled());       // not available here: grayed out, first option shown
        const row = el('div', 'am-set-row am-set-inline' + (off ? ' am-set-na' : ''), section);
        if (s.dep) deps.push([row, s.dep]);
        const lt = el('div', 'am-set-ltext', row);
        el('div', 'am-set-label', lt).textContent = s.label;
        if (s.note) el('div', 'am-set-note', lt).textContent = s.note();
        const seg = el('div', 'am-set-seg', row);
        seg.setAttribute('role', 'group');
        seg.setAttribute('aria-label', s.label);
        const btns = s.options.map(([t, v]) => {
          const b = el('button', 'am-set-segbtn', seg);
          b.textContent = t;
          b.disabled = off;
          b.addEventListener('click', () => {
            const was = settings[s.key];
            settings[s.key] = v; applySettings(); saveSettings(); show();
            if (s.change && was !== v) s.change();
          });
          return [b, v];
        });
        const show = () => {
          const cur = off ? s.options[0][1] : settings[s.key];
          btns.forEach(([b, v]) => { b.classList.toggle('am-on', cur === v); b.setAttribute('aria-pressed', String(cur === v)); });
          showDeps();
        };
        show();
        ranges.push(show);
        return;
      }
      if (s.type === 'colors') {                          // a list of colors: s.key is how many, s.keys hold them
        const row = el('div', 'am-set-row am-set-inline', section);
        if (s.dep) deps.push([row, s.dep]);
        const lt = el('div', 'am-set-ltext', row);
        el('div', 'am-set-label', lt).textContent = s.label;
        if (s.note) el('div', 'am-set-note', lt).textContent = s.note();
        const box = el('div', 'am-set-colors', row);
        const hex = k => '#' + (settings[k] | 0).toString(16).padStart(6, '0');
        const setN = n => {
          settings[s.key] = Math.max(s.min, Math.min(s.max, n));
          saveSettings(); show();
          if (s.change) s.change();
        };
        let built = 0;
        const show = () => {
          showDeps();
          if (built === settings[s.key]) return;            // only rebuilt when the number changes (not while one is picked)
          built = settings[s.key];
          box.textContent = '';
          s.keys.slice(0, settings[s.key]).forEach((k, i) => {
            const inp = el('input', 'am-set-color', box);
            inp.type = 'color';
            inp.value = hex(k);
            inp.setAttribute('aria-label', s.label + ' ' + (i + 1));
            inp.addEventListener('input', () => { settings[k] = parseInt(inp.value.slice(1), 16) || 0; saveSettings(); });
          });
          [['−', -1, 'Take the last color away'], ['+', 1, 'Add a color']].forEach(([t, d, title]) => {
            const b = el('button', 'am-set-btn am-set-soft am-set-colbtn', box);
            b.textContent = t;
            b.title = title;
            b.disabled = settings[s.key] + d < s.min || settings[s.key] + d > s.max;
            b.addEventListener('click', () => setN(settings[s.key] + d));
          });
        };
        show();
        ranges.push(show);
        return;
      }
      if (s.type === 'color') {                           // a color, kept as a number (0xrrggbb)
        const row = el('div', 'am-set-row am-set-inline', section);
        if (s.dep) deps.push([row, s.dep]);
        const lt = el('div', 'am-set-ltext', row);
        el('div', 'am-set-label', lt).textContent = s.label;
        if (s.note) el('div', 'am-set-note', lt).textContent = s.note();
        const inp = el('input', 'am-set-color', row);
        inp.type = 'color';
        inp.setAttribute('aria-label', s.label);
        const show = () => { inp.value = '#' + (settings[s.key] | 0).toString(16).padStart(6, '0'); showDeps(); };
        inp.addEventListener('input', () => {
          settings[s.key] = parseInt(inp.value.slice(1), 16) || 0;
          saveSettings();
          if (s.change) s.change();
          ranges.forEach(f => f());                       // a choice the change moved (Color: Custom) shows it
        });
        show();
        ranges.push(show);
        return;
      }
      if (s.type === 'action') {                          // a button that does something (no value to keep)
        const row = el('div', 'am-set-row am-set-inline', section);
        const lt = el('div', 'am-set-ltext', row);
        el('div', 'am-set-label', lt).textContent = s.label;
        const note = el('div', 'am-set-note', lt);          // run() can write a result here
        if (s.note) note.textContent = s.note();
        const b = el('button', 'am-set-btn am-set-soft', row);
        b.textContent = s.button;
        b.addEventListener('click', () => s.run(b, note));
        return;
      }
      if (s.type === 'toggle') {
        const off = !!(s.disabled && s.disabled());       // not available here: grayed out and shown as off
        const row = el('div', 'am-set-row am-set-inline' + (off ? ' am-set-na' : ''), section);
        if (s.dep) deps.push([row, s.dep]);
        const lt = el('div', 'am-set-ltext', row);
        el('div', 'am-set-label', lt).textContent = s.label;
        if (s.note) el('div', 'am-set-note', lt).textContent = s.note();
        const sw = el('button', 'am-set-switch', row);
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-label', s.label);
        const show = () => {
          sw.classList.toggle('am-on', !off && !!settings[s.key]);
          sw.setAttribute('aria-checked', String(!off && !!settings[s.key]));
          showDeps();
        };
        sw.addEventListener('click', () => {
          settings[s.key] = settings[s.key] ? 0 : 1;
          applySettings();
          saveSettings();
          show();
          if (s.change) s.change();
        });
        if (off) { sw.disabled = true; sw.classList.add('am-set-off'); }
        show();
        ranges.push(show);
        return;
      }
      const row = el('label', 'am-set-row', section);
      if (s.dep) deps.push([row, s.dep]);
      const top = el('div', 'am-set-rowtop', row);
      el('span', 'am-set-label', top).textContent = s.label;
      const val = el('span', 'am-set-val', top);
      const r = el('input', 'am-set-range', row);
      Object.assign(r, { type: 'range', min: s.min, max: s.max, step: s.step });
      if (s.note) el('div', 'am-set-note', row).textContent = s.note();
      // lim(): a top that moves with another setting (visualiser Width with Count); the value shown is held under it
      const show = () => {
        const mx = s.lim ? Math.max(s.min + 1, Math.min(s.max, s.lim())) : s.max, v = Math.min(settings[s.key], mx);
        if (+r.max !== mx) r.max = mx;
        r.value = String(v);
        val.textContent = s.fmt ? s.fmt(v) : v + s.unit;
        r.style.setProperty('--p', ((v - s.min) / (mx - s.min) * 100) + '%');
      };
      // while dragging: the number follows at once, the look once per frame; saved when let go
      let raf = 0;
      r.addEventListener('input', () => {
        settings[s.key] = +r.value;
        ranges.forEach(f => f());                       // a top that follows this one (lim) moves with it
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; applySettings(); });
      });
      r.addEventListener('change', saveSettings);
      show();
      ranges.push(show);
    };
    let sizeCard = null;
    // noHead: the rows go on a page another file has just started (Sound, Look), without a heading of their own
    const addGroups = (list, noHead) => {
      const groups = new Map();                 // group -> sub -> rows, in order of first appearance
      for (const s of list) {
        if (!s.group) continue;
        if (!groups.has(s.group)) groups.set(s.group, new Map());
        const subs = groups.get(s.group), k = s.sub || '';
        if (!subs.has(k)) subs.set(k, []);
        subs.get(k).push(s);
      }
      for (const [g, subs] of groups) {
        if (!noHead) el('div', 'am-set-group', p).textContent = g;
        for (const [sub, rows] of subs) {
          if (sub) el('div', 'am-set-subhead', p).textContent = sub;
          const card = el('div', 'am-set-card', p);
          if (sub === 'Size & position') sizeCard = card;
          rows.forEach(s => addRow(s, card));
        }
      }
    };
    addGroups(SETTINGS.filter(s => !LATE_GROUPS.includes(s.group) && !OWN_GROUPS.includes(s.group)));
    // bar layout (full / compact / classic), in the size card
    const lay = el('div', 'am-set-row am-set-inline', sizeCard);
    el('span', 'am-set-label', lay).textContent = 'Bar layout';
    const seg = el('div', 'am-set-seg', lay);
    const segBtns = [['Full', 'full'], ['Compact', 'compact'], ['Classic', 'classic']].map(([t, mode]) => {
      const b = el('button', 'am-set-segbtn', seg);
      b.textContent = t;
      b.addEventListener('click', () => { applyMode(mode); placeBar(); hideBase(); showSeg(); });
      return [b, mode];
    });
    const showSeg = () => segBtns.forEach(([b, m]) => b.classList.toggle('am-on', layoutNow === m));
    showSeg();
    buildSoundSettings(p);                         // Sound: equalizer, spatial (audio.js)
    addGroups(SETTINGS.filter(s => s.group === 'Sound'), true);    // then speed
    buildAiSettings(p);                            // AI songs (ai.js)
    buildThemeSettings(p);                         // Look: presets, art, animations (themes.js)
    const lookRefresh = buildLookSettings(p);      // Font + Background groups
    addGroups(SETTINGS.filter(s => s.group === 'Visualiser'));     // visualiser.js
    const keysRefresh = buildKeySettings(p);       // Shortcuts (keys.js)
    addGroups(SETTINGS.filter(s => LATE_GROUPS.includes(s.group)));
    showDeps();

    const foot = el('div', 'am-set-foot', p);
    const reset = el('button', 'am-set-btn', foot);
    reset.textContent = 'Reset to defaults';
    reset.addEventListener('click', () => {
      const wasLayout = settings.setLayout;
      for (const s of SETTINGS) settings[s.key] = s.def;
      applySettings();
      saveSettings();
      applyMode('full');
      placeBar();
      hideBase();
      ranges.forEach(f => f());
      showSeg();
      // font / background back to default; the saved font file, image and gradient stay and can be picked again
      Object.assign(look, { font: 'default', fontScope: 'all', bg: 'album', bgDim: 25, bgPanel: 45, bgBlur: 0, bgPlayer: 1, dimPages: {}, blurPages: {}, hideBanner: 0, artistHead: 'banner', noArtistShade: 0 });
      applyBanner();
      applyArtist();
      saveLook();
      applyFont();
      applyBg();
      lookRefresh();
      resetKeys();
      keysRefresh();
      rebuildSettings();                           // Sound and Look pages show the defaults too
    });
    // the panel's own layout, between Reset and Done
    const fl = el('div', 'am-set-footlay', foot);
    el('span', 'am-set-note', fl).textContent = 'Layout';
    const flSeg = el('div', 'am-set-seg', fl);
    flSeg.setAttribute('role', 'group');
    flSeg.setAttribute('aria-label', 'Settings layout');
    for (const [t, v] of [['Modern', 1], ['Legacy', 0]]) {
      const b = el('button', 'am-set-segbtn' + (settings.setLayout === v ? ' am-on' : ''), flSeg);
      b.textContent = t;
      b.title = v ? 'Categories on the side' : 'One long list';
      b.addEventListener('click', () => {
        if (settings.setLayout === v) return;
        settings.setLayout = v;
        saveSettings();
        rebuildSettings();
      });
    }
    const done = el('button', 'am-set-btn am-set-primary', foot);
    done.textContent = 'Done';
    done.addEventListener('click', closeSettings);

    // Modern layout: the same groups, each moved into its own page; a sidebar picks the page. A group is its heading
    // (.am-set-group) and everything after it up to the next heading.
    if (settings.setLayout) {
      p.classList.add('am-set-modern');
      const nav = el('div', 'am-set-nav'), pane = el('div', 'am-set-pane');
      nav.setAttribute('role', 'tablist');
      const secs = [];
      let sec = null;
      for (const n of [...p.children]) {
        if (n === head || n === foot) continue;
        if (n.classList.contains('am-set-group')) { sec = el('div', 'am-set-section', pane); secs.push([n.textContent, sec]); }
        if (sec) sec.append(n);
      }
      head.after(nav, pane);
      const navBtns = secs.map(([t]) => {
        const b = el('button', 'am-set-navbtn', nav);
        b.textContent = t;
        b.setAttribute('role', 'tab');
        b.addEventListener('click', () => showCat(t));
        return [b, t];
      });
      const showCat = name => {
        setCat = name;
        secs.forEach(([t, s]) => { s.hidden = t !== name; });
        navBtns.forEach(([b, t]) => { b.classList.toggle('am-on', t === name); b.setAttribute('aria-selected', String(t === name)); });
        pane.scrollTop = 0;
      };
      if (secs.length) showCat(secs.some(([t]) => t === setCat) ? setCat : secs[0][0]);
    }

    // close on a click on the dimmed backdrop or Escape; keys stay inside (no Spotify hotkeys while adjusting)
    back.addEventListener('click', e => { if (e.target === back) closeSettings(); });
    back.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') closeSettings();
    });
    // a change shows the bar for a moment (auto-hide, autohide.js), so its effect can be seen
    for (const t of ['input', 'click']) p.addEventListener(t, () => revealBar(settings.autoHideDelay * 1000), true);
    setEl = back;
    done.focus({ preventScroll: true });
  };
  window.amSettings = openSettings;      // also reachable from the console (e.g. when the sidebar is hidden)

  // our entries (r1fy, Zen) as round buttons in Spotify's top bar, or fixed in a corner when there is none
  const GUIDE = [{ label: 'r1fy', tip: 'r1fy settings', icon: P_TUNE, open: () => openSettings() }];
  const navBox = el('div', 'am-nav');
  const makeGuideEntry = spec => {
    const g = el('button', 'am-guide');
    g.title = spec.tip;
    g.append(svg(spec.icon));
    el('span', 'am-guide-title', g).textContent = spec.label;
    g.addEventListener('click', e => { e.stopPropagation(); spec.open(); });
    return g;
  };
  const syncGuideEntry = () => {
    if (!navBox.childElementCount) navBox.append(...GUIDE.map(makeGuideEntry));
    const home = tid('home-button');
    const host = home && home.parentElement;
    navBox.classList.toggle('am-nav-float', !host);
    if (!host) { if (navBox.parentNode !== document.body) document.body.append(navBox); }
    else if (navBox.parentNode !== host) host.insertBefore(navBox, home);
  };
  const activeGuide = () => null;

  const setStyle = el('style', null, document.head);
  setStyle.textContent = `
    .am-nav { display: flex; gap: 6px; margin-right: 6px; }
    .am-nav.am-nav-float { position: fixed; z-index: 99998; top: 10px; right: 90px; }
    .am-guide { all: unset; cursor: pointer; width: 40px; height: 40px; display: grid; place-items: center; border-radius: 50%;
      background: rgb(255 255 255 / .08); color: rgb(255 255 255 / .8); }
    .am-guide:hover, .am-guide:focus-visible { background: rgb(255 255 255 / .16); color: #fff; }
    .am-guide svg { width: 20px; height: 20px; fill: currentColor; }
    .am-guide-title { display: none; }
    html.am-menu-proxy #context-menu, html.am-menu-proxy [data-tippy-root] { opacity: 0 !important; }

    .am-set-back { position: fixed; inset: 0; z-index: 100002; display: grid; place-items: center; padding: 16px;
      background: rgb(0 0 0 / .35); animation: am-set-fade .2s ease; }
    .am-set-back.am-set-out { opacity: 0; transition: opacity .16s ease; pointer-events: none; }
    .am-set { width: min(400px, 100%); max-height: calc(100vh - 32px); overflow-y: auto; box-sizing: border-box;
      padding: 18px; border-radius: 22px; color: #fff; scrollbar-width: none;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif);
      background: rgb(30 30 32 / .78);
      backdrop-filter: blur(40px) saturate(190%); -webkit-backdrop-filter: blur(40px) saturate(190%);
      border: 1px solid rgb(255 255 255 / .12);
      box-shadow: 0 24px 70px rgb(0 0 0 / .5), inset 0 1px 0 rgb(255 255 255 / .07);
      animation: am-set-in .16s cubic-bezier(.2, .8, .2, 1); }
    .am-set-out .am-set { translate: 0 6px; transition: translate .14s ease; }
    @keyframes am-set-fade { from { opacity: 0; } }
    /* opening: a short fade and lift. Scaling a blurred panel re-blurs it on every frame, so it doesn't scale */
    @keyframes am-set-in { from { opacity: 0; translate: 0 8px; } }
    /* Legacy (one long list): cards out of view are not drawn until they are scrolled to */
    .am-set:not(.am-set-modern):not(.am-gm-panel) .am-set-card { content-visibility: auto; contain-intrinsic-size: auto 220px; }

    .am-set-head { display: flex; align-items: center; gap: 12px; margin-bottom: 14px; }
    .am-set-logo svg { width: 34px; height: 34px; display: block; }
    .am-set-logo .am-logo-bg { fill: rgb(255 255 255 / .9); }
    .am-set-logo .am-logo-ring { stroke: rgb(20 20 20 / .85); }
    .am-set-logo .am-logo-tri { fill: rgb(20 20 20 / .85); }
    .am-set-htext { flex: 1; min-width: 0; }
    .am-set-title { font-size: 17px; font-weight: 700; }
    .am-set-sub { font-size: 12.5px; color: rgb(255 255 255 / .55); margin-top: 1px; }
    .am-set-x { all: unset; cursor: pointer; width: 32px; height: 32px; display: grid; place-items: center; border-radius: 10px;
      transition: background .15s; }
    .am-set-x:hover, .am-set-x:focus-visible { background: rgb(255 255 255 / .1); }
    .am-set-x svg { width: 20px; height: 20px; fill: rgb(255 255 255 / .75); }

    .am-set-group { font-size: 11.5px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase;
      color: rgb(255 255 255 / .45); margin: 14px 6px 7px; }
    .am-set-card { border-radius: 14px; background: rgb(255 255 255 / .06); padding: 4px 14px; }
    .am-set-row { display: block; padding: 11px 0; cursor: default; }
    .am-set-row + .am-set-row { border-top: 1px solid rgb(255 255 255 / .07); }
    .am-set-row > .am-set-label + .am-set-seg { margin-top: 10px; }        /* a label over its choices (AI songs filter) */
    .am-set-rowtop { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 9px; }
    .am-set-label { font-size: 13.5px; }
    .am-set-val { font-size: 12.5px; color: rgb(255 255 255 / .55); font-variant-numeric: tabular-nums; }

    .am-set-range { -webkit-appearance: none; appearance: none; display: block; width: 100%; height: 4px; margin: 0;
      border-radius: 2px; cursor: pointer; outline: none;
      background: linear-gradient(to right, rgb(255 255 255 / .85) var(--p, 50%), rgb(255 255 255 / .15) var(--p, 50%)); }
    .am-set-range::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .4); transition: scale .12s; }
    .am-set-range::-moz-range-thumb { width: 16px; height: 16px; border: none; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / .4); }
    .am-set-range::-moz-range-track { background: transparent; }
    .am-set-range:hover::-webkit-slider-thumb, .am-set-range:focus-visible::-webkit-slider-thumb { scale: 1.15; }
    .am-set-range:focus-visible { box-shadow: 0 0 0 3px rgb(255 255 255 / .15); }

    .am-set-inline { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .am-set-ltext { min-width: 0; }
    .am-set-note { font-size: 11.5px; color: rgb(255 255 255 / .45); margin-top: 2px; }
    .am-set-dim { opacity: .4; pointer-events: none; transition: opacity .2s; }
    .am-set-color { flex: none; width: 44px; height: 28px; padding: 0; border: 1px solid rgb(255 255 255 / .2); border-radius: 8px;
      background: none; cursor: pointer; }
    .am-set-color::-webkit-color-swatch-wrapper { padding: 3px; }
    .am-set-color::-webkit-color-swatch, .am-set-color::-moz-color-swatch { border: none; border-radius: 5px; }
    .am-set-btn.am-set-danger { background: #e5484d; color: #fff; }
    .am-set-switch { all: unset; position: relative; flex-shrink: 0; cursor: pointer; width: 40px; height: 24px; border-radius: 12px;
      background: rgb(255 255 255 / .18); transition: background .2s; }
    .am-set-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%;
      background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / .4); transition: translate .22s cubic-bezier(.2, .8, .2, 1); }
    .am-set-switch.am-on { background: #1ed760; }
    .am-set-switch.am-on::after { translate: 16px 0; }
    .am-set-switch:focus-visible { box-shadow: 0 0 0 3px rgb(255 255 255 / .2); }
    .am-set-switch.am-set-off { opacity: .4; cursor: default; }
    .am-set-na .am-set-label, .am-set-na .am-set-seg { opacity: .45; }
    /* a small heading over each card of a category (Transparency, Glass... inside Bar & menus) */
    .am-set-subhead { font-size: 12.5px; font-weight: 600; color: rgb(255 255 255 / .55); margin: 14px 8px 6px; }
    .am-set-group + .am-set-subhead { margin-top: 4px; }
    .am-set-footlay { display: flex; align-items: center; gap: 8px; margin-left: auto; }
    .am-set-footlay > .am-set-note { margin: 0; }
    .am-set-seg { flex-shrink: 0; }
    .am-set-colors { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; max-width: 60%; }
    .am-set-colbtn { min-width: 30px; padding: 0 8px; }
    .am-set-colors .am-set-color { width: 32px; }
    .am-set-segbtn:disabled { cursor: default; }
    .am-set-segbtn { min-width: 1.1em; text-align: center; }
    .am-set-segbtn:disabled:hover { color: rgb(255 255 255 / .7); }
    .am-set-seg { display: flex; padding: 3px; border-radius: 10px; background: rgb(0 0 0 / .25); }
    .am-set-segbtn { all: unset; cursor: pointer; padding: 5px 12px; border-radius: 8px; font-size: 12.5px;
      color: rgb(255 255 255 / .7); transition: background .15s, color .15s; }
    .am-set-segbtn:hover { color: #fff; }
    .am-set-segbtn.am-on { background: rgb(255 255 255 / .16); color: #fff; }
    .am-set-segbtn:focus-visible { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .4); }

    .am-set-foot { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-top: 16px; }
    .am-set-btn { all: unset; cursor: pointer; padding: 8px 14px; border-radius: 10px; font-size: 13px;
      color: rgb(255 255 255 / .7); transition: background .15s, color .15s; }
    .am-set-btn:hover, .am-set-btn:focus-visible { background: rgb(255 255 255 / .1); color: #fff; }
    .am-set-primary { background: #fff; color: #111; font-weight: 600; padding: 8px 20px; }
    .am-set-primary:hover, .am-set-primary:focus-visible { background: rgb(255 255 255 / .85); color: #111; }

    /* Modern layout: a wide dashboard, categories on the left, the picked category on the right */
    .am-set-quiet, .am-set-quiet .am-set { animation: none; }
    .am-set.am-set-modern { width: min(860px, 100%); height: min(620px, calc(100vh - 32px)); padding: 0; overflow: hidden;
      display: grid; grid-template-columns: 210px minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; }
    .am-set-modern > .am-set-head { grid-column: 1 / -1; margin: 0; padding: 16px 18px 14px;
      border-bottom: 1px solid rgb(255 255 255 / .08); }
    .am-set-nav { display: flex; flex-direction: column; gap: 2px; padding: 10px; overflow-y: auto; scrollbar-width: none;
      border-right: 1px solid rgb(255 255 255 / .08); }
    .am-set-navbtn { all: unset; box-sizing: border-box; cursor: pointer; padding: 9px 12px; border-radius: 10px; font-size: 13.5px;
      color: rgb(255 255 255 / .65); white-space: nowrap; transition: background .15s, color .15s; }
    .am-set-navbtn:hover { color: #fff; background: rgb(255 255 255 / .06); }
    .am-set-navbtn.am-on { color: #fff; background: rgb(255 255 255 / .13); font-weight: 600; }
    .am-set-navbtn:focus-visible { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .4); }
    .am-set-pane { overflow-y: auto; padding: 4px 22px 22px; scrollbar-width: thin; }
    .am-set-section[hidden] { display: none; }
    .am-set-modern .am-set-section > .am-set-group { font-size: 20px; font-weight: 700; letter-spacing: 0; text-transform: none;
      color: #fff; margin: 16px 2px 12px; }
    .am-set-modern > .am-set-foot { grid-column: 1 / -1; margin: 0; padding: 12px 18px;
      border-top: 1px solid rgb(255 255 255 / .08); }
    /* narrow windows: the categories become a row of tabs above the page */
    @media (max-width: 640px) {
      .am-set.am-set-modern { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto auto minmax(0, 1fr) auto; }
      .am-set-nav { flex-direction: row; overflow-x: auto; border-right: none; border-bottom: 1px solid rgb(255 255 255 / .08); }
    }

    @media (prefers-reduced-motion: reduce) { .am-set-back, .am-set { animation: none; } }
  `;

  /* ---------- the new cover ripples in like water (Look > Ripple covers between songs) ---------- */
  // On the bar and on the player page: when a cover's address changes with the song, a canvas is laid over it that shows
  // the old one, then drops land at a few points: the picture bends around each ring as it would under water, and the new
  // cover spreads out behind it. During a crossfade (automix.js) it takes as long as the crossfade. One WebGL context
  // draws every cover. It is used with "Water ripple" on; otherwise (the default), without WebGL, or for a picture it may
  // not read, soft circles open in the old one instead. Both draw on every frame the screen shows (240 a second on a
  // 240 Hz screen), so a frame does as little as it can. The cover on show is kept loaded, so the old one can be drawn
  // the moment the address changes.
  const MELT_MS = 3500;
  const melts = new Map();                               // img -> { c, a, b, tex, pts, at, ms, born }
  const meltHeld = {};                                   // 'bar' / 'page' -> { id, src, pic }: the cover on show there
  const meltLast = {};                                   // 'bar' / 'page' -> { title, at }: its last ripple
  let meltRaf = 0, meltPage = null, meltGl = null;       // meltGl: null not tried yet, false not to be had
  const meltStyle = el('style', null, document.head);
  meltStyle.textContent = '.am-melt { position: absolute; pointer-events: none; z-index: 2; margin: 0; }';
  const MELT_SHADER = `
    precision mediump float;
    uniform sampler2D a, b;
    uniform vec3 drop[4];
    uniform float y, side;
    void main() {
      vec2 uv = vec2(gl_FragCoord.x, side - gl_FragCoord.y) / side, bend = vec2(0.0);
      float edge = 10.0, light = 0.0, calm = 1.0 - smoothstep(0.75, 1.0, y);
      for (int i = 0; i < 4; i++) {
        float t = clamp((y - drop[i].z) / (1.0 - drop[i].z), 0.0, 1.0);
        if (t <= 0.0) continue;
        vec2 to = uv - drop[i].xy;
        float d = length(to), front = 1.15 * t * (1.4 - 0.4 * t), x = d - front;
        vec2 dir = to / max(d, 0.001);
        // a few rings around the front, dying out as they travel, more behind it than ahead
        float env = exp(-x * x * (x < 0.0 ? 28.0 : 220.0)) * (1.0 - 0.6 * t) * min(1.0, t * 6.0) * calm;
        float wave = sin(x * 42.0) * env, slope = cos(x * 42.0) * env;
        bend += dir * wave * 0.045;
        light += slope * dot(dir, vec2(-0.6, -0.8));
        // the drops' areas run into one another, as water does
        float s = d - front * 0.92 + 0.04, h = clamp(0.5 + 0.5 * (s - edge) / 0.18, 0.0, 1.0);
        edge = mix(s, edge, h) - 0.18 * h * (1.0 - h);
      }
      vec2 at = clamp(uv - bend, 0.0, 1.0);
      // a slow fade over the whole cover, which the water runs a little ahead of
      float m = mix(smoothstep(0.0, 1.0, y), smoothstep(0.22, -0.22, edge), 0.4 * (1.0 - smoothstep(0.6, 1.0, y)));
      vec3 col = mix(texture2D(a, at).rgb, texture2D(b, at).rgb, m);
      col += 0.16 * light + 0.22 * pow(max(light, 0.0), 3.0);
      gl_FragColor = vec4(col, 1.0);
    }`;
  const meltContext = () => {
    if (meltGl !== null) return meltGl;
    meltGl = false;
    const canvas = document.createElement('canvas'), gl = canvas.getContext('webgl', { antialias: false });
    if (!gl) return false;
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'],
      [gl.FRAGMENT_SHADER, MELT_SHADER]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle over it all
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = n => gl.getUniformLocation(prog, n);
    gl.uniform1i(u('a'), 0);
    gl.uniform1i(u('b'), 1);
    meltGl = { canvas, gl, y: u('y'), side: u('side'), drop: u('drop') };
    return meltGl;
  };
  // the middle square of a picture, as object-fit: cover shows it
  const meltSquare = (g, pic, side) => {
    const cut = Math.min(pic.naturalWidth, pic.naturalHeight);
    g.drawImage(pic, (pic.naturalWidth - cut) / 2, (pic.naturalHeight - cut) / 2, cut, cut, 0, 0, side, side);
  };
  const meltTextures = m => {
    const { gl } = meltGl;
    return [m.a, m.b].map(pic => {
      const sq = document.createElement('canvas');
      sq.width = sq.height = 512;
      meltSquare(sq.getContext('2d'), pic, 512);
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, sq); }
      catch { gl.deleteTexture(t); return null; }                // a picture from elsewhere that may not be read
      return t;
    });
  };
  const meltRender = (m, y) => {
    const { canvas, gl } = meltGl, side = m.c.width;
    if (canvas.width !== side) canvas.width = canvas.height = side;
    gl.viewport(0, 0, side, side);
    m.tex.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1f(meltGl.y, y);
    gl.uniform1f(meltGl.side, side);
    gl.uniform3fv(meltGl.drop, m.pts);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    m.c.getContext('2d').drawImage(canvas, 0, 0);
  };
  // one drop in each quarter of the picture, in a random order, so the water always reaches everywhere: x, y, when
  const meltPoints = () => new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].sort(() => Math.random() - 0.5)
    .flatMap(([x, y], i) => [(x + 0.3 + 0.4 * Math.random()) / 2, (y + 0.3 + 0.4 * Math.random()) / 2, i * 0.11]));
  // one soft-edged dot, drawn once and scaled: a gradient made anew for each circle each frame costs far more
  let meltDot = null;
  const meltSoft = () => {
    if (meltDot) return meltDot;
    meltDot = document.createElement('canvas');
    meltDot.width = meltDot.height = 256;
    const g = meltDot.getContext('2d'), soft = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    soft.addColorStop(0, '#000');
    soft.addColorStop(0.45, 'rgba(0,0,0,.85)');
    soft.addColorStop(1, 'transparent');
    g.fillStyle = soft;
    g.fillRect(0, 0, 256, 256);
    return meltDot;
  };
  // the old cover, with soft-edged circles opening from the same points
  const meltCircles = (m, y) => {
    const g = m.c.getContext('2d'), s = m.c.width;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, s, s);
    if (m.sq?.width !== s) {                                    // cut and scaled once, then only copied
      m.sq = document.createElement('canvas');
      m.sq.width = m.sq.height = s;
      meltSquare(m.sq.getContext('2d'), m.a, s);
    }
    g.drawImage(m.sq, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 4; i++) {
      const wait = m.pts[i * 3 + 2], t = Math.max(0, (y - wait) / (1 - wait));
      if (!t) continue;
      const x = m.pts[i * 3] * s, py = m.pts[i * 3 + 1] * s, r = t * s * 0.9;
      g.globalAlpha = Math.min(1, t * 2.5);
      g.drawImage(meltSoft(), x - r, py - r, 2 * r, 2 * r);
    }
    g.globalAlpha = 1;
    m.c.style.opacity = String(1 - y * y * (3 - 2 * y));       // and it all fades slowly underneath
  };
  // asked for with CORS, so WebGL may read it; if the server says no, as a plain picture that can only be faded
  const meltPicture = src => {
    const pic = new Image();
    pic.crossOrigin = 'anonymous';
    pic.onerror = () => { pic.onerror = null; pic.removeAttribute('crossorigin'); pic.src = src; };
    pic.src = src;
    return pic;
  };
  const meltDrop = img => {
    const m = melts.get(img);
    if (!m) return;
    m.c.remove();
    for (const t of m.tex || []) if (t) meltGl.gl.deleteTexture(t);
    melts.delete(img);
  };
  const meltFrame = () => {
    meltRaf = 0;
    const now = performance.now();
    for (const [img, m] of melts) {
      const { c } = m;
      if (!img.isConnected || !img.offsetWidth || now - m.born > m.ms + 4000) { meltDrop(img); continue; }
      c.style.left = img.offsetLeft + 'px'; c.style.top = img.offsetTop + 'px';
      c.style.width = img.offsetWidth + 'px'; c.style.height = img.offsetHeight + 'px';
      if (!m.at && m.b.complete && m.b.naturalWidth && meltOld(m, img)) {
        m.at = now;
        if (!motionOff && settings.coverWater && meltContext()) meltLoad(m);
      }
      if (!m.at) continue;
      if (m.tex && m.drawn !== m.b && m.b.complete && m.b.naturalWidth) meltLoad(m);   // a newer picture came in
      const y = Math.min(1, (now - m.at) / m.ms);
      if (m.tex) meltRender(m, y);
      else if (motionOff) c.style.opacity = String(1 - y);        // reduced motion: a plain fade
      else meltCircles(m, y);
      if (y === 1) meltDrop(img);
    }
    if (melts.size) meltRaf = requestAnimationFrame(meltFrame);
  };
  // both pictures for WebGL; none (so the soft circles) if one may not be read
  const meltLoad = m => {
    for (const t of m.tex || []) if (t) meltGl.gl.deleteTexture(t);
    m.drawn = m.b;
    m.tex = meltTextures(m);
    if (m.tex.includes(null)) { for (const t of m.tex) if (t) meltGl.gl.deleteTexture(t); m.tex = null; }
  };
  // the old cover on the canvas, as soon as it can be: true once it is there
  const meltOld = (m, img) => {
    if (!m.a.complete || !m.a.naturalWidth) return false;
    const side = Math.min(512, Math.round(img.offsetWidth * devicePixelRatio));
    if (m.c.width !== side) {
      m.c.width = m.c.height = side;
      meltSquare(m.c.getContext('2d'), m.a, side);
    }
    return true;
  };
  // which picture an address is of: the same cover comes in several sizes
  const meltId = src => /\/vi(?:_webp)?\/([\w-]{11})\//.exec(src)?.[1] ||
    (/googleusercontent|ggpht/.test(src) ? src.replace(/=[^/=]*$/, '') : src);
  // called whenever a cover's picture may have changed; it does nothing unless it is another picture
  const melt = img => {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:image/gif')) return;          // Spotify's blank while the next one loads
    const slot = img === art ? 'bar' : 'page', was = meltHeld[slot], id = meltId(src);
    if (was && was.src === src) return;
    const held = meltHeld[slot] = { id, src, pic: meltPicture(src) };
    const running = melts.get(img);
    // one ripple a song: Spotify (or the next press) can hand out two different pictures for it, one after the other
    const title = navigator.mediaSession.metadata?.title || '', now = performance.now(), last = meltLast[slot];
    if (!was || was.id === id ||                                   // the first one, or a sharper copy of the same one
        (running && (now - running.born < 2500 || last?.title === title)) || (last?.title === title && now - last.at < 6000)) {
      if (running) running.b = held.pic;                           // it ripples on, towards the newer one
      return;
    }
    meltDrop(img);
    if (!settings.coverMelt || document.hidden || !img.offsetWidth || !img.offsetParent) return;
    const c = el('canvas', 'am-melt', img.offsetParent);
    c.width = c.height = 0;
    c.style.borderRadius = getComputedStyle(img).borderRadius;
    c.style.left = img.offsetLeft + 'px'; c.style.top = img.offsetTop + 'px';
    c.style.width = img.offsetWidth + 'px'; c.style.height = img.offsetHeight + 'px';
    meltLast[slot] = { title, at: now };
    const m = { c, a: was.pic, b: held.pic, tex: null, pts: meltPoints(), at: 0, born: now,
      ms: MELT_MS };
    melts.set(img, m);
    meltOld(m, img);                                               // before the new picture is painted
    if (!meltRaf) meltRaf = requestAnimationFrame(meltFrame);
  };
  const meltPageArt = () => (ppOpen ? ppArt : null);
  const meltWatch = new MutationObserver(list => {
    for (const r of list) {
      const n = r.target;
      if (n instanceof HTMLImageElement && (n === art || n.closest('#song-image'))) melt(n);
    }
  });
  const MELT_WHAT = { attributes: true, attributeFilter: ['src'], subtree: true };
  meltWatch.observe(art, MELT_WHAT);
  // the player page is made by Spotify, maybe after us, and it may swap its <img> for another one
  const meltTimer = setInterval(() => {
    const p = playerPage();
    if (p && p !== meltPage) { meltPage = p; meltWatch.observe(p, MELT_WHAT); }
    const img = meltPageArt();
    if (img) melt(img);
  }, 300);
  const meltOff = () => {                                // amOff()
    clearInterval(meltTimer);
    meltWatch.disconnect();
    cancelAnimationFrame(meltRaf);
    for (const img of [...melts.keys()]) meltDrop(img);
    meltStyle.remove();
    meltGl?.gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  /* ---------- sound: equalizer (a tone pad) and spatial sound ---------- */
  // Spotify's media element (capture.js) is routed through the Web Audio API. That routing can NOT be undone without a reload, so nothing is
  // connected until one of the two is first turned on. Turned off again, the graph passes the sound straight through.
  //   video -> [equalizer] -> [spatial] -> limiter -> speakers       (the limiter only while one of them is on)
  // Equalizer: one puck on a grid. Left / right tilts the sound (warmer / brighter: a low and a high shelf move by the
  // same amount in opposite directions), down / up scoops the mids or pushes them forward. Broad or Focused: how wide.
  // Spatial: the stereo image made wider, a little of each side fed late and dulled into the other, and a small room.
  // It is an effect on the stereo sound, not 3D audio or Dolby Atmos.
  const EQ_STEPS = 5, EQ_DB = 1.2;                       // the pad: -5..5 each way, 1.2 dB a step (a corner is 6 dB)
  const canSound = !!(window.AudioContext && window.GainNode);

  let actx = null, nodes = null, soundWired = '';
  const soundSources = new WeakMap();                    // video element -> its source node (one per element, for good)
  let soundSrc = null, soundVideo = null;
  let soundHeard = false, soundSilent = 0, soundTime = 0, soundBroken = false;
  const soundWanted = () => !soundBroken && !!(settings.eqOn || settings.spatialOn || settings.visualiser);

  // a small room: decaying noise, different on each side (made once, only when the room is first used)
  const roomImpulse = () => {
    const rate = actx.sampleRate, len = Math.round(rate * 0.5), buf = actx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let seed = ch ? 12345 : 67890;                     // the same room every time
      for (let i = Math.round(rate * 0.008); i < len; i++) {
        seed = (seed * 48271) % 2147483647;
        d[i] = (seed / 1073741823.5 - 1) * Math.pow(1 - i / len, 3);
      }
      let e = 0;
      for (let i = 0; i < len; i++) e += d[i] * d[i];
      const k = 1 / Math.sqrt(e);                        // energy 1: the wet gain below is then what you hear
      for (let i = 0; i < len; i++) d[i] *= k;
    }
    return buf;
  };

  const buildNodes = () => {
    const gain = () => actx.createGain();
    const filter = (type, freq) => { const f = actx.createBiquadFilter(); f.type = type; f.frequency.value = freq; return f; };
    const n = {
      in: gain(),
      // equalizer
      pre: gain(), low: filter('lowshelf', 250), mid: filter('peaking', 1000), high: filter('highshelf', 4000),
      // spatial: mid / side width, cross-feed, room
      sIn: gain(), split: actx.createChannelSplitter(2), ll: gain(), lr: gain(), rl: gain(), rr: gain(),
      merge: actx.createChannelMerger(2), cSplit: actx.createChannelSplitter(2), dl: actx.createDelay(0.01), dr: actx.createDelay(0.01),
      cl: filter('lowpass', 1500), cr: filter('lowpass', 1500), cgl: gain(), cgr: gain(), cMerge: actx.createChannelMerger(2),
      room: actx.createConvolver(), wet: gain(), sOut: gain(),
      lim: actx.createDynamicsCompressor(), tap: actx.createAnalyser(), vis: actx.createAnalyser(),
    };
    n.vis.fftSize = 2048; n.vis.smoothingTimeConstant = 0.7; n.vis.minDecibels = -85; n.vis.maxDecibels = -20;   // visualiser.js
    n.room.normalize = false;                            // the browser's own levelling made the room all but silent
    n.sIn.channelCount = 2; n.sIn.channelCountMode = 'explicit';          // a mono source is made two equal sides
    n.dl.delayTime.value = n.dr.delayTime.value = 0.0003;
    n.lim.threshold.value = -1; n.lim.knee.value = 0; n.lim.ratio.value = 20; n.lim.attack.value = 0.003; n.lim.release.value = 0.1;
    n.tap.fftSize = 512;
    return n;
  };

  // the gains for the current settings (no reconnecting: safe while the music plays, e.g. a drag on the pad)
  const soundLevels = () => {
    if (!nodes) return;
    const n = nodes, t = actx.currentTime;
    const glide = (p, v) => p.setTargetAtTime(v, t, 0.03);
    const tilt = settings.eqX * EQ_DB, contour = settings.eqY * EQ_DB, focused = !!settings.eqFocus;
    n.low.frequency.value = focused ? 150 : 250;
    n.high.frequency.value = focused ? 6000 : 4000;
    n.mid.Q.value = focused ? 2.2 : 0.7;
    glide(n.low.gain, -tilt); glide(n.high.gain, tilt); glide(n.mid.gain, contour);
    // turned down by half the biggest boost (all of it would make every boost sound quieter); the limiter takes the rest.
    // Worked out from the values set, not the gliding ones
    const hz = new Float32Array(64), mag = new Float32Array(64), phase = new Float32Array(64), sum = new Float32Array(64);
    for (let i = 0; i < 64; i++) hz[i] = 20 * Math.pow(1000, i / 63);
    for (const [f, db] of [[n.low, -tilt], [n.high, tilt], [n.mid, contour]]) {
      const c = new OfflineAudioContext(1, 1, actx.sampleRate).createBiquadFilter();
      c.type = f.type; c.frequency.value = f.frequency.value; c.Q.value = f.Q.value; c.gain.value = db;
      c.getFrequencyResponse(hz, mag, phase);
      for (let i = 0; i < 64; i++) sum[i] += 20 * Math.log10(mag[i] || 1);
    }
    glide(n.pre.gain, Math.pow(10, -Math.max(0, ...sum) / 2 / 20));
    const w = 1 + settings.spatialWidth / 100 * 1.2, a = (1 + w) / 2, b = (1 - w) / 2;
    glide(n.ll.gain, a); glide(n.rr.gain, a); glide(n.lr.gain, b); glide(n.rl.gain, b);
    glide(n.cgl.gain, 0.2); glide(n.cgr.gain, 0.2);
    glide(n.wet.gain, settings.spatialRoom / 100 * 0.4);
    glide(n.sOut.gain, 0.85);
  };

  const wireSound = () => {
    const key = (settings.eqOn && !soundBroken ? 'e' : '') + (settings.spatialOn && !soundBroken ? 's' : '') +
      (settings.spatialOn && settings.spatialRoom ? 'r' : '');
    if (key === soundWired) return;
    soundWired = key;
    const n = nodes, eq = key.includes('e'), sp = key.includes('s');
    for (const k in n) n[k].disconnect();
    soundSrc.disconnect();
    soundSrc.connect(n.tap);                             // only listened to (the silence check below)
    soundSrc.connect(n.in);
    let out = n.in;
    if (eq) { out.connect(n.pre); n.pre.connect(n.low); n.low.connect(n.mid); n.mid.connect(n.high); out = n.high; }
    if (sp) {
      out.connect(n.sIn);
      n.sIn.connect(n.split);
      n.split.connect(n.ll, 0); n.split.connect(n.rl, 1); n.split.connect(n.lr, 0); n.split.connect(n.rr, 1);
      n.ll.connect(n.merge, 0, 0); n.rl.connect(n.merge, 0, 0); n.lr.connect(n.merge, 0, 1); n.rr.connect(n.merge, 0, 1);
      n.merge.connect(n.sOut);
      n.sIn.connect(n.cSplit);                           // the other side, a little, late and dulled
      n.cSplit.connect(n.dl, 0); n.dl.connect(n.cl); n.cl.connect(n.cgl); n.cgl.connect(n.cMerge, 0, 1);
      n.cSplit.connect(n.dr, 1); n.dr.connect(n.cr); n.cr.connect(n.cgr); n.cgr.connect(n.cMerge, 0, 0);
      n.cMerge.connect(n.sOut);
      if (settings.spatialRoom) {
        if (!n.room.buffer) n.room.buffer = roomImpulse();
        n.sIn.connect(n.room); n.room.connect(n.wet); n.wet.connect(n.sOut);
      }
      out = n.sOut;
    }
    if (eq || sp) { out.connect(n.lim); n.lim.connect(actx.destination); out = n.lim; }
    else out.connect(actx.destination);
    out.connect(n.vis);                                  // the visualiser shows what is heard
  };

  // connect (when wanted), and bring the graph in line with the settings. Safe to call often
  const applySound = () => {
    if (!canSound || (!actx && !soundWanted())) return;
    const v = realMedia();
    if (!actx) {
      // a context made before any click starts suspended, and a connected video would then be silent: wait for one
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      actx = new AudioContext({ latencyHint: 'playback' });
      actx.addEventListener('statechange', () => applySound());
    }
    if (actx.state !== 'running') { actx.resume().catch(() => {}); return; }
    if (v && v !== soundVideo) {
      let src = soundSources.get(v);
      if (!src) {
        if (!soundWanted()) return;
        try { src = actx.createMediaElementSource(v); }
        catch (e) {                                      // another extension has it already
          console.warn('[am-bar] sound: cannot connect to the video', e);
          soundBroken = true;
          toast("Sound effects can't be used: something else (another extension?) is processing the audio");
          return;
        }
        soundSources.set(v, src);
      }
      if (soundSrc) soundSrc.disconnect();
      if (!nodes) nodes = buildNodes();
      soundSrc = src; soundVideo = v; soundWired = '#'; soundHeard = false; soundSilent = 0;
    }
    if (!soundSrc) return;
    wireSound();
    soundLevels();
  };
  for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { if (soundWanted() || actx) applySound(); }, { capture: true, passive: true });

  // every tick (sync-loop.js): a new media element gets connected; and if the graph hears only silence while the video plays,
  // the browser is not letting us read this audio: say so (only a reload brings the sound back)
  const syncSound = () => {
    syncVis();
    if (!actx && !soundWanted()) return;
    const v = realMedia();
    if (v && (v !== soundVideo || actx?.state !== 'running')) applySound();
    if (!soundSrc || soundHeard || soundBroken || !v || v.paused || v.muted || !v.volume || v.currentTime === soundTime) return;
    soundTime = v.currentTime;
    const d = new Float32Array(nodes.tap.fftSize);
    nodes.tap.getFloatTimeDomainData(d);
    if (d.some(x => x !== 0)) { soundHeard = true; soundSilent = 0; return; }
    if (++soundSilent < 24) return;                      // ~6 s of playing with nothing at all
    soundBroken = true;
    wireSound();
    console.warn('[am-bar] sound: the graph hears only silence');
    toast("Sound effects can't read this audio. Reload the page to get the sound back", { label: 'Reload', run: () => location.reload() });
    settings.eqOn = settings.spatialOn = settings.visualiser = 0;      // off after the reload
    saveSettings();
  };
  const soundOff = () => {                               // amOff(): straight through (the routing itself stays)
    soundBroken = true;
    if (soundSrc) wireSound();
  };

  /* the settings page "Sound" (built by openSettings) */
  const EQ_PRESETS = [['Flat', 0, 0], ['Warm', -3, 0], ['Bright', 3, 0], ['Vocal', 1, 3], ['Scoop', 0, -3]];
  const eqWords = (x, y) => [x ? (x < 0 ? 'Warmer ' : 'Brighter ') + Math.abs(x) : '', y ? (y < 0 ? 'Mids back ' : 'Mids forward ') + Math.abs(y) : '']
    .filter(Boolean).join(' · ') || 'Flat';

  // the dot grid and its puck. Pointer: drag or click. Keys: arrows move, Home or a double click: back to the middle
  const eqPad = (parent, changed) => {
    const wrap = el('div', 'am-eq-wrap', parent);
    el('span', 'am-eq-side am-eq-top', wrap).textContent = 'Forward';
    el('span', 'am-eq-side am-eq-left', wrap).textContent = 'Warm';
    const pad = el('div', 'am-eq-pad', wrap);
    el('span', 'am-eq-side am-eq-right', wrap).textContent = 'Bright';
    el('span', 'am-eq-side am-eq-bottom', wrap).textContent = 'Back';
    pad.tabIndex = 0;
    pad.setAttribute('role', 'slider');
    pad.setAttribute('aria-label', 'Tone: left and right for warm or bright, up and down for the mids');
    const puck = el('div', 'am-eq-puck', pad);
    const size = EQ_STEPS * 2 + 1;
    const show = () => {
      puck.style.left = ((settings.eqX + EQ_STEPS + 0.5) / size * 100) + '%';
      puck.style.top = ((EQ_STEPS - settings.eqY + 0.5) / size * 100) + '%';
      pad.setAttribute('aria-valuetext', eqWords(settings.eqX, settings.eqY));
      pad.setAttribute('aria-valuenow', String(settings.eqX));
    };
    const set = (x, y) => {
      const c = v => Math.max(-EQ_STEPS, Math.min(EQ_STEPS, v));
      if (c(x) === settings.eqX && c(y) === settings.eqY) return;
      settings.eqX = c(x); settings.eqY = c(y);
      if (!settings.eqOn) settings.eqOn = 1;             // moving the puck turns it on
      show();
      applySound();
      changed();
    };
    const at = e => {
      const r = pad.getBoundingClientRect();
      set(Math.floor((e.clientX - r.left) / r.width * size) - EQ_STEPS, EQ_STEPS - Math.floor((e.clientY - r.top) / r.height * size));
    };
    pad.addEventListener('pointerdown', e => {
      e.preventDefault();
      pad.focus({ preventScroll: true });
      pad.setPointerCapture(e.pointerId);
      pad.classList.add('am-eq-drag');
      at(e);
    });
    pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) at(e); });
    pad.addEventListener('lostpointercapture', () => { pad.classList.remove('am-eq-drag'); saveSettings(); });
    pad.addEventListener('dblclick', () => { set(0, 0); saveSettings(); });
    pad.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
      if (!d && e.key !== 'Home') return;
      e.preventDefault();
      e.stopPropagation();
      set(d ? settings.eqX + d[0] : 0, d ? settings.eqY + d[1] : 0);
      saveSettings();
    });
    show();
    return show;
  };

  const buildSoundSettings = p => {
    el('div', 'am-set-group', p).textContent = 'Sound';
    el('div', 'am-set-subhead', p).textContent = 'Equalizer';
    const card = el('div', 'am-set-card', p);
    if (!canSound) { el('div', 'am-set-note', card).textContent = "This browser can't process the audio"; return; }   // speed etc. still follow
    const save = () => { saveSettings(); applySound(); };
    let showPad = null, showPreset = null, words = null, eqRow = null;
    const refresh = () => {
      words.textContent = eqWords(settings.eqX, settings.eqY);
      showPreset();
      const sw = eqRow.querySelector('.am-set-switch');
      sw.classList.toggle('am-on', !!settings.eqOn);
      sw.setAttribute('aria-checked', String(!!settings.eqOn));
      card.classList.toggle('am-eq-off', !settings.eqOn);
    };
    eqRow = ui.toggle(card, 'Equalizer', () => settings.eqOn, v => { settings.eqOn = v; save(); refresh(); });
    showPad = eqPad(card, refresh);
    words = el('div', 'am-eq-words', card);
    const chips = el('div', 'am-set-row am-eq-chips', card);
    showPreset = ui.seg(chips, EQ_PRESETS.map((q, i) => [q[0], i]),
      () => EQ_PRESETS.findIndex(q => q[1] === settings.eqX && q[2] === settings.eqY),
      i => { settings.eqX = EQ_PRESETS[i][1]; settings.eqY = EQ_PRESETS[i][2]; settings.eqOn = 1; save(); showPad(); refresh(); }, 'am-set-wide');
    const wide = el('div', 'am-set-row am-set-inline', card);
    el('div', 'am-set-label', wide).textContent = 'Range';
    ui.seg(wide, [['Broad', 0], ['Focused', 1]], () => settings.eqFocus, v => { settings.eqFocus = v; save(); });
    refresh();

    el('div', 'am-set-subhead', p).textContent = 'Spatial sound';
    const s = el('div', 'am-set-card', p);
    ui.toggle(s, 'Spatial sound', () => settings.spatialOn, v => { settings.spatialOn = v; save(); dim(); });
    const wRow = ui.range(s, 'Width', 0, 100, 5, '%', () => settings.spatialWidth, v => { settings.spatialWidth = v; save(); });
    const rRow = ui.range(s, 'Room', 0, 100, 5, '%', () => settings.spatialRoom, v => { settings.spatialRoom = v; save(); });
    const dim = () => { for (const r of [wRow, rRow]) r.classList.toggle('am-set-dim', !settings.spatialOn); };
    dim();
  };

  const soundStyle = el('style', null, document.head);
  soundStyle.textContent = `
    .am-eq-wrap { display: grid; grid-template-columns: 44px minmax(0, 260px) 44px; justify-content: center; align-items: center;
      gap: 4px 8px; padding: 6px 0 2px; }
    .am-eq-side { font-size: 11px; color: rgb(255 255 255 / .45); text-align: center; }
    .am-eq-top { grid-column: 2; } .am-eq-bottom { grid-column: 2; }
    /* 11 x 11 dots: each cell's dot in its middle; the middle row and column are brighter */
    .am-eq-pad { position: relative; grid-column: 2; aspect-ratio: 1; touch-action: none; cursor: grab; border-radius: 16px; outline: none;
      background: radial-gradient(circle, rgb(255 255 255 / .26) 0 1.8px, transparent 2.4px) 0 0 / calc(100% / 11) calc(100% / 11); }
    .am-eq-pad::before, .am-eq-pad::after { content: ""; position: absolute; pointer-events: none;
      background: radial-gradient(circle, rgb(255 255 255 / .45) 0 2px, transparent 2.6px); }
    .am-eq-pad::before { left: calc(100% * 5 / 11); width: calc(100% / 11); top: 0; bottom: 0; background-size: 100% calc(100% / 11); }
    .am-eq-pad::after { top: calc(100% * 5 / 11); height: calc(100% / 11); left: 0; right: 0; background-size: calc(100% / 11) 100%; }
    .am-eq-left { grid-row: 2; grid-column: 1; } .am-eq-right { grid-row: 2; grid-column: 3; }
    .am-eq-pad:focus-visible { box-shadow: 0 0 0 2px rgb(255 255 255 / .35); }
    .am-eq-drag { cursor: grabbing; }
    .am-eq-puck { position: absolute; z-index: 1; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; pointer-events: none;
      background: #fff; box-shadow: 0 6px 16px rgb(0 0 0 / .45), inset 0 0 0 8px #1ed760;
      transition: left .16s cubic-bezier(.2, .9, .3, 1.3), top .16s cubic-bezier(.2, .9, .3, 1.3); }
    .am-eq-off .am-eq-puck { box-shadow: 0 6px 16px rgb(0 0 0 / .45), inset 0 0 0 8px #777; }
    .am-eq-words { text-align: center; font-size: 12.5px; color: rgb(255 255 255 / .7); padding: 6px 0 2px; }
    .am-eq-off .am-eq-wrap, .am-eq-off .am-eq-words { opacity: .55; }
  `;
  /* ---------- visualiser: the music as bars growing out of the player bar ---------- */
  // Reads the sound after the equalizer and spatial sound (audio.js; turning this on connects the audio the same way).
  // One canvas just behind the bar's edge that faces the page: up from a bar at the bottom or from a card in the sidebar,
  // down from a bar at the top, sideways from a rail. It draws only while there is something to show: a playing song,
  // the bar visible, the tab in front, animations on.
  // Its look is on the Look page (settings-panel.js: visStyle, visColor, visCustom, visGradN, visG0-7, visArtN, visGradDir,
  // visFlow, visBars, visWidth, visMirror, visGlow, visSmooth, visShape, visPeaks, visGravity, visFps, visPin,
  // visHeight, visOpacity). Everything is drawn as if the bars grew up from a bar at the bottom; a transform turns that
  // to the real side.
  const VIS_MAX = 400, VIS_INSET = 18;
  const VIS_RUSH = 60;                                                     // px a second: the colors, while two songs' blend
  // Matrix: half-width katakana, digits and a few signs, as in the film
  const VIS_GLYPHS = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789Z:.=*+-<>¦';
  let visGrid = null;                                                      // the glyph in each cell, changing a few at a time
  const visCanvas = el('canvas', 'am-vis');
  // Glass: a layer with the bar's own tint and blur (backdrop-filter), cut to the shapes each frame (clip-path); the
  // canvas draws only their light rims on top. Matrix has no shapes to cut: its glyphs stay plain
  const visGlass = el('div', 'am-vis-glass');
  const visLevels = new Float32Array(VIS_MAX);
  // Motion, from cava (github.com/karlstav/cava, cavacore.c): bands spaced by pitch, 50 Hz - 10 kHz; each band the
  //  average magnitude times its top frequency^0.85; then gravity falloff (out = peak * (1 - fall^2 * g), fall += 0.028
  //  a frame, g = (66 / fps)^2.5 * 2 / noise reduction), the integral (out = mem * nr / (66 / fps)^0.1 + out) and auto
  //  sensitivity (x (1 - 0.02 * 66 / fps) on overshoot, x (1 + 0.001 * 66 / fps) else, x 1.1 more until the first).
  //  cava's constants are taken at 60 fps, and each step is scaled to the frame's real length (f), so it moves the same
  //  at 30, 60 or 240 frames a second.
  // Shape (visShape, from cava's monstercat_filter): 1 Monstercat, each bar lifts the ones beside it to at least its
  //  height / 1.5^distance; 2 Waves, each bar / 1.25, then lifts the ones beside it to its height - distance^2 (px).
  // Peaks (visPeaks, from audioMotion-analyzer): held 500 ms, then 1 Fall (free fall, gravity visGravity thousand
  //  px/s^2 on a 1080 px analyser, so scaled to the visualiser's height) or 2 Fade (gone over 750 ms). Worked out from
  //  the time since the last frame, so they move the same at any frame rate. 3 Bounce (r1ytm's): the peak is a ball
  //  thrown up by its bar, falling with the same gravity and bouncing off the bar.
  const visOut = new Float32Array(VIS_MAX), visHold = new Float32Array(VIS_MAX), visPk = new Float32Array(VIS_MAX);
  const visPkV = new Float32Array(VIS_MAX), visPkA = new Float32Array(VIS_MAX), visPrevO = new Float32Array(VIS_MAX), visEq = new Float32Array(VIS_MAX);
  const cava = { peak: new Float32Array(VIS_MAX), fall: new Float32Array(VIS_MAX), mem: new Float32Array(VIS_MAX),
    prev: new Float32Array(VIS_MAX), sens: 1, init: true };
  const VIS_LO = 50, VIS_HI = 10000, VIS_FFT = 4096;                      // cava's cut-offs; 4096 for the bass
  let visF = null, visCtx = null;
  let visRaf = 0, visAt = 0, visLast = 0, visEdges = null, visEdgesFor = '', visBox = null, visBoxAt = 0;
  let visArtSrc = '', visArt = null;                                       // the cover's main colors, most first: [[r, g, b]], or null
  // gradients (Rainbow, Gradient, Album with more than one color): the colors go round a loop; visPhase is how far
  // the flow has moved them (0-1). A still one is made once and kept (visGradKey)
  let visPhase = 0, visGradKey = '', visGradFill = null;
  // Flow: Wave (visFlowMode 1): a sudden jump of a bar sends a ripple of color out from where it is (along the bar), or
  // up from the base (Vertical). Cheap: nothing is drawn for it; the ripples only move the gradient's color stops,
  // which a moving gradient makes again each frame anyway. At most VIS_WAVES at a time (the oldest gives way), each
  // a place (0-1 along the gradient), an age (s) and a strength (part of the loop the colors move by)
  const VIS_WAVES = 8, visWx = new Float32Array(VIS_WAVES), visWt = new Float32Array(VIS_WAVES).fill(9), visWa = new Float32Array(VIS_WAVES);
  const visWPrev = new Float32Array(VIS_MAX);
  let visWNext = 0, visWGap = 0;
  const VIS_W_SPEED = 0.7, VIS_W_LIFE = 0.9, VIS_W_WIDTH = 0.07;   // part of the length a second, s, part of the length
  const visWaving = () => settings.visFlowMode === 1 && visWt.some(t => t < VIS_W_LIFE * 4);
  // how far the ripples move the colors at x (0-1 along the gradient)
  const visWaveAt = x => {
    let o = 0;
    for (let w = 0; w < VIS_WAVES; w++) {
      const t = visWt[w];
      if (t >= VIS_W_LIFE * 4) continue;
      const d = (Math.abs(x - visWx[w]) - t * VIS_W_SPEED) / VIS_W_WIDTH;
      if (d > -3 && d < 3) o += visWa[w] * Math.exp(-d * d - t / VIS_W_LIFE);
    }
    return o;
  };
  const visGradOn = () => !!settings.visualiser &&
    (settings.visColor === 2 || settings.visColor === 6 || (settings.visColor === 1 && settings.visArtN > 1));
  const visHex = n => [n >> 16 & 255, n >> 8 & 255, n & 255];
  // the gradient's colors ('rainbow', or [[r, g, b]]), or null for one plain color
  const VIS_BLEND_MS = 2500;
  let visBlend = null;                                   // { from, to: two colors each, t0, ms } while they blend
  const visTwo = c => [c[0], c[1] || c[0].map(v => v + (255 - v) * 0.5 | 0)];
  // one loop of four colors: the new pair comes in first, then the old pair gives way to it
  const visBlendPalette = () => {
    if (!visBlend) return null;
    const { from, to, t0, ms } = visBlend, k = (performance.now() - t0) / ms;
    if (k >= 1 || settings.visColor !== 1 || !settings.visBlend) { visBlend = null; visGradKey = ''; return null; }
    const lerp = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u | 0), inK = Math.min(1, k / 0.3), outK = Math.max(0, (k - 0.7) / 0.3);
    return [0, 1].map(i => lerp(from[i], to[i], outK)).concat([0, 1].map(i => lerp(from[i], to[i], inK)));
  };
  const visPalette = () => {
    const c = settings.visColor;
    const both = visBlendPalette();                      // two songs' colors, at a song change
    if (both) return both;
    if (c === 2) return 'rainbow';
    if (c === 6) return Array.from({ length: settings.visGradN || 3 }, (_, i) => visHex(settings['visG' + i] | 0));
    if (c === 1 && visArt && settings.visArtN > 1) return visArt.slice(0, settings.visArtN);
    return null;
  };
  // the color at t around the loop (it goes back to the first color, so a moving gradient has no seam)
  const visMix = (pal, t) => {
    t -= Math.floor(t);
    if (pal === 'rainbow') return `hsl(${(t * 360).toFixed(1)} 90% 65%)`;
    const x = t * pal.length, i = Math.floor(x) % pal.length, a = pal[i], b = pal[(i + 1) % pal.length], u = x - Math.floor(x);
    return `rgb(${a[0] + (b[0] - a[0]) * u | 0} ${a[1] + (b[1] - a[1]) * u | 0} ${a[2] + (b[2] - a[2]) * u | 0})`;
  };
  // how much of the loop shows across the bars: a still gradient runs first color to last (no way back), a moving one
  // the whole loop
  const visSpan = pal => +settings.visFlow || settings.visFlowMode === 1 || visBlend ? 1 : pal === 'rainbow' ? 300 / 360 : (pal.length - 1) / pal.length;
  // the fill from p0 (t = 0) to p1, in the space g draws in now; mirror: from the middle out to both ends
  const visGrad = (g, pal, p0, p1, mirror) => {
    const wave = visWaving(), gr = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]), span = visSpan(pal), S = wave ? 48 : 32;
    for (let s = 0; s <= S; s++) {
      const x = s / S;
      gr.addColorStop(x, visMix(pal, (mirror ? Math.abs(x - 0.5) * 2 : x) * span - visPhase - (wave ? visWaveAt(x) : 0)));
    }
    return gr;
  };

  const visStop = () => {
    if (visRaf) cancelAnimationFrame(visRaf);
    visRaf = 0;
    visLevels.fill(0);
    visBox = null;
    visLast = 0;
    visGradKey = '';
    visCanvas.remove();
    visGlass.remove();
    visGlass.amPath = '';
  };
  // a look setting changed: placed and measured again on the next frame
  const visRedo = () => { visBox = null; visEdgesFor = ''; visGradKey = ''; visLevels.fill(0); visPk.fill(0); visPkV.fill(0); visPrevO.fill(0); visWPrev.fill(0); visWt.fill(9); cava.mem.fill(0); cava.peak.fill(0); syncVis(); };
  const visShowable = () => !!settings.visualiser && !soundBroken && !reduceMotion.matches && !zenEl && !document.hidden &&
    (!settings.visPlayerOnly || document.documentElement.classList.contains('am-player-open')) &&
    !['am-hidden', 'am-autohid', 'am-idle'].some(c => bar.classList.contains(c));
  // Count is how many fit across a bar as wide as the screen: one slot's size, the same on every bar and in any window.
  // A shorter bar (Compact, a rail, a smaller window) shows fewer, not thinner. The screen, not the window: with the
  // window, resizing it changed the size of the bars and the top of Width
  const visSlot = () => Math.max(2, (Math.max(screen.width || 0, 320) - 2 * VIS_INSET) / Math.max(4, settings.visBars || 64));
  const visCount = len => Math.max(4, Math.min(VIS_MAX, Math.round(len / visSlot())));
  // the most Width can be at this Count: a whole slot (the bars touch)
  const visWidthMax = () => Math.max(2, Math.min(40, Math.floor(visSlot())));
  // the number of bands: half the bars from the middle (each band shows twice)
  const visBands = n => settings.visMirror ? Math.ceil(n / 2) : n;

  // which FFT bins each band covers: spaced by pitch, not by frequency
  const visBins = (n, rate, size, lo = VIS_LO, hi = VIS_HI) => {
    const out = [];
    for (let i = 0; i <= n; i++) out.push(Math.round(lo * Math.pow(hi / lo, i / n) / rate * size));
    for (let i = 1; i <= n; i++) out[i] = Math.max(out[i], out[i - 1] + 1);     // at least one bin each
    return out;
  };

  // the cover's main colors, for Color: Album. Read from a small copy of the art (the art hosts allow it): its pixels
  // in 12 hue groups and one of grays, the most colorful counting most; the biggest groups, each made light enough to
  // see on a dark page. Only when the cover changes
  // the colors of the image at src, most first ([[r, g, b]]), or null when it can't be read
  const coverColors = (src, done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 32;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0, 32, 32);
        const d = g.getImageData(0, 0, 32, 32).data;
        const bk = Array.from({ length: 13 }, () => [0, 0, 0, 0]);
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], gr = d[i + 1], b = d[i + 2], mx = Math.max(r, gr, b), s = mx - Math.min(r, gr, b);
          let h = 12;
          if (s > 28) {
            h = mx === r ? (gr - b) / s : mx === gr ? 2 + (b - r) / s : 4 + (r - gr) / s;
            h = Math.floor(((h + 6) % 6) * 2) % 12;
          }
          const k = s * s + 1, o = bk[h];
          o[0] += r * k; o[1] += gr * k; o[2] += b * k; o[3] += k;
        }
        const total = bk.reduce((a, o) => a + o[3], 0);
        done(bk.filter(o => o[3] > total * 0.04).sort((a, b) => b[3] - a[3]).map(o => {
          const rgb = o.slice(0, 3).map(x => x / o[3]), lift = 220 / Math.max(1, ...rgb);
          return rgb.map(x => Math.min(255, x * lift) | 0);
        }));
      } catch { done(null); }
    };
    img.onerror = () => done(null);
    img.src = src;
  };
  const visArtColor = () => {
    const src = !bar.classList.contains('am-idle') && art.src;
    if (!src || src === visArtSrc) return;
    visArtSrc = src;
    coverColors(src, colors => {
      if (visArtSrc !== src) return;
      // Look > Blend visualiser colors: from the last cover's to this one's
      if (settings.visBlend && visArt && colors && settings.visColor === 1) {
        visBlend = { from: visTwo(visArt), to: visTwo(colors), t0: performance.now(), ms: VIS_BLEND_MS };
      }
      visArt = colors;
      visGradKey = '';
    });
  };

  // under the bar and everything that grows out of it (the rail's tape, the peek): one below the lowest of them
  const visUnder = () => {
    const zs = [bar, fly, peekEl].filter(n => n && n.isConnected).map(n => parseInt(getComputedStyle(n).zIndex, 10)).filter(Number.isFinite);
    return (zs.length ? Math.min(...zs) : 100000) - 1;
  };
  // the canvas along the bar's page-facing edge: { len, depth, dir, k }; dir = the way the bars grow
  const visPlace = () => {
    const r = bar.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const upright = r.height > r.width * 1.5;                             // the rail
    const dir = upright ? (posNow === 'right' ? 'left' : 'right') : posNow === 'top' ? 'down' : 'up';
    const depth = Math.round((settings.visHeight || 80) * (parseFloat(getComputedStyle(bar).getPropertyValue('--am-size')) || 1));
    const len = Math.max(0, Math.round((upright ? r.height : r.width) - 2 * VIS_INSET));
    const w = upright ? depth : len, h = upright ? len : depth;
    const left = upright ? (dir === 'right' ? r.right : r.left - depth) : r.left + VIS_INSET;
    const top = upright ? r.top + VIS_INSET : (dir === 'down' ? r.bottom : r.top - depth);
    Object.assign(visCanvas.style, { left: Math.round(left) + 'px', top: Math.round(top) + 'px', width: w + 'px', height: h + 'px',
      zIndex: String(visUnder()) });
    Object.assign(visGlass.style, { left: visCanvas.style.left, top: visCanvas.style.top, width: w + 'px', height: h + 'px',
      zIndex: String(visUnder() - 1) });
    const k = Math.min(2, devicePixelRatio || 1);
    if (visCanvas.width !== Math.round(w * k) || visCanvas.height !== Math.round(h * k)) {
      visCanvas.width = Math.round(w * k); visCanvas.height = Math.round(h * k);
    }
    return { len, depth, dir, k };
  };
  // draw as "up from the bottom" (x along the bar, y down from the tips to the base at y = depth); this turns it
  const visTurn = (g, { len, depth, dir, k }) => {
    if (dir === 'up') g.setTransform(k, 0, 0, k, 0, 0);
    else if (dir === 'down') g.setTransform(k, 0, 0, -k, 0, depth * k);
    else if (dir === 'right') g.setTransform(0, -k, -k, 0, depth * k, len * k);    // low notes at the bottom
    else g.setTransform(0, -k, k, 0, 0, len * k);
  };

  const visFrame = now => {
    visRaf = 0;
    if (!visShowable() || !nodes || !soundSrc) { visStop(); return; }
    visRaf = requestAnimationFrame(visFrame);
    // Frame rate (visFps): 30 or 60 a second, or 0 = every frame the screen shows. The next frame is due one interval
    // after the last was due (not after it was drawn), so on a 144 Hz screen 60 stays 60 on average
    const iv = settings.visFps ? 1000 / settings.visFps : 0;
    if (iv && now - visAt < iv - 1.5) return;
    visAt = iv ? Math.max(visAt + iv, now - iv) : now;
    // the time since the last frame drawn, in 60ths of a second: the motion below is the same at any frame rate
    const f = Math.min(6, Math.max(0.05, (now - (visLast || now - 1000 / 60)) / (1000 / 60)));
    visLast = now;
    if (!visCanvas.isConnected) document.body.append(visCanvas);
    // placed and measured again 6 times a second (not every frame: at 240 a second that would be costly)
    if (!visBox || now - visBoxAt > 160) { visBoxAt = now; visBox = visPlace(); if (settings.visColor === 1) visArtColor(); }
    if (!visBox || !visBox.len) return;
    const an = nodes.vis, n = visCount(visBox.len), bands = visBands(n);
    if (an.fftSize !== VIS_FFT) an.fftSize = VIS_FFT;
    if (an.smoothingTimeConstant !== 0) an.smoothingTimeConstant = 0;  // cava smooths by itself
    const rate = actx.sampleRate, size = an.fftSize, bins = an.frequencyBinCount;
    if (!visF || visF.length !== bins) visF = new Float32Array(bins);
    const key = bands + '/' + size + '/' + rate;
    if (visEdgesFor !== key) {
      visEdgesFor = key;
      visEdges = visBins(bands, rate, size);
      for (let i = 0; i < bands; i++) visEq[i] = Math.pow(visEdges[i + 1] * rate / size, 0.85);    // cava's eq
    }
    const v = video(), playing = !!v && !v.paused;
    if (playing) an.getFloatFrequencyData(visF); else visF.fill(-200);
    const nr = Math.max(0, Math.min(100, settings.visSmooth ?? 80)) / 100;    // Smoothing: cava's noise reduction
    let any = false;
    // cava's steps for one 60th of a second, scaled to this frame (f): gravity by the time fallen, the integral kept
    // by keep^f with the input scaled so the level it settles at is the same, auto sensitivity per 60th
    const fm = 66 / 60, grav = Math.pow(fm, 2.5) * 2 / Math.max(0.01, nr), a60 = nr / Math.pow(fm, 0.1);
    const keep = Math.pow(a60, f), gain = a60 < 1 ? (1 - keep) / (1 - a60) : f;
    let over = false, silent = true;
    for (let i = 0; i < bands; i++) {
      const b0 = visEdges[i], b1 = Math.max(b0, Math.min(bins - 1, visEdges[i + 1] - 1));
      let sum = 0;
      for (let b = b0; b <= b1; b++) { const x = visF[b]; if (x > -200) sum += Math.exp(x * 0.1151292546); }    // dB to magnitude
      let out = sum / (b1 - b0 + 1) * visEq[i];
      if (out > 1e-7) silent = false;
      out *= cava.sens;
      if (out < cava.prev[i] && nr > 0.1) {                               // gravity
        out = cava.peak[i] * (1 - cava.fall[i] * cava.fall[i] * grav);
        if (out < 0) out = 0;
        cava.fall[i] += 0.028 * f;
      } else { cava.peak[i] = out; cava.fall[i] = 0; }
      cava.prev[i] = out;
      out = cava.mem[i] * keep + out * gain;                              // integral
      cava.mem[i] = out;
      if (out > 1) { over = true; out = 1; }
      visLevels[i] = out;
      if (out > 0.01) any = true;
    }
    if (over) { cava.sens *= Math.pow(1 - 0.02 * fm, f); cava.init = false; }    // auto sensitivity
    else if (!silent) { cava.sens *= Math.pow(1 + 0.001 * fm, f); if (cava.init) cava.sens *= Math.pow(1 + 0.1 * fm, f); }
    // Shape: cava's monstercat filter or its waves, on a copy (the smoothing keeps its own values)
    const dpx = visBox.depth, shape = settings.visShape | 0;
    for (let i = 0; i < bands; i++) visOut[i] = visLevels[i] * dpx;
    if (shape === 2) {
      for (let z = 0; z < bands; z++) {
        visOut[z] /= 1.25;
        // each lift is d^2 px less: past sqrt(height) it is nothing, so it stops there
        const top = visOut[z], reach = Math.min(bands, Math.ceil(Math.sqrt(Math.max(0, top))));
        for (let d = 1; d < reach; d++) {
          const h = top - d * d;
          if (z - d >= 0 && visOut[z - d] < h) visOut[z - d] = h;
          if (z + d < bands && visOut[z + d] < h) visOut[z + d] = h;
        }
      }
    } else if (shape === 1) {
      for (let z = 0; z < bands; z++) {
        let p = 1;
        for (let d = 1; d < bands; d++) {
          p *= 1.5;
          const h = visOut[z] / p;
          if (h < 0.3) break;                                            // too small to see: the rest are smaller
          if (z - d >= 0 && visOut[z - d] < h) visOut[z - d] = h;
          if (z + d < bands && visOut[z + d] < h) visOut[z + d] = h;
        }
      }
    }
    for (let i = 0; i < bands; i++) visOut[i] = Math.min(1, visOut[i] / dpx);
    // Peaks: audioMotion's hold, then free fall or fade
    const peaks = settings.visPeaks | 0, dt = f / 60;
    if (peaks === 3) {
      // Bounce: each peak is a ball on its bar. A rising bar carries it up; when the bar slows, the ball flies on above
      // it, falls with gravity and bounces off the bar, a little less each time (visPkV: its speed up, heights/s).
      // The speed it takes from the bar is eased toward vMax: the biggest throw goes up to 0.35 of the height higher,
      // less near the top, so it stays inside
      const gH = (settings.visGravity || 3.8) * 1000 / 1080;
      for (let i = 0; i < bands; i++) {
        const o = visOut[i], bv = (o - visPrevO[i]) / Math.max(0.001, dt);
        const vMax = Math.sqrt(2 * gH * Math.max(0.04, Math.min(0.35, (1 - o) * 0.85)));
        visPrevO[i] = o;
        visPkV[i] -= gH * dt;
        visPk[i] += visPkV[i] * dt;
        if (visPk[i] > 1) { visPk[i] = 1; if (visPkV[i] > 0) visPkV[i] = 0; }
        if (visPk[i] <= o) {                                               // on the bar
          const hit = -visPkV[i];                                         // how fast it came down onto it
          visPk[i] = o;
          // pushed by the bar: it keeps the speed it has (gravity takes it away), the bar can only add to it
          const push = bv > 0 ? vMax * (1 - Math.exp(-bv / vMax)) : 0;
          visPkV[i] = Math.max(hit > 0.25 ? hit * 0.45 : 0, Math.min(vMax, Math.max(-hit, push)));    // or a bounce
        }
        visPkA[i] = 1;
        if (visPk[i] > 0.01) any = true;
      }
    } else if (peaks) {
      const gH = (settings.visGravity || 3.8) * 1000 / 1080;            // heights per second squared
      for (let i = 0; i < bands; i++) {
        if (visPk[i] > 0 && visPkA[i] > 0) {
          visHold[i] -= dt * 1000;
          if (visHold[i] < 0) {
            if (peaks === 2) visPkA[i] = Math.max(0, 1 + visHold[i] / 750);
            else { visPkV[i] += gH * dt; visPk[i] -= visPkV[i] * dt; }
            if (visPkA[i] <= 0 || visPk[i] <= 0) visPk[i] = 0;
          }
        }
        if (visOut[i] >= visPk[i]) { visPk[i] = visOut[i]; visHold[i] = 500; visPkV[i] = 0; visPkA[i] = 1; }
        if (visPk[i] > 0.01) any = true;
      }
    }
    const { len, depth, k } = visBox;
    const g = visCtx || (visCtx = visCanvas.getContext('2d'));
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, visCanvas.width, visCanvas.height);
    if (!any && !playing) { visStop(); return; }                          // paused and fallen: nothing left to draw
    visTurn(g, visBox);

    // the level of each slot along the bar: low to high, or from the middle out
    const half = (n - 1) / 2;
    const bandOf = j => settings.visMirror ? Math.min(bands - 1, Math.round(Math.abs(j - half) / half * (bands - 1))) : j;
    // Pin the ends (visPin): the outer bars eased down to the base (smoothstep over 5% of them, at least 2), so no end
    // stands tall at the edge; Line also starts and ends on the base
    const pinW = Math.max(2, n * 0.05);
    const pin = j => {
      if (!settings.visPin) return 1;
      const e = Math.min(1, (Math.min(j, n - 1 - j) + 0.5) / pinW);
      return e * e * (3 - 2 * e);
    };
    const level = j => visOut[bandOf(j)] * pin(j);
    // the peak marks, drawn last: a short line over each bar (a dot for Dots, a glyph's place for Matrix)
    const drawPeaks = (shapeAt) => {
      if (!peaks) return;
      const a0 = g.globalAlpha;
      g.shadowBlur = 0;
      for (let j = 0; j < n; j++) {
        const b = bandOf(j), pk = visPk[b] * pin(j);
        if (pk <= 0.01) continue;
        g.globalAlpha = a0 * (peaks === 2 ? visPkA[b] : 1);
        shapeAt(j, pk);
      }
      g.globalAlpha = a0;
    };
    const pal = visPalette(), flow = +settings.visFlow || 0, vert = settings.visGradDir === 1;
    // Flow speed 1: once round in 25 s. While two songs' colors blend it runs faster
    const rush = visBlend && settings.visColor === 1 ? Math.max(flow * 0.1, VIS_RUSH * 1.5 / Math.max(1, len)) : 0;
    if (pal && (flow || rush)) visPhase = (visPhase + (rush || flow * 0.04) * dt) % 1;
    const gEnds = vert ? [[0, depth], [0, 0]] : [[0, 0], [len, 0]], gMirror = !vert && !!settings.visMirror;
    if (pal && settings.visFlowMode === 1) {
      // Wave: the ripples age; a new one from the bar that jumped the most this frame, if it jumped fast enough (in
      // heights a second, so the same at any frame rate) and the last one is at least 90 ms old
      for (let w = 0; w < VIS_WAVES; w++) if (visWt[w] < 9) visWt[w] += dt;
      visWGap -= dt;
      let best = 0, at = -1;
      for (let i = 0; i < bands; i++) {
        const r = (visOut[i] - visWPrev[i]) / Math.max(0.001, dt);
        visWPrev[i] = visOut[i];
        if (r > best && visOut[i] > 0.2) { best = r; at = i; }
      }
      if (best > 2.5 && at >= 0 && visWGap <= 0) {
        visWGap = 0.09;
        const a = 0.06 + 0.22 * Math.min(1, (best - 2.5) / 8);
        // its place along the gradient: the bar's; from the middle, the bar on the right-hand side (the gradient
        // there is mirrored, so the ripple shows on both); Vertical: the base
        const x = vert ? 0 : gMirror ? 0.5 + 0.5 * (at + 0.5) / bands : (at + 0.5) / bands;
        visWx[visWNext] = x; visWt[visWNext] = 0; visWa[visWNext] = a;
        visWNext = (visWNext + 1) % VIS_WAVES;
        if (gMirror) { visWx[visWNext] = 1 - x; visWt[visWNext] = 0; visWa[visWNext] = a; visWNext = (visWNext + 1) % VIS_WAVES; }
      }
    }
    let color = settings.visColor === 1 && visArt ? `rgb(${visArt[0].join(' ')})` :
      settings.visColor === 4 ? '#' + (settings.visCustom | 0).toString(16).padStart(6, '0') : '#ffffff';
    let glowColor = color;
    if (pal) {
      // a still one is kept until something changes; a moving one is made again each frame (33 stops: cheap)
      const gk = flow || visBlend || visWaving() ? '' : [JSON.stringify(pal), len, depth, vert, gMirror].join('/');
      if (!gk || gk !== visGradKey || !visGradFill) { visGradFill = visGrad(g, pal, gEnds[0], gEnds[1], gMirror); visGradKey = gk; }
      color = visGradFill;
      glowColor = visMix(pal, visSpan(pal) / 2 - visPhase);
    }
    // Glass: the blurred layer is cut to the shapes (glassCut below); here a faint sheen, brighter at the tips, and rims
    const glass = settings.visColor === 5;
    const cut = glass && settings.visStyle !== 3;
    if (glass) {
      color = g.createLinearGradient(0, depth, 0, 0);
      color.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
      color.addColorStop(1, 'rgba(255, 255, 255, 0.16)');
    }
    const rim = () => { if (!glass) return; g.shadowBlur = 0; g.strokeStyle = 'rgba(255, 255, 255, 0.45)'; g.lineWidth = 1; g.stroke(); };
    g.globalAlpha = glass ? 1 : (settings.visOpacity || 100) / 100;     // Glass: the bar's opacity, on the layer
    // the cut for the glass layer, in its own (page) pixels: the same shapes, turned to the bar's side
    const { dir } = visBox;
    const P = (x, y) => (dir === 'up' ? [x, y] : dir === 'down' ? [x, depth - y] : dir === 'right' ? [depth - y, len - x] : [y, len - x])
      .map(v => v.toFixed(1)).join(' ');
    let cutPath = '';
    g.fillStyle = g.strokeStyle = color;
    g.shadowBlur = settings.visGlow ? 10 * k : 0;
    g.shadowColor = glass ? 'rgba(255, 255, 255, .8)' : glowColor;
    const step = len / n, bw = Math.max(1, Math.min(settings.visWidth || 10, step));     // Width, at most a slot

    if (settings.visStyle === 3) {                                        // Matrix: columns of changing glyphs
      // drawn upright on every side: each glyph's place is turned, not the glyph
      const size = Math.max(7, Math.min(step * 0.95, bw + 4)), rows = Math.max(1, Math.floor(depth / size));
      if (!visGrid || visGrid.length !== n * rows) visGrid = Array.from({ length: n * rows }, () => Math.random() * VIS_GLYPHS.length | 0);
      for (let c = 0; c < visGrid.length * 0.04; c++) visGrid[Math.random() * visGrid.length | 0] = Math.random() * VIS_GLYPHS.length | 0;
      const { dir } = visBox;
      const at = (x, y) => dir === 'up' ? [x, y] : dir === 'down' ? [x, depth - y] : dir === 'right' ? [depth - y, len - x] : [y, len - x];
      const a0 = g.globalAlpha;
      g.setTransform(k, 0, 0, k, 0, 0);
      if (glass) color = 'rgba(255, 255, 255, 0.45)';
      else if (pal) color = visGrad(g, pal, at(...gEnds[0]), at(...gEnds[1]), gMirror);    // in page space here
      g.font = `600 ${size}px ui-monospace, "MS Gothic", "Noto Sans Mono CJK JP", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let j = 0; j < n; j++) {
        const lit = Math.round(level(j) * rows);
        for (let m = 0; m < lit; m++) {
          const [cx, cy] = at(j * step + step / 2, depth - size / 2 - m * size);
          const head = m === lit - 1;
          g.globalAlpha = a0 * (head ? 1 : 0.3 + 0.6 * (m + 1) / lit);
          g.fillStyle = head ? '#ffffff' : color;
          g.fillText(VIS_GLYPHS[visGrid[j * rows + m]], cx, cy);
        }
      }
      g.globalAlpha = a0;
      g.fillStyle = '#ffffff';
      drawPeaks((j, pk) => {                                              // the peak: a white glyph left at its row
        const m = Math.min(rows - 1, Math.max(0, Math.round(pk * rows) - 1));
        if (m < Math.round(level(j) * rows)) return;
        const [cx, cy] = at(j * step + step / 2, depth - size / 2 - m * size);
        g.fillText(VIS_GLYPHS[visGrid[j * rows + m]], cx, cy);
      });
    } else if (settings.visStyle === 1) {                                        // Line: a smooth curve over the tops
      const pts = [];
      for (let j = 0; j < n; j++) pts.push([j * step + step / 2, depth - Math.max(1, level(j) * depth)]);
      // the two ends: on the base when pinned, else level with the first and last points
      pts.unshift([0, settings.visPin ? depth - 1 : pts[0][1]]);
      pts.push([len, settings.visPin ? depth - 1 : pts[n][1]]);
      const m = pts.length;
      g.beginPath();
      g.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < m - 1; j++) g.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
      g.lineTo(pts[m - 1][0], pts[m - 1][1]);
      g.lineWidth = glass ? 1.5 : 2;
      g.lineJoin = g.lineCap = 'round';
      if (glass) g.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      g.stroke();
      g.lineTo(len, depth);
      g.lineTo(0, depth);
      g.closePath();
      if (cut) {
        cutPath = `M${P(0, depth)}L${P(0, pts[0][1])}`;
        for (let j = 1; j < m - 1; j++) cutPath += `Q${P(pts[j][0], pts[j][1])} ${P((pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2)}`;
        cutPath += `L${P(len, pts[m - 1][1])}L${P(len, depth)}Z`;
      }
      const la = g.globalAlpha;
      g.globalAlpha *= glass ? 1 : 0.3;
      g.shadowBlur = 0;
      g.fill();
      g.globalAlpha = la;
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => { g.beginPath(); g.arc(j * step + step / 2, depth - pk * depth - 2, 1.3, 0, Math.PI * 2); g.fill(); });
    } else if (settings.visStyle === 2) {                                 // Dots: a column of dots for each slot
      const d = Math.max(2, Math.min(bw, step * 0.9)), gap = Math.max(1.5, d * 0.45);
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const dots = Math.max(1, Math.round(level(j) * depth / (d + gap)));
        const x = j * step + step / 2;
        for (let m = 0; m < dots; m++) {
          const y = depth - d / 2 - m * (d + gap);
          g.moveTo(x + d / 2, y);
          g.arc(x, y, d / 2, 0, Math.PI * 2);
          if (cut) { const [cx, cy] = P(x, y).split(' ').map(Number), r = (d / 2).toFixed(1); cutPath += `M${(cx - d / 2).toFixed(1)} ${cy}a${r} ${r} 0 1 0 ${d.toFixed(1)} 0a${r} ${r} 0 1 0 ${(-d).toFixed(1)} 0Z`; }
        }
      }
      g.fill();
      rim();
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => {                                              // the peak: one dot left on its row
        const m = Math.max(0, Math.round(pk * depth / (d + gap)) - 1);
        if (m < Math.max(1, Math.round(level(j) * depth / (d + gap)))) return;
        g.beginPath(); g.arc(j * step + step / 2, depth - d / 2 - m * (d + gap), d / 2, 0, Math.PI * 2); g.fill();
      });
    } else {                                                              // Bars
      g.beginPath();
      for (let j = 0; j < n; j++) {
        const h = Math.max(2, level(j) * depth), rad = bw / 2;
        g.roundRect(j * step + (step - bw) / 2, depth - h, bw, h, [rad, rad, 0, 0]);
        if (cut) {
          const x0 = j * step + (step - bw) / 2, x1 = x0 + bw, top = depth - h, q = Math.min(rad, h);
          cutPath += `M${P(x0, depth)}L${P(x0, top + q)}Q${P(x0, top)} ${P(x0 + q, top)}L${P(x1 - q, top)}Q${P(x1, top)} ${P(x1, top + q)}L${P(x1, depth)}Z`;
        }
      }
      g.fill();
      rim();
      if (glass) g.fillStyle = 'rgba(255, 255, 255, 0.7)';
      drawPeaks((j, pk) => {                                              // the peak: a short line over the bar
        const y = depth - pk * depth - 3;
        if (pk * depth < Math.max(2, level(j) * depth) + 1) return;
        g.fillRect(j * step + (step - bw) / 2, Math.max(0, y), bw, 2);
      });
    }
    if (cut) {
      if (!visGlass.isConnected) document.body.append(visGlass);
      const c = `path("${cutPath || 'M0 0'}")`;
      if (visGlass.amPath !== c) { visGlass.amPath = c; visGlass.style.clipPath = c; }
    } else if (visGlass.isConnected) { visGlass.remove(); visGlass.amPath = ''; }
  };
  // from syncSound (every tick) and when the setting changes
  const syncVis = () => {
    if (!settings.visualiser) { if (visRaf || visCanvas.isConnected) visStop(); return; }
    const v = video();
    if (!visRaf && visShowable() && soundSrc && v && !v.paused) visRaf = requestAnimationFrame(visFrame);
  };

  const visStyle = el('style', null, document.head);
  visStyle.textContent = `
    .am-vis { position: fixed; pointer-events: none; }
    .am-vis-glass { position: fixed; pointer-events: none; background: rgb(40 40 40 / var(--am-bar-a, .28));
      backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); -webkit-backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); }
  `;
  /* ---------- AI songs: mark, skip or hide songs by artists that publish AI-generated music ---------- */
  // Settings page "AI songs". A song is AI when its artist (a YouTube channel id, UC...) is:
  //   1. marked by you ("Mark artist as AI" / "Not AI" in the 3-dot menus; "Not AI" always wins), else
  //   2. on a list you turned on. Lists are downloaded and matched in the browser: nothing about what you play leaves it.
  //      - "AI music artists" (Flow-Tube's aimusic list: Soul Over AI, CC BY 4.0, and Spotify AI Blocker, MIT), on by default
  //      - "AiSList" (AI-generated YouTube channels, CC BY-NC 4.0, as channel ids by theSiegs/aislist-channel-ids), off
  // Modes: Off, Mark (an "AI" badge), Skip (also skips them when they start, but never a song you picked yourself),
  // Hide (also hides them from lists; in the queue and on your playlists they are only dimmed: removing queue rows can
  // break radio, and your playlists are yours).
  const AI_LISTS = [
    { id: 'spotify', name: 'Spotify AI Blocker', key: 'aiListMusic', def: 1, size: 'small',
      txt: 'https://raw.githubusercontent.com/CennoxX/spotify-ai-blocker/refs/heads/main/SpotifyAiArtists.csv',
      credit: 'Spotify AI Blocker by CennoxX (MIT)' },
  ];
  const AI_REFRESH_MS = 12 * 3600 * 1000, AI_MARKS_KEY = 'am-ai-marks', AI_PICK_MS = 20000;
  const AI_SKIP_MODE = 2, AI_HIDE_MODE = 3;
  const aiSets = {};                                     // list id -> Set of channel ids
  const aiInfo = {};                                     // list id -> { version, at, count, error }
  let aiMarks = {};
  try { aiMarks = JSON.parse(store.get(AI_MARKS_KEY, '{}')) || {}; } catch {}
  const saveAiMarks = () => store.set(AI_MARKS_KEY, JSON.stringify(aiMarks));

  // why a channel is AI: '' (not), or the reason (also the badge's tooltip)
  const aiWhy = id => {
    if (!id || !settings.aiMode) return '';
    if (aiMarks[id] === 0) return '';
    if (aiMarks[id] === 1) return 'Marked by you';
    for (const l of AI_LISTS) if (settings[l.key] && aiSets[l.id] && aiSets[l.id].has(id)) return 'On the list: ' + l.name;
    return '';
  };
  const aiWhyAny = ids => { if (ids.some(id => aiMarks[id] === 0)) return ''; for (const id of ids) { const w = aiWhy(id); if (w) return w; } return ''; };

  /* the lists: kept in IndexedDB, checked for a new version twice a day */
  const sha256 = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join('');
  const aiFetchList = async l => {
    if (l.manifest) {
      const m = await (await fetch(l.manifest, { cache: 'no-store' })).json();
      const pay = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m.payload), c => c.charCodeAt(0))));
      if (aiInfo[l.id] && aiInfo[l.id].version === pay.version && aiSets[l.id]) return null;          // no change
      const buf = await (await fetch(l.base + pay.snapshot.path)).arrayBuffer();
      if (await sha256(buf) !== pay.snapshot.sha256) throw new Error('the download was damaged');
      const snap = JSON.parse(new TextDecoder().decode(buf));
      return { version: pay.version, ids: (snap.block && snap.block.ids) || [] };
    }
    const text = await (await fetch(l.txt, { cache: 'no-store' })).text();
    return { version: text.length, ids: text.split('\n').map(s => s.trim().split(',').pop()).filter(s => /^[A-Za-z0-9]{22}$/.test(s)) };
  };
  let aiLoading = false;
  const aiLoadLists = async force => {
    if (aiLoading) return;
    aiLoading = true;
    try {
      for (const l of AI_LISTS) {
        if (!settings[l.key] || !settings.aiMode) continue;
        if (!aiSets[l.id]) {                             // from the copy kept in the browser first
          try { const c = await idb.get('ai-list-' + l.id); if (c && c.ids) { aiSets[l.id] = new Set(c.ids); aiInfo[l.id] = { version: c.version, at: c.at, count: c.ids.length }; } } catch {}
        }
        const info = aiInfo[l.id];
        if (!force && info && Date.now() - info.at < AI_REFRESH_MS) continue;
        try {
          const got = await aiFetchList(l);
          const at = Date.now();
          if (got) {
            aiSets[l.id] = new Set(got.ids);
            try { await idb.set('ai-list-' + l.id, { version: got.version, at, ids: got.ids }); } catch {}
          }
          aiInfo[l.id] = { version: got ? got.version : info.version, at, count: aiSets[l.id].size };
          if (!got) try { const c = await idb.get('ai-list-' + l.id); if (c) { c.at = at; await idb.set('ai-list-' + l.id, c); } } catch {}
        } catch (e) {
          console.warn('[am-bar] AI songs: list ' + l.id + ' not updated', e);
          aiInfo[l.id] = Object.assign({}, aiInfo[l.id], { error: (e && e.message) || String(e) });
        }
      }
    } finally { aiLoading = false; aiScanAll(); if (aiPanelRefresh) aiPanelRefresh(); }
  };

  /* Spotify artist ids of a song row, or of the song playing now */
  const aiLinkIds = links => [...new Set([...links].map(a => idFrom(a.getAttribute('href'), 'artist')).filter(Boolean))];
  const aiIdsOfEl = n => aiLinkIds(n.querySelectorAll('a[href*="/artist/"]'));
  const aiVideoIdOf = n => { const a = n.querySelector('a[href*="/track/"]'); return a ? idFrom(a.getAttribute('href'), 'track') : ''; };
  const aiNowIds = () => aiLinkIds(spArtistLinks());
  const aiNowVideo = () => { const m = navigator.mediaSession.metadata; return curVideoId() || (m ? m.title + '|' + m.artist : ''); };

  /* the badge */
  const aiBadge = why => {
    const b = el('span', 'am-ai-badge');
    b.textContent = 'AI';
    b.title = 'AI-generated. ' + why;
    return b;
  };
  const aiSetBadge = (holder, why) => {
    let b = holder.querySelector(':scope > .am-ai-badge');
    if (!why) { if (b) b.remove(); return; }
    if (!b) holder.append(b = aiBadge(why));
    else if (b.title !== 'AI-generated. ' + why) b.title = 'AI-generated. ' + why;
  };

  /* song rows and queue items: badge, dim or hide. Each row is looked at again only when Spotify gives it other data */
  const AI_ROWS = '[data-testid="tracklist-row"]';
  const aiSeen = new WeakMap();                          // row -> [its data object, the settings it was done for]
  const aiOwnPage = () => /^\/(playlist|library)/.test(location.pathname) || /^\/browse\/(VL|FEmusic_(library|liked))/.test(location.pathname);
  const aiRow = (n, force) => {
    const data = n.data || (n.__data && n.__data.data) || null;
    const key = settings.aiMode + '|' + aiStamp + '|' + aiOwnPage();
    const was = aiSeen.get(n);
    if (!force && was && was[0] === data && was[1] === key) return;
    aiSeen.set(n, [data, key]);
    const why = aiWhyAny(aiIdsOfEl(n));
    const title = n.querySelector('a[href*="/track/"]');
    if (title) aiSetBadge(title.parentElement, why);
    const queue = false;
    const hide = !!why && settings.aiMode >= AI_HIDE_MODE;
    n.classList.toggle('am-ai-hide', hide && !queue && !aiOwnPage());
    n.classList.toggle('am-ai-dim', hide && (queue || aiOwnPage()));
  };
  let aiStamp = 0;                                       // goes up when marks or lists change: every row is done again
  const aiScanAll = () => { aiStamp++; aiScan(true); };
  const aiScan = force => {
    if (!settings.aiMode && !document.querySelector('.am-ai-badge, .am-ai-hide, .am-ai-dim')) return;
    let n = 0;
    for (const r of document.querySelectorAll(AI_ROWS)) { aiRow(r, force); if (++n > 600) break; }
  };

  /* the song playing now: the bar's badge, and the skip */
  let aiNowKey = '', aiSkipped = '';
  const aiPicked = new Map();                            // videoId -> when you clicked it (a song you picked is never skipped)
  addEventListener('click', e => {
    const row = e.target.closest && e.target.closest(AI_ROWS);
    const id = row && aiVideoIdOf(row);
    if (id) aiPicked.set(id, Date.now());
  }, true);
  // the bar: a class on the title (the badge is its ::before: the loop rewrites the title's text, and a long title
  // would cut a badge after it), the reason as its tooltip
  const aiBarBadge = why => {
    if (title.classList.toggle('am-ai', !!why) || why) title.title = why ? 'AI-generated. ' + why : '';
    else if (title.title.startsWith('AI-generated')) title.title = '';
  };
  const syncAi = () => {
    if (!settings.aiMode) {
      if (aiNowKey) { aiNowKey = ''; aiBarBadge(''); aiScan(true); }
      return;
    }
    if (tick % 4 === 2 && !document.hidden && !zenEl) aiScan(false);   // the lists on screen (the skip runs anyway)
    const vid = aiNowVideo(), ids = aiNowIds();
    const key = vid + '|' + ids.join(',') + '|' + aiStamp + '|' + settings.aiMode;
    if (key === aiNowKey) return;
    aiNowKey = key;
    const why = aiWhyAny(ids);
    aiBarBadge(why);
    if (!why || settings.aiMode < AI_SKIP_MODE || !vid || aiSkipped === vid) return;
    const at = aiPicked.get(vid);
    if (at && Date.now() - at < AI_PICK_MS) return;      // you picked this one
    aiSkipped = vid;
    clickYt('Next')();
    toast('Skipped an AI song', { label: 'Play it', run: () => { aiPicked.set(vid, Date.now()); clickYt('Previous')(); } });
  };

  /* your own marks, from the menus (the artist of the song or of the row) */
  const aiMenuItem = ids => {
    if (!ids.length) return null;
    const id = ids[0], ai = !!aiWhyAny(ids);
    return { icon: 'ai', label: ai ? 'Not AI (this artist)' : 'Mark artist as AI', run: () => {
      for (const i of ids) delete aiMarks[i];
      aiMarks[id] = ai ? 0 : 1;
      saveAiMarks();
      aiNowKey = '';
      aiScanAll();
      toast(ai ? 'Marked as not AI' : 'Marked as AI', { label: 'Undo', run: () => { delete aiMarks[id]; saveAiMarks(); aiNowKey = ''; aiScanAll(); } });
    } };
  };

  /* console: amAiProbe() for the song playing now */
  window.amAiProbe = () => {
    const ids = aiNowIds(), out = { video: aiNowVideo(), mode: ['off', 'mark', 'skip', 'hide'][settings.aiMode], channels: {} };
    for (const id of ids) out.channels[id] = { yours: aiMarks[id] === 1 ? 'AI' : aiMarks[id] === 0 ? 'not AI' : '-',
      lists: AI_LISTS.filter(l => aiSets[l.id] && aiSets[l.id].has(id)).map(l => l.name + (settings[l.key] ? '' : ' (off)')) };
    out.verdict = aiWhyAny(ids) || 'not AI';
    out.lists = Object.fromEntries(AI_LISTS.map(l => [l.id, aiInfo[l.id] || 'not loaded']));
    console.log('[am-bar] AI songs:', out);
    return out;
  };

  /* the settings page "AI songs" (built by openSettings) */
  let aiPanelRefresh = null;
  const buildAiSettings = p => {
    el('div', 'am-set-group', p).textContent = 'AI songs';
    el('div', 'am-set-subhead', p).textContent = 'Filter';
    const card = el('div', 'am-set-card', p);
    const row = el('div', 'am-set-row', card);
    el('div', 'am-set-label', row).textContent = 'AI-generated songs';
    ui.seg(row, [['Off', 0], ['Mark', 1], ['Skip', 2], ['Hide', 3]], () => settings.aiMode,
      v => { settings.aiMode = v; saveSettings(); aiNowKey = ''; aiScanAll(); aiLoadLists(); }, 'am-set-wide');

    el('div', 'am-set-subhead', p).textContent = 'Lists';
    const lc = el('div', 'am-set-card', p);
    const infos = [];
    for (const l of AI_LISTS) {
      const r = ui.toggle(lc, l.name, () => settings[l.key], v => { settings[l.key] = v; saveSettings(); aiScanAll(); aiLoadLists(); });
      const lt = el('div', 'am-set-ltext'); r.prepend(lt); lt.append(r.querySelector('.am-set-label'));
      infos.push([l, el('div', 'am-set-note', lt)]);
    }
    const act = el('div', 'am-set-row am-set-inline', lc);
    const mine = el('div', 'am-set-note', act);
    ui.button(act, 'Update now', () => aiLoadLists(true));
    aiPanelRefresh = () => {
      for (const [l, n] of infos) {
        const i = aiInfo[l.id];
        n.textContent = (i && i.count ? i.count.toLocaleString() + ' channels, updated ' + new Date(i.at).toLocaleDateString() : settings[l.key] ? 'Not downloaded yet (' + l.size + ')' : l.size + ' download') +
          (i && i.error ? '. Last update failed: ' + i.error : '');
      }
      const v = Object.values(aiMarks);
      mine.textContent = 'Your marks: ' + v.filter(x => x === 1).length + ' AI, ' + v.filter(x => x === 0).length + ' not AI';
    };
    aiPanelRefresh();
    const cr = el('div', 'am-set-note', p);
    cr.style.margin = '8px 4px 0';
    cr.textContent = 'The lists are downloaded and matched in your browser; nothing about what you play is sent. Lists by ' +
      AI_LISTS.map(l => l.credit).join('; ') + '.';
  };

  const aiStyle = el('style', null, document.head);
  aiStyle.textContent = `
    .am-ai-badge { display: inline-flex; align-items: center; justify-content: center; height: 14px; padding: 0 3px; margin-left: 6px;
      border-radius: 3px; background: rgb(255 255 255 / .82); color: #111; font: 700 9px/1 system-ui, sans-serif; letter-spacing: .02em;
      vertical-align: middle; flex: none; cursor: help; }
    .am-title.am-ai::before { content: "AI"; display: inline-block; padding: 0 3px; margin-right: 6px; border-radius: 3px;
      background: rgb(255 255 255 / .82); color: #111; font: 700 calc(9px * var(--am-s, 1))/calc(14px * var(--am-s, 1)) system-ui, sans-serif;
      vertical-align: 1px; }
    .am-ai-hide { display: none !important; }
    .am-ai-dim { opacity: .4; }
  `;
  const aiOff = () => {
    aiStyle.remove();
    document.querySelectorAll('.am-ai-badge').forEach(b => b.remove());
    title.classList.remove('am-ai');
    document.querySelectorAll('.am-ai-hide, .am-ai-dim').forEach(n => n.classList.remove('am-ai-hide', 'am-ai-dim'));
  };
  setTimeout(() => aiLoadLists(), 3000);
  /* ---------- look: custom font + custom background (settings "Font" / "Background", gradient maker) ---------- */
  // Small values live in localStorage ("am-look"). Files (font, image, gradient) are too big for it (about 5 MB in
  // total), so they go to IndexedDB, the browser's on-device database for this site.
  const idb = (() => {
    let dbp = null;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = indexedDB.open('r1fy', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbp = null; rej(r.error); };
    }));
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => {
      const t = db.transaction('files', mode);
      const q = fn(t.objectStore('files'));
      t.oncomplete = () => res(q.result);
      t.onerror = t.onabort = () => rej(t.error);
    }));
    return {
      get: k => run('readonly', s => s.get(k)),
      set: (k, v) => run('readwrite', s => s.put(v, k)),
      // the whole database gone (Misc > Remove all r1fy data): closed first, so nothing holds it open
      wipe: () => (dbp || Promise.resolve(null)).then(db => db && db.close(), () => {}).then(() => new Promise(res => {
        dbp = Promise.reject(new Error('wiped'));
        dbp.catch(() => {});
        const r = indexedDB.deleteDatabase('r1fy');
        r.onsuccess = r.onerror = r.onblocked = () => res();
      })),
    };
  })();

  const LOOK_DEF = { font: 'default', fontName: '', fontFile: '', fontScope: 'all',
    bg: 'album', bgColor: '#1d1430', bgDim: 25, bgPanel: 45, bgBlur: 0, bgPlayer: 1, bgImageName: '', grad: null,
    dimPages: {}, blurPages: {}, hideBanner: 0, artistHead: 'banner', noArtistShade: 0 };
  const look = (() => {
    let s = {};
    try { s = JSON.parse(store.get('am-look', '{}')) || {}; } catch {}
    return Object.assign({}, LOOK_DEF, s);
  })();
  const saveLook = () => store.set('am-look', JSON.stringify(look));
  const html = document.documentElement;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* font */
  const BASE_FONT = '"Switzer", "SF Pro", system-ui, sans-serif';
  const FILE_FONT = 'r1fy file font';
  const GOOGLE_FONTS = ['Inter', 'Roboto', 'Poppins', 'Montserrat', 'Manrope', 'DM Sans', 'Outfit', 'Plus Jakarta Sans',
    'Figtree', 'Urbanist', 'Sora', 'Lexend', 'Space Grotesk', 'Bricolage Grotesque', 'Rubik', 'Nunito', 'Quicksand',
    'Work Sans', 'Lato', 'Open Sans', 'Raleway', 'Josefin Sans', 'Syne', 'Unbounded', 'Oswald', 'Bebas Neue',
    'Playfair Display', 'Fraunces', 'Lora', 'Merriweather', 'JetBrains Mono', 'Space Mono', 'Comfortaa', 'Pacifico', 'Caveat'];
  const googleStyle = el('style');
  let fileFace = null, fontRun = 0, fontMsg = '';
  const cleanName = s => s.trim().replace(/["\\;{}]/g, '');
  // installed? Text measured in the font vs. the plain fallback: no difference for every fallback = not installed
  const fontCtx = document.createElement('canvas').getContext('2d');
  const fontInstalled = name => ['monospace', 'serif', 'sans-serif'].some(base => {
    const t = 'mmmmmmmmmlli1WQ@#&';
    fontCtx.font = `72px ${base}`;
    const w = fontCtx.measureText(t).width;
    fontCtx.font = `72px "${name}", ${base}`;
    return fontCtx.measureText(t).width !== w;
  });
  // Google Fonts: the CSS is fetched (not linked) so a wrong name can be reported. Static fonts reject weights they
  // don't have, so fewer weights are tried after a failure.
  const loadGoogle = async fam => {
    const f = encodeURIComponent(fam).replace(/%20/g, '+');
    for (const w of [':wght@300;400;500;600;700', ':wght@400;700', '']) {
      const r = await fetch(`https://fonts.googleapis.com/css2?family=${f}${w}&display=swap`);
      if (r.ok) return r.text();
    }
    return null;
  };
  // returns a short status line for the settings panel
  const applyFont = async () => {
    const run = ++fontRun;
    let fam = '', msg = '';
    if (look.font === 'device' && look.fontName) {
      fam = `"${look.fontName}"`;
      if (!fontInstalled(look.fontName)) msg = 'Not found on this device';
    } else if (look.font === 'google' && look.fontName) {
      try {
        const css = await loadGoogle(look.fontName);
        if (run !== fontRun) return '';
        if (css) { googleStyle.textContent = css; document.head.append(googleStyle); fam = `"${look.fontName}"`; msg = 'Loaded from Google Fonts'; }
        else msg = 'Not found on Google Fonts (check the spelling)';
      } catch { msg = 'Could not reach Google Fonts'; }
    } else if (look.font === 'file' && look.fontFile) {
      try {
        if (!fileFace) {
          const buf = await idb.get('font');
          if (buf) { fileFace = new FontFace(FILE_FONT, buf); await fileFace.load(); document.fonts.add(fileFace); }
        }
        if (fileFace) fam = `"${FILE_FONT}"`;
        else msg = 'The saved font file is gone, choose it again';
      } catch { msg = 'Could not load the saved font file'; }
    }
    if (run !== fontRun) return '';
    if (look.font !== 'google') googleStyle.remove();
    html.style.setProperty('--am-font', fam ? `${fam}, ${BASE_FONT}` : BASE_FONT);
    html.classList.toggle('am-font-all', !!fam && look.fontScope === 'all');
    fontMsg = msg;
    return msg;
  };

  /* background: a fixed layer behind the page; Spotify's own dark page backgrounds are made transparent */
  const bgLayer = el('div', 'am-bg', document.body);
  const bgImg = el('div', 'am-bg-img', bgLayer);
  let bgUrl = null, bgRun = 0;
  // elements made see-through by sweepBg, held weakly: a page Spotify has thrown away can be freed. One it keeps (to show
  // again) is still alive, so restoreCleared still puts it back
  let cleared = new WeakSet(), clearedRefs = [];
  // which kind of page is showing (from the address; the player page wins while it is open)
  const PAGES = [['home', 'Home'], ['library', 'Library'], ['album', 'Albums'], ['playlist', 'Playlists'], ['artist', 'Artists'], ['search', 'Search']];
  const pageKey = () => {
    const p = location.pathname;
    if (p === '/') return 'home';
    if (p.startsWith('/collection')) return 'library';
    for (const k of ['album', 'playlist', 'artist', 'search']) if (p.includes('/' + k)) return k;
    return 'home';
  };
  const dimFor = k => { const v = (look.dimPages || {})[k]; return Number.isFinite(v) ? v : look.bgDim; };
  const blurFor = k => { const v = (look.blurPages || {})[k]; return Number.isFinite(v) ? v : look.bgBlur; };
  const applyBanner = () => html.classList.toggle('am-hide-banner', !!look.hideBanner);
  /* The blurred background, drawn once per blur on a canvas the size of the window (kept for the last BG_KEEP blurs),
     so nothing is blurred while Spotify is in use. Another page with another blur fades from one canvas to the other
     (opacity only); before, the blur itself changed over .35 s on a layer larger than the window, worked out again on
     every frame, and it stayed on that layer all the time. A browser without canvas filters keeps the CSS blur on
     .am-bg-img (html class am-bg-css).
     The picture covers the window plus twice the blur on each side (as the CSS version did), so the blur doesn't
     darken the edges. Drawn at the screen's pixels when sharp, at 1x or half size when blurred (the blur hides it). */
  const BG_KEEP = 4, BG_DRAW_GAP_MS = 120;
  // Album: the cover of the song, blurred until only its colors are left
  const ALBUM_BLUR = 90;
  const bgBlurNow = () => look.bg === 'color' ? 0 : look.bg === 'album' ? ALBUM_BLUR : blurFor(curPage);
  const canBgCanvas = (() => { try { return 'filter' in document.createElement('canvas').getContext('2d'); } catch { return false; } })();
  let bgPic = null, bgSize = '', bgShownBlur = null, bgDrawAt = 0, bgDrawT = 0;
  const bgCanvases = new Map();             // blur -> canvas, for the current picture and window size
  const bgCanvasFor = blur => {
    const key = blur + '';
    if (bgCanvases.has(key)) { const c = bgCanvases.get(key); bgCanvases.delete(key); bgCanvases.set(key, c); return c; }
    const W = innerWidth, H = innerHeight, k = blur === 0 ? Math.min(devicePixelRatio || 1, 2) : blur < 8 ? 1 : blur >= ALBUM_BLUR ? 0.25 : 0.5;
    const c = el('canvas', 'am-bg-cv');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const ctx = c.getContext('2d');
    if (blur) ctx.filter = `blur(${(blur * k).toFixed(2)}px)` + (look.bg === 'album' ? ' saturate(1.5) brightness(.62)' : '');
    // cover the window grown by 2 x blur on each side
    const bw = W + 4 * blur, bh = H + 4 * blur, iw = bgPic.naturalWidth, ih = bgPic.naturalHeight;
    const s = Math.max(bw / iw, bh / ih), dw = iw * s, dh = ih * s;
    ctx.drawImage(bgPic, (W / 2 - dw / 2) * k, (H / 2 - dh / 2) * k, dw * k, dh * k);
    bgCanvases.set(key, c);
    while (bgCanvases.size > BG_KEEP) bgCanvases.delete(bgCanvases.keys().next().value);
    return c;
  };
  // show the canvas for this blur, faded in over the one showing (drawn at most every BG_DRAW_GAP_MS while a slider moves)
  const showBgBlur = (blur, now) => {
    if (!canBgCanvas || !bgPic) return;
    const size = innerWidth + 'x' + innerHeight;
    if (size !== bgSize) { bgSize = size; bgCanvases.clear(); bgShownBlur = null; }
    if (blur === bgShownBlur) return;
    if (!now && !bgCanvases.has(blur + '') && performance.now() - bgDrawAt < BG_DRAW_GAP_MS) {
      clearTimeout(bgDrawT);
      bgDrawT = setTimeout(applyBgVars, BG_DRAW_GAP_MS);
      return;
    }
    if (!bgCanvases.has(blur + '')) bgDrawAt = performance.now();
    const c = bgCanvasFor(blur);
    bgShownBlur = blur;
    for (const o of bgLayer.querySelectorAll('.am-bg-cv.am-on')) if (o !== c) o.classList.remove('am-on');
    bgLayer.append(c);                                   // on top (and before the dim), so it fades in over the old one
    // two frames: drawn see-through first, so the fade runs
    requestAnimationFrame(() => requestAnimationFrame(() => { if (bgShownBlur === blur) c.classList.add('am-on'); }));
    // the ones not showing leave the page once the fade is done (kept in the Map for later)
    setTimeout(() => { for (const o of bgLayer.querySelectorAll('.am-bg-cv:not(.am-on)')) if (o !== c || bgShownBlur !== blur) o.remove(); }, dur(450));
  };
  // the picture changed (applyBg): loaded, then drawn
  let bgPicRun = 0;
  const setBgPic = (url, keep) => {      // keep: the old one stays until the new one fades in over it
    const run = ++bgPicRun;
    if (!keep) {
      bgCanvases.clear(); bgShownBlur = null; bgPic = null;
      bgLayer.querySelectorAll('.am-bg-cv').forEach(c => c.remove());
    }
    if (!url || !canBgCanvas) return;
    const im = new Image();
    im.onload = () => { if (run !== bgPicRun) return; bgCanvases.clear(); bgShownBlur = null; bgPic = im; applyBgVars(); };
    im.src = url;
  };
  addEventListener('resize', () => { clearTimeout(bgDrawT); bgDrawT = setTimeout(() => { if (bgPic) { bgSize = ''; applyBgVars(); } }, 200); });
  html.classList.toggle('am-bg-css', !canBgCanvas);
  // how solid the library, the page and the right panel are over the background (a rule of its own, see setVars)
  const panelStyle = el('style', null, document.head);
  const applyPanels = () => { panelStyle.textContent = `html.am-bg-on :is(${SP_PANELS}) { background: rgb(0 0 0 / ${look.bgPanel / 100}) !important; }`; };
  const applyBgVars = () => {
    // on the background layer itself, not <html> (see setVars in the settings): a Dim / Blur drag restyles only it
    const blur = bgBlurNow();
    bgLayer.style.setProperty('--am-bg-dim', String(look.bg === 'color' ? 0 : dimFor(curPage) / 100));
    bgLayer.style.setProperty('--am-bg-blur', blur + 'px');
    showBgBlur(blur);
  };
  const restoreCleared = () => {
    for (const ref of clearedRefs) {
      const n = ref.deref();
      if (n) n.removeAttribute('data-am-clear');
    }
    cleared = new WeakSet();
    clearedRefs = [];
  };
  const darkOpaque = c => {
    const n = /^rgba?\(/.test(c) && c.match(/[\d.]+/g);
    if (!n || n.length < 3) return false;
    const a = n.length > 3 ? +n[3] : 1;
    return a > 0.05 && (+n[0] + +n[1] + +n[2]) / 3 < 48;
  };
  /* artist pages: the header can show the banner, a round profile picture above the name, both or neither,
     and its dark shadow can go */
  let curPage = 'home';
  const clearShade = () => {}, syncArtist = () => {}, applyArtist = () => {};
  // Anything big with a dark fill or a shadow goes see-through while a custom background is on
  const sweepBg = () => {
    if (look.bg === 'default') return;
    if (clearedRefs.length > 200) clearedRefs = clearedRefs.filter(r => r.deref());   // the freed ones
    // the colored block at the top of a page (home, album, playlist, artist): the background does that now
    for (const n of document.querySelectorAll('#main-view main > div > div, [data-testid="entity-header"] > div, [data-testid="entity-header"] ~ div')) {
      if (cleared.has(n) || n.childElementCount) continue;
      const cs = getComputedStyle(n);
      if (cs.position !== 'absolute' || !cs.backgroundImage.includes('gradient') && cs.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
      n.setAttribute('data-am-clear', 'fill picture');
      cleared.add(n); clearedRefs.push(new WeakRef(n));
    }
    const seen = new Set();
    for (const fx of [0.02, 0.3, 0.6, 0.98]) for (const fy of [0.04, 0.5, 0.92]) {
      for (const n of document.elementsFromPoint(innerWidth * fx, innerHeight * fy)) {
        if (seen.has(n) || n === html || n === document.body) continue;
        seen.add(n);
        // only the page itself. Menus, the search list, dialogs and other things that open over it keep their fill
        if (!n.closest('#main-view') || n.closest('[role="menu"], [role="listbox"], [role="tooltip"], [aria-modal="true"]')) continue;
        if (cleared.has(n) || n.matches(SP_PANELS)) continue;          // the glass of the panels stays
        if (n.closest('.am-bar, .am-menu, .am-set-back, .am-gm, .am-bg, .am-zen, .am-pp, #context-menu, [data-tippy-root], [role="dialog"], [data-testid="card-image"]')) continue;
        const r = n.getBoundingClientRect();
        if (!(r.height >= innerHeight * 0.5 || (r.width >= innerWidth * 0.5 && r.height >= innerHeight * 0.25))) continue;
        const cs = getComputedStyle(n);
        const hit = [];
        // dark fills, solid or see-through (Spotify tints its sections with translucent black)
        if (cs.backgroundImage === 'none' && darkOpaque(cs.backgroundColor)) {
          hit.push('fill');
        }
        // section shadows darken the picture around and behind them
        if (cs.boxShadow !== 'none') {
          hit.push('shadow');
        }
        if (hit.length) { n.setAttribute('data-am-clear', hit.join(' ')); cleared.add(n); clearedRefs.push(new WeakRef(n)); }
      }
    }
  };
  // amBgProbe(): then click a dark spot. Lists everything under that point that paints something: background,
  // shadow, filter, opacity, and the ::before / ::after layers (which the sweep can't see)
  window.amBgProbe = () => {
    console.log('[am-bar] bg probe: now click a dark spot');
    addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      const name = n => n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') +
        (typeof n.className === 'string' && n.className.trim() ? '.' + n.className.trim().split(/\s+/).slice(0, 3).join('.') : '');
      const paints = cs => cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' ||
        cs.filter !== 'none' || cs.backdropFilter && cs.backdropFilter !== 'none' || cs.opacity !== '1';
      const rows = [];
      for (const n of document.elementsFromPoint(e.clientX, e.clientY)) {
        const r = n.getBoundingClientRect();
        for (const pseudo of ['', '::before', '::after']) {
          const cs = getComputedStyle(n, pseudo || null);
          if (pseudo && (cs.content === 'none' || cs.content === 'normal')) continue;
          if (!paints(cs)) continue;
          rows.push({ el: name(n) + pseudo, size: Math.round(r.width) + 'x' + Math.round(r.height),
            bg: cs.backgroundColor, image: cs.backgroundImage.slice(0, 90), shadow: cs.boxShadow.slice(0, 60),
            filter: cs.filter, backdrop: cs.backdropFilter || '', opacity: cs.opacity, cleared: cleared.has(n) });
        }
      }
      console.table(rows);
    }, { capture: true, once: true });
  };
  let albumSrc = '';
  const applyBg = async () => {
    applyPanels();
    const run = ++bgRun;
    let blob = null;
    if (look.bg === 'image' || look.bg === 'gradient') {
      try { blob = await idb.get(look.bg === 'image' ? 'bg-image' : 'bg-gradient'); } catch {}
      if (run !== bgRun) return;
    }
    if (bgUrl) URL.revokeObjectURL(bgUrl);
    bgUrl = blob ? URL.createObjectURL(blob) : null;
    bgImg.style.backgroundImage = bgUrl ? `url("${bgUrl}")` : 'none';
    albumSrc = '';
    setBgPic(bgUrl);
    bgLayer.classList.toggle('am-bg-album', look.bg === 'album');
    bgLayer.style.backgroundColor = look.bg === 'color' ? look.bgColor : '#000';
    applyBgVars();
    html.classList.toggle('am-bg-on', look.bg !== 'default');
    restoreCleared();
    sweepBg();
    syncAlbumBg();
  };
  // Album: follows the song (the loop calls this). While nothing plays the last cover stays
  const syncAlbumBg = () => {
    if (look.bg !== 'album') return;
    const src = artOf(navigator.mediaSession.metadata);
    if (!src || src === albumSrc) return;
    albumSrc = src;
    if (canBgCanvas) setBgPic(src, true);
    else bgImg.style.backgroundImage = `url("${src}")`;
  };

  /* settings controls (shared by the settings panel and the gradient maker) */
  const ui = {
    row: (parent, cls) => el('div', 'am-set-row' + (cls ? ' ' + cls : ''), parent),
    range(parent, label, min, max, step, unit, get, set, fmt) {
      const row = el('label', 'am-set-row', parent);
      const top = el('div', 'am-set-rowtop', row);
      el('span', 'am-set-label', top).textContent = label;
      const val = el('span', 'am-set-val', top);
      const r = el('input', 'am-set-range', row);
      Object.assign(r, { type: 'range', min, max, step });
      const show = () => {
        const v = get();
        r.value = String(v);
        val.textContent = fmt ? fmt(v) : v + unit;
        r.style.setProperty('--p', ((v - min) / (max - min) * 100) + '%');
      };
      r.addEventListener('input', () => { set(+r.value); show(); });
      show();
      return row;
    },
    seg(parent, opts, get, set, cls) {
      const seg = el('div', 'am-set-seg' + (cls ? ' ' + cls : ''), parent);
      const bs = opts.map(([t, v]) => {
        const b = el('button', 'am-set-segbtn', seg);
        b.textContent = t;
        b.addEventListener('click', () => { set(v); show(); });
        return [b, v];
      });
      const show = () => bs.forEach(([b, v]) => b.classList.toggle('am-on', get() === v));
      show();
      return show;
    },
    toggle(parent, label, get, set) {
      const row = el('div', 'am-set-row am-set-inline', parent);
      el('div', 'am-set-label', row).textContent = label;
      const sw = el('button', 'am-set-switch', row);
      sw.setAttribute('role', 'switch');
      sw.setAttribute('aria-label', label);
      const show = () => { sw.classList.toggle('am-on', !!get()); sw.setAttribute('aria-checked', String(!!get())); };
      sw.addEventListener('click', () => { set(get() ? 0 : 1); show(); });
      show();
      return row;
    },
    button(parent, text, fn, cls) {
      const b = el('button', 'am-set-btn am-set-soft' + (cls ? ' ' + cls : ''), parent);
      b.textContent = text;
      b.addEventListener('click', fn);
      return b;
    },
    color(parent, value, onInput, onChange) {
      const c = el('input', 'am-set-color', parent);
      c.type = 'color';
      c.value = value;
      c.addEventListener('input', () => onInput(c.value));
      if (onChange) c.addEventListener('change', () => onChange(c.value));
      return c;
    },
    file(accept, fn) {      // must run inside a click: browsers only open the file picker on a user action
      const i = el('input');
      i.type = 'file';
      i.accept = accept;
      i.addEventListener('change', () => { if (i.files && i.files[0]) fn(i.files[0]); });
      i.click();
    },
  };

  // the "Font" and "Background" groups of the settings panel; returns a function that redraws them (after a reset)
  const buildLookSettings = p => {
    /* font */
    el('div', 'am-set-group', p).textContent = 'Font';
    const fCard = el('div', 'am-set-card', p);
    let fNote = null;
    const runFont = async () => { const m = await applyFont(); if (fNote) fNote.textContent = m; };
    const pickFont = () => ui.file('.ttf,.otf,.woff,.woff2', async f => {
      try {
        const buf = await f.arrayBuffer();
        await new FontFace(FILE_FONT, buf).load();          // throws if it isn't a usable font
        await idb.set('font', buf);
        if (fileFace) document.fonts.delete(fileFace);
        fileFace = null;
        Object.assign(look, { font: 'file', fontFile: f.name });
        saveLook();
        fSeg();
        renderFont();
      } catch { if (fNote) fNote.textContent = 'Could not read that font file'; }
    });
    const fSeg = ui.seg(ui.row(fCard), [['Default', 'default'], ['Device', 'device'], ['Google', 'google'], ['File', 'file']],
      () => look.font, v => {
        if (v === 'file' && !look.fontFile) { pickFont(); return; }
        if (v !== look.font && (v === 'google' || look.font === 'google')) look.fontName = '';
        look.font = v;
        saveLook();
        renderFont();
      }, 'am-set-wide');
    const fBody = el('div', 'am-set-sub', fCard);
    // apply = false when the panel is only being drawn: the font is already applied (applying it again restyles the
    // whole page and, for a Google font, downloads it again), so only the last status line is shown
    const renderFont = (apply = true) => {
      fBody.replaceChildren();
      fNote = null;
      if (look.font !== 'default') {
        const row = ui.row(fBody);
        const line = el('div', 'am-set-field', row);
        if (look.font === 'file') {
          el('span', 'am-set-label am-set-grow', line).textContent = look.fontFile;
          ui.button(line, 'Change', pickFont);
        } else {
          const inp = el('input', 'am-set-input', line);
          Object.assign(inp, { type: 'text', spellcheck: false, value: look.fontName,
            placeholder: look.font === 'google' ? 'Family, e.g. Inter' : 'Installed font, e.g. Helvetica' });
          const dl = el('datalist', null, row);
          dl.id = 'am-font-list';
          inp.setAttribute('list', dl.id);
          if (look.font === 'google') for (const f of GOOGLE_FONTS) el('option', null, dl).value = f;
          const commit = () => { const v = cleanName(inp.value); if (v === look.fontName) return; look.fontName = v; saveLook(); runFont(); };
          inp.addEventListener('change', commit);              // Enter or leaving the field
          inp.addEventListener('input', e => { if (!e.inputType || e.inputType === 'insertReplacementText') commit(); });   // picked from the list
          if (look.font === 'google') {
            const a = el('a', 'am-set-btn am-set-soft', line);
            Object.assign(a, { textContent: 'Browse', href: 'https://fonts.google.com/', target: '_blank', rel: 'noopener' });
          } else if (window.queryLocalFonts) {      // Chrome / Edge: list the installed fonts (asks for permission)
            ui.button(line, 'Browse', async () => {
              try {
                const fams = [...new Set((await window.queryLocalFonts()).map(f => f.family))].sort();
                dl.replaceChildren(...fams.map(f => { const o = el('option'); o.value = f; return o; }));
                fNote.textContent = fams.length + ' fonts found: type to pick one';
                inp.focus();
              } catch { fNote.textContent = 'The browser did not give access to your fonts'; }
            });
          }
        }
        fNote = el('div', 'am-set-note', row);
        const sc = ui.row(fBody, 'am-set-inline');
        el('span', 'am-set-label', sc).textContent = 'Use for';
        ui.seg(sc, [['All of Spotify', 'all'], ['r1fy only', 'bar']], () => look.fontScope,
          v => { look.fontScope = v; saveLook(); runFont(); });
      }
      if (apply) runFont();
      else if (fNote) fNote.textContent = fontMsg;
    };
    renderFont(false);

    /* background */
    el('div', 'am-set-group', p).textContent = 'Background';
    const bCard = el('div', 'am-set-card', p);
    let bNote = null;
    const pickImage = () => ui.file('image/*', async f => {
      try {
        await idb.set('bg-image', f);
        Object.assign(look, { bg: 'image', bgImageName: f.name });
        saveLook();
        await applyBg();
        bSeg();
        renderBg();
      } catch { if (bNote) bNote.textContent = 'Could not save that image'; }
    });
    const afterGradient = () => { bSeg(); renderBg(); };
    const bSeg = ui.seg(ui.row(bCard), [['Album', 'album'], ['Spotify', 'default'], ['Color', 'color'], ['Image', 'image'], ['Gradient', 'gradient']],
      () => look.bg, v => {
        if (v === 'image' && !look.bgImageName) { pickImage(); return; }
        if (v === 'gradient' && !look.grad) { openGradientMaker(afterGradient); return; }
        look.bg = v;
        saveLook();
        applyBg();
        renderBg();
      }, 'am-set-wide');
    const bBody = el('div', 'am-set-sub', bCard);
    let perPageOpen = false, renderPerPage = () => {};
    const renderBg = () => {
      bBody.replaceChildren();
      bNote = null;
      if (look.bg === 'color') {
        const row = ui.row(bBody, 'am-set-inline');
        el('span', 'am-set-label', row).textContent = 'Color';
        ui.color(row, look.bgColor, v => { look.bgColor = v; bgLayer.style.backgroundColor = v; }, saveLook);
      } else if (look.bg === 'album') {
        ui.range(bBody, 'Dim', 0, 100, 1, '%', () => look.bgDim, v => { look.bgDim = v; applyBgVars(); saveLook(); });
        el('div', 'am-set-note', ui.row(bBody)).textContent = 'The whole page takes its colors from the cover of the song';
      } else if (look.bg !== 'default') {
        const row = ui.row(bBody);
        const line = el('div', 'am-set-field', row);
        if (look.bg === 'image') {
          el('span', 'am-set-label am-set-grow', line).textContent = look.bgImageName;
          ui.button(line, 'Change', pickImage);
        } else {
          el('span', 'am-set-label am-set-grow', line).textContent = 'Your gradient';
          ui.button(line, 'Edit', () => openGradientMaker(afterGradient));
        }
        bNote = el('div', 'am-set-note', row);
        if (look.bg === 'image' && /\.(gif|webp)$/i.test(look.bgImageName)) bNote.textContent = 'Animated images use more battery, more so with blur';
        ui.range(bBody, 'Dim', 0, 100, 1, '%', () => look.bgDim, v => { look.bgDim = v; applyBgVars(); saveLook(); renderPerPage(); });
        ui.range(bBody, 'Blur', 0, 40, 1, 'px', () => look.bgBlur, v => { look.bgBlur = v; applyBgVars(); saveLook(); renderPerPage(); });
        // dim and blur per kind of page, folded away by default
        const dRow = ui.row(bBody);
        const dHead = el('button', 'am-set-disclose', dRow);
        el('span', 'am-set-label', dHead).textContent = 'Dim and blur per page';
        dHead.append(svg(P_CHEVRON));
        const dBox = el('div', 'am-set-perpage', dRow);
        const showOpen = () => { dHead.setAttribute('aria-expanded', String(perPageOpen)); dBox.hidden = !perPageOpen; };
        dHead.addEventListener('click', () => { perPageOpen = !perPageOpen; showOpen(); });
        renderPerPage = () => {
          dBox.replaceChildren();
          for (const [k, label] of PAGES) {
            el('div', 'am-set-pagehead', dBox).textContent = label + (k === curPage ? ' (this page)' : '');
            ui.range(dBox, 'Dim', 0, 100, 1, '%', () => dimFor(k), v => {
              look.dimPages = Object.assign({}, look.dimPages, { [k]: v });
              if (k === curPage) applyBgVars();
              saveLook();
            }, v => (k in (look.dimPages || {}) ? '' : 'main · ') + v + '%');
            ui.range(dBox, 'Blur', 0, 40, 1, 'px', () => blurFor(k), v => {
              look.blurPages = Object.assign({}, look.blurPages, { [k]: v });
              if (k === curPage) applyBgVars();
              saveLook();
            }, v => (k in (look.blurPages || {}) ? '' : 'main · ') + v + 'px');
          }
          ui.button(el('div', 'am-set-row', dBox), 'Use the main Dim and Blur everywhere', () => {
            look.dimPages = {};
            look.blurPages = {};
            applyBgVars();
            saveLook();
            renderPerPage();
          });
        };
        renderPerPage();
        showOpen();
      }
      if (look.bg !== 'default') ui.range(bBody, 'Panel opacity', 0, 100, 1, '%', () => look.bgPanel, v => { look.bgPanel = v; applyPanels(); saveLook(); });
    };
    renderBg();
    return () => { fSeg(); renderFont(false); bSeg(); renderBg(); };
  };

  /* ---------- gradient maker ---------- */
  // Paint light with soft brushes on a small canvas; effects run on top. "Apply" renders it once at screen size and
  // saves it as one WebP image, so the background is a plain picture afterwards (no live rendering, no battery cost).
  const GM_COLORS = ['#ff2d55', '#ff5e3a', '#ff9500', '#ffcc00', '#a8ff3e', '#34c759', '#00c7be',
    '#30b0ff', '#007aff', '#5856d6', '#af52de', '#ff6ec7', '#ffffff', '#101014'];
  const GRAD_DEF = { base: '#0b0a14', mix: 55, sat: 120, bri: 100, hue: 0, bloom: 25, grain: 10, vig: 25, glass: 'none', glassSize: 40 };
  const gmTmps = [];
  const gmTmp = (i, w, h) => {
    const c = gmTmps[i] || (gmTmps[i] = document.createElement('canvas'));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return c;
  };
  let gmNoise = null;
  const noiseTile = () => {
    if (gmNoise) return gmNoise;
    gmNoise = document.createElement('canvas');
    gmNoise.width = gmNoise.height = 256;
    const x = gmNoise.getContext('2d'), d = x.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() * 255; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return gmNoise;
  };
  // light / shade of one glass element (a rib or a tile), repeated as a pattern
  const shadePattern = (ctx, w, h, diag) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    const g = diag ? x.createLinearGradient(0, 0, w, h) : x.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, 'rgba(255,255,255,.16)');
    g.addColorStop(0.18, 'rgba(255,255,255,0)');
    g.addColorStop(0.7, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,.22)');
    x.fillStyle = g;
    x.fillRect(0, 0, w, h);
    return ctx.createPattern(c, 'repeat');
  };
  // paint layer -> finished picture, w x h, on ctx. Same steps for the live preview and the saved image.
  const gmRender = (ctx, w, h, paint, g) => {
    // 1. mix: base color + strokes, blurred. Blurred light has no fine detail, so it is done at a lower resolution.
    const q = g.mix < 15 ? 1 : g.mix < 35 ? 2 : 4;
    const sw = Math.max(2, Math.round(w / q)), sh = Math.max(2, Math.round(h / q));
    const A = gmTmp(0, sw, sh), a = A.getContext('2d');
    a.filter = 'none';
    a.fillStyle = g.base;
    a.fillRect(0, 0, sw, sh);
    const blur = g.mix / 100 * sw * 0.12;
    if (blur > 0.3) a.filter = `blur(${blur.toFixed(2)}px)`;
    a.drawImage(paint, 0, 0, sw, sh);
    a.filter = 'none';
    // 2. color, scaled up to full size; 3. bloom: a wider, brighter blur of the same light, screened on top
    const B = gmTmp(1, w, h), b = B.getContext('2d');
    b.globalCompositeOperation = 'source-over';
    b.globalAlpha = 1;
    b.imageSmoothingQuality = 'high';
    b.filter = `saturate(${g.sat}%) brightness(${g.bri}%) hue-rotate(${g.hue}deg)`;
    b.drawImage(A, 0, 0, w, h);
    if (g.bloom > 0) {
      const C = gmTmp(2, sw, sh), c = C.getContext('2d');
      c.clearRect(0, 0, sw, sh);
      c.filter = `blur(${(sw * 0.05).toFixed(2)}px) brightness(150%)`;
      c.drawImage(A, 0, 0);
      c.filter = 'none';
      b.globalCompositeOperation = 'screen';
      b.globalAlpha = g.bloom / 100;
      b.drawImage(C, 0, 0, w, h);
      b.globalCompositeOperation = 'source-over';
      b.globalAlpha = 1;
    }
    b.filter = 'none';
    // 4. glass
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    const s = Math.max(4, Math.round(g.glassSize / 100 * w * 0.08));
    if (g.glass === 'reeded') {             // vertical ribs: each shows a wider slice, squeezed and mirrored
      const src = Math.min(w, s * 2.2);
      for (let x = 0; x < w; x += s) {
        ctx.save();
        ctx.translate(x + s, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(B, clamp(x + s / 2 - src / 2, 0, w - src), 0, src, h, 0, 0, s, h);
        ctx.restore();
      }
      ctx.fillStyle = shadePattern(ctx, s, 1, false);
      ctx.fillRect(0, 0, w, h);
    } else if (g.glass === 'tiles') {       // glass blocks: the same in both directions
      const t = s * 2, src = Math.min(w, h, t * 1.8);
      for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) {
        ctx.save();
        ctx.translate(x + t, y + t);
        ctx.scale(-1, -1);
        ctx.drawImage(B, clamp(x + t / 2 - src / 2, 0, w - src), clamp(y + t / 2 - src / 2, 0, h - src), src, src, 0, 0, t, t);
        ctx.restore();
      }
      ctx.fillStyle = shadePattern(ctx, t, t, true);
      ctx.fillRect(0, 0, w, h);
    } else if (g.glass === 'waves') {       // rippled glass: rows shifted sideways along a sine, light on the crests
      const m = s * 0.5, per = s * 3;
      for (let y = 0; y < h; y += 2) {
        const k = Math.sin(y / per * Math.PI * 2);
        ctx.drawImage(B, m + k * m, y, w - 2 * m, 2, 0, y, w, 2);
      }
      for (let y = 0; y < h; y += 2) {
        const l = Math.cos(y / per * Math.PI * 2);
        if (l > 0) { ctx.fillStyle = `rgba(255,255,255,${(l * 0.06).toFixed(3)})`; ctx.fillRect(0, y, w, 2); }
      }
    } else if (g.glass === 'frosted') {     // frosted: a little extra blur, a soft sheen and more grain (below)
      ctx.filter = `blur(${(w * 0.006).toFixed(1)}px)`;
      ctx.drawImage(B, 0, 0);
      ctx.filter = 'none';
      const lg = ctx.createLinearGradient(0, 0, w, h);
      lg.addColorStop(0, 'rgba(255,255,255,.09)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0)');
      lg.addColorStop(1, 'rgba(255,255,255,.05)');
      ctx.fillStyle = lg;
      ctx.fillRect(0, 0, w, h);
    } else ctx.drawImage(B, 0, 0);
    // 5. grain, 6. vignette
    const grain = g.grain + (g.glass === 'frosted' ? 14 : 0);
    if (grain > 0) {
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = Math.min(1, grain / 100 * 0.6);
      ctx.fillStyle = ctx.createPattern(noiseTile(), 'repeat');
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    if (g.vig > 0) {
      const r = Math.hypot(w, h) / 2;
      const rg = ctx.createRadialGradient(w / 2, h / 2, r * 0.35, w / 2, h / 2, r);
      rg.addColorStop(0, 'rgba(0,0,0,0)');
      rg.addColorStop(1, `rgba(0,0,0,${g.vig / 100})`);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  };

  /* the finished background: the paint layer rendered at the screen's real pixel size (at most 2560 px on the long
     side), saved as one WebP picture with its strokes (so the maker can edit it again) and set as the background.
     Used by the maker's Apply and by the Look presets (themes.js), which paint their strokes from a few numbers. */
  const saveGradientBg = async (layer, g) => {
    const dpr = devicePixelRatio || 1;
    const k = Math.min(1, 2560 / (Math.max(innerWidth, innerHeight) * dpr));
    const F = document.createElement('canvas');
    F.width = Math.round(innerWidth * dpr * k);
    F.height = Math.round(innerHeight * dpr * k);
    gmRender(F.getContext('2d'), F.width, F.height, layer, g);
    const toBlob = (c, type, qual) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('toBlob')), type, qual));
    const img = await toBlob(F, 'image/webp', 0.9);
    F.width = F.height = 0;
    await idb.set('bg-gradient', img);
    await idb.set('grad-paint', await toBlob(layer, 'image/png'));
    look.grad = Object.assign({}, g);
    look.bg = 'gradient';
    saveLook();
    await applyBg();
  };

  let gmEl = null;
  let gmApi = null;              // while open: { surprise, close, lock(), painted(), changed() } (the tour shows the maker with it)
  let gmOpening = false, gmAbort = false;   // reading the saved strokes; gmShut during that stops the open
  // close the maker unsaved, also while it is still opening (the tour uses this)
  const gmShut = () => {
    if (gmApi) gmApi.close();
    else if (gmOpening) gmAbort = true;
  };
  const openGradientMaker = async onDone => {
    if (gmOpening) { gmAbort = false; return; }   // asked again before it showed: keep that open going
    if (gmEl) return;
    gmOpening = true; gmAbort = false;
    const g = Object.assign({}, GRAD_DEF, look.grad || {});
    const brush = { color: GM_COLORS[7], size: 220, soft: 70, flow: 35, mode: 'glow' };
    const PW = 1024, PH = Math.max(1, Math.round(PW * innerHeight / innerWidth));
    const layer = document.createElement('canvas');
    layer.width = PW; layer.height = PH;
    const pc = layer.getContext('2d', { willReadFrequently: true });
    let painted = false;
    let changed = false;                     // painted in this visit: Apply lights up
    const markChanged = () => { changed = true; root.classList.add('am-gm-changed'); };
    if (look.grad) {                           // editing: bring back the strokes
      try {
        const bm = await createImageBitmap(await idb.get('grad-paint'));
        pc.drawImage(bm, 0, 0, PW, PH);
        painted = true;
      } catch {}
    }
    gmOpening = false;
    if (gmAbort) { gmAbort = false; return; }

    const root = el('div', 'am-gm', document.body);
    gmEl = root;
    root.tabIndex = -1;
    const view = el('canvas', 'am-gm-view', root);
    const vctx = view.getContext('2d');
    const cursor = el('div', 'am-gm-cursor', root);
    const hint = el('div', 'am-gm-hint', root);
    hint.textContent = 'Click and drag to paint light. Strokes melt into a gradient.';
    hint.style.opacity = painted ? '0' : '1';

    let raf = 0;
    const queue = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; gmRender(vctx, view.width, view.height, layer, g); }); };
    const sizeView = () => {      // the preview is rendered at most 1200 px wide and scaled up: fast enough to paint live
      const k = Math.min(1, 1200 / innerWidth);
      view.width = Math.max(1, Math.round(innerWidth * k));
      view.height = Math.max(1, Math.round(innerHeight * k));
      queue();
    };
    sizeView();
    addEventListener('resize', sizeView);

    /* painting */
    const undo = [];
    const pushUndo = () => { undo.push(pc.getImageData(0, 0, PW, PH)); if (undo.length > 20) undo.shift(); };
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const dab = (x, y, size, color, alpha, hard, mode) => {
      const r = size / 2, [R, G, B] = rgb(color);
      pc.globalCompositeOperation = mode === 'erase' ? 'destination-out' : mode === 'glow' ? 'lighter' : 'source-over';
      const gr = pc.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${R},${G},${B},${alpha})`);
      gr.addColorStop(hard, `rgba(${R},${G},${B},${alpha})`);
      gr.addColorStop(hard + (1 - hard) * 0.5, `rgba(${R},${G},${B},${alpha * 0.35})`);
      gr.addColorStop(1, `rgba(${R},${G},${B},0)`);
      pc.fillStyle = gr;
      pc.beginPath();
      pc.arc(x, y, r, 0, Math.PI * 2);
      pc.fill();
    };
    const brushDab = (x, y, pr) => dab(x, y, brush.size, brush.color, brush.flow / 100 * 0.3 * pr,
      clamp(1 - brush.soft / 100, 0, 0.95), brush.mode);
    const toP = e => {
      const r = view.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * PW, (e.clientY - r.top) / r.height * PH];
    };
    const pressure = e => e.pointerType === 'pen' ? Math.max(0.1, e.pressure) : 1;
    const showCursor = e => {
      const k = view.getBoundingClientRect().width / PW;
      cursor.style.display = 'block';
      cursor.style.width = cursor.style.height = brush.size * k + 'px';
      cursor.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    };
    let last = null;
    view.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      view.setPointerCapture(e.pointerId);
      pushUndo();
      last = toP(e);
      brushDab(...last, pressure(e));
      root.classList.add('am-gm-drawing');
      painted = true;
      markChanged();
      hint.style.opacity = '0';
      queue();
    });
    view.addEventListener('pointermove', e => {
      showCursor(e);
      if (!last) return;
      const p = toP(e), dx = p[0] - last[0], dy = p[1] - last[1], d = Math.hypot(dx, dy);
      const step = Math.max(1, brush.size * 0.1);
      if (d < step) return;
      const n = Math.floor(d / step);
      for (let i = 1; i <= n; i++) brushDab(last[0] + dx * i * step / d, last[1] + dy * i * step / d, pressure(e));
      last = [last[0] + dx * n * step / d, last[1] + dy * n * step / d];
      queue();
    });
    const endStroke = () => { last = null; root.classList.remove('am-gm-drawing'); };
    view.addEventListener('pointerup', endStroke);
    view.addEventListener('pointercancel', endStroke);
    view.addEventListener('pointerleave', () => { if (!last) cursor.style.display = 'none'; });

    const doUndo = () => { if (undo.length) { pc.putImageData(undo.pop(), 0, 0); queue(); } };
    const doClear = () => { pushUndo(); pc.clearRect(0, 0, PW, PH); queue(); };
    const surprise = () => {      // a few big random glows to start from
      pushUndo();
      pc.clearRect(0, 0, PW, PH);
      const cols = GM_COLORS.slice(0, 12).sort(() => Math.random() - 0.5).slice(0, 3 + Math.floor(Math.random() * 2));
      for (let i = 0; i < 7; i++) {
        dab(Math.random() * PW, Math.random() * PH, PW * (0.35 + Math.random() * 0.5), cols[i % cols.length], 0.55, 0.2, 'glow');
      }
      painted = true;
      markChanged();
      hint.style.opacity = '0';
      queue();
    };

    /* panel */
    const panel = el('div', 'am-set am-gm-panel', root);
    const head = el('div', 'am-set-head', panel);
    const ht = el('div', 'am-set-htext', head);
    el('div', 'am-set-title', ht).textContent = 'Gradient maker';
    el('div', 'am-set-sub', ht).textContent = 'Paint, then add effects';
    const minBtn = el('button', 'am-set-x', head);
    minBtn.title = 'Hide panel';
    minBtn.append(svg(P.shrink));
    minBtn.addEventListener('click', () => {
      const min = panel.classList.toggle('am-gm-min');
      minBtn.replaceChildren(svg(min ? P.expand : P.shrink));
      minBtn.title = min ? 'Show panel' : 'Hide panel';
    });
    const body = el('div', 'am-gm-body', panel);

    el('div', 'am-set-group', body).textContent = 'Brush';
    const bc = el('div', 'am-set-card', body);
    ui.seg(ui.row(bc), [['Glow', 'glow'], ['Paint', 'paint'], ['Erase', 'erase']], () => brush.mode, v => { brush.mode = v; }, 'am-set-wide');
    const swRow = el('div', 'am-gm-sw', ui.row(bc));
    const dots = GM_COLORS.map(c => {
      const d = el('button', 'am-gm-dot', swRow);
      d.style.background = c;
      d.title = c;
      d.addEventListener('click', () => { brush.color = c; showDots(); });
      return [d, c];
    });
    const custom = ui.color(swRow, '#7cffcb', v => { brush.color = v; showDots(); });
    custom.classList.add('am-gm-custom');
    custom.title = 'Any color';
    const showDots = () => dots.forEach(([d, c]) => d.classList.toggle('am-on', c === brush.color));
    showDots();
    ui.range(bc, 'Size', 20, 700, 5, 'px', () => brush.size, v => { brush.size = v; });
    ui.range(bc, 'Softness', 0, 100, 1, '%', () => brush.soft, v => { brush.soft = v; });
    ui.range(bc, 'Strength', 1, 100, 1, '%', () => brush.flow, v => { brush.flow = v; });

    el('div', 'am-set-group', body).textContent = 'Canvas';
    const cc = el('div', 'am-set-card', body);
    const baseRow = ui.row(cc, 'am-set-inline');
    el('span', 'am-set-label', baseRow).textContent = 'Base color';
    ui.color(baseRow, g.base, v => { g.base = v; queue(); });
    const tools = el('div', 'am-gm-tools', ui.row(cc));
    ui.button(tools, 'Undo', doUndo);
    ui.button(tools, 'Clear', doClear);
    ui.button(tools, 'Surprise me', surprise);

    el('div', 'am-set-group', body).textContent = 'Effects';
    const ec = el('div', 'am-set-card', body);
    for (const [k, label, min, max, unit] of [['mix', 'Mix', 0, 100, '%'], ['sat', 'Saturation', 0, 250, '%'],
      ['bri', 'Brightness', 30, 170, '%'], ['hue', 'Hue', -180, 180, '°'], ['bloom', 'Bloom', 0, 100, '%'],
      ['grain', 'Grain', 0, 100, '%'], ['vig', 'Vignette', 0, 100, '%']]) {
      ui.range(ec, label, min, max, 1, unit, () => g[k], v => { g[k] = v; queue(); });
    }

    el('div', 'am-set-group', body).textContent = 'Glass';
    const gc = el('div', 'am-set-card', body);
    ui.seg(ui.row(gc), [['None', 'none'], ['Frosted', 'frosted'], ['Reeded', 'reeded'], ['Tiles', 'tiles'], ['Waves', 'waves']],
      () => g.glass, v => { g.glass = v; queue(); }, 'am-set-wide am-set-grid');
    ui.range(gc, 'Glass size', 5, 100, 1, '%', () => g.glassSize, v => { g.glassSize = v; queue(); });

    const foot = el('div', 'am-set-foot', body);
    const close = () => {
      cancelAnimationFrame(raf);
      removeEventListener('resize', sizeView);
      root.remove();
      gmEl = null;
      gmApi = null;
      for (const c of gmTmps) c.width = c.height = 0;      // free the work canvases
    };
    const cancel = ui.button(foot, 'Cancel', close, 'am-set-plain');
    const apply = el('button', 'am-set-btn am-set-primary', foot);
    apply.textContent = 'Apply';
    // lock(true): the tour still has steps in the maker; closing it now would leave the tour pointing at nothing
    let locked = false;
    const lock = on => {
      if (on === locked || apply.textContent !== 'Apply') return;
      locked = on;
      for (const b of [cancel, apply]) { b.disabled = on; b.title = on ? 'Finish the gradient steps first' : ''; }
      foot.classList.toggle('am-gm-locked', on);
    };
    gmApi = { surprise, close, lock, painted: () => painted, changed: () => changed };
    apply.addEventListener('click', async () => {
      apply.disabled = true;
      apply.textContent = 'Saving…';
      try {
        await saveGradientBg(layer, g);
        close();
        if (onDone) onDone();
      } catch (e) {
        console.warn('[am-bar] gradient: could not save', e);
        apply.textContent = 'Could not save';
        apply.disabled = false;
      }
    });

    // keys stay inside (no Spotify hotkeys while painting); Ctrl/Cmd+Z undo, [ and ] change the brush size
    root.addEventListener('keydown', e => {
      e.stopPropagation();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
      else if (e.key === '[' || e.key === ']') brush.size = clamp(brush.size + (e.key === ']' ? 20 : -20), 20, 700);
    });
    root.focus({ preventScroll: true });
    queue();
  };

  const lookStyle = el('style', null, document.head);
  lookStyle.textContent = `
    /* custom font for all of YT Music (icons are SVG, so nothing else needs to keep its font) */
    html.am-font-all body, html.am-font-all body *:not(svg, svg *, .am-zen, .am-zen *) { font-family: var(--am-font) !important; }

    /* custom background */
    .am-bg { position: fixed; inset: 0; z-index: -1; display: none; overflow: hidden; pointer-events: none; background: #000; }
    html.am-bg-on .am-bg { display: block; }
    /* the background picture: blurred canvases (look.js, showBgBlur), faded one into the other. .am-bg-img is the
       version for browsers without canvas filters (html.am-bg-css): the picture with a CSS blur */
    .am-bg-img { position: absolute; inset: calc(var(--am-bg-blur, 0px) * -2); background: center / cover no-repeat;
      filter: blur(var(--am-bg-blur, 0px)); display: none; }
    html.am-bg-css .am-bg-img { display: block; }
    .am-bg-cv { position: absolute; left: 0; top: 0; width: 100%; height: 100%; opacity: 0; transition: opacity .35s ease; }
    .am-bg-cv.am-on { opacity: 1; }
    .am-bg::after { content: ""; position: absolute; inset: 0; background: rgb(0 0 0 / var(--am-bg-dim, 0)); }
    html.am-bg-on, html.am-bg-on body { background: transparent !important; }
    html.am-bg-on ${SP_GRID}, html.am-bg-on [data-testid="global-nav-bar"], html.am-bg-on #Desktop_LeftSidebar_Id,
    html.am-bg-on #Desktop_PanelContainer_Id { background: transparent !important; }
    /* Spotify's three panels as dark glass: its own fills are variables, so everything inside follows */
    html.am-bg-on #main-view, html.am-bg-on #Desktop_LeftSidebar_Id, html.am-bg-on ${SP_RIGHT_CELL} {
      --background-base: transparent; --background-highlight: rgb(255 255 255 / .08); --background-elevated-base: rgb(255 255 255 / .07); }
    html.am-bg-on :is(${SP_PANELS}) {
      border-radius: 14px !important; }
    html.am-bg-on [data-testid="search-input"], html.am-bg-on [data-testid="home-button"] { background-color: rgb(255 255 255 / .1) !important; }
    /* what sweepBg (look.js) cleared. Marked, not styled in place: Spotify sets the color of some of these again (the top of
       the home page follows the tile pointed at), and that would win over a style on the element */
    html.am-bg-on [data-am-clear~="fill"] { background-color: transparent !important; }
    html.am-bg-on [data-am-clear~="picture"] { background-image: none !important; }
    html.am-bg-on [data-am-clear~="shadow"] { box-shadow: none !important; }
    /* the dark fade at the ends of the shelves */
    html.am-bg-on [data-testid="component-shelf"] > ::before, html.am-bg-on [data-testid="component-shelf"] > ::after { background: none !important; }
    /* Background: Album. Until a song plays there is no cover, so a quiet glow stands in */
    .am-bg.am-bg-album { background: radial-gradient(at 12% 8%, #4a1f3d, transparent 55%), radial-gradient(at 88% 85%, #1d2f5e, transparent 60%), #0b0a10 !important; }
    html.am-bg-on [data-testid="background-image"], html.am-bg-on .main-entityHeader-backgroundColor,
    html.am-bg-on .main-actionBarBackground-background, html.am-bg-on .main-home-homeHeader { background: none !important; }
    .am-bg::after { transition: background .35s ease; }
    html.am-bg-css .am-bg-img { transition: filter .35s ease, inset .35s ease; }

    /* settings controls */
    .am-set-seg.am-set-wide { width: 100%; box-sizing: border-box; }
    .am-set-wide .am-set-segbtn { flex: 1; text-align: center; padding: 6px 4px; }
    .am-set-seg.am-set-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 2px; }
    .am-set-sub > .am-set-row { border-top: 1px solid rgb(255 255 255 / .07); }
    .am-set-field { display: flex; align-items: center; gap: 8px; }
    .am-set-grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .am-set-input { all: unset; box-sizing: border-box; flex: 1; min-width: 0; height: 32px; padding: 0 10px;
      border-radius: 9px; background: rgb(0 0 0 / .25); font-size: 13px; color: #fff; cursor: text; }
    .am-set-input::placeholder { color: rgb(255 255 255 / .35); }
    .am-set-input:focus { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .35); }
    .am-set-btn.am-set-soft { flex-shrink: 0; background: rgb(255 255 255 / .1); color: #fff; text-decoration: none; }
    .am-set-btn.am-set-soft:hover { background: rgb(255 255 255 / .18); }
    .am-set-btn.am-set-plain { background: transparent; color: rgb(255 255 255 / .7); }
    .am-set-btn:disabled { opacity: .6; cursor: default; }
    .am-set-color { -webkit-appearance: none; appearance: none; flex-shrink: 0; width: 44px; height: 28px; padding: 0;
      border: none; border-radius: 8px; background: none; cursor: pointer; }
    .am-set-color::-webkit-color-swatch-wrapper { padding: 0; }
    .am-set-color::-webkit-color-swatch { border: none; border-radius: 8px; }
    .am-set-color::-moz-color-swatch { border: none; border-radius: 8px; }
    .am-set-note:empty { display: none; }
    .am-set-disclose { all: unset; box-sizing: border-box; cursor: pointer; display: flex; width: 100%;
      align-items: center; justify-content: space-between; }
    .am-set-disclose svg { width: 20px; height: 20px; fill: rgb(255 255 255 / .6); transition: rotate .2s ease; }
    .am-set-disclose[aria-expanded="true"] svg { rotate: 180deg; }
    .am-set-perpage { margin-top: 10px; padding: 4px 12px; border-radius: 10px; background: rgb(0 0 0 / .18); }
    .am-set-perpage[hidden] { display: none; }
    .am-set-perpage > .am-set-note { margin: 8px 0 2px; }
    .am-set-pagehead { margin: 14px 0 0; font-size: 11.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase;
      color: rgb(255 255 255 / .5); }
    .am-set-pagehead + .am-set-row { border-top: none; }
    .am-set-pagehead-card { padding-top: 12px; border-top: 1px solid rgb(255 255 255 / .07); margin-top: 0; }
    .am-set-rowlabel { margin-bottom: 9px; }
    .am-set-row > .am-set-note { margin-top: 6px; }

    /* gradient maker */
    .am-gm { position: fixed; inset: 0; z-index: 100003; background: #000; outline: none; color: #fff;
      font-family: var(--am-font, ${BASE_FONT}); animation: am-set-fade .2s ease; }
    .am-gm-view { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: none; touch-action: none; }
    .am-gm-cursor { position: absolute; left: 0; top: 0; display: none; pointer-events: none; border-radius: 50%;
      margin: 0; translate: -50% -50%; border: 1.5px solid rgb(255 255 255 / .8);
      box-shadow: 0 0 0 1px rgb(0 0 0 / .35), inset 0 0 0 1px rgb(0 0 0 / .35); }
    .am-gm-hint { position: absolute; left: 50%; top: 50%; translate: -50% -50%; pointer-events: none; text-align: center;
      font-size: 15px; color: rgb(255 255 255 / .5); transition: opacity .4s; }
    .am-set.am-gm-panel { position: absolute; top: 16px; right: 16px; width: min(300px, calc(100% - 32px));
      max-height: calc(100% - 32px); padding: 14px; transition: opacity .2s; }
    .am-gm.am-gm-drawing .am-gm-panel { opacity: .15; pointer-events: none; }
    .am-gm-panel.am-gm-min .am-gm-body { display: none; }
    .am-gm-panel .am-set-head { margin-bottom: 0; }
    /* Cancel and Apply stay in sight at the bottom of the panel; Apply lights up once something is painted */
    .am-gm-panel .am-set-foot { position: sticky; bottom: -14px; z-index: 5; margin: 12px -14px -14px; padding: 10px 14px 14px;
      background: rgb(28 28 30); border-radius: 0 0 22px 22px; }
    .am-gm-panel .am-set-primary { transition: box-shadow .3s, background .3s; }
    .am-gm-locked .am-set-btn { opacity: .4; cursor: not-allowed; box-shadow: none; }
    .am-gm-changed .am-gm-panel .am-set-primary { background: #22e06b; color: #04150a;
      box-shadow: 0 0 0 3px rgb(34 224 107 / .25), 0 0 18px rgb(34 224 107 / .45); }
    .am-gm-sw { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
    .am-gm-dot { all: unset; aspect-ratio: 1; border-radius: 50%; cursor: pointer;
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / .25); transition: scale .12s; }
    .am-gm-dot:hover { scale: 1.12; }
    .am-gm-dot.am-on { box-shadow: 0 0 0 2px rgb(30 30 32), 0 0 0 4px #fff; }
    .am-set-color.am-gm-custom { width: auto; height: auto; aspect-ratio: 1; border-radius: 50%; overflow: hidden; }
    .am-gm-tools { display: flex; flex-wrap: wrap; gap: 6px; }
  `;
  applyFont();
  applyBanner();
  html.classList.add('am-page-' + curPage);
  applyArtist();
  applyBg();

  // react to fullscreen immediately (the loop below also checks)
  document.addEventListener('fullscreenchange', () => {
    bar.classList.toggle('am-hidden', isFullscreen());
    hideBase();
  });


  /* ---------- bar position: bottom / top / left / right ---------- */
  const TOP_SEARCH_W = 260;      // the search pill's width while the bar is in the header (and the search is not in use)
  const TOP_MIN_W = 520;         // the narrowest compact bar that still has room for its buttons and a title
  const TOP_MAX_W = 760;         // wider than this looks lost in the header
  const TOP_GAP = 16;            // space on each side of the bar in the header
  const TOP_SLACK = 24;          // a little more room is needed to go into the header than to stay (no flapping)
  const HDR_S = 0.86;            // the bar's scale in the header: 56px compact bar -> 48px, in a 64px header
  const FLOAT_GAP = 8;           // the gap above the full top bar, and between it and Spotify's header
  const RAIL_W = 64;             // the rail's width (less in a narrower sidebar column)
  const SIDE_GAP = 8;            // the rail's / card's distance from the edges around it
  const RAIL_SHORT = 470, RAIL_SHORTER = 380;   // a rail shorter than this drops shuffle / repeat, then lyrics / queue
  const SIDE_BACK = 40;          // after moving to the bottom, the window must grow this much before left / right return

  const posBase = el('style', null, document.head);
  posBase.textContent = `
    html.am-pos-top .am-bar { bottom: auto; top: var(--am-top, 72px); }
    /* floating off: the bar fills the width and sits on the edge of the window, like Spotify's own */
    html.am-dock:not(.am-in-header):not(.am-side) .am-bar { left: 0; right: 0; bottom: 0; border-radius: 0; border-width: 1px 0 0; box-shadow: none; }
    html.am-dock.am-pos-top:not(.am-in-header) .am-bar { top: 0; bottom: auto; border-width: 0 0 1px; }
    html.am-pos-top .am-bar.am-hidden { transform: translateY(-24px); }
    /* left / right: placed by placeBar() */
    html.am-side .am-bar { left: var(--am-vx); right: auto; width: var(--am-vw); top: var(--am-vy); bottom: var(--am-vb);
      height: auto; }
    html.am-pos-left .am-bar.am-hidden { transform: translateX(-24px); }
    html.am-pos-right .am-bar.am-hidden { transform: translateX(24px); }
    html.am-dock.am-side-float .am-bar { border-radius: 0; box-shadow: none; border-width: 0 1px 0 0; }
    html.am-dock.am-side-float.am-pos-right .am-bar { border-width: 0 0 0 1px; }
    html.am-dock.am-side-in .am-bar { border-radius: 0; box-shadow: none; border-width: 1px 0; }
    /* the rail: one upright column */
    .am-bar.am-rail { display: flex; flex-direction: column; align-items: center; gap: 6px;
      padding: var(--am-rpad, 10px) 0 10px;                 /* the art as far from the top as from the sides (placeSide) */
      /* corners around the art's: its radius plus the gap around it, so the two curves run side by side (the same
         radius would look sharper, being further out) */
      border-radius: calc(var(--am-art-r, 8px) + var(--am-rpad, 10px)); }
    .am-rtop { display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .am-rail .am-btn.am-lcd-btn { margin: 0; }
    /* the heart: its button starts the art's side / top distance (--am-rpad) below the art's outline (4px outside
       the art), plus the column's own 6px gap */
    .am-rail > .am-btn.am-like { margin-top: calc(var(--am-rpad, 10px) + 4px); }
    .am-rail > .am-left, .am-rail > .am-right { flex-direction: column; gap: 2px; }
    /* lyrics / queue / volume drop to the bottom, just above the menu (the free room is above them, where the
       volume slider opens); the menu stays last, away from the heart */
    .am-rail > .am-right { margin-top: auto; }
    .am-rail .am-mode { display: none; }
    /* the volume slider stands upright above its button, and opens while the pointer is on the button (or the slider) */
    .am-rail .am-vol { flex-direction: column; gap: 0; }
    .am-bar.am-rail .am-vol input { writing-mode: vertical-lr; direction: rtl; width: 18px; height: 0; margin: 0;
      opacity: 0; transition: height .22s cubic-bezier(.2, .8, .2, 1), opacity .18s ease, margin .22s ease; }
    .am-bar.am-rail .am-vol:is(:hover, :focus-within, .am-vol-on) input { height: 96px; opacity: 1; margin-bottom: 6px; }
    /* the % under the upright slider, above the button */
    .am-bar.am-rail .am-vol .am-vol-pct { width: auto; height: 0; text-align: center; font-size: 10.5px; line-height: 14px;
      transition: height .22s cubic-bezier(.2, .8, .2, 1), opacity .18s ease; }
    .am-bar.am-rail .am-vol:is(:hover, :focus-within, .am-vol-on) .am-vol-pct { width: auto; height: 14px; opacity: 1; }
    .am-rail.am-rshort > .am-left > .am-dim, .am-rail.am-rshorter > .am-right > :not(.am-vol) { display: none; }
    /* right + Full: the account picture at the top of the rail */
    .am-avatar { display: none; }
    html.am-side-full.am-pos-right .am-rail .am-avatar.am-has { display: grid; }
    .am-rtop > .am-avatar { margin-bottom: 8px; }          /* clear of the art's outline (4px outside the art) */
    .am-avatar img { width: calc(28px * var(--am-s)); height: calc(28px * var(--am-s)); border-radius: 50%; object-fit: cover; }
    /* the progress outline around the art */
    .am-artbox { position: relative; display: grid; }
    .am-ring { position: absolute; inset: -4px; width: calc(100% + 8px); height: calc(100% + 8px); overflow: visible;
      pointer-events: none; transition: scale .35s cubic-bezier(.2, .8, .2, 1); }
    /* paused: the outline shrinks in, close around the art */
    .am-bar.am-paused .am-ring { scale: .9; }
    .am-ring path, .am-rope path { fill: none; stroke-width: var(--am-rope-w, 2.5px); }
    .am-ring-bg { stroke: rgb(255 255 255 / .16); }
    .am-ring-fg { stroke: rgb(255 255 255 / .85); stroke-dasharray: 0 100; }   /* square ends: no white dots */
    /* the rope while it unwinds (title-links.js flyDraw): in window pixels, above the bar */
    .am-rope { position: fixed; left: 0; top: 0; width: 100vw; height: 100vh; z-index: 100000; display: none;
      pointer-events: none; overflow: visible; }
    .am-rope.am-fly-on { display: block; }
    .am-idle .am-ring { display: none; }
    /* the tape (title-links.js flyShow): one shape for the rail and the strip together, with the bar's own glass,
       outline and shadow. The rail's own glass is off while it shows (.am-skinned), so there is no join */
    .am-fly { position: fixed; z-index: 99998; display: none; pointer-events: none; color: #fff; cursor: default;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif);
      background: rgb(40 40 40 / var(--am-bar-a, .28));
      backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); -webkit-backdrop-filter: blur(var(--am-bar-blur, 28px)) saturate(200%); }
    .am-fly-edge, .am-fly-shade { position: fixed; display: none; pointer-events: none; overflow: visible; }
    .am-fly-edge { z-index: 99998; }
    .am-shade-b { position: absolute; inset: 0; filter: blur(16px); }       /* box-shadow blur 32px = a 16px blur */
    .am-shade-s { position: absolute; inset: 0; translate: 0 8px; background: rgb(0 0 0 / .3); }
    .am-fly-edge > path { fill: none; stroke: rgb(255 255 255 / .12); stroke-width: 1; }   /* drawn .5px inside the shape */
    .am-fly-shade { z-index: 99997; }
    .am-fly.am-fly-on, .am-fly-edge.am-fly-on, .am-fly-shade.am-fly-on { display: block; }
    .am-bar.am-skinned { background: transparent !important; border-color: transparent !important; box-shadow: none !important;
      backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
    .am-fly-in { position: absolute; box-sizing: border-box; padding: 8px 16px 9px; pointer-events: auto; }
    .am-fly .am-info { padding: 0; }
    .am-fly .am-track { position: relative; left: auto; right: auto; bottom: auto; margin: 0 0 8px; }
    .am-fly .am-time { display: block; margin: 0; }
    /* Full: the rail touches the window's edges when Floating is off */
    html.am-dock.am-side-full .am-bar { border-radius: 0; box-shadow: none; border-width: 0 1px 0 0; }
    html.am-dock.am-side-full.am-pos-right .am-bar { border-width: 0 0 0 1px; }

    /* the card: the expanded sidebar's bottom */
    .am-bar.am-card { display: flex; flex-direction: column; align-items: stretch; gap: 4px; padding: 10px;
      border-radius: calc(var(--am-art-r, 8px) + 10px); --am-s: min(var(--am-size, 1), 1.1); }   /* around the art's corners (its padding) */
    .am-ctop { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .am-ctop .am-info { padding-bottom: 0; min-width: 0; flex: 1; }
    .am-card .am-btn.am-lcd-btn { margin: 0; }
    .am-card > .am-track { position: relative; left: auto; right: auto; bottom: auto; margin: 2px 0; }
    .am-card > .am-left { justify-content: space-between; }
    .am-cbot { display: flex; align-items: center; justify-content: space-between; }
    .am-cbot > .am-right { gap: 2px; }
    .am-card .am-mode, .am-card .am-vol input, .am-card .am-vol-pct { display: none; }
    .am-card .am-btn { width: calc(30px * var(--am-s)); height: calc(30px * var(--am-s)); }

  `;

  const posStyle = el('style', null, document.head);
  let posNow = 'bottom', sideFallback = 0;
  html.classList.add('am-pos-bottom');
  const barEdge = () => {
    if (!bar.isConnected || bar.classList.contains('am-hidden')) return null;
    const r = bar.getBoundingClientRect();
    return posNow === 'bottom' ? { side: 'bottom', at: r.top } : posNow === 'top' ? { side: 'top', at: r.bottom }
      : posNow === 'left' ? { side: 'left', at: r.right } : { side: 'right', at: r.left };
  };
  const setVar = (n, k, v) => { if (n.style.getPropertyValue(k) !== v) n.style.setProperty(k, v); };
  const setClass = (c, on) => { if (html.classList.contains(c) !== on) html.classList.toggle(c, on); };
  const sideFits = () => vertForm !== 'rail' || bar.scrollHeight <= bar.clientHeight + 2;
  const placeBar = () => {
    const want = isMobile() ? 'bottom' : ['bottom', 'top', 'left', 'right'][settings.barPos] || 'bottom';
    const wantSide = want === 'left' || want === 'right';
    if (!wantSide || innerHeight >= sideFallback + SIDE_BACK) sideFallback = 0;
    const pos = wantSide && sideFallback ? 'bottom' : want;
    const side = pos === 'left' || pos === 'right';
    if (!side) vertForm = '';
    if (pos !== posNow) { html.classList.replace('am-pos-' + posNow, 'am-pos-' + pos); posNow = pos; }
    setClass('am-side', side);
    setClass('am-side-full', side);
    setClass('am-side-float', false);
    const dock = !settings.barFloat, gap = dock ? 0 : SIDE_GAP;
    let space = 0;
    if (side) {
      vertForm = 'rail';
      setVar(bar, '--am-vx', Math.round(pos === 'left' ? gap : innerWidth - RAIL_W - gap) + 'px');
      setVar(bar, '--am-vw', RAIL_W + 'px');
      setVar(bar, '--am-vy', gap + 'px');
      setVar(bar, '--am-vb', gap + 'px');
      space = RAIL_W + 2 * gap;
    }
    syncLayoutDom();
    const railH = side ? innerHeight - 2 * gap : 0;
    bar.classList.toggle('am-rshort', !!railH && railH < RAIL_SHORT);
    bar.classList.toggle('am-rshorter', !!railH && railH < RAIL_SHORTER);
    const aw = art.offsetWidth;
    if (side && aw && bar.clientWidth > aw) setVar(bar, '--am-rpad', ((bar.clientWidth - aw) / 2).toFixed(1) + 'px');
    if (side && !sideFits()) sideFallback = innerHeight;
    if (!side) {
      const h = bar.offsetHeight || 60;
      space = h + (dock ? 0 : pos === 'top' ? 16 : 20);
      if (pos === 'top') setVar(bar, '--am-top', (dock ? 0 : 8) + 'px');
    }
    // Spotify's whole app keeps clear of the bar
    const css = html.classList.contains('am-fs') || html.classList.contains('am-ah') ? '' :
      `${SP_GRID}, .Root__top-container { padding-${pos}: ${space}px !important; box-sizing: border-box !important; }`;
    if (posStyle.textContent !== css) posStyle.textContent = css;
    if (!railRaf) railSync();
  };
  addEventListener('resize', placeBar);
  placeBar();
  /* ---------- zen mode (sidebar entry "Zen") ---------- */
  // A black title-card screen that locks the music for a time picked before entering: the only controls are play /
  // pause, next (to skip a bad pick by Spotify), a sleep timer and a close button that stays locked until the time is up. Everything behind it is inert,
  // Spotify's hotkeys and the media keys for next / previous / seek are blocked. The end time is saved, so a reload goes
  // straight back into zen until it's over. "No limit" runs until closed, with close available from the start.
  // Power: while zen is up the page behind it isn't rendered at all (content-visibility), r1fy's main loop pauses, the
  // zen clock ticks once a second, and a playing music video drops to its lowest picture quality (audio is untouched).
  // The Zen group in the settings picks the layout, the two fonts, which parts show, and up to two lines of lyrics
  // (read from the Better Lyrics extension when it is installed). They apply the next time zen opens.
  const P_ZEN = 'M12 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 .9-2 2-2zm9 14v-2c-2.24 0-4.16-.96-5.6-2.68l-1.34-1.6A1.98 1.98 0 0 0 12.53 9h-1.05c-.59 0-1.15.26-1.53.71l-1.34 1.6C7.16 13.04 5.24 14 3 14v2c2.77 0 5.19-1.17 7-3.25V15l-3.88 1.55c-.67.27-1.12.93-1.12 1.66C5 19.2 5.8 20 6.79 20H9v-.5a2.5 2.5 0 0 1 2.5-2.5h3c.28 0 .5.22.5.5s-.22.5-.5.5h-3c-.83 0-1.5.67-1.5 1.5v.5h7.21c.99 0 1.79-.8 1.79-1.79 0-.73-.45-1.39-1.12-1.66L14 15v-2.25c1.81 2.08 4.23 3.25 7 3.25z';
  const ZEN_KEY = 'am-zen';                      // { until, start } (epoch ms) while a zen session runs; until 0 = no limit
  const ZEN_MIN_KEY = 'am-zen-mins';             // last picked length in minutes; 0 = no limit
  const ZEN_PRESETS = [15, 30, 45, 60];
  const ZEN_MAX_MIN = 600;
  const SLEEP_STEPS = [0, 15, 30, 45, 60, 90, 'end'];    // minutes; 'end' = pause when this song ends
  const ZEN_FADE_MS = 450;                       // fade to black; the text then cuts in hard, like a title card
  const ZEN_BLOCKED_ACTIONS = ['previoustrack', 'seekto', 'seekbackward', 'seekforward'];   // next stays allowed

  GUIDE.unshift({ label: 'Zen', tip: 'Zen mode: lock the music for a while', icon: P_ZEN, open: () => openZen() });

  /* fonts: a tall, tight, high-contrast heavy serif and a condensed bold grotesque. The condensed (wdth axis) serif is
     tried first, with a hairline stroke to thicken its thin strokes a little; if only a normal-width serif loads, the
     serif lines are squeezed with scaleX instead (--am-zsx). */
  const zenFontStyle = el('style');
  let zenFonts = null;
  const loadZenFonts = () => zenFonts || (zenFonts = (async () => {
    const get = async q => {
      try { const r = await fetch(`https://fonts.googleapis.com/css2?family=${q}&display=block`); return r.ok ? r.text() : null; }
      catch { return null; }
    };
    let css = '', serif = null, sx = .66, stroke = 0, wght = 800;
    for (const [q, fam, s, st, w] of [['Noto+Serif+Display:wdth,wght@62.5,900', 'Noto Serif Display', .92, .018, 900],
                                      ['Noto+Serif:wdth,wght@62.5,800', 'Noto Serif', .9, 0, 800],
                                      ['Noto+Serif:wght@800', 'Noto Serif', .66, 0, 800]]) {
      const t = await get(q);
      if (t) { css += t; serif = fam; sx = s; stroke = st; wght = w; break; }
    }
    let sans = null;
    for (const [q, fam] of [['Archivo:wdth,wght@62..125,700', 'Archivo'], ['Roboto+Condensed:wght@700', 'Roboto Condensed']]) {
      const t = await get(q);
      if (t) { css += t; sans = fam; break; }
    }
    zenFontStyle.textContent = css;
    document.head.append(zenFontStyle);
    html.style.setProperty('--am-zserif', `${serif ? `"${serif}", ` : ''}"Times New Roman", Times, serif`);
    html.style.setProperty('--am-zsans', `${sans ? `"${sans}", ` : ''}"Roboto Condensed", "Arial Narrow", Arial, sans-serif`);
    html.style.setProperty('--am-zsx', String(sx));
    html.style.setProperty('--am-zstroke', stroke + 'em');
    html.style.setProperty('--am-zwght', String(wght));
    try {
      await Promise.all([document.fonts.load(`${wght} 100px "${serif}"`), document.fonts.load(`700 100px "${sans}"`)]);
    } catch {}
  })());

  /* greeting (in place of a fixed header): good morning / afternoon / evening / night, with the account's first name
     when it can be found. The name comes from Spotify's account menu (if it was opened) or its account switcher data, and
     is remembered. */
  const ZEN_NAME_KEY = 'am-zen-name';
  let zenName = store.get(ZEN_NAME_KEY, '');
  const firstName = s => (s || '').trim().replace(/^@/, '').split(/\s+/)[0] || '';
  const findZenName = async () => {
    const u = tid('user-widget-link');
    const n = firstName(u && u.getAttribute('aria-label'));
    if (n && n !== zenName) { zenName = n; store.set(ZEN_NAME_KEY, n); }
  };
  const greeting = () => {
    const h = new Date().getHours();
    const part = h >= 5 && h < 12 ? 'MORNING' : h >= 12 && h < 17 ? 'AFTERNOON' : h >= 17 && h < 22 ? 'EVENING' : 'NIGHT';
    const g = zenName ? [`GOOD ${part},`, zenName.toUpperCase()] : ['GOOD', part];
    g[g.length - 1] = endWith(g[g.length - 1], settings.zenHeadEnd);
    return g;
  };
  // the punctuation picked for a line in the settings (1 full stop, 2 comma), unless it already ends in some
  const endWith = (s, k) => !s || !k || /[.,!?…;:]$/.test(s) ? s : s + (k === 1 ? '.' : ',');
  const setHead = head => {
    const g = greeting(), key = g.join('\n');
    if (head.dataset.text === key) return false;
    head.dataset.text = key;
    head.replaceChildren();
    g.forEach(t => zline(head, 'am-zserif', t));
    return true;
  };

  /* state */
  let zenEl = null;              // the overlay (setup screen or session)
  let zenMode = null;            // 'setup' | 'on'
  let zenUntil = 0;              // session end (epoch ms); 0 = no limit (close is always available)
  let zenStart = 0;              // session start (epoch ms), for the count-up clock of a no-limit session
  let zenTick = 0;
  let zenShown = '';             // title + artist on screen now, to refit only when the song changes
  let sleepIdx = 0, sleepAt = 0, sleepTitle = '', sleepSkip = false;
  const inerted = new Set();     // page elements we made inert
  let zenUi = {};                // the live session elements
  let zenPreview = false;        // opened from the tour: no limit, never saved, the tour stays on top

  const readZen = () => { try { return JSON.parse(store.get(ZEN_KEY, 'null')); } catch { return null; } };
  const zenMins = () => {
    const v = Math.round(Number(store.get(ZEN_MIN_KEY, 15)));
    return v === 0 ? 0 : clamp(v || 15, 1, ZEN_MAX_MIN);
  };
  const zenLocked = () => zenMode === 'on' && zenUntil > 0 && Date.now() < zenUntil;
  const fmtTime = ms => {
    const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
    const pad = n => String(n).padStart(2, '0');
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  // one line of title-card text: an inline-block span inside a nowrap line (the span is what gets squeezed)
  const zline = (parent, cls, text) => {
    const d = el('div', 'am-zl ' + cls, parent);
    const s = el('span', null, d);
    s.textContent = text;
    return s;
  };
  const zbtn = (parent, text, onClick, cls) => {
    const b = el('button', 'am-zbtn' + (cls ? ' ' + cls : ''), parent);
    b.textContent = text;
    b.addEventListener('click', e => { e.stopPropagation(); if (!b.disabled) onClick(b); });
    return b;
  };

  // words -> n lines of about the same length (greedy)
  const splitLines = (words, n) => {
    const total = words.join(' ').length, target = total / n, out = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? cur + ' ' + w : w;
      if (cur && out.length < n - 1 && next.length > target && Math.abs(next.length - target) > Math.abs(cur.length - target)) {
        out.push(cur); cur = w;
      } else cur = next;
    }
    out.push(cur);
    return out;
  };

  /* sizing: --zb is the base unit (about the size of a 10-letter title filling the width). The big lines are fitted to
     the width (never bigger than --zb, so a short title doesn't explode); a long title is split onto up to 3 lines when
     that makes it clearly bigger. The greeting is shrunk if a line would be wider than the card. If the whole card
     is too tall for the screen, everything shrinks and is fitted again. */
  const fitZen = () => {
    if (!zenEl) return;
    const c = zenEl.querySelector('.am-zc'), big = c && c.querySelector('.am-zbig'), head = c && c.querySelector('.am-zhead');
    if (!c || !big) return;
    // widescreen: title block top left over about two thirds of the width, the artist bottom right, empty space between
    // (like a 16:9 title card). Narrower screens (4:3, portrait): everything stacked and centered.
    const lay = settings.zenLayout;                    // 0 auto, 1 always wide, 2 always stacked
    const wide = lay === 1 || (lay !== 2 && innerWidth / innerHeight >= 1.45);
    zenEl.classList.toggle('am-zwide', wide);
    const sub = zenEl.querySelector('.am-zsub');
    if (sub && sub.parentNode !== (wide ? zenEl : c)) {
      if (wide) zenEl.append(sub);
      else c.insertBefore(sub, c.querySelector('.am-zclock'));      // back above the clock (null on the setup screen: last)
    }
    const subOn = !!sub && sub.getClientRects().length > 0;       // the artist can be hidden in the settings
    const lbox = zenUi.lyric && zenUi.lyric.parentNode === zenEl ? zenUi.lyric : null;   // under the title it's in the card
    const sx = parseFloat(getComputedStyle(zenEl).getPropertyValue('--zbx')) || .66;     // 1 when the title font isn't the serif
    const W = c.clientWidth, H = innerHeight;
    const widest = spans => Math.max(1, ...spans.map(s => s.offsetWidth * sx));
    let B = wide ? Math.min(W * .19, H * .21) : Math.min(W * .17, H * .19);
    for (let pass = 0; pass < 3; pass++) {
      zenEl.style.setProperty('--zb', B + 'px');
      if (head) {
        head.style.fontSize = '100px';
        head.style.fontSize = Math.min(B * .46, 100 * W / widest([...head.querySelectorAll('span')])) + 'px';
      }
      const words = (big.dataset.text || '').split(/\s+/).filter(Boolean);
      let best = null;
      for (let n = 1; n <= Math.min(3, Math.max(1, words.length)); n++) {
        const lines = splitLines(words.length ? words : [''], n);
        big.replaceChildren();
        big.style.fontSize = '100px';
        const spans = lines.map(t => zline(big, 'am-zserif', t));
        const size = Math.min(B, 100 * W / widest(spans));
        // one line unless it would be small; then more lines only when clearly bigger
        if (!best || size > best.size * 1.35) best = { lines, size };
        if (size >= B * (wide ? .8 : .6) || (n === 1 && lines[0].length <= 20)) break;   // short titles stay on one line
      }
      big.replaceChildren();
      best.lines.forEach(t => zline(big, 'am-zserif', t));
      big.style.fontSize = best.size + 'px';
      let ctlTop = zenUi.ctl ? zenUi.ctl.getBoundingClientRect().top : H;
      if (lbox) {
        // the lyric box (a fixed height, empty or not) sits just above the controls; the card stays above it, so a
        // new line never changes the size of the title. Widescreen: it stops short of the artist on the right.
        lbox.style.bottom = (H - ctlTop + Math.max(16, B * .22)) + 'px';
        lbox.style.right = '';
        if (wide && subOn) {
          const sr = sub.getBoundingClientRect();
          lbox.style.right = Math.max(0, innerWidth - sr.left + B * .3) + 'px';
        }
        ctlTop = lbox.getBoundingClientRect().top;
      }
      const h = c.offsetHeight;
      let room;
      if (wide) {
        // the block hangs from the top; it must stay above the controls, and above the artist where the two overlap
        const cr = c.getBoundingClientRect(), sr = subOn ? sub.getBoundingClientRect() : null;
        let bottom = ctlTop - 24;
        if (sr && sr.left < cr.right) bottom = Math.min(bottom, sr.top - B * .15);
        room = bottom - cr.top;
      } else {
        // the card is centered at 46% of the height: it must clear the top and stay above the controls
        room = Math.min(H * .92 - 32, (ctlTop - 24 - H * .46) * 2);
      }
      if (h <= room) break;
      B *= room / h * .98;
    }
  };

  /* the overlay */
  const zenShell = () => {
    const z = el('div', 'am-zen am-zen-black', document.body);
    z.classList.add('am-zbf-' + (['serif', 'sans', 'own'][settings.zenBigFont] || 'serif'),
                    'am-zsf-' + (['sans', 'serif', 'own'][settings.zenSmallFont] || 'sans'));
    z.tabIndex = -1;
    z.setAttribute('role', 'dialog');
    z.setAttribute('aria-modal', 'true');
    z.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
    return z;
  };
  // everything else on the page becomes inert (no clicks, no focus); re-checked every tick for new popups
  const inertPage = () => {
    for (const n of document.body.children) {
      if (n === zenEl || n === tourEl || n.inert || n.tagName === 'SCRIPT' || n.tagName === 'STYLE') continue;
      n.inert = true;
      inerted.add(n);
    }
  };
  const uninertPage = () => { for (const n of inerted) n.inert = false; inerted.clear(); };
  // show the card after the fade to black (hard cut in); from then on the page behind isn't rendered
  const cutIn = (z, delay) => setTimeout(() => {
    if (zenEl !== z) return;
    html.classList.add('am-zen-on');
    z.classList.remove('am-zen-black');
    fitZen();
  }, delay);

  // in the tour: straight to the session, with no lock and no setup screen (nobody gets locked out by trying it)
  const openZenPreview = () => {
    if (zenEl) return;
    closeMenu();
    closeSettings();
    zenPreview = true;
    startZen(0, Date.now());
  };
  const openZen = async () => {
    if (tourEl) { openZenPreview(); return; }
    if (zenEl) return;
    closeMenu();
    closeSettings();
    zenMode = 'setup';
    zenUi = {};
    const z = zenEl = zenShell();
    inertPage();
    const c = el('div', 'am-zc', z);
    setHead(el('div', 'am-zhead', c));
    const big = el('div', 'am-zbig', c);
    big.dataset.text = 'ZEN MODE';

    const lockRow = el('div', 'am-zsans am-zlock', c);
    el('span', null, lockRow).textContent = 'LOCK:';
    const inp = el('input', 'am-zinp', lockRow);
    Object.assign(inp, { type: 'text', inputMode: 'numeric', maxLength: 3, value: String(zenMins()) });
    inp.setAttribute('aria-label', 'Minutes');
    const unit = el('span', 'am-zunit', lockRow);
    unit.textContent = 'MIN';
    const pres = el('div', 'am-zpre', c);
    // 0 = no limit: shown as ∞, and the session can be closed at any time
    const setMins = m => {
      m = m === 0 ? 0 : clamp(Math.round(m) || 1, 1, ZEN_MAX_MIN);
      inp.value = m ? String(m) : '∞';
      unit.style.visibility = m ? '' : 'hidden';
      store.set(ZEN_MIN_KEY, String(m));
      preBtns.forEach(([b, p]) => b.classList.toggle('am-on', p === m));
    };
    const cur = () => +inp.value || 15;                // ∞ counts as 15 for − / +
    zbtn(pres, '−', () => setMins(cur() - 5), 'am-zstep').setAttribute('aria-label', '5 minutes less');
    const preBtns = ZEN_PRESETS.map(p => [zbtn(pres, String(p), () => setMins(p)), p]);
    zbtn(pres, '+', () => setMins(cur() + 5), 'am-zstep').setAttribute('aria-label', '5 minutes more');
    preBtns.push([zbtn(pres, 'NO LIMIT', () => setMins(0), 'am-znolimit'), 0]);
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/\D/g, ''); });
    inp.addEventListener('change', () => setMins(Math.max(1, +inp.value || 1)));
    setMins(zenMins());

    el('div', 'am-zsub', c).textContent = 'Stay with the music.';

    const ctl = zenUi.ctl = el('div', 'am-zctl', z);
    const begin = zbtn(ctl, 'BEGIN', () => {
      if (inp.value !== '∞') setMins(Math.max(1, +inp.value || 1));
      const m = zenMins(), now = Date.now();
      startZen(m ? now + m * 60000 : 0, now);
    }, 'am-zmain');
    zbtn(ctl, 'NOT NOW', () => closeZen());

    await Promise.all([loadZenFonts(), findZenName().then(() => setHead(z.querySelector('.am-zhead')))]);
    cutIn(z, dur(ZEN_FADE_MS));
    setTimeout(() => { if (zenEl === z) begin.focus({ preventScroll: true }); }, dur(ZEN_FADE_MS));
  };

  const startZen = async (until, start = Date.now()) => {
    zenUntil = until;
    zenStart = start;
    if (!zenPreview) store.set(ZEN_KEY, JSON.stringify({ until, start }));     // a reload brings it back
    const old = zenEl;
    zenMode = 'on';
    zenShown = '';
    zenUi = {};
    sleepIdx = 0; sleepAt = 0;
    const z = zenEl = zenShell();
    if (old) { z.classList.add('am-zen-now'); old.remove(); }        // from setup: straight to black, no fade
    inertPage();
    // parts turned off in the settings (hidden with CSS, so the fitting just sees nothing there)
    if (!settings.zenGreeting) z.classList.add('am-zno-head');
    if (!settings.zenAlbum) z.classList.add('am-zno-album');
    if (!settings.zenArtist) z.classList.add('am-zno-artist');
    if (!settings.zenClock) z.classList.add('am-zno-clock');
    const c = el('div', 'am-zc', z);
    zenUi.head = el('div', 'am-zhead', c);
    setHead(zenUi.head);
    zenUi.big = el('div', 'am-zbig', c);
    zenUi.album = el('div', 'am-zalbum', c);
    zenUi.sub = el('div', 'am-zsub', c);          // stacked layout: artist under the album (widescreen: bottom right)
    zenUi.clock = el('div', 'am-zclock', c);
    // lyrics: the line being sung (wraps to 2 rows at most) and, with "2 lines", the next one dimmed under it (1 row)
    if (settings.zenLyrics) {
      const under = settings.zenLyricsPos === 1;
      const box = zenUi.lyric = el('div', 'am-zlyric' + (under ? ' am-zlyric-in' : '') + (settings.zenLyrics === 2 ? ' am-zly2' : ''), under ? c : z);
      zenUi.lyCur = el('span', 'am-zly-cur', box);
      if (settings.zenLyrics === 2) zenUi.lyNext = el('span', 'am-zly-next', box);
    }
    lyr.vid = ''; lyr.sig = ''; lyr.staleSig = null;

    const ctl = zenUi.ctl = el('div', 'am-zctl', z);
    zenUi.play = zbtn(ctl, 'PAUSE', clickYt('PlayPause'));
    zenUi.next = zbtn(ctl, 'NEXT', zenNext);
    zenUi.sleep = zbtn(ctl, 'SLEEP: OFF', () => {
      sleepIdx = (sleepIdx + 1) % SLEEP_STEPS.length;
      const st = SLEEP_STEPS[sleepIdx];
      sleepAt = typeof st === 'number' && st ? Date.now() + st * 60000 : 0;
      sleepTitle = (navigator.mediaSession.metadata || {}).title || '';
      zenUpdate();
      zenSchedule();
    });
    zenUi.close = zbtn(ctl, 'CLOSE', () => { if (!zenLocked()) closeZen(); }, 'am-zclose');

    zenUpdate();
    zenSchedule();
    await loadZenFonts();
    if (!zenName) findZenName().then(() => { if (zenEl === z && setHead(zenUi.head)) fitZen(); });
    cutIn(z, dur(old ? 350 : ZEN_FADE_MS));
  };

  const closeZen = () => {
    if (!zenEl) return;
    const z = zenEl, wasOn = zenMode === 'on';
    zenEl = null; zenMode = null; zenUi = {}; zenPreview = false;
    clearTimeout(zenTick);
    sleepIdx = 0; sleepAt = 0;
    html.classList.remove('am-zen-on');
    uninertPage();
    if (wasOn) {
      store.set(ZEN_KEY, 'null');
      restoreMediaKeys();
      restoreQuality();
      restoreLyricsTab();
    }
    z.classList.add('am-zen-out');
    setTimeout(() => z.remove(), dur(400));
  };

  // media keys / OS media controls: next, previous and seeking do nothing while in zen (Spotify sets its handlers again
  // now and then, so they are cleared every tick). After zen they drive Spotify through our own hooks.
  // skipping is allowed; "sleep at the end of this song" then follows the new song instead of pausing on the skip
  const zenNext = () => {
    if (SLEEP_STEPS[sleepIdx] === 'end') sleepSkip = true;
    clickYt('Next')();
  };
  const blockMediaKeys = () => {
    for (const a of ZEN_BLOCKED_ACTIONS) try { navigator.mediaSession.setActionHandler(a, null); } catch {}
    try { navigator.mediaSession.setActionHandler('nexttrack', zenNext); } catch {}
  };
  const restoreMediaKeys = () => {
    const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch {} };
    set('nexttrack', clickYt('Next'));
    set('previoustrack', clickYt('Previous'));
    // the OS gives song times; seekSong() keeps them right when the video counts from an earlier song
    set('seekto', d => { if (d && Number.isFinite(d.seekTime)) seekSong(d.seekTime); });
    set('seekbackward', d => { const st = songTime(); if (st) seekSong(st.cur - ((d && d.seekOffset) || 10)); });
    set('seekforward', d => { const st = songTime(); if (st) seekSong(st.cur + ((d && d.seekOffset) || 10)); });
  };

  const zenAlbum = m => (m && m.album) || '';
  const restoreQuality = () => {}, lowerQuality = () => {}, restoreLyricsTab = () => {};

  const LYRIC_LEAD = 0, lyr = {};
  const hasBetterLyrics = () => false, selectLyricsTab = () => {}, currentLyric = () => null;

  /* "Smooth lyrics": the old line drifts up and fades out (a copy of it, so the new text can go in right away), the
     new one comes up into place. With 2 lines the next line is already on screen, so it slides up from where it was
     and brightens; the line after it fades in below. Only opacity and translate move (cheap for the browser). */
  const LYRIC_MOVE_MS = 420, LYRIC_EASE = 'cubic-bezier(.2, .8, .2, 1)';
  const lyricMove = (curTxt, nextTxt) => {
    const box = zenUi.lyric, c = zenUi.lyCur, n = zenUi.lyNext;
    const curChanged = c.textContent !== curTxt;
    const fromNext = curChanged && !!n && !!curTxt && n.textContent === curTxt;
    const nextTop = n ? n.offsetTop : 0;
    if (curChanged && c.textContent) {
      const ghost = c.cloneNode(true);
      ghost.classList.add('am-zly-ghost');
      Object.assign(ghost.style, { left: c.offsetLeft + 'px', top: c.offsetTop + 'px', width: c.offsetWidth + 'px' });
      box.append(ghost);
      const a = ghost.animate([{ opacity: .85, translate: '0 0' }, { opacity: 0, translate: '0 -.6em' }],
        { duration: dur(LYRIC_MOVE_MS), easing: LYRIC_EASE });
      a.onfinish = a.oncancel = () => ghost.remove();
    }
    const nextChanged = !!n && n.textContent !== nextTxt;
    c.textContent = curTxt;
    if (n) n.textContent = nextTxt;
    if (curChanged && curTxt) {
      c.animate(fromNext
        ? [{ opacity: .35, translate: `0 ${nextTop - c.offsetTop}px` }, { opacity: .85, translate: '0 0' }]
        : [{ opacity: 0, translate: '0 .5em' }, { opacity: .85, translate: '0 0' }],
        { duration: dur(LYRIC_MOVE_MS), easing: LYRIC_EASE });
    }
    if (nextChanged && nextTxt) {
      n.animate([{ opacity: 0, translate: '0 .5em' }, { opacity: .35, translate: '0 0' }],
        { duration: dur(LYRIC_MOVE_MS), easing: LYRIC_EASE, delay: dur(90), fill: 'backwards' });
    }
  };

  // the zen loop: once a second, just after each whole second so the clock never skips or doubles; every 250ms near
  // the end of a song while "sleep at the end of this song" is set (it pauses in the last 0.6s)
  const zenSchedule = () => {
    clearTimeout(zenTick);
    if (zenMode !== 'on') return;
    const v = video();
    const st = songTime();
    const nearEnd = SLEEP_STEPS[sleepIdx] === 'end' && st && st.dur - st.cur < 2;
    let wait = nearEnd ? 250 : 1000 - Date.now() % 1000 + 5;
    // a lyric line: wake right when the next one starts (not more often than that)
    if (zenUi.lyricNext && v && st && !v.paused && !document.hidden) {
      const ms = (zenUi.lyricNext - LYRIC_LEAD - st.cur) / (v.playbackRate || 1) * 1000 + 15;
      if (ms > 0) wait = Math.min(wait, Math.max(40, ms));
    }
    zenTick = setTimeout(() => { zenUpdate(); zenSchedule(); }, wait);
  };

  const zenUpdate = () => {
    if (zenMode !== 'on' || !zenUi.big) return;
    const now = Date.now(), noLimit = !zenUntil, left = zenUntil - now, locked = !noLimit && left > 0;
    const shownNow = !document.hidden;              // a hidden tab only needs the sleep timer and the key blocking
    blockMediaKeys();
    lowerQuality();
    if (shownNow) inertPage();

    // song
    const m = navigator.mediaSession.metadata;
    const t = (m && m.title) || '';
    const v = video();
    if (shownNow) {
      const a = (m && m.artist) || '', al = zenAlbum(m);
      const headChanged = setHead(zenUi.head);
      if (t + '\n' + a + '\n' + al !== zenShown || headChanged) {
        zenShown = t + '\n' + a + '\n' + al;
        // the album under the title (left out when there's none, or it's just the title again)
        zenUi.album.textContent = al && al.trim().toLowerCase() !== t.trim().toLowerCase() ? endWith(al.trim(), settings.zenAlbumEnd) : '';
        const clean = t.replace(/\s*[([][^)\]]*[)\]]/g, '').trim() || t;    // "(feat. …)", "[Official Video]" off the big line
        zenUi.big.dataset.text = clean ? endWith(clean.toUpperCase(), settings.zenTitleEnd) : 'SILENCE';
        // the artist ends with a full stop by default, like a title card line
        const who = a || 'Unknown artist';
        zenUi.sub.textContent = !t ? 'Nothing is playing.' : endWith(who, settings.zenDot);
        fitZen();
      }

      // lock
      zenUi.clock.textContent = noLimit ? `ZEN:${fmtTime(now - zenStart)}` : locked ? `LOCKED:${fmtTime(left)}` : 'UNLOCKED:';
      zenUi.close.disabled = locked;
      zenUi.close.textContent = locked ? 'CLOSE · LOCKED' : 'CLOSE';
      zenUi.close.title = locked ? `Unlocks in ${fmtTime(left)}` : 'Leave zen mode';
      zenUi.close.classList.toggle('am-on', !locked);

      // lyric line: a hard cut to the new line like the rest of the card, or (setting "Smooth lyrics") a slide
      if (zenUi.lyric) {
        const on = hasBetterLyrics();
        if (on) selectLyricsTab();
        const cur = on && v ? currentLyric(v) : null;
        const curTxt = cur ? cur.text : '', nextTxt = cur ? cur.nextText : '';
        if (zenUi.lyCur.textContent !== curTxt || (zenUi.lyNext && zenUi.lyNext.textContent !== nextTxt)) {
          if (settings.zenLyricsSmooth && !reduceMotion.matches) lyricMove(curTxt, nextTxt);
          else {
            zenUi.lyCur.textContent = curTxt;
            if (zenUi.lyNext) zenUi.lyNext.textContent = nextTxt;
          }
        }
        zenUi.lyricNext = cur ? cur.next : 0;
      }

      // play / pause
      zenUi.play.textContent = !v || v.paused ? 'PLAY' : 'PAUSE';
      zenUi.play.disabled = !t;
      zenUi.next.disabled = !t;
    }

    // sleep timer
    const st = SLEEP_STEPS[sleepIdx], song = st === 'end' ? songTime() : null;
    if (st === 'end' && v) {
      const changed = sleepTitle && t && t !== sleepTitle;
      if (changed && sleepSkip) { sleepTitle = t; sleepSkip = false; }
      else if (changed || (song && song.cur >= song.dur - .6)) { v.pause(); sleepIdx = 0; }
    } else if (sleepAt && now >= sleepAt) {
      if (v && !v.paused) v.pause();
      sleepIdx = 0; sleepAt = 0;
    }
    if (!shownNow) { zenUi.lyricNext = 0; return; }
    const st2 = SLEEP_STEPS[sleepIdx];
    zenUi.sleep.textContent = !st2 ? 'SLEEP: OFF' : st2 === 'end' ? 'SLEEP: END OF SONG' : `SLEEP:${fmtTime(sleepAt - now)}`;
    zenUi.sleep.classList.toggle('am-on', !!st2);
  };

  // keys: nothing reaches Spotify while the overlay is up. Space / K play-pause and Shift+N skips in a session; Escape leaves the setup
  // screen, or the session once it's unlocked; Enter in the minutes box begins.
  const zenKeys = e => {
    if (!zenEl || zenPreview && tourEl) return;          // the tour's keys (tour.js): Esc ends both
    e.stopImmediatePropagation();
    if (e.type !== 'keydown') return;
    const inInput = e.target && e.target.tagName === 'INPUT';
    if (e.key === 'Escape') { e.preventDefault(); if (zenMode === 'setup' || !zenLocked()) closeZen(); return; }
    if (zenMode === 'setup') {
      if (inInput && e.key === 'Enter') { e.preventDefault(); zenEl.querySelector('.am-zmain').click(); }
      return;
    }
    if (e.key.toLowerCase() === 'n' && e.shiftKey) { e.preventDefault(); if (!zenUi.next.disabled) zenNext(); return; }
    if ((e.key === ' ' && !(e.target && e.target.tagName === 'BUTTON')) || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!zenUi.play.disabled) zenUi.play.click();
    }
  };
  for (const type of ['keydown', 'keyup', 'keypress']) addEventListener(type, zenKeys, true);
  // keep focus inside
  const zenFocus = e => { if (zenEl && !zenEl.contains(e.target) && !(tourEl && tourEl.contains(e.target))) zenEl.focus({ preventScroll: true }); };
  addEventListener('focusin', zenFocus, true);
  const zenResize = () => fitZen();
  addEventListener('resize', zenResize);
  const zenVisible = () => { if (!document.hidden && zenMode === 'on') zenUpdate(); };
  document.addEventListener('visibilitychange', zenVisible);

  const zenStyle = el('style', null, document.head);
  zenStyle.textContent = `
    .am-zen { position: fixed; inset: 0; z-index: 2147483000; background: #000 !important; color: #fff; outline: none;
      overflow: hidden; user-select: none; -webkit-user-select: none; animation: am-zen-in ${ZEN_FADE_MS}ms ease-out;
      -webkit-font-smoothing: antialiased; --zx: max(16px, 8vw); --zb: 120px;
      /* fonts (settings: Title font / Text font). Big lines: family, weight, stretch, squeeze (scaleX), stroke */
      --zbf: var(--am-zserif, "Times New Roman", Times, serif); --zbw: var(--am-zwght, 800); --zbs: 62.5%;
      --zbx: var(--am-zsx, .66); --zbk: var(--am-zstroke, 0em);
      --zsf: var(--am-zsans, "Roboto Condensed", "Arial Narrow", Arial, sans-serif); --zsw: 700; --zss: 72%; }
    .am-zen.am-zbf-sans { --zbf: var(--am-zsans, "Roboto Condensed", "Arial Narrow", Arial, sans-serif); --zbw: 700;
      --zbs: 62.5%; --zbx: 1; --zbk: 0em; }
    .am-zen.am-zbf-own { --zbf: var(--am-font, system-ui, sans-serif); --zbw: 800; --zbs: normal; --zbx: 1; --zbk: 0em; }
    .am-zen.am-zsf-serif { --zsf: var(--am-zserif, "Times New Roman", Times, serif); --zsw: var(--am-zwght, 800); --zss: 62.5%; }
    .am-zen.am-zsf-own { --zsf: var(--am-font, system-ui, sans-serif); --zsw: 700; --zss: normal; }
    .am-zno-head .am-zhead, .am-zno-album .am-zalbum, .am-zno-artist .am-zsub, .am-zno-clock .am-zclock { display: none !important; }
    .am-zen.am-zen-now { animation: none; }
    .am-zen.am-zen-out { opacity: 0; transition: opacity .35s ease; pointer-events: none; }
    @keyframes am-zen-in { from { opacity: 0; } }
    .am-zen.am-zen-black .am-zc, .am-zen.am-zen-black .am-zctl { visibility: hidden; }
    /* power: nothing behind zen is styled, laid out or painted (GIF backgrounds, blur, the video's picture...);
       the elements stay in the page, so playback and Spotify's state carry on */
    html.am-zen-on body > :not(.am-zen, .am-tour) { content-visibility: hidden !important; }

    .am-zc { position: absolute; left: var(--zx); right: var(--zx); top: 46%; translate: 0 -50%; }
    .am-zl { white-space: nowrap; }
    .am-zl > span { display: inline-block; transform-origin: 0 50%; }
    .am-zserif > span { font-family: var(--zbf); font-weight: var(--zbw);
      font-stretch: var(--zbs); letter-spacing: -.012em; transform: scaleX(var(--zbx));
      -webkit-text-stroke: var(--zbk) #fff; paint-order: stroke fill; }
    .am-zhead { font-size: calc(var(--zb) * .46); line-height: .9; }
    .am-zbig { line-height: .92; margin-top: .03em; }
    .am-zsans { font-size: calc(var(--zb) * .3); line-height: 1; margin-top: calc(var(--zb) * .2);
      font-variant-numeric: tabular-nums; white-space: nowrap; }
    /* the album under the title: condensed grotesque, smaller than the title, wraps */
    .am-zalbum { font-size: calc(var(--zb) * .17); line-height: 1.04; margin-top: calc(var(--zb) * .14);
      white-space: normal; overflow-wrap: anywhere; text-wrap: balance; }
    .am-zalbum:empty { display: none; }
    /* the lock countdown: small and quiet, so it doesn't pull the eye */
    .am-zclock { font-size: clamp(14px, 1.3vw, 19px); line-height: 1; margin-top: calc(var(--zb) * .16);
      opacity: .5; letter-spacing: .02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
    /* the artist (or a line of text) under the clock: same grotesque, a little smaller, wraps */
    .am-zsub { font-size: calc(var(--zb) * .27); line-height: 1.08; margin-top: calc(var(--zb) * .07);
      white-space: normal; overflow-wrap: anywhere; text-wrap: balance; max-width: 100%; }

    /* the lyric line: a box two lines high above the controls (placed by fitZen), the text sits on its bottom */
    .am-zlyric { position: absolute; left: var(--zx); right: var(--zx); display: flex; flex-direction: column;
      justify-content: flex-end; font-size: max(16px, calc(var(--zb) * .2)); line-height: 1.1; height: 2.2em; }
    .am-zlyric.am-zly2 { height: 3.3em; }
    .am-zlyric > span { flex-shrink: 0; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
      line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; text-wrap: balance; }
    .am-zly-cur { opacity: .85; min-height: 1.1em; }
    .am-zlyric > .am-zly-next { -webkit-line-clamp: 1; line-clamp: 1; opacity: .35; }
    /* "Under title": in the card, after the clock, its rows kept at a fixed height so the card doesn't jump */
    .am-zlyric.am-zlyric-in { position: relative; inset: auto; justify-content: flex-start; margin-top: calc(var(--zb) * .16); }
    .am-zlyric > .am-zly-ghost { position: absolute; margin: 0; pointer-events: none; }
    .am-zen-black .am-zlyric { visibility: hidden; }

    .am-zlock { display: flex; align-items: baseline; gap: .18em; }
    .am-zinp { all: unset; width: 2.3ch; text-align: center; font-size: 1em; color: #fff; cursor: text;
      border-bottom: .07em solid rgb(255 255 255 / .35); font-variant-numeric: tabular-nums; }
    .am-zinp:focus { border-bottom-color: #fff; }
    .am-zunit { margin-left: .1em; }
    .am-zpre { display: flex; flex-wrap: wrap; gap: .3em .9em; margin-top: calc(var(--zb) * .12);
      font-size: max(15px, calc(var(--zb) * .14)); }

    .am-zctl { position: absolute; left: var(--zx); right: var(--zx); bottom: max(20px, 6vh); display: flex; flex-wrap: wrap;
      gap: .5em 2.2em; font-size: clamp(14px, 1.5vw, 21px); }
    .am-zbtn { all: unset; cursor: pointer; color: #fff; opacity: .55; font-size: inherit; line-height: 1.2;
      font-variant-numeric: tabular-nums; transition: opacity .15s; }
    .am-zbtn:hover, .am-zbtn:focus-visible, .am-zbtn.am-on { opacity: 1; }
    .am-zbtn:focus-visible { text-decoration: underline; text-underline-offset: .2em; }
    .am-zbtn.am-zmain { opacity: 1; }
    .am-zbtn:disabled { opacity: .22; cursor: not-allowed; }
    .am-zstep { padding: 0 .2em; }
    .am-znolimit { margin-left: .4em; }
    /* after the all: unset resets above */
    .am-zsans, .am-zsub, .am-zalbum, .am-zclock, .am-zlyric, .am-zbtn, .am-zinp { font-family: var(--zsf);
      font-weight: var(--zsw); font-stretch: var(--zss); letter-spacing: -.01em; }

    /* widescreen layout */
    .am-zen.am-zwide { --zx: max(16px, 6vw); }
    .am-zwide .am-zc { top: 13vh; translate: none; right: auto; width: 64vw; }
    .am-zwide .am-zc > .am-zsans { font-size: calc(var(--zb) * .5); margin-top: calc(var(--zb) * .07); }
    .am-zwide .am-zalbum { font-size: calc(var(--zb) * .2); margin-top: calc(var(--zb) * .1); }
    .am-zwide .am-zpre { margin-top: calc(var(--zb) * .16); }
    .am-zwide > .am-zsub { position: absolute; right: var(--zx); bottom: 22vh; max-width: 46vw; margin: 0; text-align: right;
      font-family: var(--zbf); font-weight: var(--zbw); font-stretch: var(--zbs);
      -webkit-text-stroke: var(--zbk) #fff; paint-order: stroke fill;
      font-size: calc(var(--zb) * .38); line-height: .98; letter-spacing: -.01em; }
    .am-zen-black > .am-zsub { visibility: hidden; }

    @media (prefers-reduced-motion: reduce) { .am-zen { animation: none; } .am-zen.am-zen-out { transition: none; } }
  `;

  // undo everything (for amOff)
  const zenOff = () => {
    clearTimeout(zenTick);
    if (zenEl) zenEl.remove();
    if (zenMode === 'on') { restoreQuality(); restoreLyricsTab(); }
    zenEl = null; zenMode = null;
    html.classList.remove('am-zen-on');
    uninertPage();
    document.removeEventListener('visibilitychange', zenVisible);
    for (const type of ['keydown', 'keyup', 'keypress']) removeEventListener(type, zenKeys, true);
    removeEventListener('focusin', zenFocus, true);
    removeEventListener('resize', zenResize);
    zenStyle.remove();
    zenFontStyle.remove();
    html.style.removeProperty('--am-zserif');
    for (const v of ['--am-zsx', '--am-zsans', '--am-zstroke', '--am-zwght']) html.style.removeProperty(v);
  };
  window.amZen = openZen;

  // a session that was running when the page was reloaded comes straight back. Called at the very end (sync-loop.js):
  // zen looks at the tour, the menus and the bar, and none of those are there yet at this point
  const resumeZen = () => {
    const z = readZen();
    if (z && (z.until === 0 || z.until > Date.now())) startZen(z.until, z.start || Date.now());
  };
  /* ---------- vinyl: the player page art as a big spinning record, centered on the left edge ---------- */
  // A layer inside the player page's main panel (so it opens / closes with the page). Its center sits on the screen's
  // left edge and it is cut only by the screen edges, so the right half of the record shows. Only the art turns (one
  // composited layer, cheap); the grooves and the light on top stay still, as on a real turntable.
  // Not in video mode (the video is the point there) and not on phones (other layout).
  const vinylBox = el('div', 'am-vinyl');
  const vinylDisc = el('div', 'am-vinyl-disc', vinylBox);
  const vinylArt = el('img', 'am-vinyl-art', vinylDisc);
  vinylArt.alt = '';
  vinylArt.decoding = 'async';
  el('div', 'am-vinyl-grooves', vinylDisc);
  el('div', 'am-vinyl-shine', vinylDisc);
  el('div', 'am-vinyl-hole', vinylDisc);
  let vinylSrc = '';

  const vinylStyle = el('style', null, document.head);
  vinylStyle.textContent = `
    html.am-vinyl-on .am-pp { position: relative; isolation: isolate; }
    html.am-vinyl-on .am-vinyl-unclip { overflow: visible !important; contain: none !important; clip-path: none !important; }
    html.am-vinyl-on .am-pp-art { display: none; }
    /* the box covers the whole window (placed from the panel's position), so the record is cut at the screen edges */
    .am-vinyl { position: absolute; left: var(--am-vbx, 0); top: var(--am-vby, 0); width: 100vw; height: 100vh;
      overflow: hidden; pointer-events: none; display: none; }
    html.am-vinyl-on .am-vinyl { display: block; }
    /* player page closed (after its close animation): not drawn, so the spin stops too */
    html.am-vinyl-on.am-vinyl-away .am-vinyl { display: none; }
    .am-vinyl-disc { --r: var(--am-vr, 40vh); position: absolute; left: calc(var(--am-vcx, 0px) - var(--r)); top: calc(var(--am-vcy, 50vh) - var(--r));
      width: calc(var(--r) * 2); height: calc(var(--r) * 2); border-radius: 50%; overflow: hidden; background: #111;
      box-shadow: 0 0 0 1px rgb(255 255 255 / .06), 0 30px 80px rgb(0 0 0 / .55); }
    .am-vinyl-art { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 50%;
      opacity: 0; transition: opacity .5s ease; will-change: transform;
      animation: am-vinyl-spin var(--am-vinyl-dur, 40s) linear infinite; }
    .am-vinyl-art.am-ready { opacity: 1; }
    html.am-vinyl-paused .am-vinyl-art { animation-play-state: paused; }
    @keyframes am-vinyl-spin { to { transform: rotate(360deg); } }
    /* fine grooves, a darker outer band, the edge of the label and a lead-out ring */
    .am-vinyl-grooves { position: absolute; inset: 0; border-radius: 50%;
      background:
        radial-gradient(circle, transparent 33.6%, rgb(0 0 0 / .45) 34%, transparent 34.6%),
        radial-gradient(circle, transparent 37%, rgb(0 0 0 / .25) 37.4%, transparent 38%),
        radial-gradient(circle, transparent 94%, rgb(0 0 0 / .35) 96%, rgb(0 0 0 / .6) 100%),
        repeating-radial-gradient(circle, rgb(0 0 0 / 0) 0 3px, rgb(0 0 0 / .09) 3px 4px); }
    /* the light: two soft wedges, fixed while the record turns */
    .am-vinyl-shine { position: absolute; inset: 0; border-radius: 50%; mix-blend-mode: soft-light;
      background: conic-gradient(from 20deg, transparent 0deg, rgb(255 255 255 / .55) 18deg, transparent 40deg,
        transparent 180deg, rgb(255 255 255 / .4) 198deg, transparent 220deg); }
    .am-vinyl-hole { position: absolute; left: 50%; top: 50%; width: 3%; height: 3%; translate: -50% -50%; border-radius: 50%;
      background: #0b0b0b; box-shadow: 0 0 0 2px rgb(255 255 255 / .12), inset 0 2px 4px rgb(0 0 0 / .8); }
    @media (prefers-reduced-motion: reduce) { .am-vinyl-art { animation: none; } }
  `;
  vinylArt.addEventListener('load', () => vinylArt.classList.add('am-ready'));

  let vinylLast = null;
  const vinylPage = open => { if (open && vinylLast) syncVinyl(...vinylLast); };
  const syncVinyl = (src, paused) => {
    vinylLast = [src, paused];
    const on = !!settings.vinyl && ppOpen && !!src && !isMobile();
    html.classList.toggle('am-vinyl-on', on);
    html.classList.toggle('am-vinyl-paused', !!paused);
    if (!on) return;
    const big = hqSpotify(src);
    if (big !== vinylSrc) { vinylSrc = big; vinylArt.classList.remove('am-ready'); vinylArt.src = big; }
    if (vinylBox.parentNode !== ppEl) ppBg.after(vinylBox);
    vinylBox.style.setProperty('--am-vcy', innerHeight / 2 + 'px');
    vinylBox.style.setProperty('--am-vr', Math.min(innerHeight * .42, innerWidth * .24) + 'px');
  };
  const vinylOff = () => { vinylBox.remove(); vinylStyle.remove(); html.classList.remove('am-vinyl-on', 'am-vinyl-paused'); };
  /* ---------- art circle: a blurred, spinning copy of the art grows in a circle behind the player page ---------- */
  const acBox = el('div', 'am-circle');
  const acImg = el('img', null, acBox);
  acImg.alt = '';
  let acSrc = '';
  const acStyle = el('style', null, document.head);
  acStyle.textContent = `
    .am-circle { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
    .am-circle img { position: absolute; left: 50%; top: 50%; width: 150vmax; height: 150vmax; margin: -75vmax 0 0 -75vmax; object-fit: cover;
      filter: blur(${CIRCLE_BLUR}px) brightness(.55) saturate(150%); animation: am-ac-spin ${CIRCLE_SPIN_S}s linear infinite; }
    @keyframes am-ac-spin { to { rotate: 360deg; } }
  `;
  const circleOpen = () => {
    if (!settings.artCircle || !acSrc) { acBox.remove(); return; }
    acImg.src = acSrc;
    ppBg.after(acBox);
    if (!reduceMotion.matches) {
      const r = bar.getBoundingClientRect(), at = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
      acBox.animate([{ clipPath: `circle(0px at ${at})` }, { clipPath: `circle(150vmax at ${at})` }],
        { duration: dur(CIRCLE_GROW_MS), delay: dur(CIRCLE_DELAY_MS), easing: ANIM_EASE, fill: 'backwards' });
    }
  };
  const circleClose = () => {};
  const syncCircle = src => {
    if (src === acSrc && !!acBox.isConnected === !!(settings.artCircle && ppOpen)) return;
    acSrc = src;
    if (!ppOpen) return;
    if (settings.artCircle && src) { acImg.src = src; if (!acBox.isConnected) ppBg.after(acBox); } else acBox.remove();
  };
  const circleOff = () => { acBox.remove(); acStyle.remove(); };
  /* ---------- high-quality art (Bar & menus > Art, off by default) ---------- */
  // Spotify's pictures come in fixed sizes, told apart by the start of the id (i.scdn.co/image/...): the small ones
  // are asked for again as the 640 one.
  // The bigger picture is loaded first and only then put in, so nothing flashes or goes blank. The results are kept
  // (small address -> big one, or '' when there is none), so each picture is asked for once.
  // Only pictures on screen: the player page, the queue, and the song rows and cards of the page.
  const HQ_MAX = 1200, HQ_CACHE = 600, HQ_PER_TICK = 40;
  const hqCache = new Map(), hqPending = new Set();
  const hqSize = px => Math.min(HQ_MAX, Math.max(120, Math.ceil(px * (devicePixelRatio || 1) / 60) * 60));
  // i.scdn.co/image/ab67616d00004851... (64), ...1e02... (300), ...b273... (640); artist pictures the same way
  const hqSpotify = src => String(src || '').replace(/(\/image\/ab67616d0000)(4851|1e02)/, '$1b273')
    .replace(/(\/image\/ab676161)(0000f178|00005174)/, '$10000e5eb');
  const hqCandidates = src => { const big = hqSpotify(src); return big !== src ? [big] : []; };
  const hqLoad = (src, cands) => {
    if (!cands.length) { hqCache.set(src, ''); return; }
    hqPending.add(src);
    const done = big => {
      hqPending.delete(src);
      if (hqCache.size >= HQ_CACHE) hqCache.delete(hqCache.keys().next().value);
      hqCache.set(src, big);
    };
    const next = i => {
      if (i >= cands.length) { done(''); return; }
      const im = new Image();
      im.onload = () => { if (im.naturalWidth <= 120) next(i + 1); else done(cands[i]); };   // 120 x 90: the "missing" picture
      im.onerror = () => next(i + 1);
      im.src = cands[i];
    };
    next(0);
  };
  // the address to show for src at px wide: the big one once it has loaded, else src (and the loading starts)
  const hqFor = (src, px) => {
    if (!settings.hqArt || !src) return src;
    if (hqCache.has(src)) return hqCache.get(src) || src;
    if (!hqPending.has(src)) hqLoad(src, hqCandidates(src, px));
    return src;
  };
  const HQ_IMGS = '.am-pp-art, [data-testid="cover-art-image"], img[src*="i.scdn.co/image/"]';
  // which of those pictures are on screen: an IntersectionObserver keeps the set, so only those are measured (not
  // every row picture of a long page, each second). It starts over every 10 calls: pictures Spotify threw away aren't kept
  const hqVisible = new Set();
  let hqSeen = new WeakSet(), hqCalls = 0;
  const hqIO = new IntersectionObserver(entries => {
    for (const e of entries) { if (e.isIntersecting) hqVisible.add(e.target); else hqVisible.delete(e.target); }
  });
  const hqReset = () => { hqIO.disconnect(); hqVisible.clear(); hqSeen = new WeakSet(); };
  const syncHqArt = () => {
    if (!settings.hqArt) { if (hqCalls) { hqReset(); hqCalls = 0; } return; }
    if (++hqCalls % 10 === 0) hqReset();
    for (const img of document.querySelectorAll(HQ_IMGS)) if (!hqSeen.has(img)) { hqSeen.add(img); hqIO.observe(img); }
    let n = 0;
    for (const img of hqVisible) {
      if (!img.isConnected) { hqVisible.delete(img); continue; }
      const src = img.getAttribute('src') || '';
      if (!/^https:/.test(src)) continue;
      const r = img.getBoundingClientRect();
      if (r.width < 24) continue;
      const big = hqFor(src, Math.max(r.width, r.height));
      if (big !== src) {
        if (img.hasAttribute('srcset')) img.removeAttribute('srcset');   // a srcset would win over the new src
        img.src = big;
      }
      if (++n >= HQ_PER_TICK) break;
    }
  };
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
  /* ---------- tour: a guided walk through every feature, on the real page ---------- */
  // Who sees what: the tiles come up on every page load until "Don't show this again" (am-tour-hide) is ticked. Each
  // step has an id, and the ids already offered are kept (localStorage "am-tour-seen"): steps added since then are
  // shown as "What's new".
  // Start runs only the basics (basic: true); each tile runs its chapter; every run ends back on the tiles, where Start
  // becomes "Start listening". The steps shown are kept (am-tour-done: ticks on the tiles); once every part is done,
  // "Don't show this again" (am-tour-hide) ticks itself. Until then the settings show a hint (tourHint).
  // Settings > Misc > Updates opens the tiles any time.
  // Console: amTour() the full tour, amTour('0.1.0') as an update from that version would show it.
  // It starts on a page of tiles, one per chapter. In a step, the parts pointed at are cut out of the dark cover and
  // stay live: the user clicks, drags and points at the real bar and settings and sees the change. Everything else is
  // under the cover. A step can ask for something to try (try.done() turns it green), carry its own controls
  // (controls(box)), or wait for a song (the "play" step comes first while nothing is loaded and moves on by itself).
  // This file is before changelog.js and keys.js in SECTIONS: its key listener must come before theirs, so anything
  // from a later file is only used inside functions.
  const TOUR_SEEN_KEY = 'am-tour-seen';
  const TOUR_FRESH_KEY = 'am-tour-fresh';      // '1': this browser had no r1fy before the tour, so nothing is "new" to it
  const TOUR_FULL_KEY = 'am-tour-full';       // '1': the whole tour was done or skipped once; before that, every step is shown
  const TOUR_FIRST = '0.1.0';                  // the first version with the tour: an update from before it shows everything
  const TOUR_WAIT_MS = 2500;
  const TOUR_DONE_KEY = 'am-tour-done';       // ids of the steps shown so far: the ticks on the tiles
  const TOUR_HIDE_KEY = 'am-tour-hide';       // '1': "Don't show this again" (ticked by hand, or by going through every part)
  const TOUR_HINT_KEY = 'am-tour-nohint';     // '1': the hint in the settings ("finish the tour") told never to come back
  const TOUR_KEYS_KEY = 'am-tour-keys';        // '1': the arrow keys were used, so the hint under the card is gone                   // after the page loads
  // worked out now, before any file below writes its own keys
  const tourFresh = store.get(TOUR_SEEN_KEY, null) === null && (store.get(TOUR_FRESH_KEY, '') === '1' ||
    ['am-settings', 'am-look', 'am-seen-version'].every(k => store.get(k, null) === null));
  if (tourFresh) store.set(TOUR_FRESH_KEY, '1');

  // the shortcut of an action (keys.js), as text; '' when it has none
  const tourKey = id => {
    const a = ACTIONS.find(x => x.id === id);
    return a && keyOf(a) ? showCombo(keyOf(a)) : '';
  };
  // our sidebar entry with that label. Spotify keeps the other sidebar (expanded or collapsed) too, partly off-screen:
  // the one most on screen wins
  const tourGuide = label => {
    let best = null, most = 0;
    for (const g of document.querySelectorAll('.am-guide')) {
      const t = g.querySelector('.am-guide-title');
      if (!t || t.textContent !== label) continue;
      const r = g.getBoundingClientRect();
      const seen = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (seen > most && getComputedStyle(g).visibility !== 'hidden') { most = seen; best = g; }
    }
    return best;
  };
  // a part of the gradient maker's panel: its heading and its card
  const tourGmPart = label => {
    if (!gmEl) return [];
    const head = [...gmEl.querySelectorAll('.am-set-group')].find(n => n.textContent.trim() === label);
    return head ? [head, head.nextElementSibling] : [];
  };
  // the gradient maker for a step: opened if it isn't, its panel scrolled to that part
  // the maker's Apply, once something was painted: cut out with the step so it can be pressed
  const tourGmApply = () => gmApi && gmApi.changed() && gmEl ? [gmEl.querySelector('.am-gm-panel .am-set-primary')].filter(Boolean) : [];
  const tourGmOpen = part => {
    openGradientMaker();             // Apply saves and shows it as the background by itself
    if (!part) return;
    let tries = 0;
    const go = () => {                    // it builds after reading the saved strokes: wait for the part
      const nodes = tourGmPart(part);
      if (!nodes.length) { if (++tries < 40) setTimeout(go, 50); return; }
      // the box that scrolls: the nearest one up from the part with more inside than it shows
      let body = nodes[0].parentElement;
      while (body && body !== gmEl && !(body.scrollHeight > body.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(body).overflowY))) body = body.parentElement;
      if (!body || body === gmEl) return;
      const b = body.getBoundingClientRect(), t = nodes[0].getBoundingClientRect(), e = (nodes[1] || nodes[0]).getBoundingClientRect();
      const h = e.bottom - t.top;
      const to = body.scrollTop + (h < b.height - 24 ? t.top - b.top - (b.height - h) / 2 : t.top - b.top - 12);
      body.scrollTo({ top: Math.max(0, to), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    };
    go();
  };
  const tourIdle = () => bar.classList.contains('am-idle');
  // the first song on the page that can be played: its play button
  // the first song on the page that can be played
  const tourPlayable = () => [...document.querySelectorAll('#main-view [data-testid="play-button"]')].find(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight;
  });

  // the chapters: the tiles on the first page. w / h: the tile's size in grid cells
  const TOUR_CHAPTERS = {
    'The bar': { color: '#fa586a', w: 2, h: 1, icon: P.play },
    'Visualiser': { color: '#2d89ef', w: 1, h: 1, icon: 'M3 9h3v6H3zm5-5h3v16H8zm5 3h3v10h-3zm5 4h3v2h-3z' },
    'Look': { color: '#9f00a7', w: 1, h: 1,
      icon: 'M12 3a9 9 0 000 18c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c2.76 0 5-2.24 5-5 0-4.42-4.03-8-9-8zm-5.5 9a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3-4a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm5 0a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm3 4a1.5 1.5 0 110-3 1.5 1.5 0 010 3z' },
    'Sound': { color: '#00a300', w: 2, h: 1, icon: 'M10 20h4V4h-4v16zm-6 0h4v-8H4v8zM16 9v11h4V9h-4z' },
    'AI songs': { color: '#da532c', w: 1, h: 1, icon: MI.ai[1] },
    'Zen': { color: '#2b2b30', w: 1, h: 1,
      icon: 'M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.39 5.39 0 01-4.4 2.26 5.4 5.4 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z' },
    'More': { color: '#00aba9', w: 1, h: 2,
      icon: 'M4 8h4V4H4v4zm6 12h4v-4h-4v4zm-6 0h4v-4H4v4zm0-6h4v-4H4v4zm6 0h4v-4h-4v4zm6-10v4h4V4h-4zm-6 4h4V4h-4v4zm6 6h4v-4h-4v4zm0 6h4v-4h-4v4z' },
  };

  // a row of choices inside the card (the layout step)
  const tourSeg = (box, label, options, now, pick) => {
    const row = el('div', 'am-tour-ctl', box);
    el('div', 'am-tour-ctl-label', row).textContent = label;
    const seg = el('div', 'am-tour-seg', row);
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', label);
    const btns = options.map(([t, v]) => {
      const b = el('button', 'am-tour-segbtn', seg);
      b.type = 'button';
      b.textContent = t;
      b.addEventListener('click', () => { pick(v); show(); tour && (tour.tried = true); });
      return [b, v];
    });
    const show = () => { for (const [b, v] of btns) { const on = now() === v; b.classList.toggle('am-on', on); b.setAttribute('aria-pressed', on); } };
    show();
  };

  /* The steps, in order. id: its name, what "seen" remembers (give a step rewritten for a big change a new id).
     since: the version that added the feature; until: the version that removed it; replaces: the id of an older step.
     ch: chapter (a key of TOUR_CHAPTERS). text: one short line (or a function giving it). Keep it short: the user
     finds the rest out by trying.
     target(): elements to point at, cut out together; none or not on screen: a card in the middle. whole: the window.
     set: { cat, rows, sub } a settings category by its label, to open for the step; rows / sub narrow the cut-out.
     also(): more elements, each cut out on its own (the bar, to see a setting change it).
     try: { text, done() } something to do; done() true turns it green.
     controls(box): its own buttons in the card. before(): sets the page up and returns what undoes it.
     when(): asked each time the step comes up; false skips it. auto: moves on by itself when try.done() turns true.
     zen: shown over a Zen preview (opened for it, closed after). */
  const TOUR_STEPS = [
    { id: 'play', since: '0.1.0', ch: 'The bar', title: 'Play any song',
      text: 'The bar comes alive with music. Pick anything on the page.',
      when: () => tourIdle(),
      whole: true,                                          // the whole window is open: no cover at all
      controls: box => {
        const b = el('button', 'am-set-btn am-tour-big', box);
        b.type = 'button';
        b.textContent = 'Play something for me';
        b.addEventListener('click', () => {
          const p = tourPlayable();
          if (p) p.click(); else toast('Pick a song on the page');
        });
      },
      try: { text: 'Waiting for a song…', done: () => !tourIdle() } },
    { id: 'bar', basic: true, since: '0.1.0', ch: 'The bar', title: 'Your new bar',
      text: 'Play, skip, shuffle, repeat. Drag the line to seek.',
      target: () => [bar],
      try: { text: 'Click the art to open the player', done: () => document.documentElement.classList.contains('am-player-open') } },
    { id: 'song', basic: true, since: '0.1.0', ch: 'The bar', title: 'Links everywhere',
      text: 'Title, artist and album take you there. The heart likes it.',
      when: () => formNow !== 'rail',                       // upright: the title is in the tape, not beside the art
      target: () => [art, info, likeBtn] },
    { id: 'layouts', basic: true, since: '0.1.0', ch: 'The bar', title: 'Put it anywhere',
      text: 'Pick a side and a shape.',
      when: () => !isMobile(),
      target: () => [bar],
      controls: box => {
        tourSeg(box, 'Side', POS_NAMES.map((n, i) => [n, i]), () => settings.barPos, v => setBarPos(v));
        tourSeg(box, 'Shape', LAYOUTS.map(m => [m[0].toUpperCase() + m.slice(1), m]), () => layoutNow,
          m => { applyMode(m); placeBar(); hideBase(); });
      } },
    { id: 'peek', since: '0.1.0', ch: 'The bar', title: "What's next?",
      text: 'The bar can show you the next song.',
      when: () => !isMobile() && !!settings.peek,
      target: () => [nextBtn, peekOn ? peekEl : null],
      try: { text: 'Point at ⏭', done: () => peekOn } },
    { id: 'tape', since: '0.1.0', ch: 'The bar', title: 'The tape',
      text: 'An upright bar keeps the song details in a tape.',
      when: () => formNow === 'rail',
      target: () => [artBox, flyOn ? flyIn : null],
      try: { text: 'Point at the art', done: () => flyOn } },
    { id: 'volume', since: '0.1.0', ch: 'The bar', title: 'Volume',
      text: 'Scroll on the speaker to change it. Click to mute.',
      target: () => [volWrap],
      try: { text: 'Point at the speaker', done: () => volWrap.matches(':hover, :focus-within') } },
    { id: 'menu', since: '0.1.0', ch: 'The bar', title: 'The ⋯ menu',
      text: 'Queue, playlist, share, speed and more.',
      target: () => [moreBtn, menuEl],
      before: () => () => closeMenu(),
      try: { text: 'Open it', done: () => !!menuEl } },
    { id: 'panels', since: '0.1.0', ch: 'The bar', title: 'Lyrics and Up next',
      text: 'Spotify\'s own lyrics and queue.',
      target: () => [lyricsBtn, queueBtn] },

    { id: 'settings', basic: true, since: '0.1.0', ch: 'The bar', title: 'Settings live here',
      text: () => 'The r1fy button at the top' + (tourKey('settings') ? ', or ' + tourKey('settings') : '') + '.',
      target: () => [tourGuide('r1fy')], side: 'bottom' },
    { id: 'behavior', since: '0.1.0', ch: 'The bar', title: 'Auto-hide',
      text: 'The bar hides until you need it.',
      set: { cat: 'Bar & menus', rows: ['Auto-hide', 'Hide after', 'Show on a new song'] }, also: () => [bar] },
    { id: 'glass', since: '0.1.0', ch: 'The bar', title: 'Glass',
      text: 'Drag a slider and watch the bar.',
      set: { cat: 'Bar & menus', rows: ['Bar opacity', 'Bar blur', 'Bar size'] }, also: () => [bar] },


    // the visualiser in parts of a few rows each, side by side in the settings: each part fits on screen
    { id: 'visualiser', since: '0.3.0', ch: 'Visualiser', title: 'Visualiser',
      text: 'The music dances out of the bar. Pick a style.',
      set: { cat: 'Visualiser', rows: ['Visualiser', 'Only on the player page', 'Style'] }, also: () => [bar],
      try: { text: 'Turn it on', done: () => !!settings.visualiser } },
    { id: 'visualiser-color', since: '0.3.0', ch: 'Visualiser', title: 'Its colors',
      text: "White, the cover's colors, a rainbow, your own gradient or glass.",
      set: { cat: 'Visualiser', rows: ['Color', 'Custom color', 'Gradient colors', 'Album colors'] }, also: () => [bar] },
    { id: 'visualiser-flow', since: '0.3.0', ch: 'Visualiser', title: 'Colors on the move',
      text: 'A gradient can flow along the bars or up them. Wave sends a ripple out from every jump.',
      set: { cat: 'Visualiser', rows: ['Gradient direction', 'Flow', 'Flow speed'] }, also: () => [bar] },
    { id: 'visualiser-size', since: '0.3.0', ch: 'Visualiser', title: 'Its size',
      text: 'How many bars, how wide, how tall, how see-through.',
      set: { cat: 'Visualiser', rows: ['Count', 'Width', 'Height', 'Opacity'] }, also: () => [bar] },
    { id: 'visualiser-feel', since: '0.3.0', ch: 'Visualiser', title: 'Its shape',
      text: 'From the middle out, soft ends, a glow.',
      set: { cat: 'Visualiser', rows: ['From the middle', 'Pin the ends', 'Glow'] }, also: () => [bar] },
    { id: 'visualiser-motion', since: '0.3.0', ch: 'Visualiser', title: 'How it moves',
      text: "cava's smooth motion, Monstercat hills, and peaks that fall, fade or bounce.",
      set: { cat: 'Visualiser', rows: ['Smoothing', 'Shape', 'Peaks', 'Peak gravity', 'Frame rate'] }, also: () => [bar] },

    { id: 'presets', basic: true, since: '0.1.0', ch: 'Look', title: 'One-click looks',
      text: 'Try one. You can always come back.',
      set: { cat: 'Look', sub: 'Presets' }, also: () => [bar] },
    { id: 'art', since: '0.1.0', ch: 'Look', title: 'Art and motion',
      text: 'Sharper art, a glow from the cover, and how fast things move.',
      set: { cat: 'Look', rows: ['High-quality art', 'Art circle', 'Ripple covers between songs', 'Water ripple (instead of soft circles)', 'Animations',
        'Animation speed'] } },
    { id: 'font', since: '0.1.0', ch: 'Look', title: 'Your font',
      text: 'From your device, Google Fonts or a file.',
      set: { cat: 'Font' }, also: () => [bar] },
    { id: 'background', since: '0.1.0', ch: 'Look', title: 'Your background',
      text: 'The cover\'s colors, one color, a picture, a GIF or a gradient you paint.',
      set: { cat: 'Background' },
      // opening the gradient maker here (Gradient, or Edit) goes on to the maker's steps
      auto: true, try: { text: 'Open the gradient maker', done: () => !!gmEl } },

    // the gradient maker, opened for these steps (gm: true) and closed unsaved after them (Apply still saves)
    { id: 'gm-paint', since: '0.1.0', ch: 'Look', title: 'Paint a gradient', gm: true, corner: 'left',
      text: 'Drag anywhere to paint light. The strokes melt into one gradient.',
      target: () => [gmEl && gmEl.querySelector('.am-gm-view')],
      controls: box => {
        const b = el('button', 'am-set-btn am-tour-big', box);
        b.type = 'button';
        b.textContent = 'Surprise me';
        b.addEventListener('click', () => { if (gmApi) gmApi.surprise(); });
      },
      also: tourGmApply,
      try: { text: 'Paint a stroke', done: () => !!gmApi && gmApi.changed() } },
    { id: 'gm-brush', since: '0.1.0', ch: 'Look', title: 'Your brush', gm: 'Brush', side: 'left',
      text: 'Glow adds light, Paint covers, Erase takes away. Pick a color and a size.',
      target: () => tourGmPart('Brush'), also: tourGmApply },
    { id: 'gm-effects', since: '0.1.0', ch: 'Look', title: 'Effects', gm: 'Effects', side: 'left',
      text: 'Mix, color, bloom, grain and a vignette, on the whole picture.',
      target: () => tourGmPart('Effects'), also: tourGmApply },
    { id: 'gm-glass', since: '0.1.0', ch: 'Look', title: 'Glass on top', gm: 'Glass', side: 'left',
      text: 'Look at it through frosted, reeded, tiled or wavy glass. Apply makes it your background.',
      target: () => tourGmPart('Glass'), also: tourGmApply },

    { id: 'sound', since: '0.3.0', ch: 'Sound', title: 'Shape the sound',
      text: 'One pad: warm ↔ bright, mids up ↕ down.',
      set: { cat: 'Sound', sub: 'Equalizer' },
      try: { text: 'Drag the dot', done: () => !!settings.eqOn && !!(settings.eqX || settings.eqY) } },
    { id: 'spatial', since: '0.3.0', ch: 'Sound', title: 'Spatial sound',
      text: 'A wider sound with a little room. Best on headphones.',
      set: { cat: 'Sound', sub: 'Spatial sound' },
      try: { text: 'Turn it on', done: () => !!settings.spatialOn } },
    { id: 'speed', since: '0.1.0', ch: 'Sound', title: 'Speed and pitch',
      text: 'From 0.5× to 2×. Keep pitch off for nightcore.',
      set: { cat: 'Sound', rows: ['Speed', 'Keep pitch'] } },


    { id: 'ai-songs', since: '0.1.0', ch: 'AI songs', title: 'AI songs',
      text: 'Mark them, skip them or hide them.',
      set: { cat: 'AI songs' } },

    { id: 'zen', since: '0.1.0', ch: 'Zen', title: 'Zen mode',
      text: () => 'Just the song, full screen' + (tourKey('zen') ? '. Or press ' + tourKey('zen') : '') + '. In the tour it never locks.',
      target: () => [tourGuide('Zen')], side: 'right',
      auto: true, try: { text: 'Click Zen', done: () => !!zenEl } },
    // inside a Zen preview (zen.js: openZenPreview): no lock, not saved, closed when the tour moves on
    { id: 'zen-card', since: '0.1.0', ch: 'Zen', title: 'A title card', zen: true,
      text: 'The song playing now, big. It changes with every song.',
      target: () => [zenEl && zenEl.querySelector('.am-zc')] },
    { id: 'zen-lock', since: '0.1.0', ch: 'Zen', title: 'Locked in', zen: true,
      text: 'Pause, next and a sleep timer. Close stays locked for the minutes you pick, so you stay with the music.',
      target: () => [zenEl && zenEl.querySelector('.am-zctl')] },
    { id: 'zen-look', since: '0.1.0', ch: 'Zen', title: 'Make Zen yours',
      text: 'Layouts, fonts and what shows.',
      set: { cat: 'Zen' } },

    { id: 'keys', since: '0.1.0', ch: 'More', title: 'Shortcuts',
      text: () => (tourKey('palette') ? tourKey('palette') + ' does anything. ' : '') + 'Set your own keys here.',
      when: () => !isMobile(),
      set: { cat: 'Shortcuts' } },
    { id: 'sharing', since: '0.1.0', ch: 'More', title: 'Share a song',
      text: 'Copy a Spotify link, Markdown or URI.',
      set: { cat: 'Misc', rows: ['Copy link as'] } },
    { id: 'backup', since: '0.1.0', ch: 'More', title: 'Back up',
      text: 'Your whole setup in one file.',
      set: { cat: 'Misc', rows: ['Export settings', 'Import settings'] } },
    { id: 'extras', since: '0.1.0', ch: 'More', title: 'Small extras',
      text: 'Vinyl, a spinning record. Pop, a player page that grows out of the bar.',
      when: () => !isMobile(),
      set: { cat: 'Misc', rows: ['Vinyl', 'Spin', 'Player page pop'] }, also: () => [bar] },
  ];

  /* which steps. Start runs the basics (basic: true, and "play" before them); each tile runs its chapter. Every run
     ends back on the tiles */
  // ids seen before the whole tour was taken once (test builds) don't count: a user from 1.9 gets the whole tour
  const tourSeen = () => {
    if (store.get(TOUR_FULL_KEY, '') !== '1') return new Set();
    try { const a = JSON.parse(store.get(TOUR_SEEN_KEY, '[]')); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  };
  const tourValid = () => {
    const list = TOUR_STEPS.filter(s => !s.until || cmpV(VERSION, s.until) < 0);
    const old = new Set(list.map(s => s.replaces));
    return list.filter(s => !old.has(s.id));
  };
  // a step that isn't offered now (when) still counts as seen once the tour is done: it must not bring the tour back
  const tourMark = () => {
    const seen = tourSeen();
    for (const s of tourValid()) seen.add(s.id);
    store.set(TOUR_SEEN_KEY, JSON.stringify([...seen]));
    store.set(TOUR_FULL_KEY, '1');
  };
  // "play" is a helper, never news on its own
  const tourUnseen = () => { const seen = tourSeen(); return tourValid().filter(s => !seen.has(s.id) && s.id !== 'play'); };
  // the tour takes over from the "What's new" popup (changelog.js asks)
  // the tiles come up on every page load until "Don't show this again" is ticked (by hand, or by doing every part)
  const tourDue = () => settings.tourAuto !== 0 && store.get(TOUR_HIDE_KEY, '') !== '1';
  // progress: the steps shown so far, and the parts (chapters) with steps left. Going through every part ticks
  // "Don't show this again"
  const tourDone = () => {
    try { const a = JSON.parse(store.get(TOUR_DONE_KEY, '[]')); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); }
  };
  // what isn't offered here at all (a phone, the peek off) is left out; "play", the tape and the rest are asked again
  // when they come up
  const tourHere = s => !s.when || s.id === 'tape' || s.when();
  const tourParts = () => {
    // only what is offered right now: a step skipped here (the tape with no tape) can't hold the tour open
    const d = tourDone(), all = tourValid().filter(s => s.id !== 'play' && (!s.when || s.when()));
    return Object.keys(TOUR_CHAPTERS).map(ch => {
      const st = all.filter(s => s.ch === ch);
      return { ch, n: st.length, left: st.filter(s => !d.has(s.id)).length };
    }).filter(p => p.n);
  };
  const tourDoneAdd = id => {
    const d = tourDone();
    if (d.has(id)) return;
    d.add(id);
    store.set(TOUR_DONE_KEY, JSON.stringify([...d]));
    if (!tourParts().some(p => p.left)) store.set(TOUR_HIDE_KEY, '1');
  };
  // the hint at the top of the settings (settings-panel.js): until the tour is done, hidden or the hint told to go
  const tourHint = head => {
    if (tourEl || store.get(TOUR_HIDE_KEY, '') === '1' || store.get(TOUR_HINT_KEY, '') === '1') return;
    const parts = tourParts(), left = parts.filter(p => p.left).length;
    if (!left) return;
    const box = el('div', 'am-tour-sethint', head);
    el('span', 'am-tour-sethint-t', box).textContent = left === parts.length ? 'New here? Take the tour' : 'Tour: ' + left + ' of ' + parts.length + ' parts left';
    const go = el('button', 'am-tour-sethint-go', box);
    go.type = 'button';
    go.textContent = left === parts.length ? 'Start' : 'Continue';
    go.addEventListener('click', () => startTour());
    const never = el('button', 'am-tour-sethint-x', box);
    never.type = 'button';
    never.textContent = 'Never show again';
    never.addEventListener('click', () => { store.set(TOUR_HINT_KEY, '1'); box.remove(); });
  };

  /* geometry: everything in window pixels, { left, top, right, bottom } */
  const tourShown = n => {
    if (!n || !n.isConnected) return false;
    const r = n.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && getComputedStyle(n).visibility !== 'hidden';
  };
  const tourRect = (nodes, clip, dy = 0) => {
    const c = clip || { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let u = null;
    for (const n of nodes) {
      if (!tourShown(n)) continue;
      const r = n.getBoundingClientRect();
      const x = { left: Math.max(r.left, c.left, 0), top: Math.max(r.top + dy, c.top, 0),
        right: Math.min(r.right, c.right, innerWidth), bottom: Math.min(r.bottom + dy, c.bottom, innerHeight) };
      if (x.right - x.left < 2 || x.bottom - x.top < 2) continue;
      u = u ? { left: Math.min(u.left, x.left), top: Math.min(u.top, x.top), right: Math.max(u.right, x.right), bottom: Math.max(u.bottom, x.bottom) } : x;
    }
    return u;
  };
  const tourPad = (t, p = 6, py = p) => t && { left: Math.max(2, t.left - p), top: Math.max(2, t.top - py),
    right: Math.min(innerWidth - 2, t.right + p), bottom: Math.min(innerHeight - 2, t.bottom + py) };
  // where the card goes: beside the target on the side asked for (or the first with room), else the corner or edge
  // that covers the least of it
  const tourSpot = (t, w, h, prefer) => {
    const W = innerWidth, H = innerHeight, m = 14, g = 16;
    const inX = x => Math.max(m, Math.min(W - w - m, x)), inY = y => Math.max(m, Math.min(H - h - m, y));
    if (!t) return [inX((W - w) / 2), inY((H - h) / 2)];
    const cx = (t.left + t.right) / 2 - w / 2, cy = (t.top + t.bottom) / 2 - h / 2;
    const room = { top: t.top - g - m - h, bottom: H - t.bottom - g - m - h, left: t.left - g - m - w, right: W - t.right - g - m - w };
    const at = { top: [inX(cx), t.top - g - h], bottom: [inX(cx), t.bottom + g], left: [t.left - g - w, inY(cy)], right: [t.right + g, inY(cy)] };
    const side = [prefer, 'top', 'bottom', 'right', 'left'].find(s => s && room[s] >= 0);
    if (side) return [...at[side], side];
    const spots = [[W - w - m, H - h - m], [m, H - h - m], [W - w - m, m], [m, m], [inX(cx), H - h - m], [inX(cx), m]];
    const cover = ([x, y]) => Math.max(0, Math.min(x + w, t.right) - Math.max(x, t.left)) * Math.max(0, Math.min(y + h, t.bottom) - Math.max(y, t.top));
    return spots.reduce((a, b) => cover(b) < cover(a) ? b : a).map((v, i) => i ? inY(v) : inX(v));
  };
  // the dark cover with the holes cut out: a clip-path, so clicks in a hole reach the page under it
  const tourRound = (r, k) => {
    const w = r.right - r.left, h = r.bottom - r.top;
    k = Math.min(k, w / 2, h / 2);
    return `M${r.left + k} ${r.top}H${r.right - k}A${k} ${k} 0 0 1 ${r.right} ${r.top + k}V${r.bottom - k}` +
      `A${k} ${k} 0 0 1 ${r.right - k} ${r.bottom}H${r.left + k}A${k} ${k} 0 0 1 ${r.left} ${r.bottom - k}V${r.top + k}` +
      `A${k} ${k} 0 0 1 ${r.left + k} ${r.top}Z`;
  };

  /* the run */
  let tourEl = null;               // the overlay while the tour runs
  let tour = null;                 // { pages, i, undo, sheet, found, back, tried, doneAt }
  let tourTimer = 0, tourRaf = 0;
  const tourUi = {};

  // the settings, for a step: opened (quietly) if closed, on the category with that label; false when there is none
  const tourSheetOpen = spec => {
    const fresh = !setEl;                 // just opened: shown in place at once, no glide through the whole page
    if (!setEl) {
      tour.sheet = { cat: setCat };
      openSettings(true);
    }
    if (!setEl) return false;
    const find = (sel, t) => [...setEl.querySelectorAll(sel)].find(n => n.textContent.trim() === t);
    let nav = find('.am-set-navbtn', spec.cat);
    const head = find('.am-set-group', spec.cat) || find('.am-set-subhead', spec.cat);
    if (!nav && !head) return false;
    if (!nav && head && head.closest('.am-set-section')) {
      const g = head.closest('.am-set-section').querySelector('.am-set-group');
      nav = g && find('.am-set-navbtn', g.textContent.trim());
    }
    // the same page as the step before: stays where it is and glides on; another page: shown from where it starts
    const same = !fresh && nav && nav.classList.contains('am-on');
    if (nav && !nav.classList.contains('am-on')) nav.click();        // only shows that page of the panel
    tourSheetScroll(spec, same);
    return true;
  };
  // scroll the settings so the whole of what a step points at shows: in the middle when it fits, its top otherwise.
  // smooth: glide there (from one step to the next on the same page); else jump (a page just opened)
  const tourSheetScroll = (spec, smooth) => {
    tour.sheetEl = setEl;
    const nodes = tourSheetNodes(spec).filter(Boolean);
    const box = nodes[0] && nodes[0].closest('.am-set-pane, .am-set');
    if (!box || nodes[0] === box) return;
    const r = tourRect(nodes, { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 }) || null;
    let top = Infinity, bottom = -Infinity;
    for (const n of nodes) { const q = n.getBoundingClientRect(); top = Math.min(top, q.top); bottom = Math.max(bottom, q.bottom); }
    if (!r && !isFinite(top)) return;
    const b = box.getBoundingClientRect(), room = b.height - 24;
    const want = box.scrollTop + (bottom - top <= room ? top - b.top - (b.height - (bottom - top)) / 2 : top - b.top - 12);
    const to = Math.max(0, Math.min(box.scrollHeight - box.clientHeight, Math.round(want)));
    if (Math.abs(to - box.scrollTop) < 2) return;
    tour.scrollGoal = { box, to };        // the highlight goes where the rows end up (tourHoles), and they glide into it
    box.scrollTo({ top: to, behavior: smooth && !reduceMotion.matches ? 'smooth' : 'auto' });
  };
  // the parts of the open settings a step points at: its rows, its card (sub), or the whole category
  const tourSheetNodes = spec => {
    if (!setEl) return [];
    const visible = n => n.getClientRects().length > 0;
    if (spec.rows) {
      const rows = [...setEl.querySelectorAll('.am-set-label')].filter(n => spec.rows.includes(n.textContent) && visible(n))
        .map(n => n.closest('.am-set-row') || n);
      if (rows.length) return rows;
    }
    const heads = [...setEl.querySelectorAll('.am-set-subhead, .am-set-group')].filter(visible);
    const label = spec.sub || spec.cat;
    const head = heads.find(n => n.textContent.trim() === label);
    // a card inside a category (sub, or a label that is a card's heading): the heading and its card
    if (head && (spec.sub || head.matches('.am-set-subhead'))) return [head, head.nextElementSibling];
    const pane = setEl.querySelector('.am-set-pane');
    if (pane) return [pane];
    if (!head) return [];
    const out = [head];
    for (let n = head.nextElementSibling; n && !n.matches('.am-set-group, .am-set-foot'); n = n.nextElementSibling) out.push(n);
    return out;
  };
  const tourSheetClose = () => {
    if (!tour.sheet) return;
    closeSettings();
    setCat = tour.sheet.cat;
    tour.sheet = null;
  };

  // the holes now: [main, ...also], each a box or null. main null: a card in the middle
  const tourHoles = () => {
    const page = tour.pages[tour.i], s = page.step;
    if (!s || isMobile()) return [null];
    if (s.whole) return [{ left: 0, top: 0, right: innerWidth, bottom: innerHeight, k: 0 }];
    let main = null, edge = null;                      // edge: the settings' scroll box; its highlight stays inside
    if (s.set) {
      if (tour.found && setEl) {
        const nodes = tourSheetNodes(s.set);
        const box = nodes[0] && nodes[0].closest('.am-set-pane, .am-set');
        // still gliding there: where the rows will be once it stops (a user's own scroll ends it)
        const goal = tour.scrollGoal;
        let dy = 0;
        if (goal && goal.box === box && Math.abs(box.scrollTop - goal.to) > 1 && !tour.userScrolled) dy = box.scrollTop - goal.to;
        else tour.scrollGoal = null;
        edge = box && box.getBoundingClientRect();
        main = tourRect(nodes, edge, dy);
      }
    } else if (s.target) main = tourRect(s.target());
    const isBar = s.target && !s.set && (s.target()[0] === bar || bar.contains(s.target()[0] || null));
    // settings rows sit 14 px inside their card: the ring goes just past the card's edge, with room above and below
    main = s.set ? tourPad(main, 16, 10) : tourPad(main);
    // a whole page of the settings fills its box: the padding (and the ring's glow) must not spill over the panel
    if (main && edge) Object.assign(main, { left: Math.max(main.left, edge.left + 5), top: Math.max(main.top, edge.top + 5),
      right: Math.min(main.right, edge.right - 5), bottom: Math.min(main.bottom, edge.bottom - 5) });
    const out = [main && Object.assign(main, { k: isBar && formNow === 'rail' || s.target && s.target()[0] === bar ? 26 : 14 })];
    if (s.also && !tourIdle()) for (const n of s.also()) {
      const r = tourPad(tourRect([n]));
      if (r && !(main && r.left >= main.left && r.right <= main.right && r.top >= main.top && r.bottom <= main.bottom)) out.push(Object.assign(r, { k: 26 }));
    }
    return out;
  };
  // put the cover, the rings and the card in place. Runs a few times a second: the targets move (a menu opens, the
  // bar moves to another side, settings scroll)
  const tourPlace = () => {
    if (!tourEl) return;
    if (zenEl && !zenPreview || isFullscreen()) { endTour('later'); return; }
    // auto-hide: the bar stays while the tour is on, but on the Auto-hide step itself, so it can be seen working
    if (!(tour.pages[tour.i].step && tour.pages[tour.i].step.id === 'behavior')) revealBar(1500);
    if (bar.classList.contains('am-autohid')) syncAutoHide();
    const { dim, rings, card } = tourUi;
    const page = tour.pages[tour.i], s = page.step;
    if (page.kind === 'home') return;
    // Zen opened from somewhere else (its shortcut, the sidebar) on another step: on to the Zen steps
    if (zenPreview && !(s && (s.zen || s.id === 'zen'))) {
      const z = tour.pages.findIndex(p => p.step && p.step.zen);
      if (z >= 0) { tourShow(z); return; }
    }
    // the settings were built again (a preset, Reset): back to what the step points at
    if (s && s.set && tour.found && setEl && tour.sheetEl !== setEl) tourSheetScroll(s.set, false);

    // something to try: done turns it green, and "play" moves on by itself
    if (s && s.try) {
      const done = !!s.try.done();
      if (done !== tourUi.tryRow.classList.contains('am-done')) {
        tourUi.tryRow.classList.toggle('am-done', done);
        tourUi.tryText.textContent = done ? (s.id === 'play' ? 'Nice. Here we go.' : 'Nice!') : s.try.text;
        tourUi.main.classList.toggle('am-tour-pulse', done);
      }
      if (done && (s.id === 'play' || s.auto) && !tour.doneAt) {
        tour.doneAt = setTimeout(() => { if (tour && tour.pages[tour.i] === page) tourNext(1); }, 900);
      }
    }

    const holes = tourHoles();
    const W = innerWidth, H = innerHeight;
    // the cut-outs as drawn: each eases toward where its target is now (the cover and its outline together, every
    // frame). A new step glides there; a scroll is followed softly, never snapped. Reduced motion: at once
    const real = holes.filter(Boolean);
    const now0 = performance.now(), dt = Math.min(64, now0 - (tour.frameAt || now0)) / 1000;
    tour.frameAt = now0;
    // a critically damped spring for each edge: it starts slowly, speeds up and settles without overshooting, so no
    // frame jumps far (an ease that moves a share of the distance each frame starts with its biggest step)
    const W0 = 16, still = reduceMotion.matches;
    const was = tour.drawn || [];
    tour.drawn = real.map((r, i) => {
      // a new cut-out grows out of the one before it, or the middle of where it goes
      const from = was[i] || (was[0] && { ...was[0], v: {} }) ||
        { left: (r.left + r.right) / 2, right: (r.left + r.right) / 2, top: (r.top + r.bottom) / 2, bottom: (r.top + r.bottom) / 2, k: r.k, v: {} };
      const d = { v: {} };
      for (const e of ['left', 'top', 'right', 'bottom', 'k']) {
        let x = from[e], v = (from.v && from.v[e]) || 0;
        if (still) { x = r[e]; v = 0; } else {
          for (let t = dt; t > 0; t -= 1 / 120) {           // small steps: steady at any frame rate
            const h = Math.min(t, 1 / 120);
            v += (W0 * W0 * (r[e] - x) - 2 * W0 * v) * h;
            x += v * h;
          }
          if (Math.abs(x - r[e]) < 0.25 && Math.abs(v) < 4) { x = r[e]; v = 0; }
        }
        d[e] = x; d.v[e] = v;
      }
      return d;
    });
    const shown = tour.drawn;
    const path = `path(evenodd, "M0 0H${W}V${H}H0Z${shown.map(r => tourRound(r, r.k)).join('')}")`;
    if (dim.amKey !== path) { dim.amKey = path; dim.style.clipPath = path; }
    while (rings.children.length < shown.length) el('div', 'am-tour-ring', rings);
    [...rings.children].forEach((g, i) => {
      const r = shown[i];
      g.hidden = !r || (r.right - r.left) * (r.bottom - r.top) > W * H * .5;      // no ring around the whole window
      if (!r) return;
      const key = [r.left, r.top, r.right, r.bottom, r.k].map(v => v.toFixed(1)).join();
      if (g.amKey === key) return;
      g.amKey = key;
      Object.assign(g.style, { transform: `translate(${r.left}px, ${r.top}px)`, width: r.right - r.left + 'px', height: r.bottom - r.top + 'px', borderRadius: r.k + 'px' });
    });

    // the card: on the page side of a bar target, left of the settings. It moves only once the target has stopped
    // moving (a settings page gliding, a menu opening), then glides there once, and keeps to the side it took first:
    // following every frame of a scroll made it jump and flip sides
    const t = holes[0];
    const now = performance.now();
    const tk = t ? [t.left, t.top, t.right, t.bottom].map(Math.round).join() : '';
    if (tk !== tour.tKey) { tour.tKey = tk; tour.tAt = now; }
    if (now - tour.tAt < 180) return;
    const onBar = t && s && s.target && !s.whole && !s.set && (s.target()[0] === bar || bar.contains(s.target()[0] || null));
    const prefer = tour.side || (onBar ? { bottom: 'top', top: 'bottom', left: 'right', right: 'left' }[posNow] : s && s.side ? s.side : s && s.set ? 'left' : null);
    // a hole as big as the page ("play"): the card sits in a bottom corner instead of in the middle of it
    const big = t && (t.right - t.left) * (t.bottom - t.top) > W * H * .5;
    let x, y;
    if (big) {                                             // bottom right, above a bar at the bottom
      const br = bar.getBoundingClientRect();
      x = s && s.corner === 'left' ? 24 : W - card.offsetWidth - 24;
      y = H - card.offsetHeight - 24;
      if (br.height && br.top > H / 2 && br.right > x) y = Math.min(y, br.top - card.offsetHeight - 16);
    } else {
      let side;
      [x, y, side] = tourSpot(t, card.offsetWidth, card.offsetHeight, prefer);
      if (side) tour.side = side;
    }
    const ck = Math.round(x) + ',' + Math.round(y);
    if (card.amKey === ck) return;
    // a few pixels: not worth a move
    if (card.amKey && Math.abs(parseFloat(card.style.left) - x) < 4 && Math.abs(parseFloat(card.style.top) - y) < 4) return;
    const first = !card.amKey;
    if (first) card.style.transition = 'none';
    card.amKey = ck;
    card.style.left = Math.round(x) + 'px';
    card.style.top = Math.round(y) + 'px';
    card.style.visibility = '';
    if (first) { void card.offsetWidth; card.style.transition = ''; }
  };

  const tourUndo = () => {
    const u = tour.undo;
    tour.undo = null;
    clearTimeout(tour.doneAt);
    tour.doneAt = 0;
    if (u) u();
  };
  // end it. how: 'done' / 'skip' (marked as seen), 'later' (shown again on the next page load), 'off' (amOff)
  const endTour = how => {
    if (!tourEl) return;
    cancelAnimationFrame(tourTimer);
    cancelAnimationFrame(tourRaf);
    tourUndo();
    tourSheetClose();
    if (zenPreview) closeZen();
    if (tour.gm) gmShut();                   // opened by the tour: closed unsaved
    if (how === 'done' || how === 'skip') tourMark();
    const root = tourEl, back = tour.back;
    tourEl = null;
    tour = null;
    document.documentElement.classList.remove('am-tour-on');
    if (root.contains(document.activeElement)) document.activeElement.blur();
    // not back into the bar: focus there keeps an auto-hiding bar awake (autohide.js)
    if (back && back.isConnected && !bar.contains(back)) back.focus({ preventScroll: true });
    root.inert = true;
    root.classList.add('am-tour-out');
    if (how === 'off') root.remove(); else setTimeout(() => root.remove(), dur(180));
  };

  // the gradient maker's steps (every frame): its Cancel and Apply are locked while more of its steps follow in this run.
  // On the last one they work; closing it there (Apply or Cancel) goes on to the next step by itself
  const tourGmWatch = () => {
    const page = tour.pages[tour.i], s = page && page.step;
    if (!s || !s.gm) return;
    if (gmApi) {
      tour.gmSeen = true;
      const run = tour.run || [], k = run.indexOf(tour.i);
      gmApi.lock(run.slice(k + 1).some(j => tour.pages[j].step.gm));
    } else if (tour.gmSeen && !gmEl && !gmOpening) { tour.gmSeen = false; tour.gm = false; tourNext(1); }
  };
  // the next page of the run (tour.run: page numbers) in direction d whose step is offered now; past either end of
  // the run: back to the tiles
  const tourNext = d => {
    const run = tour.run || [];
    for (let k = run.indexOf(tour.i) + d; k >= 0 && k < run.length; k += d) {
      const s = tour.pages[run[k]].step;
      if (!s.when || s.when()) { tourShow(run[k]); return; }
    }
    tourShow(0);
  };
  const tourRun = run => { tour.run = run; tour.i = 0; tourNext(1); };
  // the basics done: Start closes the tour ("Start listening")
  const tourBasicsDone = () => { const d = tourDone(); return tour.pages.every(p => !p.step || !p.step.basic || d.has(p.step.id)); };

  const tourButton = (parent, text, cls, fn) => {
    const b = el('button', 'am-set-btn ' + cls, parent);
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', fn);
    return b;
  };
  // a line of key hints: [[keys, what they do], ...]
  const tourKeyHint = (parent, list) => {
    const box = el('div', 'am-tour-hint', parent);
    for (const [k, what] of list) {
      const item = el('span', 'am-tour-hintitem', box);
      for (const part of k.split(' ')) el('kbd', null, item).textContent = part;
      el('span', null, item).textContent = what;
    }
    return box;
  };
  const tourIcon = (parent, d, cls) => { const s = svg(d); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); parent.append(s); return s; };

  // the first page: a wall of tiles, one per chapter, and a big one to start
  const tourHome = () => {
    const { home } = tourUi;
    home.replaceChildren();
    const partial = tour.partial, done = tourDone(), basics = !partial && tourBasicsDone();
    const head = el('div', 'am-tour-hhead', home);
    el('div', 'am-tour-hkick', head).textContent = 'r1fy ' + VERSION_NAME;
    el('div', 'am-tour-htitle', head).textContent = partial ? "What's new" : basics ? 'What next?' : tourFresh ? 'Welcome' : 'Take a tour';
    el('div', 'am-tour-hsub', head).textContent = partial ? 'A quick look at what was added.' :
      basics ? 'Pick a part to explore, or start listening.' : 'Start with the basics, or pick a tile.';
    // a pre-release (version_name like 2.0-pre): said so, under the title
    if (/pre|beta|rc/i.test(VERSION_NAME)) el('div', 'am-tour-hpre', head).textContent = 'Pre-release: things may still change before the full release.';
    const grid = el('div', 'am-tour-grid', home);
    let n = 0;
    const tile = (label, sub, cls, color, w, h, icon, go) => {
      const b = el('button', 'am-tour-tile ' + cls, grid);
      b.type = 'button';
      b.style.setProperty('--c', color);
      b.style.gridColumn = 'span ' + w;
      b.style.gridRow = 'span ' + h;
      b.style.animationDelay = n++ * 45 + 'ms';
      if (icon) tourIcon(b, icon, 'am-tour-ticon');
      const t = el('span', 'am-tour-tlabel', b);
      t.textContent = label;
      if (sub) el('span', 'am-tour-tsub', b).textContent = sub;
      b.addEventListener('click', go);
      return b;
    };
    // counted: what is offered right now (the tape step is left out while there is no tape)
    const steps = tour.pages.filter(p => p.step && p.step.id !== 'play' && (!p.step.when || p.step.when()));
    const ix = f => tour.pages.map((p, i) => p.step && f(p) ? i : -1).filter(i => i > 0);
    const nb = steps.filter(p => p.step.basic).length;
    // every step in order, then back to the tiles
    if (!partial) {
      const full = tourButton(head, '', 'am-tour-full', () => tourRun(ix(() => true)));
      tourIcon(full, P.play, 'am-tour-fullicon');
      el('span', null, full).textContent = 'Full tour';
      el('span', 'am-tour-fullsub', full).textContent = steps.length + ' steps';
    }
    const start = partial ? tile('See it', steps.length + (steps.length === 1 ? ' step' : ' steps'), 'am-tour-start', '#fa586a', 2, 2, P.play,
        () => tourRun(ix(() => true)))
      : basics ? tile('Start listening', 'Close the tour', 'am-tour-start', '#fa586a', 2, 2, P.play, () => endTour('done'))
      : tile('Start', 'The basics, ' + nb + ' steps', 'am-tour-start', '#fa586a', 2, 2, P.play,
        () => tourRun(ix(p => p.step.basic || p.step.id === 'play')));
    // the cover as the tile's own background, with the shade over it: a separate <img> could be painted over the
    // label and stay so until something else repainted the tile
    if (!tourIdle() && art.src) {
      start.classList.add('am-tour-hasart');
      start.style.setProperty('--art', 'url(' + JSON.stringify(art.src) + ')');
    }
    const chapters = [...new Set(steps.map(p => p.ch))];
    for (const ch of chapters) {
      const c = TOUR_CHAPTERS[ch] || { color: '#555', w: 1, h: 1 };
      const mine = steps.filter(p => p.ch === ch), k = mine.length, left = mine.filter(p => !done.has(p.step.id)).length, all = !left;
      const t = tile(ch, all ? 'Done' : left < k ? left + ' of ' + k + ' left' : k + (k === 1 ? ' step' : ' steps'), all ? 'am-tour-tdone' : '', c.color, partial ? 1 : c.w, c.h, c.icon,
        // on from where Start (or an earlier visit) got to: only what has not been shown; a finished part runs again.
        // ('play' goes before the bar's steps: seen, too, once they are)
        () => tourRun(ix(p => p.ch === ch && (all || (!done.has(p.step.id) && !(p.step.id === 'play' && done.has('bar')))))));
      if (all) tourIcon(t, 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z', 'am-tour-tcheck');
      else if (mine.some(p => p.isNew)) el('span', 'am-tour-tnew', t).textContent = 'New';
    }
    const foot = el('div', 'am-tour-hfoot', home);
    // "Don't show this again": no tiles after the page loads (Settings > Misc > Updates still opens them)
    const hide = tourButton(foot, '', 'am-tour-link am-tour-check', () => {
      const on = store.get(TOUR_HIDE_KEY, '') !== '1';
      store.set(TOUR_HIDE_KEY, on ? '1' : '0');
      showHide();
    });
    hide.setAttribute('role', 'checkbox');
    const box = el('span', 'am-tour-box', hide);
    box.append(svg('M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z'));
    el('span', null, hide).textContent = "Don't show this again";
    const showHide = () => { const on = store.get(TOUR_HIDE_KEY, '') === '1'; hide.setAttribute('aria-checked', String(on)); hide.classList.toggle('am-on', on); };
    showHide();
    if (partial) tourButton(foot, 'All changes', 'am-tour-link', () => { endTour('later'); openChangelog('all'); });
    tourButton(foot, 'Later', 'am-tour-link', () => endTour('later')).title = 'Remind me on the next page load';
    tourButton(foot, 'Close', 'am-tour-link', () => endTour('skip'));
    if (!isMobile()) tourKeyHint(foot, [['← ↑ ↓ →', 'pick a tile'], ['Enter', 'open it']]);
    start.focus({ preventScroll: true });
  };

  const tourShow = i => {
    tourUndo();
    tour.i = i;
    tour.tried = false;
    const page = tour.pages[i], s = page.step;
    tour.side = null;
    tour.scrollGoal = null;
    tour.userScrolled = false;
    const { root, home, card, tag, neu, count, title: head, body, ctl, tryRow, tryText, foot, main } = tourUi;
    root.classList.toggle('am-tour-athome', page.kind === 'home');
    if (page.kind === 'home') {
      tourSheetClose();
      if (zenPreview) closeZen();
      if (tour.gm) { tour.gm = false; gmShut(); }
      closeMenu();
      tourHome();
      return;
    }
    tour.found = false;
    tour.gmSeen = false;
    if (s && s.zen) openZenPreview();
    else if (zenPreview) closeZen();
    if (s && s.gm) { tour.gm = true; tourGmOpen(typeof s.gm === 'string' ? s.gm : ''); }
    else if (tour.gm) { tour.gm = false; gmShut(); }
    if (s && s.set && !isMobile()) {
      tour.found = tourSheetOpen(s.set);
      if (!tour.found) tourSheetClose();                   // no such category: a card in the middle, over the page
    } else tourSheetClose();
    if (s && s.before) tour.undo = s.before();

    if (s && s.id !== 'play') tourDoneAdd(s.id);
    const run = (tour.run || []).filter(k => { const t = tour.pages[k].step; return t.id !== 'play' && (!t.when || t.when()); }), last = tour.run && tour.run.indexOf(i) === tour.run.length - 1;
    tag.replaceChildren();
    const c = s && TOUR_CHAPTERS[page.ch];
    if (c && c.icon) tourIcon(tag, c.icon, 'am-tour-tagicon');
    el('span', null, tag).textContent = page.ch || 'r1fy';
    tag.style.setProperty('--c', c ? c.color : '#fa586a');
    neu.hidden = !page.isNew;
    neu.textContent = page.isNew ? 'New' : '';
    count.textContent = s && s.id !== 'play' ? (run.indexOf(i) + 1) + ' / ' + run.length : '';
    head.textContent = s ? s.title : page.title;
    body.textContent = s ? (typeof s.text === 'function' ? s.text() : s.text) : page.text;
    ctl.replaceChildren();
    if (s && s.controls) s.controls(ctl);
    tryRow.hidden = !(s && s.try);
    tryRow.classList.remove('am-done');
    main.classList.remove('am-tour-pulse');
    if (s && s.try) tryText.textContent = s.try.text;

    foot.replaceChildren();
    tourButton(foot, 'Back', 'am-tour-push am-set-soft', () => tourNext(-1));
    const next = tourButton(foot, s && s.id === 'play' ? 'Skip' : last ? 'Done' : 'Next', 'am-set-primary', () => tourNext(1));
    next.focus({ preventScroll: true });
    // the keys, until they have been used once (then never again)
    tourUi.keys.replaceChildren();
    if (!isMobile() && store.get(TOUR_KEYS_KEY, '') !== '1') tourKeyHint(tourUi.keys, [['← →', 'back and next'], ['Esc', 'close']]);
    card.classList.remove('am-tour-swap');
    void card.offsetWidth;
    card.classList.add('am-tour-swap');
    tourPlace();
    cancelAnimationFrame(tourRaf);
    tourRaf = requestAnimationFrame(() => { tourPlace(); root.classList.remove('am-tour-first'); });
  };

  // from: undefined = every step; a version = as an update from it would show; list = just these steps
  // Settings > Misc > What's new (and its shortcut): the tour's page of what 2.0 added; the written list is linked from it
  const openWhatsNew = () => openChangelog('all');
  const startTour = (from, list) => {
    if (zenEl || isFullscreen()) return;
    endTour('later');
    closeMenu();
    closeSettings();
    closePalette();
    closeChangelog();
    const valid = tourValid();
    let steps = list || valid;
    if (!list && from !== undefined && cmpV(from, TOUR_FIRST) >= 0) steps = valid.filter(s => cmpV(s.since, from) > 0);
    const here = tourHere;
    const play = valid.find(s => s.id === 'play');
    steps = steps.filter(s => s.id !== 'play' && here(s));
    if (!steps.length) return;
    const partial = steps.length < valid.filter(s => s.id !== 'play' && here(s)).length;
    // a song first, when the bar is in it (the step skips itself if one is loaded)
    const firstBar = steps.findIndex(s => s.ch === 'The bar');
    if (play && firstBar >= 0) steps.splice(firstBar, 0, play);
    const pages = [{ kind: 'home' }];
    for (const s of steps) pages.push({ step: s, ch: s.ch, isNew: !tourFresh && cmpV(s.since, TOUR_FIRST) > 0 });

    const root = tourEl = el('div', 'am-tour am-tour-first', document.body);
    document.documentElement.classList.add('am-tour-on');
    tour = { pages, i: 0, run: null, undo: null, sheet: null, found: false, back: document.activeElement, partial, tried: false, doneAt: 0 };
    const dim = el('div', 'am-tour-dim', root);
    const rings = el('div', 'am-tour-rings', root);
    const card = el('div', 'am-tour-card', root);
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'am-tour-title');
    const top = el('div', 'am-tour-top', card);
    const tag = tourButton(top, '', 'am-tour-tag', () => tourShow(0));
    tag.title = 'All tiles';
    const neu = el('span', 'am-tour-new', top);
    const count = el('span', 'am-tour-count', top);
    const x = tourButton(top, '', 'am-tour-x', () => endTour('skip'));
    x.title = 'Close the tour';
    x.setAttribute('aria-label', 'Close the tour');
    x.append(svg(P_CLOSE));
    const main = el('div', 'am-tour-main', card);
    main.setAttribute('aria-live', 'polite');
    const title = el('div', 'am-tour-title', main);
    title.id = 'am-tour-title';
    const body = el('div', 'am-tour-body', main);
    const ctl = el('div', 'am-tour-ctls', main);
    const tryRow = el('div', 'am-tour-try', main);
    const tryText = el('span', null, tryRow);
    const foot = el('div', 'am-tour-foot', card);
    tourUi.keys = el('div', 'am-tour-keys', card);
    const home = el('div', 'am-tour-home', root);
    home.setAttribute('role', 'dialog');
    home.setAttribute('aria-modal', 'true');
    home.setAttribute('aria-label', 'r1fy tour');
    Object.assign(tourUi, { root, dim, rings, card, tag, neu, count, title, body, ctl, tryRow, tryText, foot, main, home });
    root.classList.toggle('am-tour-still', reduceMotion.matches);
    // clicks on the cover and the card stay here; the holes are not ours, so the page gets those. A click on the
    // cover does nothing but nudge the card (only ×, Esc, Later or Skip end the tour): trying things, a click lands
    // beside the hole easily
    for (const t of ['click', 'dblclick', 'contextmenu', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
      root.addEventListener(t, e => {
        e.stopPropagation();
        if (t === 'contextmenu') e.preventDefault();
        if (t === 'click' && e.target === dim && !reduceMotion.matches) {
          card.classList.remove('am-tour-nudge');
          void card.offsetWidth;
          card.classList.add('am-tour-nudge');
        }
      });
    }
    root.addEventListener('wheel', e => { e.stopPropagation(); if (!card.contains(e.target) && !home.contains(e.target)) e.preventDefault(); }, { passive: false });
    // every frame: the cut-out follows a scroll exactly (rings and cover); the card waits for it to settle
    const loop = () => { if (!tourEl || tourEl !== root) return; tourPlace(); tourGmWatch(); tourTimer = requestAnimationFrame(loop); };
    tourTimer = requestAnimationFrame(loop);
    card.style.visibility = 'hidden';                     // until it has a place
    tourShow(0);
  };
  window.amTour = from => startTour(from);

  // While the tour runs, keys on the card or on nothing in particular are ours: no r1fy shortcut and no Spotify
  // hotkey fires (Space would pause). Keys in something the user clicked in a hole (a slider, the pad) go there.
  const tourKeys = e => {
    if (!tourEl) return;
    const a = document.activeElement;
    const atHome = tour.pages[tour.i].kind === 'home';
    const box = atHome ? tourUi.home : tourUi.card;
    const inBox = box.contains(e.target);
    const live = !inBox && !atHome && a && a !== document.body && !tourEl.contains(a) && !(zenEl && zenEl.contains(a)) && a !== gmEl;
    if (e.key === 'Escape') {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.type !== 'keydown' || e.repeat) return;
      if (menuEl) closeMenu(); else endTour('skip');
      return;
    }
    // ← → move the tour anywhere but where they mean something: a slider, a text box, the equalizer pad
    const arrowsTaken = a && a.matches && a.matches('input:not([type=button], [type=checkbox], [type=color]), textarea, select, [role=slider], [contenteditable=""], [contenteditable=true]');
    if (live && !((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !arrowsTaken)) return;
    e.stopImmediatePropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.type !== 'keydown') return;
      const all = [...box.querySelectorAll('button')].filter(b => !b.hidden && b.getClientRects().length);
      const i = all.indexOf(a);
      const n = all[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length];
      if (n) n.focus({ preventScroll: true });
      return;
    }
    if (!atHome && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(inBox && a.closest('.am-tour-seg'))) {
      e.preventDefault();
      if (e.type !== 'keydown' || e.repeat) return;
      if (store.get(TOUR_KEYS_KEY, '') !== '1') store.set(TOUR_KEYS_KEY, '1');      // learnt: no more hint
      tourNext(e.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    if (atHome && /^Arrow/.test(e.key)) {
      e.preventDefault();
      if (e.type !== 'keydown') return;
      // move to the nearest tile that way
      const tiles = [...tourUi.home.querySelectorAll('.am-tour-tile')];
      const cur = tiles.includes(a) ? a.getBoundingClientRect() : null;
      if (!cur) { if (tiles[0]) tiles[0].focus(); return; }
      const [dx, dy] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      const cx = (cur.left + cur.right) / 2, cy = (cur.top + cur.bottom) / 2;
      let best = null, bd = Infinity;
      for (const t of tiles) {
        if (t === a) continue;
        const r = t.getBoundingClientRect(), x = (r.left + r.right) / 2 - cx, y = (r.top + r.bottom) / 2 - cy;
        const along = x * dx + y * dy;
        if (along <= 4) continue;
        const d = along + Math.abs(x * dy + y * dx) * 2;
        if (d < bd) { bd = d; best = t; }
      }
      if (best) best.focus();
      return;
    }
    if (/^(Arrow|Page|Home|End)/.test(e.key) || (e.key === ' ' || e.key === 'Enter') && !inBox) e.preventDefault();
  };
  for (const type of ['keydown', 'keyup', 'keypress']) addEventListener(type, tourKeys, true);
  // the tiles are a modal page: focus stays on them
  addEventListener('focusin', e => {
    if (!tourEl || tour.pages[tour.i].kind !== 'home' || tourUi.home.contains(e.target)) return;
    const b = tourUi.home.querySelector('.am-tour-tile');
    if (b) b.focus({ preventScroll: true });
  }, true);
  addEventListener('resize', () => { if (tourEl) tourPlace(); });
  // the user scrolls the settings: the highlight follows the rows again, not where the tour's glide was going
  for (const t of ['wheel', 'touchmove']) addEventListener(t, e => { if (tourEl && setEl && setEl.contains(e.target)) tour.userScrolled = true; }, { capture: true, passive: true });

  const tourStyle = el('style', null, document.head);
  tourStyle.textContent = `
    .am-tour { position: fixed; inset: 0; z-index: 100006; overflow: hidden; pointer-events: none;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); color: #fff; }
    .am-tour.am-tour-out { opacity: 0; transition: opacity .16s ease; }
    .am-tour-dim { position: absolute; inset: 0; background: rgb(0 0 0 / .6); pointer-events: auto; }
    .am-tour-ring { position: absolute; left: 0; top: 0; box-sizing: border-box; pointer-events: none; border: 2px solid rgb(255 255 255 / .55);
      box-shadow: 0 0 0 4px rgb(250 88 106 / .25); will-change: transform; }
    .am-tour-ring[hidden] { display: none; }
    html.am-tour-on .am-set-back { background: none; }
    html.am-zen-on .am-tour { z-index: 2147483001; }
    .am-tour-nudge { animation: am-tour-shake .3s ease; }
    @keyframes am-tour-shake { 25% { translate: -5px 0; } 75% { translate: 5px 0; } }

    .am-tour-card { position: absolute; box-sizing: border-box; width: min(380px, calc(100% - 28px)); max-height: calc(100% - 28px);
      overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; padding: 18px 20px 16px; border-radius: 22px;
      pointer-events: auto; text-align: left;
      background: rgb(30 30 33 / .9); backdrop-filter: blur(40px) saturate(190%); -webkit-backdrop-filter: blur(40px) saturate(190%);
      border: 1px solid rgb(255 255 255 / .14); box-shadow: 0 20px 60px rgb(0 0 0 / .55), inset 0 1px 0 rgb(255 255 255 / .07);
      transition: left .35s cubic-bezier(.2, .8, .2, 1), top .35s cubic-bezier(.2, .8, .2, 1); }
    .am-tour-swap .am-tour-main { animation: am-tour-in .26s cubic-bezier(.2, .8, .2, 1); }
    @keyframes am-tour-in { from { opacity: 0; translate: 10px 0; } }
    .am-tour-athome .am-tour-card, .am-tour-athome .am-tour-rings { display: none; }
    .am-tour-athome .am-tour-dim { clip-path: none !important; }
    .am-tour-first .am-tour-ring, .am-tour-first .am-tour-card { transition: none; }
    .am-tour-still .am-tour-ring, .am-tour-still .am-tour-card, .am-tour-still .am-tour-tile { transition: none; animation: none; }
    .am-tour-still .am-tour-main { animation: none; }
    .am-tour-top { display: flex; align-items: center; gap: 8px; min-height: 26px; }
    .am-tour-card .am-tour-tag { all: unset; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 7px;
      border-radius: 8px; background: var(--c); font-size: 12.5px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; }
    .am-tour-card .am-tour-tag:hover { filter: brightness(1.12); }
    .am-tour-card .am-tour-tag:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .am-tour-tagicon { width: 15px; height: 15px; fill: currentColor; }
    .am-tour-new { padding: 3px 8px; border-radius: 7px; background: #fff; color: #111; font-size: 12px; font-weight: 800;
      letter-spacing: .04em; text-transform: uppercase; }
    .am-tour-new[hidden] { display: none; }
    .am-tour-count { margin-left: auto; font-size: 13px; color: rgb(255 255 255 / .45); font-variant-numeric: tabular-nums; }
    .am-tour-card .am-tour-x { all: unset; cursor: pointer; display: grid; place-items: center; width: 28px; height: 28px; margin-right: -6px;
      border-radius: 50%; color: rgb(255 255 255 / .6); }
    .am-tour-card .am-tour-x:hover { background: rgb(255 255 255 / .1); color: #fff; }
    .am-tour-card .am-tour-x:focus-visible { outline: 2px solid #fff; }
    .am-tour-x svg { width: 18px; height: 18px; fill: currentColor; }
    .am-tour-title { font-size: 26px; font-weight: 800; margin: 12px 0 0; line-height: 1.15; letter-spacing: -.01em; }
    .am-tour-body { font-size: 16.5px; line-height: 1.45; margin-top: 8px; color: rgb(255 255 255 / .78); }
    .am-tour-body:empty { display: none; }
    .am-tour-ctls { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 14px; }
    .am-tour-ctls:empty { display: none; }
    .am-tour-ctl { flex: 1 1 100%; }
    .am-tour-ctl-label { font-size: 12.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: rgb(255 255 255 / .5); margin-bottom: 6px; }
    .am-tour-seg { display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: rgb(255 255 255 / .08); }
    .am-tour-segbtn { all: unset; flex: 1; cursor: pointer; text-align: center; padding: 9px 4px; border-radius: 10px; font-size: 15px; font-weight: 600;
      color: rgb(255 255 255 / .75); transition: background .15s ease, color .15s ease; }
    .am-tour-segbtn:hover { background: rgb(255 255 255 / .1); color: #fff; }
    .am-tour-segbtn.am-on { background: #fff; color: #111; }
    .am-tour-segbtn:focus-visible { outline: 2px solid #fff; outline-offset: 1px; }
    .am-tour-card .am-tour-big { width: 100%; padding: 12px; font-size: 16px; font-weight: 700; background: #fa586a; color: #fff; }
    .am-tour-card .am-tour-big:hover { filter: brightness(1.1); }
    .am-tour-try { display: flex; align-items: center; gap: 10px; margin-top: 14px; padding: 11px 14px; border-radius: 14px;
      background: rgb(255 255 255 / .07); font-size: 16px; font-weight: 600; transition: background .25s ease; }
    .am-tour-try[hidden] { display: none; }
    .am-tour-try.am-done { background: rgb(48 209 88 / .22); }
    .am-tour-foot { display: flex; align-items: center; gap: 6px; margin-top: 18px; }
    .am-tour-foot .am-set-btn { padding: 10px 16px; font-size: 15px; white-space: nowrap; }
    .am-tour-foot .am-set-primary { padding: 10px 26px; margin-left: auto; }
    .am-tour-pulse ~ .am-tour-foot .am-set-primary { animation: am-tour-nudge 1.2s ease-in-out infinite; }
    @keyframes am-tour-nudge { 50% { box-shadow: 0 0 0 6px rgb(255 255 255 / .18); } }
    .am-tour-card .am-set-btn:focus-visible { outline: 2px solid rgb(255 255 255 / .7); outline-offset: 1px; }
    .am-tour-card .am-set-primary:focus:not(:focus-visible) { background: #fff; }

    /* the tiles */
    .am-tour-home { display: none; position: absolute; inset: 0; box-sizing: border-box; pointer-events: auto; overflow: auto;
      flex-direction: column; justify-content: center; gap: 4vh; padding: 6vh 7vw;
      background: radial-gradient(120% 90% at 0% 0%, rgb(250 88 106 / .22), transparent 60%), rgb(10 10 12 / .78);
      backdrop-filter: blur(28px) saturate(160%); -webkit-backdrop-filter: blur(28px) saturate(160%); }
    .am-tour-athome .am-tour-home { display: flex; }
    .am-tour-hkick { font-size: 14px; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: rgb(255 255 255 / .55); }
    .am-tour-htitle { font-size: clamp(44px, 7vw, 92px); font-weight: 300; line-height: 1; letter-spacing: -.02em; margin-top: 6px; }
    .am-tour-hsub { font-size: 19px; color: rgb(255 255 255 / .7); margin-top: 12px; }
    .am-tour-hpre { display: inline-block; margin-top: 12px; padding: 5px 12px; border-radius: 999px; font-size: 14px;
      color: #ffd88a; background: rgb(255 190 60 / .14); border: 1px solid rgb(255 190 60 / .35); }
    .am-tour-grid { --t: clamp(104px, 11.5vw, 168px); display: grid; grid-auto-flow: column dense; grid-template-rows: repeat(2, var(--t));
      grid-auto-columns: var(--t); gap: 10px; perspective: 1200px; padding: 6px; margin: -6px; overflow-x: auto; scrollbar-width: none; }
    .am-tour-tile { all: unset; position: relative; overflow: hidden; box-sizing: border-box; cursor: pointer; display: flex; flex-direction: column;
      justify-content: flex-end; padding: 14px 16px; background: var(--c); color: #fff; outline: 3px solid transparent; outline-offset: -3px;
      transform-origin: 0 50%; animation: am-tour-tile .5s cubic-bezier(.15, .85, .25, 1) backwards;
      transition: transform .18s ease, outline-color .15s ease, filter .15s ease; }
    @keyframes am-tour-tile { from { opacity: 0; transform: translateX(80px) rotateY(-50deg); } }
    .am-tour-tile:hover, .am-tour-tile:focus-visible { outline-color: #fff; transform: scale(1.035); z-index: 1; filter: brightness(1.08); }
    .am-tour-tile.am-tour-start:hover, .am-tour-tile.am-tour-start:focus-visible { transform: scale(1.012); }
    .am-tour-tile:active { transform: scale(.97); }
    .am-tour-ticon { position: absolute; left: 16px; top: 14px; width: 34%; max-width: 46px; aspect-ratio: 1; fill: currentColor; }
    .am-tour-tlabel { position: relative; font-size: 19px; font-weight: 700; line-height: 1.1; }
    .am-tour-tsub { position: relative; font-size: 13.5px; font-weight: 500; opacity: .75; margin-top: 3px; }
    .am-tour-tnew { position: absolute; right: 10px; top: 10px; padding: 3px 7px; background: #fff; color: #111; font-size: 11px;
      font-weight: 800; letter-spacing: .06em; text-transform: uppercase; }
    .am-tour-start { background: linear-gradient(135deg, #fa586a, #b5179e 70%, #7209b7); }
    .am-tour-start .am-tour-ticon { width: 64px; max-width: none; height: 64px; }
    .am-tour-start .am-tour-tlabel { font-size: clamp(28px, 3vw, 40px); font-weight: 800; }
    .am-tour-start .am-tour-tsub { font-size: 15px; }
    .am-tour-start.am-tour-hasart { background: linear-gradient(to top, rgb(0 0 0 / .75), rgb(0 0 0 / .1) 60%, rgb(250 88 106 / .25)),
      var(--art) center / cover, #b5179e; }
    .am-tour-hasart .am-tour-ticon, .am-tour-hasart .am-tour-tlabel, .am-tour-hasart .am-tour-tsub { filter: drop-shadow(0 1px 6px rgb(0 0 0 / .6)); }
    .am-tour-home .am-tour-full { all: unset; cursor: pointer; display: flex; width: max-content; align-items: center; gap: 8px; margin-top: 14px;
      padding: 8px 16px 8px 12px; border-radius: 999px; background: rgb(255 255 255 / .1); font-size: 15px; font-weight: 700; color: #fff;
      transition: background .15s ease; }
    .am-tour-home .am-tour-full:hover, .am-tour-home .am-tour-full:focus-visible { background: rgb(255 255 255 / .2); }
    .am-tour-fullicon { width: 18px; height: 18px; fill: currentColor; }
    .am-tour-fullsub { font-weight: 500; color: rgb(255 255 255 / .6); }
    .am-tour-hfoot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .am-tour-tcheck { position: absolute; right: 10px; top: 10px; width: 22px; height: 22px; padding: 3px; border-radius: 50%;
      background: #fff; fill: #111; }
    .am-tour-tdone .am-tour-tsub { opacity: .9; }
    .am-tour-home .am-tour-hfoot .am-tour-check { display: inline-flex; flex-direction: row; align-items: center; gap: 8px; margin-right: 8px; }
    .am-tour-box { width: 16px; height: 16px; border-radius: 4px; box-sizing: border-box; border: 1.5px solid rgb(255 255 255 / .55);
      display: grid; place-items: center; }
    .am-tour-box svg { width: 13px; height: 13px; fill: #111; opacity: 0; }
    .am-tour-check.am-on .am-tour-box { background: #fff; border-color: #fff; }
    .am-tour-check.am-on .am-tour-box svg { opacity: 1; }
    .am-tour-sethint { display: flex; align-items: center; gap: 2px; margin-left: auto; padding: 4px; border-radius: 999px; flex-shrink: 0;
      background: rgb(250 88 106 / .16); font-size: 13px; color: rgb(255 255 255 / .9); white-space: nowrap; }
    .am-tour-sethint + .am-set-x { margin-left: 0; }
    .am-tour-sethint-t { padding: 0 8px 0 10px; }
    .am-tour-sethint button { all: unset; cursor: pointer; padding: 5px 12px; border-radius: 999px; font-weight: 600; }
    .am-tour-sethint .am-tour-sethint-go { background: #fa586a; color: #fff; }
    .am-tour-sethint .am-tour-sethint-x { color: rgb(255 255 255 / .55); }
    .am-tour-sethint button:hover, .am-tour-sethint button:focus-visible { filter: brightness(1.15); color: #fff; }
    .am-tour-hfoot .am-tour-hint { margin-left: auto; }
    .am-tour-hint { display: flex; flex-wrap: wrap; gap: 6px 16px; font-size: 13px; color: rgb(255 255 255 / .5); }
    .am-tour-hintitem { display: inline-flex; align-items: center; gap: 4px; }
    .am-tour-hintitem span { margin-left: 3px; }
    .am-tour-hint kbd { min-width: 20px; padding: 2px 6px; box-sizing: border-box; border-radius: 6px; text-align: center;
      font-family: inherit; font-size: 12px; font-weight: 600; line-height: 1.3; color: rgb(255 255 255 / .8); background: rgb(255 255 255 / .1);
      box-shadow: inset 0 -1px 0 rgb(255 255 255 / .12); }
    .am-tour-home .am-tour-hint { font-size: 15px; }
    .am-tour-home .am-tour-hint kbd { font-size: 14px; padding: 3px 8px; }
    .am-tour-keys:empty { display: none; }
    .am-tour-keys { margin-top: 12px; display: flex; justify-content: center; }
    .am-tour-home .am-tour-link { all: unset; cursor: pointer; padding: 8px 4px; margin-right: 18px; font-size: 16px; font-weight: 600;
      color: rgb(255 255 255 / .6); }
    .am-tour-home .am-tour-link:hover, .am-tour-home .am-tour-link:focus-visible { color: #fff; text-decoration: underline; }
    @media (max-width: 700px) {
      .am-tour-home { justify-content: flex-start; }
      .am-tour-grid { grid-template-rows: repeat(3, var(--t)); --t: 30vw; }
    }
    @media (prefers-reduced-motion: reduce) { .am-tour-ring, .am-tour-card, .am-tour-tile, .am-tour-main { transition: none; animation: none; } }
  `;

  // after the page has loaded: the steps not seen yet. Not over zen, fullscreen, the settings or anything else of
  // ours, not while typing, not in a background tab; it waits for those (up to about 10 minutes)
  let tourWait = 0;
  const tourOffer = () => {
    let tries = 0;
    const go = () => {
      if (!tourDue() || tourEl) return;
      const a = document.activeElement;
      if (zenEl || setEl || clEl || gmEl || palEl || menuEl || document.hidden || isFullscreen() ||
          a && (a.isContentEditable || /^(INPUT|TEXTAREA)$/.test(a.tagName))) {
        if (++tries < 300) tourWait = setTimeout(go, 2000);
        return;
      }
      const news = tourUnseen();                            // new steps since it was closed: shown as "What's new"
      startTour(undefined, news.length ? news : undefined);
    };
    tourWait = setTimeout(go, TOUR_WAIT_MS);
  };
  tourOffer();

  const tourOff = () => {
    clearTimeout(tourWait);
    endTour('off');
    tourStyle.remove();
  };
  /* ---------- "What's new": a popup with the changes, after an update ---------- */
  // The version last seen is kept in localStorage ("am-seen-version"). When the script's VERSION (put in by build.mjs
  // from the manifest) is newer, the popup lists every version since then, once, a moment after the page has loaded.
  // Setting "Show what's new after an update" (Misc) turns it off; Misc > What's new opens the whole list any time.
  // CHANGELOG: newest first. v is the manifest version; name (optional) is shown instead, like the manifest's version_name.
  // An entry newer than VERSION is the next update, still being made: it shows only in the
  // whole list (marked "Next update"), never as a popup.
  const CHANGELOG = [
    { v: '0.3.0', date: '2026-12-29', title: 'The visualiser, the equalizer and spatial sound', items: [
      'Visualiser (off by default): the music as bars growing out of the player bar. Bars, Line, Dots or Matrix; white, the album\'s colors, a rainbow, your own gradient or glass; size, shape, peaks and motion',
      'Sound: an equalizer as one tone pad, warm to bright and mids forward or back, and spatial sound that makes the stereo wider with a little room. Speed is on the same page now',
      'All of it is r1ytm\'s, on Spotify\'s own sound. Shortcuts for all three, with no key until you set one',
      'Fixed: Speed could take hold of a silent clip in the right panel instead of the song',
    ] },
    { v: '0.2.4', date: '2026-12-29', title: 'Your profile is back in the top bar', items: [
      'The profile circle shows again, without the green ring around it. Both are switches in Misc > Top bar',
      'Fixed: an empty circle stayed behind when the profile was hidden',
    ] },
    { v: '0.2.3', date: '2026-12-29', title: 'An even cleaner top bar', items: [
      'The bell, friend activity and your profile are hidden too. Misc > Top bar brings each one back',
    ] },
    { v: '0.2.2', date: '2026-12-29', title: 'A cleaner top bar', items: [
      'The Spotify logo and Install App are hidden. Misc > Top bar brings them back',
    ] },
    { v: '0.2.1', date: '2026-12-29', title: 'Fix: a block of color on the home page', items: [
      'The top of the home page turned into a flat block of color after pointing at one of the tiles there',
    ] },
    { v: '0.2.0', date: '2026-12-29', title: 'Lyrics', items: [
      'The lyrics page is new: large lines over the album\'s colors, the one being sung lit up and the others faded and blurred, with the cover beside them. Point at the lyrics to read them all, click a line to jump to it',
      'New settings page Lyrics: text size, blur, cover, or Spotify\'s own look',
      'Fixed: the search list and other menus of Spotify were see-through',
      'Background > Panel opacity: how solid the library and the page are. They are a little darker by default',
    ] },
    { v: '0.1.2', date: '2026-12-29', title: 'Fix: a black page after a refresh in zen mode', items: [
      'A zen session that was still running came back as an empty black page after a refresh',
    ] },
    { v: '0.1.1', date: '2026-12-29', title: 'The whole page, not just the bar', items: [
      'New background: Album, on by default. The page takes its colors from the cover of the song, and the library, the page and the right panel turn to glass. Background > Spotify brings the plain look back',
      'Fixed: backgrounds and themes did almost nothing on the current Spotify page, and the page did not keep clear of the bar',
      'Fixed: the like button, and Add to queue, Add to playlist, Song radio and View credits in the 3-dot menu',
      'Fixed: the gap and the overlap in the tiles of the tour',
    ] },
    { v: '0.1.0', date: '2026-12-29', title: 'r1ytm, now for Spotify', items: [
      'The floating bar replaces the Spotify web player\'s own: playback, like, volume, lyrics and queue, at the bottom, top, left or right',
      'Click the cover for a player page, with vinyl, the art circle and ripple covers',
      'Speed in the 3-dot menu, share links (link, Markdown or URI), shortcuts and the Ctrl+K palette',
      'Themes, fonts, backgrounds and the gradient maker, zen mode, AI songs, auto-hide, the up-next peek and the tour',
      'Not here: the equalizer, spatial sound, the visualiser, crossfade and lyrics in zen mode',
    ] },
  ];
  const SEEN_KEY = 'am-seen-version';
  // -1, 0, 1 for "1.10.0" vs "1.9.0" (number by number, not as text)
  const cmpV = (a, b) => {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return Math.sign(d);
    }
    return 0;
  };

  let clEl = null;
  const closeChangelog = () => {
    if (!clEl) return;
    const c = clEl;
    clEl = null;
    c.classList.add('am-set-out');
    setTimeout(() => c.remove(), dur(180));
  };
  // which: 'all', or a list of entries (the ones since the last version seen)
  const openChangelog = which => {
    if (clEl) return;
    closeMenu();
    const all = which === 'all';
    const back = el('div', 'am-set-back am-cl-back', document.body);
    const p = el('div', 'am-set am-cl', back);
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', "What's new in r1fy");
    const head = el('div', 'am-set-head', p);
    el('div', 'am-set-logo', head).append(ytLogo());
    const ht = el('div', 'am-set-htext', head);
    el('div', 'am-set-title', ht).textContent = "What's new";
    el('div', 'am-set-sub', ht).textContent = 'r1fy ' + VERSION_NAME;
    const x = el('button', 'am-set-x', head);
    x.title = 'Close';
    x.append(svg(P_CLOSE));
    x.addEventListener('click', closeChangelog);

    const list = el('div', 'am-cl-list', p);
    const render = entries => {
      list.replaceChildren();
      for (const e of entries) {
        const box = el('div', 'am-cl-ver', list);
        const top = el('div', 'am-cl-top', box);
        el('span', 'am-cl-v', top).textContent = e.name || e.v;    // name: what people see (1.99.0 is 2.0-pre)
        const next = cmpV(e.v, VERSION) > 0;
        if (next || e.date) el('span', 'am-cl-date', top).textContent = next ? 'Next update' : e.date;
        if (e.title) el('div', 'am-cl-title', box).textContent = e.title;
        const ul = el('ul', 'am-cl-items', box);
        for (const t of e.items) el('li', null, ul).textContent = t;
      }
    };
    const shown = all ? CHANGELOG : which;
    render(shown);
    if (!all && shown.length < CHANGELOG.length) {
      const more = ui.button(el('div', 'am-cl-more', p), 'Earlier versions', () => { render(CHANGELOG); more.parentNode.remove(); });
    }

    const opt = el('div', 'am-set-card am-cl-opt', p);
    ui.toggle(opt, "Show what's new after an update", () => settings.whatsNew,
      v => { settings.whatsNew = v; saveSettings(); });
    const foot = el('div', 'am-set-foot', p);
    const done = el('button', 'am-set-btn am-set-primary', foot);
    done.textContent = 'Done';
    done.addEventListener('click', closeChangelog);
    done.style.marginLeft = 'auto';

    back.addEventListener('click', e => { if (e.target === back) closeChangelog(); });
    back.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Escape') closeChangelog();
    });
    clEl = back;
    done.focus({ preventScroll: true });
  };
  window.amWhatsNew = () => openChangelog('all');

  const clStyle = el('style', null, document.head);
  clStyle.textContent = `
    .am-cl-back { z-index: 100004; }
    .am-set.am-cl { width: min(540px, 100%); display: flex; flex-direction: column; }
    .am-cl-list { overflow-y: auto; min-height: 0; margin: 0 -4px; padding: 0 4px; scrollbar-width: thin; }
    .am-cl-ver { padding: 14px 16px; border-radius: 14px; background: rgb(255 255 255 / .06); }
    .am-cl-ver + .am-cl-ver { margin-top: 8px; }
    .am-cl-top { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; }
    .am-cl-v { font-size: 17px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .am-cl-date { font-size: 13px; color: rgb(255 255 255 / .45); font-variant-numeric: tabular-nums; }
    .am-cl-title { font-size: 15px; font-weight: 600; margin-top: 4px; color: rgb(255 255 255 / .85); }
    .am-cl-items { margin: 8px 0 0; padding-left: 20px; font-size: 14.5px; line-height: 1.5; color: rgb(255 255 255 / .8); }
    .am-cl-items li + li { margin-top: 6px; }
    .am-cl-items li::marker { color: rgb(255 255 255 / .35); }
    .am-cl-more { display: flex; justify-content: center; margin-top: 10px; }
    .am-cl-opt { margin-top: 12px; }
  `;

  // after an update: the versions since the one last seen. Not on a new install, not over zen or the settings panel.
  // A new install is told apart from an update by any r1fy settings saved before (a user who never changed a setting
  // looks like a new install, and sees the next update's list instead of this one).
  const whatsNewCheck = () => {
    const seen = store.get(SEEN_KEY, '');
    if (seen && cmpV(seen, VERSION) >= 0) { if (seen !== VERSION) store.set(SEEN_KEY, VERSION); return; }
    const before = store.get('am-settings', null) !== null || store.get('am-look', null) !== null;
    const entries = !settings.whatsNew || (!seen && !before) ? [] : CHANGELOG.filter(e =>
      cmpV(e.v, VERSION) <= 0 && (seen ? cmpV(e.v, seen) > 0 : e.v === VERSION));
    if (!entries.length) { store.set(SEEN_KEY, VERSION); return; }
    let tries = 0;
    const show = () => {
      // wait while something else covers the page or the tab is in the background (up to about 10 minutes)
      if (tourDue() && tourUnseen().length) { store.set(SEEN_KEY, VERSION); return; }      // tour.js shows what is new instead
      if (zenEl || setEl || clEl || gmEl || tourEl || document.hidden) { if (++tries < 300) setTimeout(show, 2000); return; }
      store.set(SEEN_KEY, VERSION);
      openChangelog(entries);
    };
    setTimeout(show, 1500);
  };
  whatsNewCheck();

  const changelogOff = () => {
    if (clEl) clEl.remove();
    clEl = null;
    clStyle.remove();
  };
  /* ---------- backup: export / import every setting as one file (settings "Misc" -> "Backup") ---------- */
  // The file is JSON: the settings (am-settings), the bar layout, the look (am-look: font, background, page dims...),
  // zen's last length, and the files the look uses (font, background image, gradient and its strokes) from IndexedDB
  // as base64. Import checks all of it first and changes nothing when the file is not valid.
  const BACKUP_FORMAT = 1;
  const BACKUP_FILES = ['font', 'bg-image', 'bg-gradient', 'grad-paint'];      // IndexedDB keys (see look.js)
  const BACKUP_MAX = 60 * 1024 * 1024;                                         // a bigger file is not ours
  let backupMsg = '';                         // the import result, shown in the panel built again after an import

  const toB64 = buf => {
    const b = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const fromB64 = s => {
    const bin = atob(s), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  };
  // a stored file -> { kind, type, data }: the font is kept as an ArrayBuffer, the pictures as Blobs
  const packFile = async v => {
    if (v instanceof Blob) return { kind: 'blob', type: v.type || '', data: toB64(await v.arrayBuffer()) };
    if (v instanceof ArrayBuffer) return { kind: 'buffer', type: '', data: toB64(v) };
    if (ArrayBuffer.isView(v)) return { kind: 'buffer', type: '', data: toB64(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength)) };
    return null;
  };
  const unpackFile = f => {
    if (!f || typeof f !== 'object' || typeof f.data !== 'string' || !/^(blob|buffer)$/.test(f.kind)) throw new Error('a file in it is damaged');
    const b = fromB64(f.data);
    return f.kind === 'blob' ? new Blob([b], { type: typeof f.type === 'string' ? f.type : '' }) : b.buffer;
  };

  const exportSettings = async note => {
    try {
      const files = {};
      // the look's files, and the files kept with your own presets (themes.js)
      const presetKeys = userPresets.flatMap(pr => (pr.files || []).map(k => presetFileKey(pr.id, k)));
      for (const k of BACKUP_FILES.concat(presetKeys)) {
        let v = null;
        try { v = await idb.get(k); } catch {}
        const p = v ? await packFile(v) : null;
        if (p) files[k] = p;
      }
      const data = {
        app: 'r1fy', format: BACKUP_FORMAT, version: VERSION, exported: new Date().toISOString(),
        settings: Object.assign({}, settings),
        layout: layoutNow,
        look: JSON.parse(JSON.stringify(look)),
        zenMinutes: zenMins(),
        keys: Object.assign({}, keys),
        presets: JSON.parse(JSON.stringify(userPresets)),
        aiMarks: Object.assign({}, aiMarks),
        files,
      };
      const name = 'r1fy-settings-' + new Date().toISOString().slice(0, 10) + '.json';
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const a = el('a');
      a.href = url;
      a.download = name;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (note) note.textContent = 'Saved ' + name;
    } catch (e) {
      console.warn('[am-bar] export failed', e);
      if (note) note.textContent = 'Export failed: ' + (e && e.message || e);
    }
  };

  // check the file and turn it into the values to apply; throws with a short reason when it is not valid
  const readBackup = text => {
    let d;
    try { d = JSON.parse(text); } catch { throw new Error('not a JSON file'); }
    if (!d || typeof d !== 'object' || d.app !== 'r1fy') throw new Error('not an r1fy settings file');
    if (typeof d.format !== 'number' || d.format > BACKUP_FORMAT) throw new Error('made by a newer r1fy, update first');
    if (!d.settings || typeof d.settings !== 'object') throw new Error('it has no settings');
    // settings: every known key, a number in its range; a missing one goes back to its default
    const s = {};
    for (const def of SETTINGS) {
      if (!(def.key in d.settings)) { s[def.key] = def.def; continue; }
      const v = Number(d.settings[def.key]);
      if (!Number.isFinite(v)) throw new Error('the value of "' + (def.label || def.key) + '" is not a number');
      s[def.key] = Math.min(def.max, Math.max(def.min, v));
    }
    const layout = LAYOUTS.includes(d.layout) ? d.layout : 'full';
    // look: only the known keys, each of the same type as its default
    const lk = JSON.parse(JSON.stringify(LOOK_DEF));
    if (d.look && typeof d.look === 'object') {
      for (const k of Object.keys(LOOK_DEF)) {
        if (!(k in d.look)) continue;
        const v = d.look[k], def = LOOK_DEF[k];
        const ok = def === null ? v === null || typeof v === 'object'
          : typeof def === 'object' ? v && typeof v === 'object' && !Array.isArray(v)
          : typeof v === typeof def && (typeof v !== 'number' || Number.isFinite(v));
        if (!ok) throw new Error('the look value "' + k + '" is not valid');
        lk[k] = v;
      }
    }
    const zm = Number(d.zenMinutes);
    // shortcuts: only known actions, each a key combination or '' (none); anything else is left out
    const ks = {};
    if (d.keys && typeof d.keys === 'object') {
      for (const a of ACTIONS) {
        const v = d.keys[a.id];
        if (typeof v === 'string' && /^((Ctrl|Alt|Shift|Meta)\+)*[A-Za-z0-9]*$/.test(v)) ks[a.id] = v;
      }
    }
    // your own presets: id, name, and the glass / look values (checked when one is applied, like any setting)
    const presets = [];
    if (Array.isArray(d.presets)) {
      for (const pr of d.presets) {
        if (!pr || typeof pr !== 'object' || typeof pr.id !== 'string' || !/^[\w-]{1,24}$/.test(pr.id) || typeof pr.name !== 'string') continue;
        const set = {}, lk = {};
        if (pr.set && typeof pr.set === 'object') for (const k of PRESET_SET) if (Number.isFinite(Number(pr.set[k]))) set[k] = Number(pr.set[k]);
        if (pr.look && typeof pr.look === 'object') for (const k of PRESET_LOOK) if (k in pr.look) {
          const v = pr.look[k], def = LOOK_DEF[k];
          if (def === null ? v === null || typeof v === 'object' : typeof v === typeof def) lk[k] = v;
        }
        const pf = Array.isArray(pr.files) ? pr.files.filter(k => PRESET_FILES.includes(k)) : [];
        presets.push({ id: pr.id, name: pr.name.slice(0, 40), layout: LAYOUTS.includes(pr.layout) ? pr.layout : undefined, set, look: lk, files: pf });
      }
    }
    const fileKeys = BACKUP_FILES.concat(presets.flatMap(pr => pr.files.map(k => presetFileKey(pr.id, k))));
    const files = {};
    if (d.files && typeof d.files === 'object') {
      for (const k of fileKeys) if (d.files[k]) {
        try { files[k] = unpackFile(d.files[k]); } catch (e) { throw new Error((e && e.message) || 'a file in it is damaged'); }
      }
    }
    // your AI marks: channel id -> 1 (AI) or 0 (not AI)
    const am = {};
    if (d.aiMarks && typeof d.aiMarks === 'object') for (const [k, v] of Object.entries(d.aiMarks)) if (/^UC[\w-]{22}$/.test(k) && (v === 0 || v === 1)) am[k] = v;
    return { settings: s, layout, look: lk, zenMinutes: Number.isFinite(zm) ? zm : null, keys: ks, presets, files, aiMarks: am };
  };

  const importSettings = note => ui.file('.json,application/json', async f => {
    const say = t => { if (note) note.textContent = t; };
    try {
      if (f.size > BACKUP_MAX) throw new Error('the file is too big');
      const b = readBackup(await f.text());
      // the files first: if one can't be saved, nothing else changes
      for (const [k, v] of Object.entries(b.files)) await idb.set(k, v);
      const was = Object.assign({}, settings);
      Object.assign(settings, b.settings);
      applySettings();
      saveSettings();
      for (const s of SETTINGS) if (s.change && was[s.key] !== settings[s.key]) { try { s.change(); } catch {} }
      applyMode(b.layout);
      placeBar();
      hideBase();
      for (const k of Object.keys(look)) delete look[k];
      Object.assign(look, b.look);
      saveLook();
      if (fileFace) { document.fonts.delete(fileFace); fileFace = null; }      // a new font file: load it again
      applyFont();
      applyBg();
      applyBanner();
      applyArtist();
      if (b.zenMinutes !== null) store.set(ZEN_MIN_KEY, String(b.zenMinutes));
      for (const k of Object.keys(keys)) delete keys[k];
      Object.assign(keys, b.keys);
      saveKeys();
      userPresets.splice(0, userPresets.length, ...b.presets);
      aiMarks = b.aiMarks; saveAiMarks(); aiNowKey = ''; aiScanAll();
      savePresets();
      // the panel built again with the new values; the note says it worked
      if (setEl) { backupMsg = 'Imported ' + f.name; rebuildSettings(); }
      else say('Imported ' + f.name);
    } catch (e) {
      console.warn('[am-bar] import failed', e);
      say('Not imported: ' + ((e && e.message) || e) + '. Nothing was changed');
    }
  });

  // Misc > Remove all r1fy data: a second click within 5 s does it. Every "am-" key in localStorage and the r1fy
  // database (fonts, images, gradients, presets' files, the AI lists) go; nothing can be saved again before the reload
  let wipeArmed = 0;
  const wipeAll = async (b, note) => {
    if (!wipeArmed) {
      b.textContent = 'Sure? Click again';
      b.classList.add('am-set-danger');
      wipeArmed = setTimeout(() => { wipeArmed = 0; b.textContent = 'Remove'; b.classList.remove('am-set-danger'); }, 5000);
      return;
    }
    clearTimeout(wipeArmed);
    b.disabled = true;
    b.textContent = 'Removing…';
    store.set = () => {};                                // the sync loop must not write anything back
    try {
      for (const k of Object.keys(localStorage)) if (k.startsWith('am-')) localStorage.removeItem(k);
    } catch {}
    try { await idb.wipe(); } catch {}
    if (note) note.textContent = 'Removed. Reloading…';
    setTimeout(() => location.reload(), 400);
  };
  /* ---------- share: copy links that embed well (Discord and others), and a small note ("toast") at the bar ---------- */
  // A music.youtube.com link shows a poor preview in Discord. A www.youtube.com link plays inline there, and Koutube
  // (koutube.com, a third-party service) shows a richer preview: https://github.com/iGerman00/koutube
  // "Copy link" is in the bar's 3-dot menu and in Spotify's song-row menus (songs, albums, playlists, artists).

  /* the toast: one line of text on the page side of the bar, for a moment */
  const toastEl = el('div', 'am-toast');
  toastEl.setAttribute('role', 'status');
  let toastT = 0;
  // act: { label, run } adds a button (e.g. Spotify's "Undo"); the toast then stays longer and that button can be clicked
  const toast = (text, act) => {
    toastEl.textContent = text;
    if (act && act.label) {
      const b = el('button', 'am-toast-act', toastEl);
      b.textContent = act.label;
      b.addEventListener('click', e => { e.stopPropagation(); act.run(); toastEl.classList.remove('am-toast-in'); toastEl.classList.add('am-toast-out'); });
    }
    if (!toastEl.isConnected) document.body.append(toastEl);
    const e = barEdge();
    toastEl.style.cssText = '';
    if (!e || isMobile()) { toastEl.style.left = '50%'; toastEl.style.bottom = '24px'; toastEl.style.translate = '-50% 0'; }
    else if (e.side === 'bottom' || e.side === 'top') {
      const r = bar.getBoundingClientRect();
      toastEl.style.left = (r.left + r.width / 2) + 'px';
      toastEl.style.translate = '-50% 0';
      if (e.side === 'bottom') toastEl.style.bottom = (innerHeight - e.at + 10) + 'px'; else toastEl.style.top = (e.at + 10) + 'px';
    } else {
      toastEl.style.top = '50%';
      toastEl.style.translate = '0 -50%';
      if (e.side === 'left') toastEl.style.left = (e.at + 10) + 'px'; else toastEl.style.right = (innerWidth - e.at + 10) + 'px';
    }
    toastEl.classList.remove('am-toast-out');
    toastEl.classList.add('am-toast-in');
    clearTimeout(toastT);
    toastT = setTimeout(() => { toastEl.classList.remove('am-toast-in'); toastEl.classList.add('am-toast-out'); }, act ? 4500 : 1800);
  };

  const bounceHeart = () => {
    likeBtn.classList.remove('am-bounce');
    void likeBtn.offsetWidth;
    likeBtn.classList.add('am-bounce');
  };

  /* the clipboard: the async API (works inside a click or a key press), else the old copy command */
  const copyText = async text => {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    const t = el('textarea');
    t.value = text;
    t.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    t.remove();
    return ok;
  };

  /* what a link points at: { kind: 'track' | 'album' | 'artist', id, title, sub } */
  const nowTarget = () => {
    const m = navigator.mediaSession.metadata;
    let kind = 'track', id = curVideoId();
    if (!id) { kind = 'album'; id = idFrom(spTitleLink() && spTitleLink().getAttribute('href'), 'album'); }   // no track id on the page: the album
    return id ? { kind, id, title: (m && (kind === 'album' ? m.album : m.title)) || '', sub: (m && m.artist) || '', img: art.src || '' } : null;
  };
  const COPY_FORMATS = [
    { key: 'link', label: 'Spotify link', note: 'open.spotify.com' },
    { key: 'markdown', label: 'Markdown', note: '[Title](link)' },
    { key: 'uri', label: 'Spotify URI', note: 'spotify:track:…' },
  ];
  const linkFor = (t, fmt) => {
    if (fmt === 'uri') return `spotify:${t.kind}:${t.id}`;
    const url = `https://open.spotify.com/${t.kind}/${t.id}`;
    return fmt === 'markdown' ? `[${[t.title, t.sub].filter(Boolean).join(' – ').replace(/[[\]]/g, '') || 'Link'}](${url})` : url;
  };
  const defaultFormat = () => (COPY_FORMATS[settings.copyFormat] || COPY_FORMATS[0]).key;
  const copyLink = async (t, fmt = defaultFormat()) => {
    const link = t && linkFor(t, fmt);
    if (!link) { toast('No link for this'); return false; }
    const ok = await copyText(link);
    toast(ok ? 'Link copied' : 'Could not copy the link');
    return ok;
  };
  const copyNowLink = () => copyLink(nowTarget());
  const openCopyPopup = t => {
    if (!t) { toast('No link for this'); return; }
    const tiles = COPY_FORMATS.map(f => ({ icon: 'share', label: f.label, run: () => copyLink(t, f.key) }));
    buildMenu(moreBtn, { tiles, groups: [] }, { title: t.kind === 'album' ? 'Share album' : 'Share', sub: [t.title, t.sub].filter(Boolean).join(' · '), img: t.img }, m => {
      m.classList.add('am-copy-pop');
      document.body.append(m);
      const r = bar.getBoundingClientRect(), w = m.offsetWidth, h = m.offsetHeight;
      m.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      m.style.top = Math.max(8, Math.min(innerHeight - h - 8, posNow === 'top' ? r.bottom + 10 : r.top - h - 10)) + 'px';
    });
  };

  const shareStyle = el('style', null, document.head);
  shareStyle.textContent = `
    .am-toast { position: fixed; z-index: 100003; pointer-events: none; padding: 8px 14px; border-radius: 12px;
      font: 500 13px/1.3 var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); color: #fff; white-space: nowrap;
      background: rgb(34 34 36 / .82); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid rgb(255 255 255 / .12); box-shadow: 0 10px 30px rgb(0 0 0 / .4); opacity: 0; }
    .am-toast.am-toast-in { animation: am-toast-in .22s cubic-bezier(.2, .9, .25, 1.05) forwards; }
    .am-toast.am-toast-out { opacity: 1; animation: am-toast-out .25s ease forwards; }
    @keyframes am-toast-in { from { opacity: 0; scale: .94; } to { opacity: 1; scale: 1; } }
    @keyframes am-toast-out { to { opacity: 0; } }
    @media (prefers-reduced-motion: reduce) { .am-toast.am-toast-in { animation: none; opacity: 1; } }
    .am-copy-pop .am-menu-tiles { padding-bottom: 2px; }
    /* the Start at switch: the settings' switch, at the end of its row; the row isn't a quiet (last) group here */
    .am-menu-switch { margin-left: auto; pointer-events: none; scale: .85; }
    .am-copy-pop .am-menu-quiet .am-menu-row { height: calc(36px * var(--am-ms)); font-size: calc(13.5px * var(--am-ms)); color: rgb(255 255 255 / .92); }
    .am-kn-back { z-index: 100004; }
    .am-set.am-kn { width: min(380px, 100%); }
    .am-kn-icon { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px; background: #5865f2; }
    .am-kn-icon svg { width: 20px; height: 20px; fill: #fff; }
    .am-kn-text { font-size: 13.5px; line-height: 1.5; color: rgb(255 255 255 / .8); }
    .am-kn-link { color: #1ed760; text-decoration: none; font-weight: 600; white-space: nowrap; }
    .am-kn-link:hover { text-decoration: underline; }
    .am-kn-check { display: flex; align-items: center; gap: 8px; margin-top: 14px; font-size: 13px; color: rgb(255 255 255 / .7); cursor: pointer; }
    .am-kn-check input { accent-color: #1ed760; width: 15px; height: 15px; margin: 0; }
    .am-toast { display: flex; align-items: center; gap: 12px; }
    .am-toast-act { all: unset; pointer-events: auto; cursor: pointer; font-weight: 600; color: #1ed760; padding: 2px 4px; border-radius: 6px; }
    .am-toast-act:hover { background: rgb(255 255 255 / .1); }
    @keyframes am-bounce { 0% { scale: 1; } 35% { scale: 1.12; } 65% { scale: .97; } 100% { scale: 1; } }
    .am-like.am-bounce svg { animation: am-bounce .32s ease-out; }
    @media (prefers-reduced-motion: reduce) { .am-like.am-bounce svg { animation: none; } }
    .am-copy-pop .am-menu-tile .am-menu-label { white-space: nowrap; }
  `;
  /* ---------- up-next peek: point at the next button and the bar flows out to show the next song ---------- */
  // The same motion as the rail's tape (title-links.js): a strip melts out of the bar's inner edge (toward the page),
  // level with the next button, as one piece of glass with the bar: one shape, one outline, one shadow, no join.
  // - The rail (left / right) already wears that shape all the time: the peek is a second strip of it (flowExtra).
  // - Every other bar (bottom, top, the sidebar card) wears its own copy of the shape only while the peek is out:
  //   the same path (flowPath), mapped onto that bar's side; the bar's own glass is off meanwhile (.am-skinned).
  // The next song comes from Spotify's queue (it is in the page even while the player page is closed): the item after
  // the one marked "selected". Spotify keeps the queue in play order, also with shuffle on. Repeat one: the same song.
  const PEEK_DELAY_MS = 300, PEEK_OPEN_MS = 600, PEEK_CLOSE_MS = 380;
  const PEEK_ALONG = 270, PEEK_OUT = 62;      // the strip: its size along the bar's edge, and how far it comes out
  const PEEK_ALONG_RAIL = 64, PEEK_OUT_RAIL = 270;   // on a rail it comes out sideways: long out, short along

  // the content: art, "Up next", title, artist; placed over the strip, faded in once the strip is out
  const peekEl = el('div', 'am-peek');
  peekEl.setAttribute('role', 'tooltip');
  const peekArt = el('img', 'am-peek-art', peekEl);
  peekArt.alt = '';
  const peekText = el('div', 'am-peek-text', peekEl);
  const peekHead = el('div', 'am-peek-head', peekText);
  const peekTitle = el('div', 'am-peek-title', peekText);
  const peekSub = el('div', 'am-peek-sub', peekText);
  // the shape for bars that aren't a rail (the same classes as the tape's, so the same glass, outline and shadow)
  const pFly = el('div', 'am-fly am-pfly', document.body);
  const pEdge = mkSvg('am-fly-edge');
  const pEdgeP = pEdge.firstChild;
  const pShade = el('div', 'am-fly-shade', document.body);
  const pShadeS = el('div', 'am-shade-s', el('div', 'am-shade-b', pShade));

  let peekT = 0, peekOn = false, peekRaf = 0, peekWait = 0, peekG = null;

  // Spotify only puts the queue in the page while its queue / now playing panel is open: the peek shows then
  const nextSong = () => {
    const panel = $(SP_RIGHT);
    if (!panel) return null;
    const head = [...panel.querySelectorAll('h2, h3, p, span')].find(n => /^next (in queue|from)/i.test(n.textContent.trim()));
    let box = head && head.parentElement, row = null;
    for (let i = 0; box && i < 3 && !row; i++, box = box.parentElement) row = box.querySelector('li, [role="listitem"], [role="row"]');
    if (!row) return null;
    const img = row.querySelector('img'), lines = row.innerText.split('\n').map(s => s.trim()).filter(Boolean);
    return lines.length ? { title: lines[0], sub: lines.slice(1).join(' · '), img: img ? img.src : '', head: 'Up next' } : null;
  };

  // the strip in the shape's frame (x out from the bar's outer edge, y along it), at t (0 in, 1 out)
  const peekStrip = (g, t) => ({ cy: g.pcy, w: g.pOut * springy(t), h: g.h0p + (g.pAlong - g.h0p) * easeOut(clamp01(t * 1.4)),
    r: FLY_R + 22 * (1 - easeOut(t)), rc: g.R || FLY_RC });
  // where the strip goes along the edge: level with the next button, clear of the bar's corners
  const stripAt = (c, along, rb, R) => Math.max(R + FLY_R + along / 2, Math.min(rb - R - FLY_R - along / 2, c));

  // rail: the strip, in the rail's own shape (flyG's frame). Measured when the peek opens
  let railPeek = null;
  flowExtra = g => railPeek && peekT > 0 ? [peekStrip(Object.assign({}, railPeek, { R: g.R }), peekT)] : [];

  // other bars: measure the bar and set up the shape's box and map for its side
  const peekSetup = () => {
    const side = posNow, br = bar.getBoundingClientRect(), cs = getComputedStyle(bar);
    const vertical = side === 'left' || side === 'right';
    const Wr = vertical ? br.width : br.height, rb = vertical ? br.height : br.width;
    const R = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, Wr / 2);
    const pAlong = vertical ? PEEK_ALONG_RAIL : PEEK_ALONG, pOut = vertical ? PEEK_OUT_RAIL : PEEK_OUT;
    const depth = Wr + pOut + 40;                         // 40: room for the overshoot
    const nb = nextBtn.getBoundingClientRect();
    const c = vertical ? nb.top + nb.height / 2 - br.top : nb.left + nb.width / 2 - br.left;
    const pcy = stripAt(c, pAlong, rb, R);
    let box, map, flip;
    if (side === 'bottom') { box = { left: br.left, top: br.bottom - depth, width: br.width, height: depth }; map = (x, y) => [y, depth - x]; flip = false; }
    else if (side === 'top') { box = { left: br.left, top: br.top, width: br.width, height: depth }; map = (x, y) => [y, x]; flip = true; }
    else if (side === 'left') { box = { left: br.left, top: br.top, width: depth, height: br.height }; map = (x, y) => [x, y]; flip = false; }
    else { box = { left: br.right - depth, top: br.top, width: depth, height: br.height }; map = (x, y) => [depth - x, y]; flip = true; }
    // the sides with a border (a docked bar has them on some sides only, see flySetup)
    const bw = k => parseFloat(cs['border' + k + 'Width']) > 0;
    const S = { bottom: ['Bottom', 'Top', 'Left', 'Right'], top: ['Top', 'Bottom', 'Left', 'Right'],
      left: ['Left', 'Right', 'Top', 'Bottom'], right: ['Right', 'Left', 'Top', 'Bottom'] }[side];
    const sides = { outer: bw(S[0]), inner: bw(S[1]), top: bw(S[2]), bottom: bw(S[3]) };
    const g = { Wr, rb, R, map, flip, box, pcy, pAlong, pOut, h0p: 18, side,
      sides: sides.top && sides.bottom && sides.outer && sides.inner ? null : sides, shadow: !!settings.barFloat };
    for (const n of [pFly, pShade, pEdge]) Object.assign(n.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
    peekG = g;
  };
  // the content box: the strip's full size, in window pixels
  const placeContent = (g, ox, oy) => {
    const a = g.map(g.Wr, g.pcy - g.pAlong / 2), b = g.map(g.Wr + g.pOut, g.pcy + g.pAlong / 2);
    Object.assign(peekEl.style, { left: (ox + Math.min(a[0], b[0])) + 'px', top: (oy + Math.min(a[1], b[1])) + 'px',
      width: Math.abs(b[0] - a[0]) + 'px', height: Math.abs(b[1] - a[1]) + 'px' });
  };
  const peekDraw = t => {
    peekEl.style.opacity = String(clamp01((t - .45) / .35));
    if (formNow === 'rail') { if (flyG) flyDraw(flyT); return; }     // the rail's shape draws the strip (flowExtra)
    const g = peekG;
    if (!g) return;
    const st = peekStrip(g, t);
    const d = flowPath(g, [st]);
    pFly.style.clipPath = `path('${d}')`;
    pEdgeP.setAttribute('d', flowPath(g, [st], .5, g.sides));
    if (g.shadow) {
      pShadeS.style.clipPath = `path('${d}')`;
      pShade.style.clipPath = `path(evenodd, 'M-100 -100 H${(g.box.width + 100).toFixed(0)} V${(g.box.height + 140).toFixed(0)} H-100 Z ${d}')`;
    }
  };
  // the shape on / off (bars other than the rail): shown and shaped in the same frame as the bar's glass goes off
  const skinOn = on => {
    for (const n of [pFly, pEdge]) n.classList.toggle('am-fly-on', on);
    pShade.classList.toggle('am-fly-on', on && !!peekG && peekG.shadow);
    if (formNow !== 'rail') bar.classList.toggle('am-skinned', on);
  };
  const peekRun = (to, dur, done) => {
    cancelAnimationFrame(peekRaf);
    const from = peekT, t0 = performance.now();
    const step = now => {
      const k = clamp01((now - t0) / Math.max(1, dur));
      peekT = to > from ? from + (to - from) * k : from * (1 - easeInOut(k));
      peekDraw(peekT);
      if (k < 1) peekRaf = requestAnimationFrame(step);
      else { peekRaf = 0; if (done) done(); }
    };
    peekRaf = requestAnimationFrame(step);
  };
  const peekReset = () => {
    cancelAnimationFrame(peekRaf);
    peekRaf = 0; peekT = 0; peekOn = false; railPeek = null;
    skinOn(false);
    peekEl.remove();
    if (formNow === 'rail' && flyG) flyDraw(flyT);
  };
  const showPeek = () => {
    if (!settings.peek || peekOn || isMobile() || menuEl || bar.classList.contains('am-idle') ||
        bar.classList.contains('am-hidden') || bar.classList.contains('am-autohid')) return;
    const s = nextSong();
    if (!s || !s.title) return;
    peekHead.textContent = s.head;
    peekTitle.textContent = s.title;
    peekSub.textContent = s.sub;
    if (s.img) { peekArt.src = s.img; peekArt.hidden = false; } else peekArt.hidden = true;
    const rail = formNow === 'rail';
    if (rail && (!flyG || flyOn)) return;                // the tape is out: one strip at a time
    peekEl.classList.toggle('am-peek-side', rail || posNow === 'left' || posNow === 'right');
    if (!peekEl.isConnected) document.body.append(peekEl);
    peekEl.style.opacity = '0';
    if (peekT === 0) {
      if (rail) {
        const br = bar.getBoundingClientRect(), nb = nextBtn.getBoundingClientRect();
        railPeek = { pAlong: PEEK_ALONG_RAIL, pOut: PEEK_OUT_RAIL, h0p: 18,
          pcy: stripAt(nb.top + nb.height / 2 - br.top, PEEK_ALONG_RAIL, flyG.rb, flyG.R) };
        Object.assign(railPeek, { cy: railPeek.pcy });
        const fb = fly.getBoundingClientRect();
        placeContent(Object.assign({}, railPeek, { Wr: flyG.Wr, map: flyG.map }), fb.left, fb.top);
      } else {
        peekSetup();
        placeContent(peekG, peekG.box.left, peekG.box.top);
        skinOn(true);
      }
    }
    peekOn = true;
    peekDraw(peekT);
    if (reduceMotion.matches) { peekT = 1; peekDraw(1); return; }
    peekRun(1, dur(PEEK_OPEN_MS * (1 - peekT * .6)));
  };
  const hidePeek = now => {
    clearTimeout(peekWait);
    if (!peekOn && peekT === 0) return;
    peekOn = false;
    if (now === true || reduceMotion.matches) { peekReset(); return; }
    peekRun(0, dur(PEEK_CLOSE_MS * Math.max(.4, peekT)), () => { if (!peekOn) peekReset(); });
  };
  nextBtn.addEventListener('pointerenter', e => {
    if (e.pointerType === 'touch') return;
    clearTimeout(peekWait);
    peekWait = setTimeout(showPeek, PEEK_DELAY_MS);
  });
  nextBtn.addEventListener('pointerleave', () => hidePeek());
  // a click skips the song: the strip goes in, and comes back with the new next song if the pointer stays
  nextBtn.addEventListener('click', () => {
    hidePeek(true);
    peekWait = setTimeout(() => { if (nextBtn.matches(':hover')) showPeek(); }, 900);
  });
  // the bar moved, changed form or hid: the strip goes at once (it is measured for where the bar was)
  let peekKey = '';
  const syncPeek = () => {
    const r = bar.getBoundingClientRect();
    const key = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), posNow, formNow,
      bar.classList.contains('am-hidden'), bar.classList.contains('am-autohid')].join();
    if (key !== peekKey) { peekKey = key; if (peekOn || peekT > 0) hidePeek(true); }
  };

  const peekStyle = el('style', null, document.head);
  peekStyle.textContent = `
    .am-pfly { z-index: 99998; }
    .am-peek { position: fixed; z-index: 100000; box-sizing: border-box; display: flex; align-items: center; gap: 10px;
      padding: 0 16px; color: #fff; pointer-events: none; opacity: 0;
      font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif); }
    .am-peek-art { width: 42px; height: 42px; border-radius: 7px; object-fit: cover; flex-shrink: 0; background: rgb(255 255 255 / .08); }
    .am-peek-art[hidden] { display: none; }
    .am-peek-text { min-width: 0; }
    .am-peek-head { font-size: 10px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgb(255 255 255 / .5); }
    .am-peek-title, .am-peek-sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .am-peek-title { font-size: 13px; font-weight: 600; margin-top: 1px; }
    .am-peek-sub { font-size: 12px; color: rgb(255 255 255 / .6); }
  `;
  /* ---------- auto-hide: the bar goes after a few seconds, and comes back when the pointer comes near it ---------- */
  // "Near": over the bar's place (plus a margin), or at the window's edge on the bar's side. It stays while something of
  // it is in use (a menu, the settings, a drag on the progress bar, the volume, the tape, the peek, keyboard focus),
  // shows for a moment when the song changes, and never hides on phones or while nothing plays.
  // The page keeps the bar's room (nothing jumps when it comes and goes).
  const AUTOHIDE_NEAR = 48;                   // px around the bar's place that count as near
  const AUTOHIDE_EDGE = 10;                   // px from the window's edge on the bar's side
  const AUTOHIDE_SONG_MS = 3000;              // shown this long when a new song starts
  let ahPointer = null, ahAwakeUntil = 0, ahRect = null, ahTitle = '';
  let ahMoveRaf = 0;
  addEventListener('pointermove', e => {
    ahPointer = { x: e.clientX, y: e.clientY };
    // hidden and the pointer came near: back now, not on the next tick (once a frame at most). Hiding stays on the loop
    if (!ahMoveRaf && bar.classList.contains('am-autohid')) ahMoveRaf = requestAnimationFrame(() => {
      ahMoveRaf = 0;
      if (bar.classList.contains('am-autohid') && ahNear()) syncAutoHide();
    });
  }, { passive: true, capture: true });
  document.documentElement.addEventListener('pointerleave', () => { ahPointer = null; });
  // show the bar now (a shortcut, a song change); it hides again after the delay
  const revealBar = (ms = AUTOHIDE_SONG_MS) => { ahAwakeUntil = Math.max(ahAwakeUntil, performance.now() + ms); };
  const ahNear = () => {
    if (!ahPointer || !ahRect) return false;
    const { x, y } = ahPointer, r = ahRect;
    if (x >= r.left - AUTOHIDE_NEAR && x <= r.right + AUTOHIDE_NEAR && y >= r.top - AUTOHIDE_NEAR && y <= r.bottom + AUTOHIDE_NEAR) return true;
    return posNow === 'bottom' ? y >= innerHeight - AUTOHIDE_EDGE : posNow === 'top' ? y <= AUTOHIDE_EDGE
      : posNow === 'left' ? x <= AUTOHIDE_EDGE : x >= innerWidth - AUTOHIDE_EDGE;
  };
  // focus counts only when Tab brought it into the bar: a clicked button keeps focus, and YouTube Music puts focus back
  // on the last one clicked (after its sign-in popup, Esc), which must not keep the bar up for good
  let ahTabAt = 0, ahTabbed = false;
  addEventListener('keydown', e => { if (e.key === 'Tab') ahTabAt = performance.now(); }, true);
  bar.addEventListener('focusin', () => { if (performance.now() - ahTabAt < 400) ahTabbed = true; });
  bar.addEventListener('focusout', e => { if (!bar.contains(e.relatedTarget)) ahTabbed = false; });
  // the settings don't keep it up (so auto-hide can be tried from there); a change in them shows it for a moment
  const ahBusy = () => !!menuEl || seeking !== null || flyOn || peekOn || peekT > 0 ||
    volWrap.classList.contains('am-vol-on') || ahTabbed && bar.contains(document.activeElement);
  const syncAutoHide = () => {
    const now = performance.now();
    const on = !!settings.autoHide && !isMobile() && !bar.classList.contains('am-idle');
    const m = navigator.mediaSession.metadata, t = (m && m.title) || '';
    if (t !== ahTitle) { if (ahTitle && settings.autoHideSong) revealBar(); ahTitle = t; }
    const wasHid = bar.classList.contains('am-autohid');
    if (!wasHid) { const r = bar.getBoundingClientRect(); if (r.width) ahRect = r; }      // its place while shown
    if (!on || ahNear() || ahBusy()) { revealBar(settings.autoHideDelay * 1000); }
    const hide = on && now > ahAwakeUntil;
    if (hide !== wasHid) {
      bar.classList.toggle('am-autohid', hide);
      // a rail's glass, outline and shadow are separate shapes (the tape's, title-links.js): they go with it
      document.documentElement.classList.toggle('am-ah', hide);
      if (hide) hidePeek(true);
    }
  };
  const ahStyle = el('style', null, document.head);
  ahStyle.textContent = `
    .am-bar.am-autohid { opacity: 0; transform: translateY(24px); pointer-events: none; }
    html.am-pos-top .am-bar.am-autohid { transform: translateY(-24px); }
    html.am-pos-left .am-bar.am-autohid { transform: translateX(-24px); }
    html.am-pos-right .am-bar.am-autohid { transform: translateX(24px); }
    .am-fly, .am-fly-edge, .am-fly-shade { transition: opacity .25s ease, transform .25s ease; }
    html.am-ah :is(.am-fly, .am-fly-edge, .am-fly-shade) { opacity: 0; pointer-events: none; transform: translateY(24px); }
    html.am-ah.am-pos-top :is(.am-fly, .am-fly-edge, .am-fly-shade) { transform: translateY(-24px); }
    html.am-ah .am-fly-in { pointer-events: none; }                    /* the tape's strip can't be clicked while hidden */
    html.am-ah.am-pos-left :is(.am-fly, .am-fly-edge, .am-fly-shade) { transform: translateX(-24px); }
    html.am-ah.am-pos-right :is(.am-fly, .am-fly-edge, .am-fly-shade) { transform: translateX(24px); }
  `;
  /* ---------- keyboard shortcuts + command palette (Ctrl+K) ---------- */
  // A shortcut is stored as "Ctrl+Alt+Shift+Meta+<code>" (KeyboardEvent.code: the key's place, so it works with any
  // keyboard layout and with Alt / Option, which change e.key). Spotify's own shortcuts are single keys (space, letters),
  // so r1fy's defaults all use Alt+Shift (and Ctrl+K for the palette). Bindings live in localStorage ("am-keys"):
  // { actionId: combo or '' (none) }; a missing id uses its default.
  // Keys are ignored while typing (search, any text field), in zen, and while the settings are open.
  const volStep = d => {
    const v = video();
    if (v && v.muted && d > 0) v.muted = false;
    const val = Math.max(0, Math.min(100, Math.round(getVolume() / 5) * 5 + d));
    setVolume(val);
    volRange.value = String(val);
    showVolPct();
    toast('Volume ' + val + '%');
  };
  const speedStep = d => {
    const n = speedStepFrom(settings.speed, d);
    setSpeed(n);
    toast('Speed ' + fmtSpeed(n / 100));
  };
  const POS_NAMES = ['Bottom', 'Top', 'Left', 'Right'];
  const setBarPos = v => {
    settings.barPos = v; applySettings(); saveSettings(); placeBar(); hideBase();
    toast('Bar: ' + POS_NAMES[v]);
  };
  // turn a setting on / off (flip: its key). These are not listed again as settings in the command palette
  const flipSetting = (key, name, after) => () => {
    const s = SETTINGS.find(x => x.key === key);
    const v = settings[key] ? 0 : 1;
    applySetting(s, v);
    if (after) after();
    toast(name + ': ' + (v ? 'on' : 'off'));
  };
  const cycleLayout = () => {
    const m = nextLayout();
    applyMode(m); placeBar(); hideBase();
    toast('Bar layout: ' + m[0].toUpperCase() + m.slice(1));
  };
  // id, label, default key, run. The order is the order on the Shortcuts page
  const ACTIONS = [
    { id: 'palette', label: 'Command palette', def: 'Ctrl+KeyK', run: () => openPalette() },
    { id: 'playPause', label: 'Play / pause', def: '', run: clickYt('PlayPause') },
    { id: 'next', label: 'Next song', def: '', run: clickYt('Next') },
    { id: 'previous', label: 'Previous song', def: '', run: clickYt('Previous') },
    { id: 'like', label: 'Like / remove like', def: 'KeyL', run: () => likeBtn.click() },
    { id: 'volUp', label: 'Volume up', def: '', run: () => volStep(5) },
    { id: 'volDown', label: 'Volume down', def: '', run: () => volStep(-5) },
    { id: 'mute', label: 'Mute / unmute', def: '', run: () => { const v = video(); if (v) { v.muted = !v.muted; toast(v.muted ? 'Muted' : 'Sound on'); } } },
    { id: 'faster', label: 'Faster', def: 'Alt+Shift+Period', run: () => speedStep(1) },
    { id: 'slower', label: 'Slower', def: 'Alt+Shift+Comma', run: () => speedStep(-1) },
    { id: 'normalSpeed', label: 'Normal speed', def: 'Alt+Shift+Digit0', run: () => { setSpeed(100); toast('Speed 1×'); } },
    { id: 'player', label: 'Open / close the player page', def: 'Alt+Shift+KeyP', run: () => togglePage() },
    { id: 'lyrics', label: 'Lyrics', def: '', run: () => showTab(...LYRICS) },
    { id: 'queue', label: 'Up next (queue)', def: '', run: () => showTab(...UPNEXT) },
    { id: 'zen', label: 'Zen mode', def: 'Alt+Shift+KeyZ', run: () => openZen() },
    { id: 'shuffle', label: 'Shuffle on / off', def: '', run: clickYt('Shuffle') },
    { id: 'repeat', label: 'Repeat: off / all / one', def: '', run: clickYt('Repeat') },
    { id: 'barPos', label: 'Next bar position', def: 'Alt+Shift+KeyB', run: () => setBarPos((settings.barPos + 1) % 4) },
    { id: 'barLayout', label: 'Next bar layout', def: 'Alt+Shift+KeyL', run: cycleLayout },
    { id: 'barFloat', label: 'Floating bar on / off', def: '', flip: 'barFloat', run: flipSetting('barFloat', 'Floating bar') },
    { id: 'autoHide', label: 'Auto-hide on / off', def: '', flip: 'autoHide', run: flipSetting('autoHide', 'Auto-hide') },
    { id: 'peek', label: 'Up-next peek on / off', def: '', flip: 'peek', run: flipSetting('peek', 'Up-next peek') },
    { id: 'refract', label: 'Refraction on / off', def: '', flip: 'refract', run: () => canRefract ? flipSetting('refract', 'Refraction')() : toast('Refraction needs Chrome, Edge or Brave') },
    { id: 'eq', label: 'Equalizer on / off', def: '', flip: 'eqOn', run: flipSetting('eqOn', 'Equalizer', () => applySound()) },
    { id: 'spatial', label: 'Spatial sound on / off', def: '', flip: 'spatialOn', run: flipSetting('spatialOn', 'Spatial sound', () => applySound()) },
    { id: 'visualiser', label: 'Visualiser on / off', def: '', flip: 'visualiser', run: flipSetting('visualiser', 'Visualiser', () => { applySound(); syncVis(); }) },
    { id: 'aiMode', label: 'AI songs: next mode (off, mark, skip, hide)', def: '', run: () => {
      settings.aiMode = (settings.aiMode + 1) % 4; saveSettings(); aiNowKey = ''; aiScanAll(); aiLoadLists();
      toast('AI songs: ' + ['off', 'mark', 'skip', 'hide'][settings.aiMode]); } },
    { id: 'tour', label: 'Take the tour', def: '', run: () => startTour() },
    { id: 'anim', label: 'Animations on / off', def: '', flip: 'anim', run: flipSetting('anim', 'Animations') },
    { id: 'artCircle', label: 'Art circle on / off', def: 'Alt+Shift+KeyA', flip: 'artCircle', run: flipSetting('artCircle', 'Art circle') },
    { id: 'hqArt', label: 'High-quality art on / off', def: '', flip: 'hqArt', run: flipSetting('hqArt', 'High-quality art', () => syncHqArt()) },
    { id: 'vinyl', label: 'Vinyl on / off', def: 'Alt+Shift+KeyV', flip: 'vinyl', run: flipSetting('vinyl', 'Vinyl') },
    { id: 'popPage', label: 'Player page pop on / off', def: '', flip: 'popPage', run: flipSetting('popPage', 'Player page pop') },
    { id: 'keepPitch', label: 'Keep pitch on / off', def: '', flip: 'keepPitch', run: flipSetting('keepPitch', 'Keep pitch', () => syncSpeed()) },
    { id: 'showBar', label: 'Show the bar (auto-hide)', def: 'Alt+Shift+KeyH', run: () => revealBar(3000) },
    { id: 'copyLink', label: 'Copy link to this song', def: 'Alt+Shift+KeyC', run: () => copyNowLink() },
    { id: 'settings', label: 'Open the settings', def: 'Alt+Shift+KeyS', run: () => openSettings() },
    { id: 'whatsNew', label: "What's new", def: '', run: () => openWhatsNew() },
  ];
  const keys = (() => { try { return JSON.parse(store.get('am-keys', '{}')) || {}; } catch { return {}; } })();
  const keyOf = a => typeof keys[a.id] === 'string' ? keys[a.id] : a.def;
  const saveKeys = () => store.set('am-keys', JSON.stringify(keys));
  const resetKeys = () => { for (const k of Object.keys(keys)) delete keys[k]; saveKeys(); };
  const MODS = ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph', 'OS'];
  const comboOf = e => {
    if (!e.code || MODS.some(m => e.key === m || e.code.startsWith(m))) return '';
    return (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.metaKey ? 'Meta+' : '') + e.code;
  };
  const KEY_NAMES = { Period: '.', Comma: ',', Slash: '/', Backslash: '\\', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
    Minus: '-', Equal: '=', Backquote: '`', Space: 'Space', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Escape: 'Esc' };
  const isMac = /Mac/.test(navigator.platform || '');
  const showCombo = c => !c ? 'None' : c.split('+').map(p =>
    p === 'Meta' ? (isMac ? '⌘' : 'Win') : p === 'Alt' && isMac ? '⌥' : p === 'Ctrl' && isMac ? '⌃' : p === 'Shift' && isMac ? '⇧' :
    /^Key[A-Z]$/.test(p) ? p.slice(3) : /^Digit\d$/.test(p) ? p.slice(5) : /^Numpad/.test(p) ? 'Num ' + p.slice(6) : KEY_NAMES[p] || p
  ).join(isMac ? '' : '+');
  const typing = e => {
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    return !!t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || !!(t.closest && t.closest('[data-testid="search-input"], [contenteditable="true"]')));
  };
  let recording = null;                       // the Shortcuts row waiting for a key: { action, done(combo) }
  addEventListener('keydown', e => {
    if (recording) {                           // the Shortcuts page is listening for a new key
      e.preventDefault(); e.stopPropagation();
      if (e.key === 'Escape') { recording.done(null); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') { recording.done(''); return; }
      const c = comboOf(e);
      if (c) recording.done(c);
      return;
    }
    if (zenEl || setEl || palEl || typing(e)) return;
    const c = comboOf(e);
    if (!c) return;
    const a = ACTIONS.find(x => keyOf(x) === c);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat && !/^vol|faster|slower/.test(a.id)) return;
    perfClick('key ' + a.id);
    a.run();
    kickState();
  }, true);

  /* the Shortcuts page of the settings (built by openSettings, after Font / Background); returns a redraw function */
  const buildKeySettings = p => {
    el('div', 'am-set-group', p).textContent = 'Shortcuts';
    el('div', 'am-set-subhead', p).textContent = 'Click a key, then press the new keys. Backspace: none. Esc: cancel';
    const card = el('div', 'am-set-card', p);
    const rows = ACTIONS.map(a => {
      const row = el('div', 'am-set-row am-set-inline', card);
      const lt = el('div', 'am-set-ltext', row);
      el('div', 'am-set-label', lt).textContent = a.label;
      const note = el('div', 'am-set-note', lt);
      const chip = el('button', 'am-set-btn am-set-soft am-key-chip', row);
      const show = () => { chip.textContent = showCombo(keyOf(a)); chip.classList.toggle('am-key-none', !keyOf(a)); };
      chip.addEventListener('click', () => {
        if (recording) recording.done(null);
        chip.textContent = 'Press keys…';
        chip.classList.add('am-key-rec');
        note.textContent = '';
        recording = {
          done: c => {
            recording = null;
            chip.classList.remove('am-key-rec');
            if (c !== null) {
              const other = c && ACTIONS.find(x => x !== a && keyOf(x) === c);
              if (other) { keys[other.id] = ''; note.textContent = 'Taken from “' + other.label + '”'; }
              keys[a.id] = c;
              saveKeys();
            }
            rows.forEach(f => f());
          },
        };
      });
      show();
      return show;
    });
    return () => rows.forEach(f => f());
  };

  /* the command palette: every action above, every setting choice / switch, and the bar layouts. Type to filter;
     arrows + Enter, or a click; Esc closes */
  let palEl = null;
  const applySetting = (s, v) => {
    const was = settings[s.key];
    settings[s.key] = v; applySettings(); saveSettings();
    if (s.change && was !== v) s.change();
  };
  const paletteCommands = () => {
    const out = ACTIONS.filter(a => a.id !== 'palette').map(a => ({ label: a.label, hint: showCombo(keyOf(a)) === 'None' ? '' : showCombo(keyOf(a)), run: a.run }));
    for (const s of SETTINGS) {
      if (!s.group || (s.disabled && s.disabled()) || ACTIONS.some(a => a.flip === s.key)) continue;
      const where = s.group + (s.sub ? ' › ' + s.sub : '');
      if (s.type === 'choice') for (const [t, v] of s.options) {
        out.push({ label: s.label + ': ' + t, hint: where, on: settings[s.key] === v, run: () => { applySetting(s, v); toast(s.label + ': ' + t); } });
      } else if (s.type === 'toggle') {
        const on = !!settings[s.key];
        out.push({ label: s.label + ': turn ' + (on ? 'off' : 'on'), hint: where, run: () => { applySetting(s, on ? 0 : 1); toast(s.label + ': ' + (on ? 'off' : 'on')); } });
      } else if (s.type === 'action') out.push({ label: s.label, hint: where, run: () => s.run(null, null) });
    }
    for (const [t, m] of [['Full', 'full'], ['Compact', 'compact'], ['Classic', 'classic']]) {
      out.push({ label: 'Bar layout: ' + t, hint: 'Bar & menus', on: layoutNow === m, run: () => { applyMode(m); placeBar(); hideBase(); toast('Bar layout: ' + t); } });
    }
    for (const f of COPY_FORMATS) out.push({ label: 'Copy link as ' + f.label, hint: f.note, run: () => copyLink(nowTarget(), f.key) });
    return out;
  };
  // every word must be in the label or the hint; earlier and whole-word matches first
  const palFilter = (cmds, q) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return cmds;
    return cmds.map(c => {
      const l = c.label.toLowerCase(), h = (c.hint || '').toLowerCase();
      let score = 0;
      for (const w of words) {
        const i = l.indexOf(w);
        if (i >= 0) score += (i === 0 ? 0 : /\W/.test(l[i - 1]) ? 2 : 5) + i / 100;
        else if (h.includes(w)) score += 20;
        else return null;
      }
      return { c, score };
    }).filter(Boolean).sort((a, b) => a.score - b.score).map(x => x.c);
  };
  const closePalette = () => {
    if (!palEl) return;
    const p = palEl;
    palEl = null;
    // while it fades out it must not keep the keyboard: a key pressed then (Ctrl+K again, a shortcut) would go to
    // its text box, be taken as typing, and the next keys would reach YouTube Music
    if (p.contains(document.activeElement)) document.activeElement.blur();
    p.inert = true;
    p.classList.add('am-pal-out');
    setTimeout(() => p.remove(), dur(140));
  };
  const openPalette = () => {
    if (palEl) { closePalette(); return; }
    if (zenEl) return;
    closeMenu();
    closeSettings();
    const back = el('div', 'am-pal-back', document.body);
    const box = el('div', 'am-pal', back);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'r1fy commands');
    const input = el('input', 'am-pal-input', box);
    input.placeholder = 'Type a command or a setting…';
    input.setAttribute('aria-label', 'Command');
    const list = el('div', 'am-pal-list', box);
    list.setAttribute('role', 'listbox');
    const all = paletteCommands();
    let shown = [], sel = 0;
    const render = () => {
      shown = palFilter(all, input.value).slice(0, 60);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.replaceChildren();
      if (!shown.length) { el('div', 'am-pal-empty', list).textContent = 'Nothing found'; return; }
      shown.forEach((c, i) => {
        const r = el('div', 'am-pal-item' + (i === sel ? ' am-kb' : '') + (c.on ? ' am-pal-on' : ''), list);
        r.setAttribute('role', 'option');
        el('span', 'am-pal-label', r).textContent = c.label;
        if (c.hint) el('span', 'am-pal-hint', r).textContent = c.hint;
        r.addEventListener('mousemove', () => { if (sel !== i) { sel = i; mark(); } });
        r.addEventListener('click', () => run(c));
      });
    };
    const mark = () => [...list.children].forEach((r, i) => r.classList.toggle('am-kb', i === sel));
    const run = c => { closePalette(); c.run(); kickState(); };
    input.addEventListener('input', () => { sel = 0; render(); });
    back.addEventListener('keydown', e => {
      e.stopPropagation();                             // no Spotify hotkeys while typing here
      if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!shown.length) return;
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length;
        mark();
        const r = list.children[sel];
        if (r) r.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') { e.preventDefault(); if (shown[sel]) run(shown[sel]); }
      else if (comboOf(e) === keyOf(ACTIONS[0])) { e.preventDefault(); closePalette(); }   // the palette key again
    });
    back.addEventListener('mousedown', e => { if (e.target === back) { e.preventDefault(); closePalette(); } });
    render();
    palEl = back;
    input.focus({ preventScroll: true });
  };
  window.amPalette = openPalette;

  const keyStyle = el('style', null, document.head);
  keyStyle.textContent = `
    .am-key-chip { min-width: 64px; text-align: center; font-variant-numeric: tabular-nums; background: rgb(255 255 255 / .08); }
    .am-key-chip.am-key-none { color: rgb(255 255 255 / .4); }
    .am-key-chip.am-key-rec { background: #fa586a; color: #fff; }
    .am-pal-back { position: fixed; inset: 0; z-index: 100003; display: flex; justify-content: center; align-items: flex-start;
      padding: 14vh 16px 16px; background: rgb(0 0 0 / .3); animation: am-set-fade .14s ease; }
    .am-pal-back.am-pal-out { opacity: 0; transition: opacity .12s ease; pointer-events: none; }
    .am-pal { width: min(560px, 100%); max-height: 60vh; display: flex; flex-direction: column; overflow: hidden; border-radius: 16px;
      color: #fff; font-family: var(--am-font, "Switzer", "SF Pro", system-ui, sans-serif);
      background: rgb(34 34 36 / .82); backdrop-filter: blur(40px) saturate(190%); -webkit-backdrop-filter: blur(40px) saturate(190%);
      border: 1px solid rgb(255 255 255 / .12); box-shadow: 0 24px 70px rgb(0 0 0 / .5); animation: am-set-in .16s cubic-bezier(.2, .8, .2, 1); }
    .am-pal-input { all: unset; box-sizing: border-box; width: 100%; padding: 15px 18px; font-size: 15px;
      border-bottom: 1px solid rgb(255 255 255 / .1); }
    .am-pal-input::placeholder { color: rgb(255 255 255 / .4); }
    .am-pal-list { overflow-y: auto; padding: 6px; scrollbar-width: thin; }
    .am-pal-item { display: flex; align-items: center; gap: 12px; padding: 8px 12px; border-radius: 10px; cursor: pointer; font-size: 13.5px; }
    .am-pal-item.am-kb { background: rgb(255 255 255 / .12); }
    .am-pal-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .am-pal-on .am-pal-label::after { content: " ✓"; color: #fa586a; }
    .am-pal-hint { margin-left: auto; flex-shrink: 0; font-size: 11.5px; color: rgb(255 255 255 / .45); white-space: nowrap; }
    .am-pal-empty { padding: 14px; font-size: 13px; color: rgb(255 255 255 / .5); }
    @media (prefers-reduced-motion: reduce) { .am-pal-back, .am-pal { animation: none; } }
  `;
  /* ---------- theme presets (settings page "Look") ---------- */
  // A preset sets the glass (the bar and menu opacity / blur, refraction), the background and the font together. After
  // applying one, every value can be changed as usual. "Save current look" keeps the look as a preset of your own
  // (localStorage "am-presets"); its font, image or gradient file is copied into IndexedDB with it ("preset:<id>:<key>"),
  // so changing your background later doesn't change the preset. 2.0's color schemes are planned on this same format.
  const PRESET_SET = ['barAlpha', 'barBlur', 'menuAlpha', 'menuBlur', 'refract', 'refractStrength', 'barPos', 'barFloat'];
  const PRESET_LOOK = ['font', 'fontName', 'fontFile', 'fontScope', 'bg', 'bgColor', 'bgDim', 'bgBlur', 'bgImageName', 'grad'];
  const PRESET_FILES = ['font', 'bg-image', 'bg-gradient', 'grad-paint'];
  /* built-in presets: a whole setup each, the glass, the bar's place (pos 0 bottom, 1 top, 2 left, 3 right) and layout,
     a font, and a gradient. A gradient is kept as data, not as a picture: its base color, a few glows (dabs: x, y as
     a share of the screen, size as a share of its width, color, strength) and the gradient maker's effects. It is
     painted and rendered by the gradient maker's own engine (gmRender) when the preset is applied, and can then be
     edited in the maker like any gradient. pv: the font's kind, for the preview (nothing is downloaded for it). */
  const BUILTIN_PRESETS = [
    { id: 'aurora', name: 'Aurora', pos: 0, layout: 'compact', float: 1, font: 'Manrope', pv: 'system-ui, sans-serif',
      set: { barAlpha: 16, barBlur: 30, menuAlpha: 70, menuBlur: 44, refract: 0 },
      grad: { base: '#04060d', dabs: [[.18, .82, .75, '#00c7be', .55], [.55, .35, .6, '#34c759', .38], [.86, .18, .7, '#5856d6', .55], [.5, 1, .55, '#30b0ff', .35]],
        fx: { mix: 60, sat: 130, bri: 100, bloom: 35, grain: 12, vig: 30, glass: 'none' } } },
    { id: 'sunset', name: 'Sunset', pos: 1, layout: 'full', float: 1, font: 'Inter', pv: 'system-ui, sans-serif',   // Inter: the closest Google font to SF Pro
      set: { barAlpha: 22, barBlur: 34, menuAlpha: 72, menuBlur: 44, refract: 0 },
      grad: { base: '#120814', dabs: [[.15, .22, .65, '#ff9500', .55], [.5, .58, .7, '#ff2d55', .5], [.9, .82, .7, '#af52de', .5], [.78, .12, .4, '#ffcc00', .3]],
        fx: { mix: 55, sat: 125, bri: 100, bloom: 30, grain: 10, vig: 25, glass: 'reeded', glassSize: 35 } } },
    { id: 'nebula', name: 'Nebula', pos: 2, layout: 'compact', float: 1, font: 'Space Grotesk', pv: 'system-ui, sans-serif',
      set: { barAlpha: 24, barBlur: 36, menuAlpha: 76, menuBlur: 48, refract: 0 },
      grad: { base: '#04030c', dabs: [[.3, .3, .55, '#5856d6', .6], [.72, .62, .6, '#ff6ec7', .45], [.45, .88, .45, '#007aff', .45], [.88, .14, .35, '#af52de', .4]],
        fx: { mix: 45, sat: 140, bri: 100, bloom: 45, grain: 18, vig: 40, glass: 'none' } } },
    { id: 'candy', name: 'Candy', pos: 1, layout: 'compact', float: 1, font: 'Pixelify Sans', pv: 'ui-monospace, monospace',
      set: { barAlpha: 26, barBlur: 32, menuAlpha: 76, menuBlur: 44, refract: 0 },
      grad: { base: '#1a0f1f', dabs: [[.2, .3, .7, '#ff6ec7', .45], [.82, .38, .7, '#ff2d55', .35], [.5, .88, .7, '#ff8fab', .4], [.92, .92, .5, '#d6214f', .3]],
        fx: { mix: 65, sat: 105, bri: 110, bloom: 30, grain: 6, vig: 15, glass: 'frosted' } } },
    { id: 'ember', name: 'Ember', pos: 0, layout: 'classic', float: 0, font: 'JetBrains Mono', pv: 'ui-monospace, monospace',
      set: { barAlpha: 40, barBlur: 24, menuAlpha: 84, menuBlur: 32, refract: 0 },
      grad: { base: '#0a0303', dabs: [[.5, 1.02, .95, '#ff5e3a', .55], [.18, .92, .5, '#ff2d55', .4], [.82, .96, .5, '#ff9500', .4]],
        fx: { mix: 55, sat: 130, bri: 100, bloom: 40, grain: 20, vig: 45, glass: 'waves', glassSize: 40 } } },
    { id: 'default', name: 'Default', pos: 0, layout: 'full', float: 1, font: '', pv: '',
      set: { barAlpha: 28, barBlur: 28, menuAlpha: 72, menuBlur: 40, refract: 0 }, grad: null },
  ];
  // the glows of a built-in gradient, painted on a layer the size the gradient maker uses (1024 wide, the screen's shape)
  const glowDab = (ctx, x, y, size, color, alpha, hard = .2) => {
    const r = size / 2, [R, G, B] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
    ctx.globalCompositeOperation = 'lighter';
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${R},${G},${B},${alpha})`);
    gr.addColorStop(hard, `rgba(${R},${G},${B},${alpha})`);
    gr.addColorStop(hard + (1 - hard) * .5, `rgba(${R},${G},${B},${alpha * .35})`);
    gr.addColorStop(1, `rgba(${R},${G},${B},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const paintGrad = (gr, w, h) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    for (const [px, py, sz, col, al] of gr.dabs) glowDab(x, px * w, py * h, sz * w, col, al);
    return c;
  };
  const gradOf = gr => Object.assign({}, GRAD_DEF, { base: gr.base }, gr.fx);
  const userPresets = (() => { try { const a = JSON.parse(store.get('am-presets', '[]')); return Array.isArray(a) ? a : []; } catch { return []; } })();
  const savePresets = () => store.set('am-presets', JSON.stringify(userPresets));
  const presetFileKey = (id, k) => `preset:${id}:${k}`;

  const applyPreset = async pr => {
    const builtin = !!pr.grad || pr.id === 'default';
    // a user preset's files first (into the slots the look reads), so the look can use them at once
    if (pr.files) for (const k of pr.files) {
      try { const v = await idb.get(presetFileKey(pr.id, k)); if (v) await idb.set(k, v); } catch {}
    }
    const was = Object.assign({}, settings);
    const set = Object.assign({}, pr.set, builtin ? { barPos: pr.pos, barFloat: pr.float } : {});
    for (const k of PRESET_SET) if (k in set) {
      const s = SETTINGS.find(x => x.key === k);
      settings[k] = Math.min(s.max, Math.max(s.min, Number(set[k]) || 0));
    }
    if (!canRefract) settings.refract = was.refract;      // refraction needs Chromium: leave it as it is elsewhere
    applySettings();
    saveSettings();
    for (const s of SETTINGS) if (s.change && was[s.key] !== settings[s.key]) { try { s.change(); } catch {} }
    if (LAYOUTS.includes(pr.layout)) { applyMode(pr.layout); placeBar(); hideBase(); }
    if (builtin) {
      Object.assign(look, pr.font ? { font: 'google', fontName: pr.font } : { font: 'default', fontName: '' });
      // the gradient presets hide the page banners, so the gradient shows at the top of pages too (Default: banners back)
      look.hideBanner = pr.grad ? 1 : 0;
      applyBanner();
      if (pr.grad) {
        const PW = 1024, PH = Math.max(1, Math.round(PW * innerHeight / innerWidth));
        try { await saveGradientBg(paintGrad(pr.grad, PW, PH), gradOf(pr.grad)); }
        catch (e) { console.warn('[am-bar] preset gradient failed', e); }
      } else { look.bg = 'album'; saveLook(); applyBg(); }
    } else {
      const lk = Object.assign({}, pr.look);
      if (!('fontScope' in lk)) lk.fontScope = look.fontScope;
      Object.assign(look, lk);
      applyBg();
    }
    saveLook();
    if (fileFace) { document.fonts.delete(fileFace); fileFace = null; }
    applyFont();
    toast('Look: ' + pr.name);
  };
  const saveCurrentPreset = async name => {
    const id = Date.now().toString(36);
    const pr = { id, name: name.trim().slice(0, 40) || 'My look', layout: layoutNow, set: {}, look: {}, files: [] };
    for (const k of PRESET_SET) pr.set[k] = settings[k];
    for (const k of PRESET_LOOK) pr.look[k] = JSON.parse(JSON.stringify(look[k] === undefined ? null : look[k]));
    const needs = [look.font === 'file' && 'font', look.bg === 'image' && 'bg-image', look.bg === 'gradient' && 'bg-gradient',
      look.bg === 'gradient' && 'grad-paint'].filter(Boolean);
    for (const k of needs) {
      try { const v = await idb.get(k); if (v) { await idb.set(presetFileKey(id, k), v); pr.files.push(k); } } catch {}
    }
    userPresets.push(pr);
    savePresets();
    return pr;
  };
  const deletePreset = async pr => {
    const i = userPresets.indexOf(pr);
    if (i >= 0) userPresets.splice(i, 1);
    savePresets();
    for (const k of pr.files || []) { try { await idb.set(presetFileKey(pr.id, k), null); } catch {} }
  };

  // the presets' gradient previews: drawn one per frame after the panel shows, not while it is built (drawing all 6 was
  // most of the time the panel took to open: 14-28 ms of 20-49)
  const thQueue = [];
  let thRaf = 0;
  const thPreview = (c, grad) => {
    thQueue.push([c, grad]);
    if (!thRaf) thRaf = requestAnimationFrame(thNext);
  };
  const thNext = () => {
    thRaf = 0;
    const job = thQueue.shift();
    if (!job) return;
    const [c, grad] = job;
    if (c.isConnected) { try { gmRender(c.getContext('2d'), 240, 150, paintGrad(grad, 240, 150), gradOf(grad)); } catch {} }
    if (thQueue.length) thRaf = requestAnimationFrame(thNext);
  };
  // the "Look" page of the settings (built by openSettings, before Font / Background)
  const buildThemeSettings = p => {
    el('div', 'am-set-group', p).textContent = 'Look';
    el('div', 'am-set-subhead', p).textContent = 'Presets';
    const card = el('div', 'am-set-card am-th-card', p);
    const grid = el('div', 'am-th-grid', card);
    const tile = (pr, mine) => {
      const t = el('button', 'am-th', grid);
      t.title = 'Apply “' + pr.name + '”';
      const pv = el('div', 'am-th-pv', t);
      if (pr.grad) {
        // the gradient itself, rendered small with the maker's engine (2x for sharp screens)
        const c = el('canvas', 'am-th-cv', pv);
        c.width = 240; c.height = 150;
        thPreview(c, pr.grad);
      } else if (mine && (pr.look.bg === 'image' || pr.look.bg === 'gradient')) {
        idb.get(presetFileKey(pr.id, pr.look.bg === 'image' ? 'bg-image' : 'bg-gradient')).then(b => {
          if (b) { const u = URL.createObjectURL(b); pv.style.backgroundImage = `url("${u}")`; setTimeout(() => URL.revokeObjectURL(u), 60000); }
        }).catch(() => {});
        pv.style.backgroundColor = '#2b2140';
      } else pv.style.backgroundColor = mine && pr.look.bg === 'color' ? pr.look.bgColor : '#0f0f0f';
      // the bar, where the preset puts it, in its layout and glass
      const pos = ['bottom', 'top', 'left', 'right'][pr.pos ?? (pr.set && pr.set.barPos) ?? 0] || 'bottom';
      const lay = pr.layout || 'full', fl = pr.float ?? (pr.set && pr.set.barFloat) ?? 1;
      const mb = el('div', `am-th-bar am-th-${pos} am-th-${lay}${fl ? '' : ' am-th-dock'}`, pv);
      mb.style.background = `rgb(40 40 40 / ${((pr.set && pr.set.barAlpha) ?? 28) / 100 + .1})`;
      const aa = el('span', 'am-th-aa', mb);
      aa.textContent = 'Aa';
      if (pr.pv) aa.style.fontFamily = pr.pv;
      el('div', 'am-th-name', t).textContent = pr.name;
      t.addEventListener('click', async () => {
        t.classList.add('am-th-busy');
        await applyPreset(pr);
        rebuildSettings();
      });
      if (mine) {
        const x = el('span', 'am-th-del', t);
        x.title = 'Delete this preset';
        x.append(svg(P_CLOSE));
        x.addEventListener('click', async e => { e.stopPropagation(); await deletePreset(pr); rebuildSettings(); });
      }
    };
    BUILTIN_PRESETS.forEach(pr => tile(pr, false));
    userPresets.forEach(pr => tile(pr, true));
    // save the current look
    const row = el('div', 'am-set-row am-set-inline am-th-save', card);
    const inp = el('input', 'am-set-input', row);
    inp.placeholder = 'Name for the current look';
    inp.maxLength = 40;
    const save = el('button', 'am-set-btn am-set-soft', row);
    save.textContent = 'Save current look';
    const doSave = async () => { await saveCurrentPreset(inp.value || 'My look ' + (userPresets.length + 1)); rebuildSettings(); };
    save.addEventListener('click', doSave);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); doSave(); } });
    // art
    el('div', 'am-set-subhead', p).textContent = 'Art';
    const aCard = el('div', 'am-set-card', p);
    ui.toggle(aCard, 'High-quality art', () => settings.hqArt, v => { settings.hqArt = v; saveSettings(); syncHqArt(); });
    ui.toggle(aCard, 'Art circle', () => settings.artCircle, v => { settings.artCircle = v; saveSettings(); syncCircle(acSrc); });
    ui.toggle(aCard, 'Ripple covers between songs', () => settings.coverMelt, v => { settings.coverMelt = v; saveSettings(); });
    ui.toggle(aCard, 'Water ripple (instead of soft circles)', () => settings.coverWater, v => { settings.coverWater = v; saveSettings(); });
    ui.toggle(aCard, 'Blend visualiser colors between songs', () => settings.visBlend, v => { settings.visBlend = v; saveSettings(); });
    // animations (helpers.js: motionK, dur(), motionCss(); applySettings sets them). The speed is dimmed while they are off
    el('div', 'am-set-subhead', p).textContent = 'Animations';
    const mCard = el('div', 'am-set-card', p);
    let speedRow = null, mRaf = 0;
    const dimSpeed = () => { if (speedRow) speedRow.classList.toggle('am-set-dim', !settings.anim); };
    ui.toggle(mCard, 'Animations', () => settings.anim, v => { settings.anim = v; applySettings(); saveSettings(); dimSpeed(); });
    speedRow = ui.range(mCard, 'Animation speed', 50, 300, 10, '%', () => settings.animSpeed, v => {
      settings.animSpeed = v;
      saveSettings();
      if (!mRaf) mRaf = requestAnimationFrame(() => { mRaf = 0; applySettings(); });   // once a frame while dragging
    }, v => fmtSpeed(v / 100));
    dimSpeed();
  };

  const themeStyle = el('style', null, document.head);
  themeStyle.textContent = `
    .am-th-card { padding: 12px 14px; }
    .am-th-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
    .am-th { all: unset; position: relative; cursor: pointer; border-radius: 12px; padding: 6px; background: rgb(255 255 255 / .04);
      transition: background .15s; }
    .am-th:hover, .am-th:focus-visible { background: rgb(255 255 255 / .1); }
    .am-th-pv { position: relative; height: 75px; border-radius: 8px; overflow: hidden; background: center / cover no-repeat;
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / .08); }
    .am-th-cv { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
    /* the mini bar */
    .am-th-bar { position: absolute; display: flex; align-items: center; justify-content: center; box-sizing: border-box;
      border: 1px solid rgb(255 255 255 / .16); border-radius: 6px; backdrop-filter: blur(4px); }
    .am-th-bottom, .am-th-top { left: 6px; right: 6px; height: 16px; }
    .am-th-bottom { bottom: 5px; } .am-th-top { top: 5px; }
    .am-th-bottom.am-th-compact, .am-th-top.am-th-compact { left: 22%; right: 22%; }
    .am-th-left, .am-th-right { top: 6px; bottom: 6px; width: 14px; }
    .am-th-left { left: 5px; } .am-th-right { right: 5px; }
    .am-th-left.am-th-compact, .am-th-right.am-th-compact { top: 20%; bottom: 8%; }
    .am-th-dock.am-th-bottom { left: 0; right: 0; bottom: 0; border-radius: 0; border-width: 1px 0 0; }
    .am-th-dock.am-th-top { left: 0; right: 0; top: 0; border-radius: 0; border-width: 0 0 1px; }
    .am-th-left .am-th-aa, .am-th-right .am-th-aa { display: none; }
    .am-th-aa { font-size: 10px; font-weight: 700; color: #fff; }
    .am-th.am-th-busy { opacity: .6; pointer-events: none; }
    .am-th-name { font-size: 12.5px; margin: 6px 2px 1px; color: rgb(255 255 255 / .85); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .am-th-del { position: absolute; top: 2px; right: 2px; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center;
      background: rgb(0 0 0 / .55); opacity: 0; transition: opacity .15s; }
    .am-th:hover .am-th-del { opacity: 1; }
    .am-th-del svg { width: 14px; height: 14px; fill: #fff; }
    .am-th-save { margin-top: 12px; border-top: 1px solid rgb(255 255 255 / .07); padding-top: 12px; }
    .am-th-save .am-set-input { flex: 1; min-width: 0; }
  `;
  /* ---------- sync loop ---------- */
  let wasPaused = null, wasMuted = null, wasLiked = null, wasShuf = null, wasRep = null, miniShowAt = 0, wasOpen = false, tick = 0;

  /* amPerf(): run it in the console, use Spotify for a while (30 s), then it prints how long each part of the loop takes
     (average and slowest, in ms) and how long the bar took to show each click. Run it again to stop early. Off, it
     costs nothing: perfPart() just calls the function. */
  let perf = null;
  const perfAdd = (name, d) => {
    const x = perf.parts.get(name) || { calls: 0, total: 0, max: 0 };
    x.calls++; x.total += d; x.max = Math.max(x.max, d);
    perf.parts.set(name, x);
  };
  const perfPart = (name, fn) => {
    if (!perf) return fn();
    const t = performance.now();
    try { return fn(); } finally { perfAdd(name, performance.now() - t); }
  };
  // a bar button was clicked / a shortcut pressed, and the bar's icon for it has now changed
  let perfClickAt = 0, perfClickWhat = '';
  const perfClick = what => { if (perf) { perfClickAt = performance.now(); perfClickWhat = what; } };
  // syncState saw one of the bar's icons change: kickState can stop soon (and amPerf times the click)
  let stateChanged = false, changedAt = 0;
  const sawChange = what => { stateChanged = true; changedAt = performance.now(); perfSaw(what); };
  const perfSaw = what => {
    if (!perf || !perfClickAt || performance.now() - perfClickAt > 3000) return;
    perf.clicks.push({ click: perfClickWhat, shown: what, ms: Math.round(performance.now() - perfClickAt) });
    perfClickAt = 0;
  };
  // laps inside one part (syncState): each lap is the time since the last one, listed as its own row
  let lapAt = 0;
  const perfLapStart = () => { if (perf) lapAt = performance.now(); };
  const perfLap = name => { if (!perf) return; const t = performance.now(); perfAdd(name, t - lapAt); lapAt = t; };
  const perfReport = () => {
    const p = perf;
    perf = null;
    clearTimeout(p.timer);
    const s = (performance.now() - p.t0) / 1000;
    const rows = [...p.parts].sort((a, b) => b[1].total - a[1].total).map(([part, x]) => ({ part, calls: x.calls,
      'avg ms': +(x.total / x.calls).toFixed(2), 'max ms': +x.max.toFixed(2), 'ms per s': +(x.total / s).toFixed(2) }));
    console.log(`[am-bar] amPerf: ${s.toFixed(1)} s`);
    console.table(rows);
    if (p.clicks.length) console.table(p.clicks); else console.log('[am-bar] amPerf: no bar clicks measured');
  };
  window.amPerf = (seconds = 30) => {
    if (perf) { perfReport(); return; }
    perf = { t0: performance.now(), parts: new Map(), clicks: [] };
    perf.timer = setTimeout(() => perf && perfReport(), seconds * 1000);
    console.log(`[am-bar] amPerf: measuring for ${seconds} s. Run amPerf() again to stop early`);
  };

  /* the bar's state from Spotify: song, progress, play / pause, mute, volume, like, shuffle, repeat, lyrics / queue. The
     loop runs it 4 times a second; after an action, kickState() runs it on every frame for a moment, so the bar shows
     Spotify's new state as soon as Spotify has it (not on the next tick). It only ever shows what Spotify shows. */
  const syncState = () => {
    perfLapStart();
    const m = navigator.mediaSession.metadata;
    const idle = !m || !m.title;
    bar.classList.toggle('am-idle', idle);
    if (!idle) {
      if (title.textContent !== m.title) { if (title.textContent) sawChange('song'); title.textContent = m.title; }
      renderByline(m);
      const src = m.artwork && m.artwork.length ? m.artwork[m.artwork.length - 1].src : '';
      if (src && art.src !== src) art.src = src;
    }
    perfLap('  state: song, byline');
    const v = video();
    if (v) {
      const st = songTime(), pct = st ? (st.cur / st.dur) * 100 : 0;
      if (seeking === null) fill.style.width = pct + '%';      // automix.js shows its own during a crossfade
      if (formNow === 'rail') { drawRing(); setProgress(pct); }
      if (formNow === 'classic' || formNow === 'rail') {
        const tt = st ? mmss(st.cur) + ' / ' + mmss(st.dur) : '0:00 / 0:00';
        if (timeEl.textContent !== tt) timeEl.textContent = tt;
      }
      if (v.paused !== wasPaused) {
        if (wasPaused !== null) sawChange('play / pause');
        wasPaused = v.paused;
        bar.classList.toggle('am-paused', v.paused);
        play.replaceChildren(svg(v.paused ? P.play : P.pause));
      }
      const muted = v.muted || getVolume() === 0;
      if (muted !== wasMuted) {
        if (wasMuted !== null) sawChange('mute');
        wasMuted = muted;
        volBtn.replaceChildren(svg(muted ? P.mute : P.vol));
      }
    }
    perfLap('  state: progress, play, mute');
    if (document.activeElement !== volRange && volTarget === null) {                     // not mid-glide
      const vol = String(getVolume());
      if (volRange.value !== vol) volRange.value = vol;
    }
    showVolPct();
    perfLap('  state: volume');

    const lk = ytLike();
    const liked = isLiked(lk);
    if (liked !== wasLiked) {
      if (wasLiked !== null) sawChange('like');
      // a small bounce is the feedback (Spotify's own toast is hidden); not on the first look or a new song
      if (wasLiked !== null && performance.now() - lastLikeAt < 4000) bounceHeart();
      wasLiked = liked;
      likeBtn.replaceChildren(svg(liked ? P.heartFill : P.heart));
      likeBtn.classList.toggle('am-on', liked);
      likeBtn.title = liked ? 'Remove like' : 'Like';
    }

    perfLap('  state: like');
    // Spotify's store first (ytQueueModes, spotify-hooks.js); else what its buttons say
    const qm = ytQueueModes();
    const s = !qm && yt('Shuffle');
    const shufOn = qm ? qm.shuffle : !!s && s.getAttribute('aria-pressed') === 'true';
    if (shuf.classList.toggle('am-on', shufOn) !== wasShuf) { if (wasShuf !== null) sawChange('shuffle'); wasShuf = !wasShuf; }
    const r = !qm && yt('Repeat');
    // the store's 'NONE' contains "one": mapped exactly, not matched by text
    const rl = qm ? ({ ALL: 'all', ONE: 'one' }[qm.repeat] || 'off') : ((r && r.getAttribute('aria-label')) || '').toLowerCase();
    rep.classList.toggle('am-on', rl.includes('all') || rl.includes('one'));
    rep.classList.toggle('am-one', rl.includes('one'));
    if (rl !== wasRep) { if (wasRep !== null) sawChange('repeat'); wasRep = rl; }

    perfLap('  state: shuffle, repeat');
    lyricsBtn.classList.toggle('am-on', tabActive(...LYRICS));
    queueBtn.classList.toggle('am-on', tabActive(...UPNEXT));
    perfLap('  state: lyrics, queue');
    return { m, idle };
  };
  let kickRaf = 0, kickUntil = 0, loopOff = false;
  const kickState = (ms = 400) => {
    // the bar has just shown a change (this is likely the event of that same change, e.g. volumechange after the
    // mute button): two frames are enough
    if (performance.now() - changedAt < 100) ms = Math.min(ms, 33);
    kickUntil = Math.max(kickUntil, performance.now() + ms);
    if (kickRaf || loopOff) return;
    const frame = () => {
      kickRaf = 0;
      if (zenEl) return;
      stateChanged = false;
      perfPart('syncState (after an action)', syncState);
      // the change has shown: two more frames (a second part of it, e.g. the art after the title), then the loop again
      if (stateChanged) kickUntil = Math.min(kickUntil, performance.now() + 33);
      if (performance.now() < kickUntil && !loopOff) kickRaf = requestAnimationFrame(frame);
    };
    kickRaf = requestAnimationFrame(frame);
  };
  // Spotify's own controls and keys too (space, media keys): the video says when it plays, pauses, mutes or loads a song.
  // Media events don't bubble, so they are caught on the way down. Volume: only a mute change (a drag fires many)
  let evMuted = null;
  for (const t of ['play', 'pause', 'loadeddata', 'emptied']) document.addEventListener(t, () => kickState(t === 'loadeddata' ? 800 : 300), true);
  document.addEventListener('volumechange', e => {
    const v = e.target;
    if (v && v.muted !== evMuted) { evMuted = v.muted; kickState(300); }
  }, true);

  /* page scans (hideBase's strip check, the custom background's sweep): they hit-test the page, which is slow. They
     run on every tick for SCAN_BURST_MS after something changed that can bring new elements or move them (the address,
     the player page, the bar's place or form, the window's size, fullscreen, the look settings; a scroll that ended
     adds SCAN_SCROLL_MS: the home page loads more shelves), and every 2 s at other times. */
  const SCAN_BURST_MS = 3000, SCAN_SCROLL_MS = 1000;
  let scanUntil = 0, scanKey = '';
  const scanSoon = ms => { scanUntil = Math.max(scanUntil, performance.now() + ms); };
  const scanDue = () => performance.now() < scanUntil || tick % 8 === 0;
  addEventListener('scrollend', () => scanSoon(SCAN_SCROLL_MS), { capture: true, passive: true });
  const watchScan = () => {
    const k = [location.href, stateOpen(), isFullscreen(), posNow, formNow, settings.barFloat, innerWidth, innerHeight,
      look.bg, look.bgPlayer].join('|');
    if (k !== scanKey) { scanKey = k; scanSoon(SCAN_BURST_MS); }
  };

  const loopTick = () => {
    perfPart('syncSpeed', syncSpeed);                                          // also in zen: the speed stays what it is set to
    perfPart('syncSound', syncSound);                                        // equalizer, spatial, visualiser (audio.js)
    perfPart('syncAi', syncAi);                                              // AI songs (ai.js)
    if (zenEl) return;                                    // zen covers everything: nothing here is visible, save the work
    if (document.hidden) return;                          // a background tab: nothing shows; a full tick on return (below)
    // the settings panel covers the page: the page checks below (they measure the page, which is slow) wait, so the
    // panel stays smooth. The bar keeps updating, it is the live preview for the bar settings.
    const busy = !!setEl;
    if (!busy) perfPart('hideBase', hideBase);
    syncAlbumBg();
    if (!busy) perfPart('syncLyrics', syncLyrics);
    if (tick++ % 4 === 0 && !busy) { perfPart('syncGuideEntry', syncGuideEntry); }
    if (!busy && (performance.now() < scanUntil ? tick % 2 === 0 : tick % 8 === 2)) perfPart('sweepBg', sweepBg);
    perfPart('watchScan', watchScan);
    const pk = pageKey();
    if (pk !== curPage) {
      html.classList.remove('am-page-' + curPage);
      curPage = pk;
      html.classList.add('am-page-' + curPage);
      perfPart('applyBgVars', applyBgVars);
    }
    if (tick % 4 === 1 && !busy) perfPart('syncHqArt', syncHqArt);
    perfPart('placeBar', placeBar);                                           // bottom / top, in or under the header
    perfPart('updateRefractMap', updateRefractMap);
    perfPart('syncPage', syncPage);
    bar.classList.toggle('am-hidden', isFullscreen());
    perfPart('syncAutoHide', syncAutoHide);
    perfPart('syncPeek', syncPeek);

    const { m, idle } = perfPart('syncState', syncState);
    const artSrc = idle ? '' : (m.artwork && m.artwork.length ? m.artwork[m.artwork.length - 1].src : '');
    perfPart('syncCircle', () => syncCircle(artSrc));
    { const v = video(); perfPart('syncVinyl', () => syncVinyl(artSrc, !v || v.paused)); }

  };
  const timer = setInterval(() => perfPart('(whole tick)', loopTick), 250);
  // back from the background: everything at once, not on the next tick
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !loopOff) loopTick(); });

  // amOff(): undo everything this script did to the page
  window.amOff = () => {
    changelogOff();
    tourOff(); clearInterval(timer); loopOff = true; cancelAnimationFrame(kickRaf);
    closeMenu(); closeSettings(); closePalette(); peekReset(); aiOff(); zenOff(); lyricsOff(); visStop(); soundOff(); meltOff(); vinylOff(); circleOff(); hqReset(); flyClear();
    for (const n of [bar, ppEl, toastEl, peekEl, fly, shade, edge, rope, shareStyle, peekStyle, ahStyle, keyStyle, themeStyle, styleEl,
      setStyle, setVars, posBase, posStyle, hideStyle, menuSkin, soundStyle, visStyle, lookStyle, panelStyle, googleStyle, bgLayer, navBox, refractDefs]) n.remove();
    restoreCleared();
    if (bgUrl) URL.revokeObjectURL(bgUrl);
    if (fileFace) document.fonts.delete(fileFace);
    for (const c of [...html.classList]) if (c.startsWith('am-')) html.classList.remove(c);
    console.log('[r1fy] off');
  };
  resumeZen();
})();
