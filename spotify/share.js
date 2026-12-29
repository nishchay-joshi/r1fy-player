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
