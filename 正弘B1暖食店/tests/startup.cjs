// Measure navigation to the first interactive frame in a fresh Chrome process.
// The district-to-shop timer starts at click and includes iframe creation.
// Compare directories in alternating order to limit temperature/cache bias.
const { appendFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { offline, root } = require('../tools/offline.cjs')
const { assertRoomVisible } = require('./visible.cjs')

function observeFirstFrame() {
  const observer = new MutationObserver(() => {
    const loading = document.getElementById('loading')
    if (!loading || !(loading.hidden || loading.classList.contains('done'))) return
    observer.disconnect()
    const ready = performance.now()
    requestAnimationFrame(() => {
      const gl = (document.querySelector('#canvas') || document.querySelector('canvas')).getContext('webgl2')
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      if (!fence) throw Error('WebGL fence unavailable')
      gl.flush()
      function complete() {
        const status = gl.clientWaitSync(fence, 0, 0)
        if (status === gl.TIMEOUT_EXPIRED) return requestAnimationFrame(complete)
        gl.deleteSync(fence)
        if (status === gl.WAIT_FAILED) throw Error('Failed to measure GPU completion')
        window.__firstFrame = { ready, gpu: performance.now() }
      }
      requestAnimationFrame(complete)
    })
  })
  observer.observe(document, { attributes: true, attributeFilter: ['hidden', 'class'], subtree: true })
}

async function sample(dir, kind) {
  return offline(
    kind,
    dir,
    async (page, browser) => {
      await page.waitForFunction(() => window.__firstFrame)
      const { ready, gpu } = await page.evaluate(() => window.__firstFrame)
      const row = { dir, kind, browser, readyMs: Math.round(ready), firstFrameMs: Math.round(gpu) }
      if (kind === 'city') {
        await page.waitForFunction(() => window.modelReady && document.querySelector('#s03Entry:enabled'))
        const click = await page.evaluate(() => {
          const entry = document.querySelector('#s03Entry')
          const start = performance.timeOrigin + performance.now()
          entry.click()
          return start
        })
        await page.waitForFunction(() => document.querySelector('#s03Frame').contentWindow?.__firstFrame)
        const room = await page.evaluate(() => {
          const w = document.querySelector('#s03Frame').contentWindow
          if (!document.querySelector('#s03Dialog[open]') || !w.document.querySelector('#loading.done'))
            throw Error('Room unavailable')
          return w.performance.timeOrigin + w.__firstFrame.gpu
        })
        row.enterMs = Math.round(room - click)
      }
      // Verify the composited image after the fade. This check runs after
      // the timestamps have been recorded for both old and new viewers.
      await page.waitForFunction(() => {
        const w = document.querySelector('#s03Frame')?.contentWindow || window
        const layer = w.document.querySelector('#loading.done')
        return layer && w.getComputedStyle(layer).opacity === '0'
      })
      await assertRoomVisible(await page.screenshot())
      return row
    },
    observeFirstFrame,
  )
}

const median = (values) => {
  const a = values.slice().sort((a, b) => a - b)
  return (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2
}
async function run() {
  const dirs = process.argv.slice(2).map((dir) => resolve(dir))
  if (!dirs.length) dirs.push(resolve(process.env.SITE || root))
  const n = Number(process.env.N || 5)
  if (!Number.isInteger(n) || n < 1) throw Error('N must be a positive integer')
  const rows = []
  for (let i = 0; i < n; i++) {
    for (const kind of ['shop', 'city']) {
      for (const dir of i % 2 ? dirs.slice().reverse() : dirs) {
        const row = await sample(dir, kind)
        rows.push(row)
        const line = JSON.stringify(row)
        if (process.env.LOG) appendFileSync(process.env.LOG, line + '\n')
        console.log(line)
      }
    }
  }
  for (const dir of dirs) {
    const times = (kind, key) =>
      median(rows.filter((s) => s.dir === dir && s.kind === kind).map((s) => s[key]))
    console.log(
      'MEDIAN',
      JSON.stringify({
        dir,
        n,
        shopMs: times('shop', 'firstFrameMs'),
        cityMs: times('city', 'firstFrameMs'),
        enterMs: times('city', 'enterMs'),
      }),
    )
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
