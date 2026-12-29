# r1fy: Spotify, but make it nice

A floating, Apple Music style player bar for the [Spotify web player](https://open.spotify.com/), with a visualiser, big lyrics and a page that takes its colors from the album you're playing.

Built on **[r1ytm](https://github.com/R1ftzy/r1ytm-player) by [R1ftzy](https://github.com/R1ftzy)**, who made all of this for YouTube Music first. The same extension still runs his original there, so you get both.

<p align="center">
  <img src="docs/spotify-visualiser.png" alt="An album page in Spotify in dark green and blue, with the floating player bar and the visualiser as a line growing out of it" width="99%">
  <br><b>The bar and the visualiser</b>, on a page colored by a theme
</p>

<p align="center">
  <img src="docs/spotify-lyrics.png" alt="The lyrics page: the line being sung is large and bright, the others are faded and blurred" width="99%">
  <br><b>Lyrics</b>: the line being sung lights up, the rest fades
</p>

Works in Chrome, Edge and Brave (111+). Firefox (140+) should work too, but hasn't been tested on Spotify. Needs no extra permissions. Unofficial, and not affiliated with Spotify, Google or Apple.

## Features

- **The bar**: playback, like, volume, lyrics and queue, at the bottom, top, left or right. Glass, size and layout are up to you.
- **Visualiser**: bars, a line, dots or Matrix, moving to the real sound. White, album colors, a rainbow, your own gradient or glass.
- **Lyrics**: Spotify's own, in large lines. Click a line to jump to it.
- **Looks**: the whole page in the album's colors, one-click themes, any font, your own picture or GIF, or a gradient you paint yourself.
- **Sound**: an equalizer you control with one dot, spatial sound, and speed from 0.5× to 2×.
- **Player page**: click the cover for a full-page view, with a spinning vinyl if you like.
- **Zen mode**: a black screen with just the song, locked for as long as you choose.
- **AI songs**: mark, skip or hide songs by known AI artists (list from [spotify-ai-blocker](https://github.com/CennoxX/spotify-ai-blocker)).
- **Small things**: a cleaner top bar, a Ctrl+K command palette, shortcuts, auto-hide, share links and settings backup.

The visualiser, equalizer and spatial sound are off until you turn them on. Settings and zen mode are the two round buttons next to Spotify's Home button.

### On YouTube Music

Open [music.youtube.com](https://music.youtube.com/) and you get R1ftzy's r1ytm, unchanged, crossfade included. Each site keeps its own settings. If YouTube Music is all you need, get it from [his repo](https://github.com/R1ftzy/r1ytm-player).

## Install

1. Download this repo (**Code > Download ZIP**) and unzip it, or `git clone` it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the `extension` folder.
4. Open Spotify and play something. The extension is listed as **r1ytm**.

**Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and pick `extension/manifest.json`. Firefox removes it when it closes.

Already have r1ytm installed? Turn that one off, or YouTube Music gets two bars.

## Something not working?

Use the desktop site: Spotify's mobile page isn't supported. If a button does nothing, run `amDebug()` in the browser console (F12): it lists which of Spotify's controls the bar found and which are missing. `amOff()` removes the bar until you reload.

## Editing the code

`spotify/` is r1fy and `src/` is r1ytm. Edit those, then run `node build.mjs` (Node.js, no packages) to rebuild the scripts in `extension/`. A new file also has to be added to its list in `build.mjs`.

## Credits

The bar, the settings, the themes, the gradient maker, zen mode, the visualiser and most of the ideas here are [R1ftzy](https://github.com/R1ftzy)'s work. r1fy is the Spotify port by [nishchay-joshi](https://github.com/nishchay-joshi). If you like it, go star [r1ytm](https://github.com/R1ftzy/r1ytm-player).

[MIT](LICENSE), Copyright (c) 2026 R1ftzy.
