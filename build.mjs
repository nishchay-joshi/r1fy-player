#!/usr/bin/env node
// Builds every copy of the script from src/.
//
//   src/*.js (edit these)  ->  extension/content.js
//                          ->  r1ytm.user.js   (committed; the README links to it for userscript installs)
//
// The src files are NOT separate modules: they are joined, in the order of
// SECTIONS below, inside one (() => { ... })() wrapper and share its scope.
// So a const/let/function in one file is visible in every later file (and in
// earlier ones once the code runs), exactly as in the old single file. Order
// matters: a top-level statement can only use a const/let from a file above it.
//
// The version comes from extension/manifest.json.
//
//   node build.mjs           write all outputs
//   node build.mjs --check   exit 1 if any output is out of date (no writes)

// The Spotify side (r1fy) is a script of its own, built the same way from its own folder:
//
//   spotify/*.js  ->  extension/spotify.js, extension/spotify-capture.js
//                 ->  r1fy.user.js
//
// The two share no code, so a change to one can't break the other.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SECTIONS = [
  'config',          // tunable constants (animation timings etc.)
  'helpers',         // SVG icons, DOM helpers
  'ytm-hooks',       // reading / driving YT Music's own player
  'player-page',     // smooth player page open / background fade
  'more-menu',       // our "more" popup
  'ytm-menus',       // YTM's 3-dot menus everywhere else
  'hide-ytm-bar',    // hide YTM's bar, gray strip, reserved space
  'styles',          // injected CSS
  'bar',             // build the bar
  'title-links',     // clickable title / artists / album
  'settings-panel',  // sidebar "r1ytm" entry -> settings panel
  'audio',           // equalizer (tone pad) and spatial sound
  'automix',         // crossfade between songs
  'cover-melt',      // the old cover melts into the new one
  'visualiser',      // the music as bars growing out of the player bar
  'ai',              // AI songs: mark, skip or hide songs by AI artists
  'look',            // custom font + custom background
  'gradient-maker',  // gradient maker
  'bar-position',    // bar at the bottom or the top (in YTM's header / under it)
  'zen',             // zen mode: locked, title-card listening screen
  'vinyl',           // player page art as a spinning record
  'art-circle',      // player page open: bar bounce + blurred art growing in a circle behind the page
  'hqart',           // high-quality art (off by default)
  'tour',            // the feature tour (before keys and changelog: see tour.js)
  'changelog',       // "What's new" popup after an update
  'backup',          // export / import every setting as one file
  'share',           // copy links (Discord embeds) + the toast note at the bar
  'prompts',         // auto-switch for YTM's "Listen on this device?" prompt
  'peek',            // up-next peek on the next button
  'autohide',        // auto-hide bar
  'keys',            // keyboard shortcuts + command palette (Ctrl+K)
  'themes',          // theme presets (settings page "Look")
  'sync-loop',       // the interval that keeps everything in sync + teardown
];

// the same for spotify/. capture.js is not in it: it runs by itself, before Spotify's own scripts
const SPOTIFY_SECTIONS = [
  'config',          // tunable constants (animation timings etc.)
  'helpers',         // SVG icons, DOM helpers
  'spotify-hooks',   // reading / driving Spotify's player
  'pages',           // our player page, hiding Spotify's bar
  'menus',           // popup events, Spotify menu skin
  'more-menu',       // our "more" popup
  'styles',          // injected CSS
  'bar',             // build the bar
  'title-links',     // clickable title / artists / album
  'settings-panel',  // "r1fy" button -> settings panel
  'cover-melt',      // the old cover melts into the new one
  'audio',           // equalizer (tone pad) + spatial sound, on Spotify's media element
  'visualiser',      // the music as bars growing out of the player bar
  'ai',              // AI songs: mark, skip or hide songs by AI artists
  'look',            // custom font + custom background
  'gradient-maker',  // gradient maker
  'bar-position',    // bar at the bottom or the top 
  'zen',             // zen mode: locked, title-card listening screen
  'vinyl',           // player page art as a spinning record
  'art-circle',      // player page open: bar bounce + blurred art growing in a circle behind the page
  'hqart',           // high-quality art (off by default)
  'lyrics',          // Spotify's lyrics page, in large lines over the album's colors
  'tour',            // the feature tour (before keys and changelog: see tour.js)
  'changelog',       // "What's new" popup after an update
  'backup',          // export / import every setting as one file
  'share',           // copy links (Discord embeds) + the toast note at the bar
  'peek',            // up-next peek on the next button
  'autohide',        // auto-hide bar
  'keys',            // keyboard shortcuts + command palette (Ctrl+K)
  'themes',          // theme presets (settings page "Look")
  'sync-loop',       // the interval that keeps everything in sync + teardown
];
// r1fy's own version, for its "What's new" and tour (spotify/changelog.js)
const SPOTIFY_VERSION = '0.3.0';

// the version (from the manifest) goes into the script as VERSION, for the "What's new" popup (src/changelog.js)
// version_name (optional): what people see, e.g. 2.0-pre for a pre-release; the version stays numbers only
const { version, version_name: versionName = version } = JSON.parse(readFileSync(fileURLToPath(new URL('extension/manifest.json', import.meta.url)), 'utf8'));
const PROLOGUE = `// Apple Music-style bar for YouTube Music
// Browser extension content script (Chrome + Firefox).
// Injected on https://music.youtube.com/* only.
(() => {
  'use strict';
  const VERSION = '${version}';
  const VERSION_NAME = '${versionName}';

`;
const SPOTIFY_PROLOGUE = `// r1fy: the r1ytm bar, for the Spotify web player
// Browser extension content script (Chrome + Firefox).
// Injected on https://open.spotify.com/* only.
(() => {
  'use strict';
  const VERSION = '${SPOTIFY_VERSION}';
  const VERSION_NAME = '${SPOTIFY_VERSION}';

`;
const EPILOGUE = '})();\n';

const root = dirname(fileURLToPath(import.meta.url));
const p = f => join(root, f);
const check = process.argv.includes('--check');

// every file in the folder must be listed, and every listed file must exist
const joinFiles = (dir, sections, skip = []) => {
  const onDisk = readdirSync(p(dir)).filter(f => f.endsWith('.js')).map(f => f.slice(0, -3)).filter(n => !skip.includes(n));
  const unlisted = onDisk.filter(n => !sections.includes(n));
  const missing = sections.filter(n => !onDisk.includes(n));
  if (unlisted.length || missing.length) {
    if (unlisted.length) console.error(`${dir}/ files not listed in build.mjs: ${unlisted.join(', ')}`);
    if (missing.length) console.error(`listed in build.mjs with no ${dir}/ file: ${missing.join(', ')}`);
    process.exit(1);
  }
  return sections.map(n => {
    const t = readFileSync(p(`${dir}/${n}.js`), 'utf8');
    return t.endsWith('\n') ? t : t + '\n';
  }).join('');
};
const content = PROLOGUE + joinFiles('src', SECTIONS) + EPILOGUE;
const capture = readFileSync(p('spotify/capture.js'), 'utf8');
const spotify = SPOTIFY_PROLOGUE + joinFiles('spotify', SPOTIFY_SECTIONS, ['capture']) + EPILOGUE;

const header = `// ==UserScript==
// @name         r1ytm
// @namespace    r1ytm
// @version      ${version}
// @description  A floating, Apple Music-style control bar for YouTube Music.
// @match        https://music.youtube.com/*
// @grant        none
// @run-at       document-idle
// @downloadURL  https://raw.githubusercontent.com/R1ftzy/r1ytm-player/main/r1ytm.user.js
// @updateURL    https://raw.githubusercontent.com/R1ftzy/r1ytm-player/main/r1ytm.user.js
// ==/UserScript==
`;
const userscript = header + content;

const spotifyHeader = `// ==UserScript==
// @name         r1fy
// @namespace    r1fy
// @version      ${SPOTIFY_VERSION}
// @description  The r1ytm bar for the Spotify web player. A port of r1ytm by R1ftzy (MIT).
// @match        https://open.spotify.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
`;

const outputs = [
  ['extension/content.js', content],
  ['r1ytm.user.js', userscript],
  ['extension/spotify-capture.js', capture],
  ['extension/spotify.js', spotify],
  ['r1fy.user.js', spotifyHeader + capture + spotify],
];

let stale = 0;
for (const [file, text] of outputs) {
  let old = null;
  try { old = readFileSync(p(file), 'utf8'); } catch {}
  if (old === text) { console.log(`ok       ${file}`); continue; }
  if (check) { console.log(`STALE    ${file}`); stale++; continue; }
  writeFileSync(p(file), text);
  console.log(`wrote    ${file}`);
}
console.log(`version  ${version}${versionName !== version ? ` (shown as ${versionName})` : ''}, r1fy ${SPOTIFY_VERSION}`);
if (stale) {
  console.error('\nRun: node build.mjs');
  process.exit(1);
}
