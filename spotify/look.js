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
      if (n) { n.style.removeProperty('background-color'); n.style.removeProperty('background-image'); n.style.removeProperty('box-shadow'); }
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
      n.style.setProperty('background-image', 'none', 'important');
      n.style.setProperty('background-color', 'transparent', 'important');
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
        let hit = false;
        // dark fills, solid or see-through (Spotify tints its sections with translucent black)
        if (cs.backgroundImage === 'none' && darkOpaque(cs.backgroundColor)) {
          n.style.setProperty('background-color', 'transparent', 'important');
          hit = true;
        }
        // section shadows darken the picture around and behind them
        if (cs.boxShadow !== 'none') {
          n.style.setProperty('box-shadow', 'none', 'important');
          hit = true;
        }
        if (hit) { cleared.add(n); clearedRefs.push(new WeakRef(n)); }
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

