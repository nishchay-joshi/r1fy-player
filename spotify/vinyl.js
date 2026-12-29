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
