# KPuppy performance knowledge base

This is the shared source of truth for performance work in KPuppy. It is meant
for humans and multiple coding agents: read it before profiling or changing a
performance-sensitive path, and update it when a finding is confirmed, fixed,
rejected, or superseded.

Last updated: **2026-12-26**, release **v0.3.0** (redesign in v0.2.0, see [`REDESIGN.md`](REDESIGN.md)).

## 1. Product and platform constraints

KPuppy targets LG webOS TVs and an old browser engine (`browserslist` is
Chrome 53). CPU, GPU, memory, image decoding, storage, and networking all share
limited TV resources. A desktop browser can hide problems that are obvious on
the TV.

The following are product requirements, not optimization opportunities:

- Movie and series cards should keep their available information. Do not make
  the UI faster by removing ratings, country, cast, description, or other data
  unless the user explicitly approves that trade-off.
- The large item poster may appear after a delay, but it must load reliably.
  Reliability is more important than making that poster appear a fraction of a
  second earlier.
- Keyboard/D-pad, Magic Remote pointer, and mouse wheel behavior must all
  remain usable.
- Avoid modern browser assumptions. In particular, native `loading="lazy"`
  and `ResizeObserver` are not reliable assumptions for Chrome 53.

## 2. Non-negotiable image-rendering invariant

Read [`.cursor/rules/webos-image-rendering.mdc`](../.cursor/rules/webos-image-rendering.mdc)
before editing item-card image code.

The large item banner is intentionally implemented as:

1. off-DOM preload with `useDecodedImage`;
2. retries and a safety timeout;
3. mount only after preload completes;
4. downscale/crop through `drawBannerCover` onto a screen-sized canvas.

Do not replace this pipeline with a full-resolution `<img>`. On affected webOS
devices, that can stall the compositor: the spinner appears frozen and the
poster only appears after a key press. Previously attempted opacity,
`translateZ`, `decode()`, repaint-timer, and early-mount workarounds were not
reliable.

Any future memory optimization of this pipeline must preserve all four stages
and be verified on a real TV with several large and bright posters.

## 3. Current performance baseline

These values are reference points, not permanent budgets. Update them after a
material performance change or dependency upgrade.

| Measurement | v0.0.93 baseline | How verified |
| --- | ---: | --- |
| Automated tests | 924 passing | `npm run test:run` |
| Production bundle | 751.3 kB (after v0.3.0; about 86 kB of it are fonts) | Vite build output |
| Production bundle, gzip | 271 kB (after v0.3.0) | Vite build output |
| Continue Watching initial network fan-out | 2 list requests | movies + serials |
| Continue Watching metadata concurrency | maximum 3 | worker pool in `enrichMovieItemsMeta` |
| Player time UI updates | maximum 1 per displayed second | integer-second guard |
| Playback progress submission | wall-clock 10s while playing, plus pause/exit/hide; localStorage snapshot | existing player callback + interval; power-off keeps last local time |
| API cache default TTL | 5 minutes | `src/api/cache.ts` |

The full repository ESLint baseline at v0.0.91 contains five pre-existing
errors outside this performance batch: invalid `react-hooks/exhaustive-deps`
disable comments in Bookmarks/Category and `prefer-const` findings in
Collections/History. There are also two existing `no-explicit-any` warnings in
`kinopub.ts`. Do not report these as a regression from unrelated work, but do
not add new lint debt.

## 4. Implemented optimizations

### After v0.3.0: remote-control response (fixes section 5, causes 1-6; not measured on a TV)

| Area | Current design |
| --- | --- |
| Focus plate | `FocusPlate` is an element of its own, before the content it lights. It takes the final place of the focused card in the frame of the key press; the content glides over it. While it is shown its container has `.plate-on`; otherwise (wheel or pointer on Home) the card draws the old `::before` |
| Home glide | Still `scrollLeft`/`scrollTop` per frame, but from a layout effect: the frame that shows the new focus already moves. A held key moves at constant speed instead of easing every step |
| Grid glide | `glideContent` scrolls at once and animates the content's `transform` with the Web Animations API, so it runs on the compositor; rows are mounted 40 ms later, during the glide. Without that API it snaps |
| Grid repaint | The block of cards never moves; a `.grid-spacer` stands in for the rows above |
| Open title | The base screen is moved away with `transform`, not hidden with `visibility` |
| Posters | No `loading="lazy"` |

Chromium 53, CPU throttle 6, `npm run perf`, v0.3.0 against the new build, same run:

| Measurement | Before | After |
| --- | ---: | ---: |
| Plate at rest after a key, Home Right / catalogue Down (median) | 188 / 170 ms | 13 / 14 ms |
| Plate thrown from its place, Home Right / catalogue Down | 218 / 388 px | 0 / 0 px |
| Late draws, Right held on Home (longest gap) | 13 (39 ms) | 1 (35 ms) |
| Late draws, Down held in the catalogue (longest gap) | 20 (57 ms) | 7 (29 ms) |
| Late draws, Down held on Home | 5 | 5 |
| Paint, Down held in the catalogue | 301 ms | 89 ms |
| Key to screen, opening and closing a title (median / max) | 155 / 168 ms | 47 / 89 ms |

Lessons for later changes:

- Do not use sibling selectors (`~`, `+`) around a grid. `.focus-plate.on ~ * .movie-card` made
  Chromium 53 restyle all 900 elements for each mounted row (style 45 -> 225 ms).
- Measure positions with `offsetWithin`, not `getBoundingClientRect`, where a glide may be running.
- The catalogue still spends more on style than before (42 -> 86 ms in a 15-step hold).

Check on a TV: plate and card stay together with keys, wheel and pointer; holding Down on Home and
in a catalogue; memory after opening several titles (the base screen keeps its layers now).

### v0.3.0: subtitle settings and default tracks (new feature, not an optimization)

The overlay keeps its single 100 ms timer; a shift is subtracted from the time before the
same binary search, so cues are not rebuilt. The style is a set of CSS classes. Each
change writes one `localStorage` entry (shifts: newest 200 kept), also while a key is held.
Default tracks are resolved from local settings, with no extra request. Not measured on a TV.

### v0.2.0: redesign (new UI; not measured on a TV)

Costs were kept down as follows. All numbers are proxies: desktop Chromium with
software rendering, mocked API, 6x CPU throttle.

| Area | Current design | Evidence |
| --- | --- | --- |
| Side menu | Overlays the screen; the content width changes only when the menu is pinned | Opening it no longer reflows grids |
| Focus plate | A `::before` that exists only on the focused card | An `opacity: 0` plate on every card added a compositing effect per card to each frame; removing it cut Layerize time by about 25% |
| Stage and catalogue panel text | `useCalmValue`: a single key press updates at once, a held key only when it ends | Layout time while holding Right in the catalogue 124 -> 56 ms |
| Stage and panel art | Starts 300 ms after the last key; off-DOM preload, then a canvas of the shown size that mounts after preload; at most one more layer fading in | No request or decode while a key is held |
| Home shelves | Distant shelves are placeholders; they are built one by one after 400 ms without keys, their posters only near the viewport | Mounted cards 10 s after a cold start 91 -> 41 at first; same 23 API requests |
| Grid (`VirtualGrid`) | Tracks whole visible rows, not pixels; buffer 24 -> 14 cards; glides instead of jumping | 2 cards re-render per step, 0 when panel details arrive |
| Episodes | Windowed shelf on the title page (closes P0 item 4) | 30 seasons x 120 episodes: at most 12 cards mounted |
| Subtitles | One 100 ms timer for both tracks, only while a loaded track is on; binary search over a prebuilt timeline | No player re-render |
| Key seeking | The target moves first; the stream seeks once, on release or after a pause | One seek per hold |
| API cache | Least recently used entries are dropped: 60 full titles, 400 entries in all, since details now load for every title focus rests on | Unit test |
| Catalogue restore after playback | Pages up to the title load 3 at a time; pages before a failure are kept | 9 requests, 7 -> 3 parallel in the mock |
| My Cinema ticket | One canvas of about 800x520, loaded after 300 ms | Request limits unchanged |

Against v0.1.16, holding Right on Home drops no frames in either version.
Holding Down is **not** better: 5-6 dropped frames in 0.9 s against 0-1 (noisy:
v0.1.16 itself ranged from 0 to 10), because rows now glide and posters decode on
the way. Layout and script time per step are higher too, as focus now also drives
the stage. Check first on a TV: holding Down on Home and in a catalogue. If it
stutters, shorten or drop the vertical glide, then the shelf dimming.
`will-change` on the shelf tracks must stay: without it 19-28 frames were dropped.

### v0.1.16: "My Cinema" screen (new feature, not an optimization)

`src/api/myCinema.ts` + `src/screens/MyCinemaScreen.tsx`. Cost controls: at most
5 catalog requests of 48 titles per draw (one counts pages), later draws at most 4
and only when fewer than 4 unseen tickets remain or the grid nears its end; the
ticket's extra facts are one `getItem` after 300 ms on the same title; cards use
`VirtualGrid`; the ticket survives playback in memory. Desktop Chromium, 6x CPU
throttle, mocked API, `file://`: first ticket about 1.2 s after opening the menu
item. Not measured on a TV.

### v0.1.16: "Similar in spirit" list (new feature, not an optimization)

`src/api/spiritSimilar.ts` adds a second list under the Kinopub one. Cost controls:

| Area | Design | Evidence (desktop Chromium, 6x CPU throttle, mocked API, `file://`) |
| --- | --- | --- |
| Offline base | `similar-db.js` (2.7 MB, 23,667 titles, optional and gitignored) loads through a script tag only when details open. It is two long strings; only rows within one year of the title are parsed | Not loaded before details open; one 95 ms long task after; first card after 480 ms |
| Kinopub lookups | Starts after the Kinopub list settles and reuses its items; at most 3 searches in parallel; stops at 10 cards or when a whole batch fails; complete results are cached for 1 hour | 13 searches for a 10-card list, max 3 in flight |

Device checks: opening details for the first time, memory after the base is
loaded (it stays in memory until exit), D-pad between the two lists.

### v0.1.15

Not an optimization. Subtitles are drawn by `SubtitleOverlay` instead of
`<track>`, after a TV report of tracks that load but never appear. The overlay
polls `currentTime` every 100 ms only while subtitles are on; `PlayerScreen`
does not re-render, and the overlay itself does so only when the text changes.
Verified in jsdom and desktop Chromium only; check smoothness on a TV.

### v0.1.12

No performance change. Ships the shelf-end fix for the fixed focus slot (#12):
the last card of an overflowing home shelf now reaches the slot instead of
drifting to the right edge. Verified in desktop Chromium only; check the end
of a home shelf on a TV.

### v0.1.11

TV result for v0.1.10 (owner's LG TV, 2026-11-28): home-shelf scrolling is
visibly smoother than v0.1.9 and the Down-to-4th-card focus jump is gone. No
frame-rate numbers were taken.

Not a performance change, recorded here because it touches the same scroll
path: home shelves now use a fixed focus slot (`anchorOffset` in
`useScrollToFocused`, `FOCUS_SLOT_OFFSET` in `MovieRow`) instead of centering
the focused card, so Up/Down move straight down while each shelf keeps its own
position. Overflowing shelves reserve trailing space so their final card can also reach
the slot. Short shelves keep their original width. To restore centering, drop the `anchorOffset` argument in `MovieRow`.

### v0.1.10 (follow-up to TV feedback on v0.1.9; proxies from desktop Chromium)

TV feedback on v0.1.9: nothing broke, but home-shelf scrolling still felt like
~24 fps, the home screen was slower than the (windowed) Movies grid, and Down
jumped to the 4th card of the next shelf.

| Area | Current design | Evidence (proxy) |
| --- | --- | --- |
| Scroll layers | Shelf content (`.movie-grid-track`) and the home page content (`.rows-track`) are separate compositor layers (`will-change: transform`) | Changing `scrollLeft`/`scrollTop` moves a rasterized layer instead of repainting and rescaling every visible poster per frame. Not measurable off-device |
| D-pad scrolling | `useScrollToFocused({ smooth: true })` glides to the focused card over 140 ms (rAF, ease-out) on home shelves and between shelves. First positioning and jumps > 1.5 viewports still snap; a wheel event cancels it | Previously each step was an instant 262 px jump |
| Shelf windowing | `MovieRow` mounts only the visible cards + 6 ahead / 4 behind, with spacer elements for the rest; falls back to mounting everything when unmeasurable | Cold home: 160 mounted cards → 112. A shelf scrolled through 3 pages keeps 18 cards instead of 60 |
| Parked cursor | `src/utils/pointerActivity.ts`: `MovieCard` ignores `mouseenter` after a key press until the cursor really moves (or a wheel gesture) | Reproduced in Chromium: with the cursor parked mid-screen, Down focused the card under it (4th of the next shelf) on every shelf; now stays in column 1 |

Device checks: is shelf scrolling smooth (60 fps feel) with D-pad and wheel; any
blank/late tiles while holding Right; GPU memory symptoms (flicker, missing
posters) after browsing many shelves; hover still follows a moving cursor.
If compositor layers cost too much memory on a given TV, remove `will-change`
from `.rows-track` first and keep it on `.movie-grid-track`.

### v0.1.9 (measured in jsdom / desktop Chromium only, not on a TV)

| Area | Current design | Evidence (proxy) |
| --- | --- | --- |
| Card re-rendering | `MovieCard` and `MovieRow` are memoized (`src/utils/memo.ts`); callbacks travel through a ref so parents may keep passing inline closures | Home with 9 rows × 20 cards: one D-pad step re-rendered 180 cards (360 with the App pass below), now 2. `tests/perf/renderCounts.test.tsx` |
| Focus position | Per-screen focus position lives in a ref in `App`, not in state. It is read when a screen mounts and by `saveReturnTo` | A D-pad step no longer re-renders `App`, `SideMenu` and the whole base screen. jsdom key handling ≈17 ms → ≈2.5 ms on a desktop CPU |
| Grid windowing | `VirtualGrid` default `renderBuffer` 48 → 24 | 6-column category grid: ≈110 mounted cards → 42 |
| Poster box | `.movie-card-poster` reserves its 2:3 box with a `padding-top` pseudo-element instead of `aspect-ratio` (Chrome 88+) | On older engines the box had no height until the image loaded; every poster load re-laid out the row/grid |
| Poster requests | Home rows request posters only for rows within ~2 viewport heights (the row limit only grows). Inside a row see shelf windowing in v0.1.10. `PosterImage` retry logic is untouched | Home cold start in desktop Chromium: 160 poster elements → 70 |
| Focus shadow | Focused card uses `box-shadow` instead of `filter: drop-shadow` | Avoids filter re-rasterization per focus move; needs a visual check on a TV |

Device checks still required: D-pad hold through a long home row (posters ahead
of focus should already be visible), Magic Remote wheel scroll down the home
screen, History series grid (16:9 thumbnails), fast scroll in a category grid.

### v0.0.93

| Area | Current design | Expected effect |
| --- | --- | --- |
| Episode thumbnails | A broken episode URL falls back to the series poster; silent stalls retain bounded retries; failure of both sources shows a local placeholder | Removes persistent broken-image tiles without weakening transient webOS load recovery |

### v0.0.92

| Area | Current design | Expected effect |
| --- | --- | --- |
| Wheel/D-pad hand-off | A directional key cancels any active wheel ease-out before focus scrolling runs | Prevents a stale wheel target from pulling the newly focused card outside the viewport |
| Wheel frame pacing | Scroll position follows elapsed frame time, with a temporary `scroll-position` hint and no focused-card drop-shadow while moving | Avoids the sub-pixel animation tail and reduces old-Chromium repaint work |

### v0.0.91

| Area | Current design | Expected effect |
| --- | --- | --- |
| Home / Continue Watching | Render the base movies + serials lists immediately; fill missing rating/year/quality in the background | The row is no longer blocked by one item-detail request per card |
| Metadata enrichment | `enrichMovieItemsMeta(items, concurrency)` uses a worker pool, currently capped at 3 for UI callers | Avoids request, JSON parsing, and garbage-collection bursts on Chrome 53 |
| New episodes / watching category | Base cards render before the same bounded enrichment | Faster first useful paint without losing metadata |
| Wheel scrolling | Wheel deltas accumulate into a `requestAnimationFrame` ease-out target | Removes the discrete, jerky feel of Magic Remote wheel ticks |
| Loading UI | Home-row spinner is horizontally centered | Correct feedback while a row is unavailable |
| Media links | `getMediaLinks` uses the shared five-minute cache and in-flight request deduplication | Avoids duplicate media-link work between the item card and Play |
| Watch-list state | Series membership reuses cached `getWatchingSerials()` | Removes the previous movies + serials double request on every series card |
| Playback progress cache | `markTime` patches cached item progress locally | Back navigation retains a warm item card and an up-to-date resume time |
| List invalidation | Watching/history lists are invalidated once when VOD playback closes | Avoids broad cache walks and cold refetches every progress tick |
| Player rendering | Current time state changes at most once per integer second; qualities are memoized | Reduces VNode reconciliation while video decoding is active |
| Controls rendering | Showing already-visible controls reuses the previous state object | Pointer movement still resets the hide timer without forcing a render |

Relevant code paths:

- `src/api/kinopub.ts`: watching, enrichment, media-links, mark-time cache patch
- `src/api/cache.ts`: TTL, in-flight deduplication, invalidation semantics
- `src/screens/MainScreen.tsx`: progressive Continue Watching rendering
- `src/screens/CategoryScreen.tsx`: progressive watching-category rendering
- `src/screens/NewEpisodesScreen.tsx`: progressive new-episode rendering
- `src/screens/PlayerScreen.tsx`: player UI update frequency
- `src/hooks/useWheelScroll.ts`: accumulated smooth wheel movement
- `src/app.tsx`: playback lifecycle and list invalidation

## 5. Open findings and priorities

### Input lag and jerky focus: root causes (2026-12-26, v0.3.0; fixed after it, see section 4)

Owner's report: a delay after a remote key, stutter, uneven movement. Measured with
`npm run perf` (section 6) in **real Chromium 53** (webOS 4 engine) and in Chromium 159,
mocked API, CPU throttle 6 (in Chromium 53 a busy loop got about 3.3 times slower), software
rendering. Proxies, not TV numbers. The last column is what changing only that thing did in a
throwaway copy; the result of the real change is in section 4.

| # | Cause | Evidence | Experiment |
| --- | --- | --- | --- |
| 1 | **The focus plate is part of the card.** On a key it jumps to the next card at once, stands there for 2-3 frames, then travels back while the shelf glides (`useScrollToFocused`, `useGlideScroll`, `.movie-card.focused::before`) | Per step the plate is thrown 218 px on a shelf, 430 px between shelves, 388 px in the catalogue; it rests only 180-200 ms after the key. With a held key (100 ms repeat) it never rests. It happens **even when no frame is dropped**, in both engines | Not a frame-rate problem, so not tested as one. The plate has to stay in its slot, outside the content that glides |
| 2 | **The glide starts late**: `useScrollToFocused` runs in `useEffect` (after paint), then waits for a frame, and its first step has moved by almost nothing | Shelf positions after a key: 15 ms: 360 px, 31: 360, 48: 346, 65: 299 | Part of the experiment in row 3 |
| 3 | **Every glide frame needs the main thread** (`scrollTop` per frame), so one long task stops the movement | Holding Down in the catalogue: 19 late draws, longest gap 106 ms | Scroll at once, then animate the content's `transform` with the Web Animations API: 5 late draws, longest gap 37 ms. **On Home it did not help**: late draws 10 -> 16 (Right held), first frame after a key 25 -> 71 ms (Down held), because mounting and scrolling then share a frame |
| 4 | **The catalogue repaints its whole layer on each row**: `VirtualGrid` moves the block of cards (`top`) when the window shifts; the layer is up to about 7000 px tall | One `Paint` of about 20 ms per row, 350 ms in a 15-step hold | Cells placed absolutely, so they never move inside the layer: paint 351 -> 93 ms, late draws 19 -> 3, longest gap 106 -> 28 ms |
| 5 | **Opening and closing a title hides Home with `visibility`**, which is inherited: every card gets new style and every shelf layer is repainted | Key to screen 153 ms (max 173); tasks of 100-150 ms, mostly paint, prepaint and style | Moved away with `transform: translateX()`: 49 ms (max 82); paint 198 -> 22 ms, style 196 -> 34 ms. `useStageDetails` tests `visibility` and must be changed with it |
| 6 | **Newer TVs only (Chrome 77+, webOS 6 and later): `loading="lazy"` breaks poster preloading.** Posters beside the visible part of a shelf are not requested, `PosterImage` takes them for stalled after 5 s and reloads each up to 3 times, each time forcing a layout | Idle Home at 1920x1080: 17 posters not loaded, 67 forced layouts, about 0.3 s of main thread in 12 s without a key press. (An earlier version of this table said 78 of 90: measured by mistake in a small headless window) | Without `lazy`: 0 unloaded, 0 layouts, no work while idle. Rows already limit what is requested |

Seen but not proven: holding Down on Home has script tasks of 40-60 ms while the next shelf
gets its posters, and first frames up to 75 ms after a key; the exact part is not isolated. Decoding stage art takes about 36 ms per title on a desktop raster
thread and GC pauses of 10-20 ms follow the details request 300-600 ms after a key; neither
delayed the next key here; a TV with one raster thread may differ.

### Earlier findings

These findings came from static review, not a device profiler trace. Reproduce
and re-read the current implementation before making changes. Priorities are
based on likely TV impact.

### P0 — highest expected impact

1. **Play preparation keeps browsing mounted in the test build.**
   The preparation overlay blocks browse input. Back cancels pending preparation,
   and the app ignores the cancelled result. An integration test covers the mounted
   catalog and item through cancellation. Verify VOD, native player return, trailers,
   and Live TV on a TV.

2. **Home shelves are windowed (v0.1.10) and far rows defer posters (v0.1.9).**
   See section 4. Grids rely on `VirtualGrid` windowing instead. Collection
   cards and episode cards still use native `loading="lazy"` only.

3. **Quality navigation applies on OK in the test build.**
   The focused option moves without stream reloads. OK or a pointer click applies
   the selection. An automated test covers D-pad navigation, Back, and OK.

4. **Large season screens: fixed in v0.2.0.** Episodes are a windowed shelf on the
   title page.

### P1 — meaningful, measure before implementation

1. **Search state is still lifted into `App`.** Focus position moved to a ref
   in v0.1.9; `searchState` / `bookmarksState` still call `setState` in `App`
   on every change (each IME keystroke). Consider the same ref approach.
2. **Search retains the grid in the test build.**
   Search shows a pending status or a retry action and ignores stale responses.
   An automated test covers grid retention, retry, and out-of-order responses.
   Category still needs a separate review.
3. **All home rows stay mounted.** Cards inside a shelf are windowed since
   v0.1.10; whole shelves far from the viewport are still mounted. Unmount
   far shelves only if a TV measurement shows it matters.
4. **Tokens are parsed from localStorage in API paths.** Consider an in-memory,
   write-through token cache if profiling shows meaningful synchronous storage
   cost during home fan-out.
5. **The API cache uses substring invalidation.** The size cap landed in v0.2.0.
   Consider exact-key or explicit-prefix invalidation. Preserve in-flight
   deduplication and current navigation behavior.
6. **hls.js runs on the main thread with 40-second buffers.** Measure buffering,
   memory, and dropped frames on weak TVs before changing buffer sizes. Network
   stability may be more important than lower memory use.
7. **The decoded source for the item banner may remain alive after canvas
   draw.** Releasing it could save memory, but must not weaken the reliable
   banner pipeline described above.
8. **The `<video>` poster can use large artwork.** Confirm whether it causes the
   same compositor/memory class of problem before using a smaller thumbnail or
   omitting it.

### P2 — lower expected impact

1. Each movie card renders three rating icons as separate `<img>` elements
   (480 on a full home screen). A sprite or CSS background would cut DOM size.
2. Per-title audio preferences (`kpuppy_audio_*`) are not pruned. A capped map
   would prevent slow storage growth over long-lived installations.

## 6. Measurement protocol

### Remote-control profile

`npm run build`, then `npm run perf -- --only home-right-hold,movies-down-hold` (options and
scenarios: `scripts/perf/profile.mjs`). It serves `dist/` with a mocked API and generated posters,
presses keys through the DevTools protocol, and reports for each scenario:

- `reaction`, `settled`: ms from the key until focus changes / until the plate rests;
  `plateJumpPx`: how far the plate is thrown from its resting place;
- `keyToScreen`, `drawGap`, `lateDraws` (old engine only): what the compositor really drew.
  requestAnimationFrame alone hides waits for tiles;
- main-thread ms per kind of work and the longest tasks; `--traces DIR` keeps the traces.

Use the TV's engine whenever possible. Chromium 53 is `Linux_x64/403380/chrome-linux.zip` in
`storage.googleapis.com/chromium-browser-snapshots`; it needs GTK 2, GConf and Pango 1.38 (newer
Pango crashes it) and a display:

```bash
xvfb-run -a -s "-screen 0 1920x1080x24" npm run perf -- --headed --chrome /path/to/chrome
```

Compare builds with `--dist DIR`. Results vary between runs by some 20%; repeat before
trusting a small difference. GPU limits of a TV are not modelled.

### On a device

Do not claim a performance improvement from code inspection alone. For every
device measurement, record:

- app version and commit;
- TV model/year, webOS version, and connection type;
- content ID or screen used;
- cold start versus warm cache;
- what was measured and how many repetitions;
- before/after result and any behavioral trade-off.

Useful scenarios:

1. Cold-open Home and time until the first useful row and Continue Watching
   cards appear.
2. Count requests in the first 10 seconds, especially item details and posters.
3. Scroll Home vertically and a row horizontally using the Magic Remote wheel.
4. Open/close ten item cards and observe memory recovery and poster reliability.
5. Start playback, watch for at least two minutes, open/close controls, then
   return to the item card and Home.
6. Open a long series, change seasons, select episodes, and observe memory and
   input latency.
7. Open the quality panel and navigate across every option without unintended
   stream reloads.

When exact profiling is unavailable, use repeatable proxies: request counts,
DOM/image counts, state-update counts, time stamps around API stages, and
recorded video of input-to-paint latency. Clearly label such results as proxies.

## 7. Multi-agent coordination

Performance work commonly overlaps a few high-conflict files:
`src/app.tsx`, `src/api/kinopub.ts`, `src/api/cache.ts`,
`src/screens/PlayerScreen.tsx`, and `src/screens/ItemScreen.tsx`.

Before parallel work:

1. Give each agent one bounded subsystem and an explicit file set.
2. Assign only one owner to each high-conflict file.
3. State whether the task is diagnosis-only or includes implementation.
4. Require each agent to report evidence, behavioral risks, tests, and touched
   files—not only a proposed patch.
5. Integrate and test related changes together; independently passing patches
   can still conflict through App state, caching, or focus behavior.

Use this hand-off template:

```md
### Performance hand-off
- Scope:
- Status: investigating | implementing | verified | blocked
- Files owned/touched:
- Baseline/reproduction:
- Change or finding:
- Evidence:
- Behavioral risks:
- Tests/device checks:
- Follow-up:
```

Do not use this document as a shared lock file during simultaneous edits.
Nominate one agent/integrator to update the status tables after collecting the
other agents' hand-offs.

## 8. Verification checklist

Minimum automated checks for performance changes:

```bash
npm run test:run
npx tsc --noEmit
npm run build
git diff --check
```

Run `npm run lint` and `npm run lint:css` as diagnostics. Compare failures with
the baseline above so existing debt is not confused with a regression.

Minimum behavior checks on a TV or the closest available webOS environment:

- Home opens and both wheel directions remain controllable.
- Continue Watching appears quickly and later gains all available metadata;
  no data disappears during enrichment.
- A large item poster eventually appears without requiring a key press.
- Item loading, Play, failed Play, Back, and repeated navigation do not strand a
  spinner or lose navigation state.
- Movies and series resume correctly after progress updates.
- Previous/next episode controls and end-of-episode auto-advance still work.
- Audio, subtitles, quality, pointer, D-pad, and colored keys remain functional.
- Home/history/watching are fresh after leaving playback.

## 9. Updating this document

For every completed performance change:

1. Move or annotate the corresponding open finding.
2. Add the final design to **Implemented optimizations**.
3. Update the baseline numbers if tests or bundle size changed materially.
4. Record real-device evidence when available.
5. Keep historical explanation concise; Git remains the detailed history.

Release mechanics are documented separately in [`docs/RELEASE.md`](RELEASE.md).
