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
