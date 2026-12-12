const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { assertRoomVisible } = require('./visible.cjs')
const root = process.env.SITE || path.resolve(__dirname, '..')
const out = process.env.QA_DIR || path.resolve(root, '效果预览', '测试')
const app = path.join(root, '正弘B1暖食店·三维预览.html')
fs.mkdirSync(out, { recursive: true })
;(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/opt/google/chrome/chrome',
    args: [
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=gl',
      '--enable-gpu',
      '--ignore-gpu-blocklist',
    ],
  })
  try {
    for (const device of (process.env.DEVICES || 'desktop mobile').split(' ')) {
      const mobile = device === 'mobile'
      const width = mobile ? 390 : Number(process.env.WIDTH || 1440)
      const height = mobile ? 844 : Math.round((width * 9) / 16)
      const page = await browser.newPage({
        viewport: { width, height },
        deviceScaleFactor: mobile ? 2 : 1,
        hasTouch: mobile,
        isMobile: mobile,
      })
      const errors = [],
        requests = []
      page.on('pageerror', (e) => {
        errors.push(e.message)
        console.error('Error', e.message, e.stack?.slice(0, 500))
      })
      page.on('console', (m) => {
        if (m.type() === 'error') {
          errors.push(m.text())
          console.error('Error', m.text().slice(0, 530))
        }
      })
      await page.route(/^https?:/, (r) => {
        requests.push(r.request().url())
        r.abort()
      })
      const wait = (ms) => page.waitForTimeout(ms)
      const still = async () => {
        await page.waitForFunction(() => !window.s03.running, null, { timeout: 52000 })
        await wait(260)
      }
      const shot = async (id) => {
        const png = await page.screenshot({ path: path.join(out, device + '-' + id + '.png') })
        if (id === 'home' || id === 'door' || id === 'seat') await assertRoomVisible(png)
        console.log('OK', device, id)
      }
      const load = Date.now()
      await page.goto(pathToFileURL(app).href + '?profile=1', {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      })
      await page.waitForFunction(() => window.s03, null, { timeout: 30000 })
      const snapshot = await page.evaluate(() => ({
        n: s03.info.render.triangles,
        draws: s03.info.render.calls,
        t: s03.tables,
        served: s03.served,
      }))
      console.log('load', Date.now() - load, 'ms', snapshot.n, 'triangles', snapshot.draws, 'draws')
      assert.equal(snapshot.t.length, 5)
      assert.equal(
        snapshot.t.reduce((n, t) => n + t.seats, 0),
        14,
      )
      assert.equal(snapshot.served, '04')
      await wait(570)
      await shot('home')
      await page.click('#floorplan')
      await wait(436)
      await shot('map')
      for (const no of ['01', '02', '03', '04', '05'])
        assert.ok(await page.locator('#plan button[data-no="' + no + '"]').isVisible())
      await page.mouse.move(width * 0.5, height * 0.5)
      await page.mouse.down()
      await page.mouse.move(width * 0.67, height * 0.59, { steps: 8 })
      await page.mouse.up()
      await wait(250)
      await shot('view')
      await page.click('#plan button[data-no="04"]')
      await still()
      await shot('04')
      await page.click('#action')
      await wait(620)
      await shot('seat')
      assert.equal(await page.textContent('#action'), '离座')
      await page.click('#action')
      await page.click('#floorplan')
      await page.click('#plan button[data-no="03"]')
      await still()
      assert.equal(await page.locator('#action').isVisible(), false)
      assert.match(await page.locator('#routeNote').textContent(), /正在用餐/)
      await page.click('#dismiss')
      await page.click('#help')
      await shot('help')
      await page.click('#tips button')
      await page.click('[data-key="door"]')
      await still()
      await shot('door')
      await page.click('#hide')
      await wait(170)
      assert.ok(await page.locator('#hud').isHidden())
      await page.click('#restore')
      await page.keyboard.down('w')
      await wait(1280)
      await page.keyboard.up('w')
      assert.ok(await page.evaluate(() => s03.eye[1] > -0.3))
      if (!mobile) {
        await page.evaluate(() => s03.pose('front'))
        await page.keyboard.down('w')
        await wait(500)
        await page.keyboard.up('w')
        await page.mouse.wheel(0, -300)
        assert.ok(await page.evaluate(() => s03.eye[1] > -7))
        await page.evaluate(() => s03.pose('left'))
        const hit = await page.evaluate(() => {
          const r = document.querySelector('canvas').getBoundingClientRect()
          for (let y = 0.51; y < 0.79; y += 0.05)
            for (let x = 0.13; x < 0.71; x += 0.042) {
              const clientX = r.width * x,
                clientY = r.height * y
              window.document
                .querySelector('canvas')
                .dispatchEvent(
                  new PointerEvent('pointermove', {
                    clientX,
                    clientY,
                    pointerType: 'mouse',
                    isPrimary: true,
                  }),
                )
              if (!document.querySelector('#hint').hidden) return [clientX, clientY]
            }
        })
        assert.ok(hit)
        await page.mouse.click(...hit)
        await still()
        assert.match(await page.locator('#routeTitle').textContent(), /四人卡座/)
        await page.keyboard.press('h')
        assert.ok(await page.locator('#hud').isHidden())
        await page.keyboard.press('h')
      }
      await page.click('#tour')
      await wait(634)
      assert.equal(await page.evaluate(() => s03.running), true)
      await page.click('#tour')
      assert.equal(await page.evaluate(() => s03.running), false)
      if (!mobile && process.env.FULL_TOUR === '1') {
        await page.evaluate(() => s03.pose('home'))
        await page.click('#tour')
        const samples = await page.evaluate(
          () =>
            new Promise((resolve) => {
              const times = [],
                points = []
              let last = performance.now()
              function sample(now) {
                times.push(now - last)
                last = now
                points.push(s03.eye.slice())
                if (s03.running) requestAnimationFrame(sample)
                else resolve({ times, points })
              }
              requestAnimationFrame(sample)
            }),
        )
        const sorted = samples.times.slice(2).sort((a, b) => a - b)
        console.log(
          'tour',
          sorted.length,
          'frames, median ms',
          sorted[Math.floor(sorted.length * 0.5)],
          'p95 ms',
          sorted[Math.floor(sorted.length * 0.95)],
        )
        fs.writeFileSync(path.join(out, 'tour.json'), JSON.stringify(samples))
        await still()
        await shot('tour')
      }
      assert.deepEqual(errors, [])
      assert.deepEqual(requests, [])
      await page.close()
    }
    console.log('S03_SHOP_OK')
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
