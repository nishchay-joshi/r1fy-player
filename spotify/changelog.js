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
