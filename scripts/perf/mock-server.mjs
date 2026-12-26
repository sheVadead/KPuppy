/** Serves dist/ with a mocked Kinopub API and generated posters (no network, no account). */
import { createServer } from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'

const PER_PAGE = 20
const PLOT = 'Бывший следователь возвращается в родной город, чтобы разобраться в старом деле, '
  + 'но чем дальше он заходит, тем меньше понимает, кому можно верить. '

function listItem(id) {
  return {
    id,
    title: `Длинное название номер ${id} / Original Title ${id}`,
    type: id % 2 ? 'movie' : 'serial',
    year: 1980 + (id % 45),
    plot: PLOT.repeat(3),
    imdb_rating: 5 + (id % 40) / 10,
    kinopoisk_rating: 5 + (id % 37) / 10,
    rating_percentage: 50 + (id % 50),
    quality: id % 3 ? 1080 : 2160,
    views: id * 10,
    imdb: String(100000 + id),
    posters: {
      small: `/img/medium/${id}.jpg`,
      medium: `/img/medium/${id}.jpg`,
      big: `/img/big/${id}.jpg`,
      wide: `/img/wide/${id}.jpg`
    }
  }
}

const people = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix} Фамилия${i}`).join(', ')
const audios = () => Array.from({ length: 6 }, (_, i) => ({
  id: i, index: i + 1, codec: 'ac3', channels: 6, lang: 'rus',
  type: { id: i, title: 'Многоголосый', short_title: 'MVO' },
  author: { id: i, title: `Студия ${i}`, short_title: `S${i}` }
}))
const subtitles = () => Array.from({ length: 6 }, (_, i) => ({
  lang: 'rus', shift: 0, embed: false, forced: false, file: `/s/${i}.srt`, url: `https://cdn.invalid/s/${i}.srt`
}))

/** A series is what makes details heavy: every episode carries its tracks. */
function details(id) {
  const base = {
    ...listItem(id),
    cast: people('Актёр', 14),
    director: people('Режиссёр', 2),
    countries: [{ id: 1, title: 'США' }, { id: 2, title: 'Франция' }],
    genres: [{ id: 1, title: 'Драма' }, { id: 2, title: 'Триллер' }],
    duration: { average: 3000, total: 3000 }
  }
  if (base.type === 'movie') {
    base.videos = [{ id, number: 1, title: '', duration: 7200, watched: 0, watching: { time: 1200, status: 0 }, audios: audios(), subtitles: subtitles(), files: [] }]
    return base
  }
  base.seasons = Array.from({ length: 6 }, (_, s) => ({
    number: s + 1,
    title: `Сезон ${s + 1}`,
    episodes: Array.from({ length: 12 }, (_, e) => ({
      id: id * 1000 + s * 100 + e, number: e + 1, title: `Серия ${e + 1}`, thumbnail: `/img/big/${e}.jpg`,
      duration: 3000, watched: 0, watching: { time: 0, status: 0 }, audios: audios(), subtitles: subtitles(), files: []
    }))
  }))
  return base
}

/** Different lists get different ids, so no poster is shared between shelves. */
function listBase(search) {
  let hash = 0
  const key = ['type', 'sort'].map(name => search.get(name) || '').join('|')
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) % 89
  return (hash + 1) * 10000
}

function api(path, search) {
  const page = Math.max(1, Number(search.get('page')) || 1)
  const perpage = Number(search.get('perpage')) || PER_PAGE
  const single = path.match(/^\/v1\/items\/(\d+)$/)
  if (single) return { status: 200, item: details(Number(single[1])) }
  if (path.startsWith('/v1/watching/')) {
    const from = path.endsWith('serials') ? 500 : 501
    return { status: 200, items: Array.from({ length: 6 }, (_, i) => listItem(from + i * 2)) }
  }
  const some = (base, count) => Array.from({ length: count }, (_, i) => listItem(base + i))
  if (path === '/v1/bookmarks') return { status: 200, items: [{ id: 1, title: 'Папка', count: 40 }] }
  if (path.startsWith('/v1/bookmarks/')) return { status: 200, items: some(700, 40), pagination: { current: 1, total: 1, total_items: 40, perpage: 40 } }
  if (path === '/v1/collections/view') return { status: 200, items: some(800, 40) }
  if (path === '/v1/collections') {
    return { status: 200, items: some(900, 30).map(({ id, title, posters }) => ({ id, title, posters, count: 40 })), pagination: { current: 1, total: 1, total_items: 30, perpage: 30 } }
  }
  if (path === '/v1/history') {
    return { status: 200, history: some(1000, 40).map(item => ({ item, media: { snumber: 1, number: 2, title: 'Серия' }, last_seen: 1700000000 })), pagination: { current: 1, total: 1, total_items: 40, perpage: 40 } }
  }
  if (path.startsWith('/v1/items')) {
    const base = listBase(search) + (path.endsWith('fresh') ? 5000 : 0)
    return {
      status: 200,
      items: Array.from({ length: perpage }, (_, i) => listItem(base + (page - 1) * perpage + i)),
      pagination: { current: page, total: 40, total_items: 40 * perpage, perpage }
    }
  }
  return { status: 200, items: [], types: [], device: { id: 1, settings: {} } }
}

/** Runs before the app: signs in and points the API host at this server. */
const BOOT = `<script>(function () {
  localStorage.setItem('kpuppy_tokens', JSON.stringify({ access: 'mock', refresh: 'mock', expiresAt: Date.now() + 864e5 }));
  var realFetch = window.fetch;
  window.fetch = function (url, options) {
    return realFetch.call(window, String(url).replace('https://api.service-kp.com', location.origin + '/api'), options);
  };
})()</script>`

const TYPES = { '.js': 'application/javascript', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.css': 'text/css' }

export function startServer({ dist, images, latencyMs = 60 }) {
  const stats = { api: 0, details: 0, images: 0 }
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const send = (type, body, delay = 0) => setTimeout(() => {
      res.writeHead(200, { 'content-type': type, 'cache-control': 'max-age=3600' })
      res.end(body)
    }, delay)
    if (url.pathname.startsWith('/api/')) {
      stats.api += 1
      if (/\/v1\/items\/\d+$/.test(url.pathname)) stats.details += 1
      return send('application/json', JSON.stringify(api(url.pathname.slice(4), url.searchParams)), latencyMs)
    }
    const image = url.pathname.match(/^\/img\/(\w+)\/(\d+)\.jpg$/)
    if (image && images[image[1]]) {
      stats.images += 1
      const set = images[image[1]]
      return send('image/jpeg', set[Number(image[2]) % set.length], latencyMs)
    }
    const file = join(dist, normalize(url.pathname === '/' ? '/index.html' : url.pathname))
    if (!file.startsWith(dist) || !existsSync(file)) {
      res.writeHead(404)
      return res.end()
    }
    let body = readFileSync(file)
    if (file.endsWith('index.html')) body = String(body).replace('<head>', `<head>${BOOT}`)
    return send(TYPES[extname(file)] || 'application/octet-stream', body)
  })
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => resolve({ server, stats, origin: `http://127.0.0.1:${server.address().port}` }))
  })
}
