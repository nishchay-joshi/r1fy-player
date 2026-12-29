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
