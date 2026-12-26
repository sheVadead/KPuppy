# KPuppy

![License](https://img.shields.io/badge/license-MIT-blue)
![webOS](https://img.shields.io/badge/webOS-5.4%2B-green)

KinoPub client for LG webOS TV — movies, series, Live TV, collections, and a remote-friendly player.

Based on [twttr/KPuppy](https://github.com/twttr/KPuppy) and [darkpal/KPuppy](https://github.com/darkpal/KPuppy). This fork: https://github.com/sheVadead/KPuppy

## Install (Homebrew Channel)

Add this repository URL in Homebrew Channel → Settings → Add repository:

```text
https://raw.githubusercontent.com/sheVadead/KPuppy/main/homebrew/apps.json
```

Packages are published via [GitHub Releases](https://github.com/sheVadead/KPuppy/releases/latest).

## Features

- Catalogs: movies, series, concerts, documentaries, TV shows, 3D
- Live TV (HLS) and collections («Подборки»)
- Continue watching, bookmarks, «Я смотрю», history, search (webOS keyboard / Magic Remote voice)
- Home screen with a large picture and facts of the focused title; «Continue watching» resumes on one OK
- Title page with plot, cast, seasons and episodes, similar titles, playback quality
- Built-in and native webOS players; audio tracks and subtitles; resume from last position
- Two subtitle tracks at once in the built-in player (main and additional), remembered per title
- Subtitle size, colour, background, position and time shift; default voice-over and subtitles for all titles (built-in player)
- Magic Remote pointer/click across the UI; languages: Russian, Ukrainian, English, German

### My Cinema

The «Мой кинозал» menu item suggests one title at a time («ticket») by type, genre,
country, years and IMDb rating. Titles are drawn live from random pages of the Kinopub
catalog, so there is no built-in list. «Already seen» and «don't suggest» marks stay on the TV.

For movies, choose a mood or a time limit, revisit the last 20 tickets, or
pass the remote for a two-person vote. **More → Rate film** saves ratings
on this TV for your KinoPub account. Open **Mood → My taste · My ratings**
to edit ratings or draw from your favourite genre. A time limit checks up to
three films per action. Only verified tickets enter that round of voting.
See the [My Cinema 2.0 roadmap](docs/MY_CINEMA_2.md).

A personal build can also hide titles you have rated elsewhere:

```bash
python3 scripts/build-my-cinema.py FILM_MAP_DIR public/my-cinema.js
npm run build
```

That file is private and gitignored. Do not publish packages that contain it.

### Similar in spirit (optional, personal builds)

The details page can show a second list, «Похоже по духу», picked by how films feel
(MovieLens tags and plot descriptions) instead of by Kinopub. It needs an offline base
that is **not** in this repository, because IMDb data may not be republished:

```bash
python3 -I scripts/build-similar-db.py FILM_MAP_DIR title.basics.tsv.gz public/similar-db.js
npm run build
```

Without that file the list is hidden. Do not publish packages that contain it.

## Screenshots

<img src=".github/screenshots/screen1.png" alt="Home" width="400"> <img src=".github/screenshots/screen2.png" alt="Title details" width="400">
<img src=".github/screenshots/screen3.png" alt="Catalog" width="400"> <img src=".github/screenshots/screen4.png" alt="Player" width="400">

## Requirements

- Node.js 18+
- webOS TV SDK (ares-cli)

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

Shared project knowledge:

- [Performance baseline, backlog, and multi-agent hand-offs](docs/PERFORMANCE.md)
- [Release and Homebrew publishing](docs/RELEASE.md)
- [Design principles and building blocks](docs/REDESIGN.md)
- [webOS large-image rendering constraints](.cursor/rules/webos-image-rendering.mdc)

Capture README screenshots (device-code login once; tokens in gitignored `.kpuppy-tokens.json`):

```bash
npm run capture:screenshots
```

## Deployment

```bash
npm run package
npm run deploy
ares-launch com.kpuppy.app
```

## Tech Stack

- Preact, TypeScript, Vite, Vitest

## License

MIT — see [LICENSE](LICENSE).

This project is based on [twttr/KPuppy](https://github.com/twttr/KPuppy) (MIT). Modifications in this fork © 2026 darkpal.

Bundled fonts Golos Text and Sofia Sans Extra Condensed: SIL Open Font License 1.1,
see [webos-meta/FONT-LICENSES.txt](webos-meta/FONT-LICENSES.txt).
