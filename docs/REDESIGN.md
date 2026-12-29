# Redesign: "Stage" ("Сцена")

Goal: comfortable with a TV remote, smooth on weak TVs, and good-looking.
Direction chosen by the owner on 2026-12-25: prototype A ("Stage") plus the best
of prototype C (one-press resume, titles under posters, every section visible in
the menu, all player options reachable without colour keys) plus dual subtitles.

Read [`PERFORMANCE.md`](PERFORMANCE.md) first; its invariants stay in force
(banner canvas pipeline, no metadata removal, shelf/grid windowing).

## Principles

1. **The light stands still.** Focus stays where the eye already is; content moves.
2. **One focus rule.** Focused = lamp plate (`--lamp`) + dark ink (`--lamp-ink`),
   usually with a small scale. Never a thin border, a tint or colour alone.
   `--lamp` means focused or current and nothing else.
3. **Nothing reflows** when focus or the menu moves. Animate `transform` and
   `opacity` only, at most 180 ms. No blur, no animated shadows.
4. **Every screen answers every key.** Back always goes one step up (dropdown →
   filters/grid → previous screen → menu), also while loading and on errors.
   Every state (loading, empty, error) has a visible focus or a stated way out.
5. **Return exactly.** After a title or the player, focus is on the same card.
6. **Colour keys only speed things up.** Everything works with arrows, OK, Back.
   Destructive actions ask first; the safe answer is focused.
7. **Three metres.** Body 24-28 px, nothing below 20 px. Text margins: 144 px from
   the screen's left edge (rail 104 + `--edge` 40), 96 px right, 40+ px top/bottom.
8. Remote, Magic Remote pointer (hover moves the one focus, only while
   `isPointerActive()`), and wheel all keep working. Targets at least 52 px high.

## Building blocks

- `src/styles/global.css`: tokens. Do not hard-code colours that have a token.
- `src/styles/ui.css`: `.ui-title`, `.ui-heading`, `.ui-count`, `.ui-button`,
  `.ui-pill`, `.ui-panel`, `.ui-option`, `.ui-dim`, `.ui-dialog`, `.ui-hint`,
  `.ui-toast`; states `focused`, `active` (current value), `checked` (chosen option).
- Fonts: `--font-title` (condensed, 700 only) for titles and numerals,
  `--font-text` (400/600) for everything else.
- `MovieCard`: poster, title, ratings below; quality, year, episode tags; `progress`.
- `SideMenu`: 104 px rail; the open menu overlays the screen.

Browser limits (Chrome 53 build target; webOS 5 is Chrome 68): no flex `gap`, CSS grid,
`aspect-ratio`, `inset`, `clamp()`, `backdrop-filter`, `:focus-visible`, `:is()`;
no `Array.flat/flatMap`, `Object.fromEntries`, `String.replaceAll`, `ResizeObserver`.

## Home

A stage on top (about 55 % of the height): art of the focused title on the right,
its title, facts, ratings, plot and cast on the left. Shelves below; the active
shelf always sits in the same place, the next one shows its heading.

- Text follows focus at once from list data; art and extra facts come after focus
  settles (about 300 ms), never while a key is held.
- Art goes through off-DOM preload and a stage-sized canvas, like the item banner.
- "Continue watching": OK plays immediately; Up opens the title page. The card
  shows the episode and progress.
- Empty or failed shelves are skipped by Up/Down.

## Title and episodes

Art full-screen, information and one row of actions; for a series the episodes sit on
the same page. All facts, cast, director, genres, versions and quality reachable by D-pad.

## Player and dual subtitles

- Down from the timeline reaches one row of controls: play, previous/next episode,
  quality, audio, subtitles, episodes. Colour keys keep their current meaning.
- Credits: Kinopub does not mark them, so they are taken to start after the last spoken
  line of the subtitle files (up to three, read after 60 % of the episode even with
  subtitles off). 5 s later a 15 s countdown to the next episode appears; Back cancels it,
  a seek or an open panel restarts it. The episode is then saved as watched. Without usable
  subtitles the next episode is offered 30 s before the end and starts at the end.
- Back closes a panel, then hides the controls, then exits.
- Subtitles panel has two tabs, **Main** and **Additional**; Left/Right switches,
  Up/Down moves, OK applies. Additional is off by default; the track chosen as main is not
  offered as additional.
- On screen: main at the bottom, unchanged; additional above it, about 30 % smaller and
  light grey, on the same kind of backing. The main line never moves when the
  additional one appears. If main is off, additional takes its place at full size.
- Each track uses its own timing. The pair of languages is remembered per title and
  restored for the next episode. Built-in player only.
- The last tab of the panel is **Settings**: size, colour, background and position (for all
  titles), a time shift per track, and "Use for all titles". Its rows use Left/Right for the
  value, so the way back to the tracks is Up to the tab, then Left. OK takes the next value;
  on a shift it returns to zero. Changes apply and are saved at once. While nothing is said,
  a sample line shows the look. The colour is for the line in the main place only.
- A shift is kept per episode and track: another episode has another file.
- Defaults for voice-over and subtitles apply only to titles without their own choice, and
  never become one by themselves. A default studio is not replaced by another studio: without
  it Kinopub's first track plays. Set in the player, or in Settings (common choices).

## Work split

One owner per file; shared files change only by the integrator.

| Task | Files |
| --- | --- |
| Foundation (integrator) | `app.tsx`, `SideMenu`, `ScreenManager`, `MovieCard`, `global.css`, `ui.css`, `movie-card.css`, `sidemenu.css`, docs |
| Home | `MainScreen`, `MovieRow`, new `Stage`, `main.css`; `kinopub.ts` watching/meta only |
| Title | `ItemScreen`, `SeasonsScreen`, `Episode*`, `FolderDialog`, `SimilarItems`, `ItemDetails`, `item.css`, `seasons.css` |
| Player | `PlayerScreen`, `SubtitleOverlay`, `subtitles.ts`, `storage.ts`, `player.css` |
| Catalogue | `CategoryScreen`, `SearchScreen`, `HistoryScreen`, `NewEpisodesScreen`, `GridScreen`, `VirtualGrid`, `useGridLayout`, `category.css`, `search.css` |
| Sections | `MyCinemaScreen`, `CollectionsScreen`, `CollectionCard`, `BookmarksScreen`, `LiveTVScreen`, `SettingsScreen`, `UserScreen`, `AuthScreen`, `useAuth`, their styles |

New UI strings go under the matching `// area:` comment in `src/i18n/translations.ts`, in
all four languages.
