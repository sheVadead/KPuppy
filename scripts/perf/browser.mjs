/** Minimal DevTools-protocol client: Playwright cannot drive Chromium 53, the engine of webOS 4. */
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import WebSocket from 'ws'

export async function launch(executable, { port = 9333, headless = true, args = [] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'kpuppy-perf-'))
  const child = spawn(executable, [
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-sandbox', '--no-first-run',
    '--disable-gpu', '--disable-extensions', '--disable-background-networking', '--disable-component-update',
    '--window-size=1920,1080', '--window-position=0,0', '--kiosk', '--hide-scrollbars',
    ...(headless ? ['--headless'] : []), ...args, 'about:blank'
  ], { stdio: 'ignore', detached: true })

  let target = null
  for (let i = 0; i < 100 && !target; i++) {
    await sleep(100)
    target = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json())
      .then(list => list.find(entry => entry.type === 'page')).catch(() => null)
  }
  if (!target) throw new Error('Browser did not start')
  const version = await fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json())

  const socket = new WebSocket(target.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 30 })
  await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject) })
  let nextId = 0
  const pending = new Map()
  const listeners = new Map()
  socket.on('message', data => {
    const message = JSON.parse(data)
    if (message.id) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(message.error.message))
      else resolve(message.result)
    } else for (const listener of listeners.get(message.method) || []) listener(message.params)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const on = (method, listener) => {
    listeners.set(method, [...(listeners.get(method) || []), listener])
    return () => listeners.set(method, listeners.get(method).filter(entry => entry !== listener))
  }

  // --window-size is not enough: headless browsers and window frames make the page smaller.
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false, fitWindow: false
  })

  return {
    version: version.Browser,
    send,
    async evaluate(expression) {
      const { result, exceptionDetails, wasThrown } = await send('Runtime.evaluate', { expression, returnByValue: true })
      if (exceptionDetails || wasThrown) throw new Error(`evaluate: ${JSON.stringify(exceptionDetails || result)}`)
      return result.value
    },
    /** Returns the rate really applied: Chromium 53 has no CPU throttling. */
    async throttle(rate) {
      return send('Emulation.setCPUThrottlingRate', { rate }).then(() => rate, () => 1)
    },
    async key(keyCode, repeat = false) {
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, autoRepeat: repeat })
    },
    async keyUp(keyCode) {
      await send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode })
    },
    async trace(run) {
      const events = []
      const stopCollecting = on('Tracing.dataCollected', ({ value }) => { for (const event of value) events.push(event) })
      await send('Tracing.start', {
        categories: '-*,devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,toplevel,blink.user_timing,v8',
        transferMode: 'ReportEvents'
      })
      await run()
      const complete = new Promise(resolve => { const off = on('Tracing.tracingComplete', () => { off(); resolve() }) })
      await send('Tracing.end')
      await complete
      stopCollecting()
      return events
    },
    async close() {
      socket.close()
      try { process.kill(-child.pid, 'SIGKILL') } catch { /* already gone */ }
      await sleep(300)
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
    }
  }
}
