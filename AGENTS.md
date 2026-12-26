# KPuppy agent notes

Before changing performance-sensitive code, read
[`docs/PERFORMANCE.md`](docs/PERFORMANCE.md). It is the shared performance
baseline, current status, backlog, verification checklist, and hand-off format
for all agents working on this repository.

For item-card or poster work, also read
[`.cursor/rules/webos-image-rendering.mdc`](.cursor/rules/webos-image-rendering.mdc)
in full before editing. The large item banner uses a deliberately defensive
webOS rendering pipeline. Do not replace it with a normal full-resolution
`<img>` or remove its preload/retry/canvas stages without explicit user scope
and evidence from a real TV.

Who it is for:

- The owner is the only user of this app. Decide for their TV and habits; do not
  spend effort on other audiences, migrations for other users or rollouts.
- The repository and its releases are still public, so the rules below about
  private data files stay in force.

Project-wide performance rules:

- Do not reduce visible metadata or content as a performance shortcut unless
  the user explicitly requests that product trade-off.
- Prefer progressive rendering: show complete base data first and enrich it in
  the background with bounded concurrency.
- Preserve useful caches during playback; use targeted invalidation at a
  lifecycle boundary instead of broad invalidation on a timer.
- Revalidate an item in the performance backlog against current code before
  implementing it. The backlog records hypotheses, not automatic permission
  to change unrelated behavior.
- When a performance change lands, update the status and evidence in
  `docs/PERFORMANCE.md` in the same commit.


Branches and builds:

- `main` is the only long-lived branch. It holds every fix, and packages are
  built only from it.
- Before starting, fetch `main` and branch from its latest commit. Also check
  open pull requests: if one holds a newer version than `main`, tell the user
  before building on the older code.
- A session's working branch is temporary. Once the work is done and the user
  agrees, merge it into `main`; do not leave finished fixes on side branches.
- Merging a new `version` in `package.json` into `main` publishes a public
  release (see [`docs/RELEASE.md`](docs/RELEASE.md)). Bump it for each release.
- Every merge of app changes into `main` is a release: when the user agrees to a
  merge, bump the version and `homebrew/apps.json` in it without asking again.
- Never commit or publish `public/my-cinema.js` (the owner's rated titles,
  private), or a package containing it.
- Never commit or publish `public/similar-db.js`, or a package containing it:
  IMDb data may not be republished. Personal packages with it go to the user
  directly. See "Similar in spirit" in `README.md`.
- The owner always gets a personal package. Whenever you build the app for them,
  and after every release, also build one with `public/my-cinema.js` and
  `public/similar-db.js` (`scripts/package-personal.sh`) and send it to them
  directly. If either file is missing, ask for it before building; do not hand
  over a public build instead without saying so.
