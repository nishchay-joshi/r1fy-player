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
