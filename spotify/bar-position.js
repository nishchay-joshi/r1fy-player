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
