/** Turns a DevTools trace into main-thread cost per kind of work. */

const GROUPS = {
  script: ['FunctionCall', 'EventDispatch', 'FireAnimationFrame', 'TimerFire', 'EvaluateScript', 'RunMicrotasks', 'v8.run', 'V8.Execute', 'v8.callFunction', 'XHRReadyStateChange'],
  json: ['v8.parseJSON', 'V8.ParseJSON'],
  gc: ['MinorGC', 'MajorGC', 'V8.GCScavenger', 'V8.GCIncrementalMarking', 'V8.GCFinalizeMC', 'V8.GCCompactor', 'BlinkGC.AtomicPhase'],
  style: ['UpdateLayoutTree', 'RecalculateStyles', 'ScheduleStyleRecalculation'],
  layout: ['Layout'],
  prepaint: ['UpdateLayerTree', 'PrePaint', 'UpdateLayer', 'Layerize'],
  paint: ['Paint', 'PaintImage', 'PaintSetup'],
  composite: ['CompositeLayers', 'Commit'],
  decode: ['Decode Image', 'DecodeImage', 'ImageDecodeTask', 'Decode LazyPixelRef', 'Draw LazyPixelRef', 'Resize Image']
}
const groupOf = new Map(Object.entries(GROUPS).flatMap(([group, names]) => names.map(name => [name, group])))
const round = value => Math.round(value * 10) / 10

const quantile = (sorted, q) => (sorted.length ? round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]) : null)

/**
 * What reaches the screen after a key: requestAnimationFrame does not show it, because a
 * frame waits for its tiles, and because compositor animations go on without the main thread.
 */
function screenFrames(events) {
  const times = name => events.filter(event => event.name === name).map(event => event.ts / 1000).sort((a, b) => a - b)
  const keys = events.filter(event => event.name === 'EventDispatch' && event.args?.data?.type === 'keydown').map(event => event.ts / 1000)
  const activations = times('ActivateLayerTree')
  const draws = times('DrawFrame')
  const first = []
  const gaps = []
  for (const key of keys) {
    const activated = activations.find(time => time > key)
    const drawn = activated && draws.find(time => time >= activated)
    if (!drawn) continue
    first.push(drawn - key)
    const moving = draws.filter(time => time >= drawn && time < key + 130)
    for (let i = 1; i < moving.length; i++) gaps.push(moving[i] - moving[i - 1])
  }
  first.sort((a, b) => a - b)
  gaps.sort((a, b) => a - b)
  return {
    keyToScreenP50: quantile(first, 0.5),
    keyToScreenMax: quantile(first, 1),
    drawGapP50: quantile(gaps, 0.5),
    drawGapP95: quantile(gaps, 0.95),
    drawGapMax: quantile(gaps, 1),
    lateDraws: gaps.filter(gap => gap > 25).length,
    mainFrames: times('BeginMainThreadFrame').length
  }
}

export function summarizeTrace(events) {
  const threads = new Map(events.filter(event => event.name === 'thread_name').map(event => [`${event.pid}:${event.tid}`, event.args.name]))
  const threadOf = event => threads.get(`${event.pid}:${event.tid}`) || ''
  const pids = {}
  for (const event of events) if (event.name === 'FunctionCall' || event.name === 'FireAnimationFrame') pids[event.pid] = (pids[event.pid] || 0) + 1
  const pid = Number(Object.keys(pids).sort((a, b) => pids[b] - pids[a])[0])

  // Older engines write some events as B/E pairs.
  const open = new Map()
  const complete = []
  for (const event of [...events].sort((a, b) => a.ts - b.ts)) {
    if (event.ph === 'X') complete.push({ ...event, dur: event.dur || 0 })
    else if (event.ph === 'B') {
      const key = `${event.pid}:${event.tid}`
      if (!open.has(key)) open.set(key, [])
      open.get(key).push(event)
    } else if (event.ph === 'E') {
      const start = (open.get(`${event.pid}:${event.tid}`) || []).pop()
      if (start) complete.push({ ...start, dur: event.ts - start.ts })
    }
  }
  const main = complete.filter(event => event.pid === pid && threadOf(event) === 'CrRendererMain')
    .sort((a, b) => a.ts - b.ts || b.dur - a.dur)
  const totals = Object.fromEntries(Object.keys(GROUPS).map(group => [group, 0]))
  const tasks = []
  const stack = []
  const close = event => {
    const self = (event.dur - event.children) / 1000
    const group = groupOf.get(event.name) || event.inherited
    if (group) {
      totals[group] += self
      if (event.task) event.task.parts[group] = (event.task.parts[group] || 0) + self
    }
  }
  for (const event of main) {
    while (stack.length && stack[stack.length - 1].ts + stack[stack.length - 1].dur <= event.ts) close(stack.pop())
    const parent = stack[stack.length - 1]
    event.children = 0
    if (parent) parent.children += event.dur
    else {
      event.task = { ts: event.ts, ms: event.dur / 1000, parts: {} }
      tasks.push(event.task)
    }
    event.task = event.task || parent.task
    event.inherited = parent ? groupOf.get(parent.name) || parent.inherited : undefined
    stack.push(event)
  }
  while (stack.length) close(stack.pop())

  const off = complete.filter(event => event.pid === pid && threadOf(event) !== 'CrRendererMain')
  const sum = names => round(off.filter(event => names.includes(event.name)).reduce((total, event) => total + event.dur / 1000, 0))
  return {
    screen: screenFrames(events),
    totals: {
      ...Object.fromEntries(Object.entries(totals).map(([group, ms]) => [group, round(ms)])),
      rasterOff: sum(['RasterTask']),
      decodeOff: sum(['Decode Image', 'ImageDecodeTask']),
      layouts: main.filter(event => event.name === 'Layout').length,
      longTasks: tasks.filter(task => task.ms > 50).length,
      longestTask: round(Math.max(0, ...tasks.map(task => task.ms)))
    },
    longest: tasks.sort((a, b) => b.ms - a.ms).slice(0, 5).map(task => ({
      ms: round(task.ms),
      parts: Object.entries(task.parts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, ms]) => `${name} ${round(ms)}`).join(', ')
    }))
  }
}
