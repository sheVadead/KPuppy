#!/usr/bin/env node
/**
 * Remote-control responsiveness profile: `npm run build && npm run perf`.
 * See docs/PERFORMANCE.md section 6. Desktop numbers are proxies, not TV numbers.
 *
 *   --chrome PATH    browser binary (default: $KPUPPY_CHROMIUM, else Playwright's). Chromium 53 (webOS 4) is
 *                    Linux_x64/403380 in chromium-browser-snapshots; it needs --headed.
 *   --headed         use the current DISPLAY (xvfb-run -s "-screen 0 1920x1080x24")
 *   --cpu N          CPU throttle, default 6; not available in Chromium 53
 *   --wide WxH       size of the landscape art, default 1920x1080
 *   --dist DIR       build to measure, default dist/
 *   --only a,b       scenarios to run;  --port N  lets two runs share a machine
 *                    (about 25 s each; all of them take several minutes)
 *   --out FILE       full results as JSON;  --traces DIR  raw traces for DevTools
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'
import { startServer } from './mock-server.mjs'
import { launch } from './browser.mjs'
import { summarizeTrace } from './trace.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const argv = process.argv.slice(2)
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`)
  return index < 0 ? fallback : argv[index + 1]
}
/** A current Chromium; also draws the test posters when --chrome names an old one. */
const MODERN = process.env.KPUPPY_CHROMIUM || chromium.executablePath()
const CPU = Number(option('cpu', 6))
const [WIDE_W, WIDE_H] = option('wide', '1920x1080').split('x').map(Number)
const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 461 }
/** A held key on an LG remote repeats about this often. */
const REPEAT_MS = 100

/** JPEGs with photo-like entropy, so that decoding costs what a real poster costs. */
async function makeImages() {
  const browser = await chromium.launch({ executablePath: MODERN })
  const page = await browser.newPage()
  const make = (width, height, count) => page.evaluate(([w, h, n]) => Array.from({ length: n }, (_, k) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `hsla(${(k * 67 + i * 13) % 360},60%,${20 + (i * 7) % 60}%,.5)`
      ctx.beginPath()
      ctx.arc((i * 7919 + k * 31) % w, (i * 104729) % h, 10 + (i * 37) % (w / 5), 0, 7)
      ctx.fill()
    }
    const pixels = ctx.getImageData(0, 0, w, h)
    for (let i = 0; i < pixels.data.length; i++) if (i % 4 !== 3) pixels.data[i] += (Math.random() - 0.5) * 24
    ctx.putImageData(pixels, 0, 0)
    return canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
  }), [width, height, count])
  const images = { medium: await make(250, 375, 12), big: await make(500, 750, 6), wide: await make(WIDE_W, WIDE_H, 6) }
  await browser.close()
  return Object.fromEntries(Object.entries(images).map(([kind, list]) => [kind, list.map(data => Buffer.from(data, 'base64'))]))
}

/** Records, per key: input queueing, when the plate moved and where it stood on every frame. */
const RECORDER = `(function () {
  var log = window.__perf = { keys: [], frames: [], on: false };
  document.addEventListener('keydown', function (event) {
    if (!log.on) return;
    log.keys.push({ t: performance.now(), queued: performance.now() - event.timeStamp });
  }, true);
  (function frame(t) {
    requestAnimationFrame(frame);
    if (!log.on) return;
    var card = document.querySelector('.home-shelf.active .movie-card.focused') || document.querySelector('.category-grid .movie-card.focused, .side-menu-item.focused');
    // Builds before v0.3.1 have no separate plate: there the card carries it, with a 8-10 px outset.
    var plate = card && document.querySelector('.plate-on > .focus-plate');
    var box = (plate || card) && (plate || card).getBoundingClientRect();
    log.frames.push({ t: t, now: performance.now(), x: box ? Math.round(box.left) : null, y: box ? Math.round(box.top) : null, text: card ? card.textContent.slice(0, 40) : '' });
  })(performance.now());
})()`

const quantile = (values, q) => {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]
}
const round = value => (value === null ? null : Math.round(value * 10) / 10)

function summarizeVisual({ keys, frames }) {
  const reaction = []
  const settled = []
  const jump = []
  keys.forEach((key, index) => {
    const until = index + 1 < keys.length ? keys[index + 1].t : Infinity
    const before = frames.filter(frame => frame.now <= key.t).pop()
    const after = frames.filter(frame => frame.now > key.t && frame.now < until)
    if (!before || !after.length) return
    const changed = after.find(frame => frame.text !== before.text)
    if (!changed) return
    const pressedAt = key.t - key.queued
    reaction.push(changed.now - pressedAt)
    // How far the focus plate is thrown from its place before it comes back.
    const last = after[after.length - 1]
    const shown = after.slice(after.indexOf(changed))
    jump.push(Math.max(...shown.map(frame => Math.abs(frame.x - last.x) + Math.abs(frame.y - last.y))))
    const rest = after.find((frame, i) => after.slice(i).every(next => next.x === last.x && next.y === last.y))
    settled.push(rest.now - pressedAt)
  })
  // One ordinary step, frame by frame: ms since the key and the place of the plate.
  const middle = Math.floor(keys.length / 2)
  const from = keys[middle] ? keys[middle].t : 0
  const step = frames.filter(frame => frame.now > from - 20 && frame.now < from + 260)
    .map(frame => `${Math.round(frame.now - from)}:${frame.x},${frame.y}`).join(' ')
  const gaps = frames.slice(1).map((frame, i) => frame.t - frames[i].t)
  return { step, visual: {
    keys: keys.length,
    reacted: reaction.length,
    queuedMax: round(Math.max(0, ...keys.map(key => key.queued))),
    reactionP50: round(quantile(reaction, 0.5)),
    reactionMax: round(quantile(reaction, 1)),
    settledP50: round(quantile(settled, 0.5)),
    plateJumpPx: quantile(jump, 0.5),
    frameP95: round(quantile(gaps, 0.95)),
    frameMax: round(quantile(gaps, 1)),
    lateFrames: gaps.filter(gap => gap > 25).length,
    frames: gaps.length
  } }
}

const taps = (code, count, pause) => async browser => {
  for (let i = 0; i < count; i++) {
    await browser.key(code)
    await browser.keyUp(code)
    await sleep(pause)
  }
}
const hold = (code, count) => async browser => {
  const start = Date.now()
  for (let i = 0; i < count; i++) {
    void browser.key(code, i > 0)
    await sleep(Math.max(0, start + (i + 1) * REPEAT_MS - Date.now()))
  }
  await browser.keyUp(code)
  await sleep(300)
}
const press = async (browser, code, pause = 300) => { await taps(code, 1, pause)(browser) }
const openMovies = async browser => {
  await press(browser, KEY.LEFT)
  for (let i = 0; i < 3; i++) await press(browser, KEY.DOWN, 150)
  await press(browser, KEY.ENTER, 3000)
}

const SCENARIOS = {
  'home-right-taps': { run: taps(KEY.RIGHT, 8, 450) },
  // The next key comes just when the art and details of the previous title are processed.
  'home-right-browse': { run: taps(KEY.RIGHT, 8, 900) },
  'home-right-hold': { prepare: b => press(b, KEY.DOWN), run: hold(KEY.RIGHT, 20) },
  'home-down-taps': { prepare: b => press(b, KEY.DOWN), run: taps(KEY.DOWN, 5, 700) },
  'home-down-hold': { prepare: b => press(b, KEY.DOWN), run: hold(KEY.DOWN, 6) },
  'menu-open-close': { run: async b => { for (let i = 0; i < 4; i++) { await press(b, KEY.LEFT, 400); await press(b, KEY.RIGHT, 400) } } },
  'movies-right-taps': { prepare: openMovies, run: taps(KEY.RIGHT, 8, 900) },
  'movies-down-taps': { prepare: openMovies, run: taps(KEY.DOWN, 8, 700) },
  'movies-down-hold': { prepare: openMovies, run: hold(KEY.DOWN, 15) },
  'item-open-back': { prepare: b => press(b, KEY.DOWN), run: async b => { for (let i = 0; i < 3; i++) { await press(b, KEY.ENTER, 1500); await press(b, KEY.BACK, 900) } } }
}

/** Shelves are built one by one after the start; measure only when that is over. */
async function untilReady(browser) {
  let previous = -1
  for (let i = 0; i < 20; i++) {
    await sleep(700)
    const state = await browser.evaluate('document.querySelectorAll(".movie-card").length + 1000 * document.querySelectorAll(".movie-row-placeholder").length')
    if (state > 0 && state < 1000 && state === previous) return
    previous = state
  }
  throw new Error('The app did not get ready')
}

async function runScenario(name, origin, results) {
  const { prepare, run } = SCENARIOS[name]
  const browser = await launch(option('chrome', MODERN), { headless: !argv.includes('--headed'), port: Number(option('port', 9333)) })
  try {
    await browser.send('Page.enable')
    await browser.send('Runtime.enable')
    const pass = async traced => {
      const rate = await browser.throttle(1)
      await browser.send('Page.navigate', { url: `${origin}/?${Date.now()}` })
      await untilReady(browser)
      // Never while tracing: its frame loop would make the main thread produce every frame.
      if (!traced) await browser.evaluate(RECORDER)
      if (prepare) await prepare(browser)
      await sleep(1200)
      const cpu = rate ? await browser.throttle(CPU) : 1
      await sleep(300)
      if (traced) {
        const events = await browser.trace(() => run(browser))
        return { cpu, events }
      }
      await browser.evaluate('window.__perf.on = true')
      await run(browser)
      await browser.evaluate('window.__perf.on = false')
      return { cpu, ...summarizeVisual(JSON.parse(await browser.evaluate('JSON.stringify(window.__perf)'))) }
    }
    const [{ cpu, visual, step }, { events }] = [await pass(false), await pass(true)]
    if (option('traces')) {
      mkdirSync(option('traces'), { recursive: true })
      writeFileSync(join(option('traces'), `${name}.json`), JSON.stringify({ traceEvents: events }))
    }
    results[name] = { visual, step, main: summarizeTrace(events), cards: await browser.evaluate('document.querySelectorAll(".movie-card").length') }
    return { version: browser.version, cpu }
  } finally {
    await browser.close()
  }
}

const { server, origin } = await startServer({ dist: resolve(ROOT, option('dist', 'dist')), images: await makeImages() })
const results = {}
let info = {}
const names = option('only') ? option('only').split(',') : Object.keys(SCENARIOS)
for (const name of names) {
  info = await runScenario(name, origin, results)
  console.error(`done: ${name}`)
}
server.close()

console.log(`${info.version}, CPU x${info.cpu} slower, art ${WIDE_W}x${WIDE_H}. Times in ms.\n`)
console.table(Object.fromEntries(names.map(name => [name, results[name].visual])))
// Newer engines often draw a commit without an ActivateLayerTree event, so keys cannot be matched to draws.
if (Number(/\/(\d+)/.exec(info.version)[1]) < 90) {
  console.table(Object.fromEntries(names.map(name => [name, results[name].main.screen])))
} else {
  for (const name of names) delete results[name].main.screen
  console.log('Key-to-screen times: only with an old engine (--chrome).')
}
console.table(Object.fromEntries(names.map(name => [name, results[name].main.totals])))
for (const name of names) {
  console.log(`\n${name}: one step (ms:x,y) ${results[name].step}`)
  console.log(`${name}: longest main-thread tasks`)
  for (const task of results[name].main.longest) console.log(`  ${task.ms} ms  ${task.parts}`)
}
if (option('out')) writeFileSync(option('out'), JSON.stringify({ ...info, wide: `${WIDE_W}x${WIDE_H}`, results }, null, 2))
