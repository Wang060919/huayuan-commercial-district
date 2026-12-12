// Visual acceptance against the actual file:// builds, with all HTTP(S) blocked.
const { chromium } = require('playwright')
const { pathToFileURL } = require('node:url')
const path = require('node:path')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { assertRoomVisible } = require('./visible.cjs')
const root = process.env.SITE || path.resolve(__dirname, '..')
const out = process.env.QA_DIR || path.resolve(root, '效果预览', '测试')
const app = path.join(root, '商圈漫游·正弘B1样板.html')
const embedded = process.env.EMBED === '1'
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
  const errors = [],
    requests = []
  try {
    const tab = await browser.newPage({
      viewport: embedded ? { width: 936, height: 792 } : { width: 1536, height: 864 },
      deviceScaleFactor: 1,
    })
    tab.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e.message, e.stack?.slice(0, 550))
    })
    tab.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text())
        console.error(m.text().slice(0, 420))
      }
    })
    await tab.route(/^https?:/, (r) => {
      requests.push(r.request().url())
      r.abort()
    })
    const shot = async (id) => {
      const png = await tab.screenshot({ path: path.join(out, id + '.png') })
      if (/^(shop$|lift|desk|seated)/.test(id)) await assertRoomVisible(png)
      console.log('OK', id)
    }
    const wait = (ms) => page.waitForTimeout(ms)
    const start = Date.now()
    let page = tab
    if (embedded) {
      // Model the file reader, where each nested document has its own
      // opaque origin. Only the test fixture URL is fulfilled from disk.
      const url = 'https://preview.test/linked.html?profile=1'
      await tab.route(url, (route) => route.fulfill({ path: app, contentType: 'text/html' }))
      await tab.setContent(
        '<style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style>' +
          '<iframe name="district" sandbox="allow-scripts allow-forms allow-popups allow-downloads" src="' +
          url +
          '"></iframe>',
      )
      page = tab.frame({ name: 'district' })
      assert.ok(page)
      assert.equal(await page.evaluate(() => window.origin), 'null')
    } else {
      await tab.goto(pathToFileURL(app).href + '?profile=1', {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      })
    }
    await page.waitForFunction(() => window.modelReady === true, null, { timeout: 120000 })
    await page.waitForSelector('#s03Entry:enabled', { timeout: 24000 })
    console.log('district loaded', Date.now() - start, 'ms')
    await wait(650)
    await shot('city')
    const frame = page.frameLocator('#s03Frame')
    const ready = async () => {
      await page.waitForSelector('#s03Dialog[open]')
      await page.waitForSelector('#s03Message[hidden]', { state: 'attached', timeout: 12000 })
      await frame.locator('#loading.done').waitFor({ state: 'attached' })
      if (embedded)
        assert.equal(await frame.locator('body').evaluate(() => window.frameElement === null), true)
      await wait(490)
    }
    const leave = async () => {
      await frame.locator('#toCity').click()
      await page.waitForSelector('#s03Dialog[open]', { state: 'detached' })
    }
    if (!process.env.DIRECT_VISIT) {
      await page.click('#s03Entry')
      await ready()
      await shot('shop')
      assert.equal(await page.locator('#roomGLB, #s03Payload, #roomProbe, script[data-s03-image]').count(), 0)
      await frame.locator('#floorplan').click()
      assert.equal(await frame.locator('#plan button').count(), 5)
      await shot('shop-map')
      await leave()
    }
    await page.click('#opsRoleC')
    for (const size of (process.env.SIZE || '2 4').split(' ')) {
      await page.selectOption('#opsCOriginSelect', 'S01')
      await page.selectOption('#opsCSizeSelect', size)
      await page.selectOption('#opsCOutdoorSelect', '0')
      await page.click('#opsCTicketBtn')
      await page.waitForSelector('#opsCQuotesBox')
      const row = page.locator('#opsCQuotesList .ops-list-row').filter({ hasText: '正弘 B1' })
      if (!(await row.count())) console.log('Offers', await page.locator('#opsCQuotesList').innerText())
      assert.equal(await row.count(), 1)
      await row.locator('button').first().click()
      await page.waitForSelector('#opsCJourneyBox')
      if (size === '2') await page.click('#opsCPreorderBtn')
      await wait(1250)
      await shot('street' + size)
      await ready()
      await shot('lift' + size)
      if (size === '2') await frame.locator('#action').click()
      await frame.getByRole('button', { name: '模拟核销入座' }).waitFor()
      const read = () =>
        frame
          .locator('body')
          .evaluate(() => ({ phase: s03.phase, served: s03.served, ticket: s03.ticket, eye: s03.eye }))
      const state = await read()
      console.log('at desk', state)
      assert.equal(state.ticket.store, 'S03')
      assert.equal(state.ticket.token, 'LIVE_S03_' + size + 'p_1')
      assert.equal(state.ticket.no, size === '2' ? '01' : '04')
      assert.equal(state.ticket.seated, false)
      assert.equal(state.served, null)
      assert.equal(state.phase, 'ready')
      if (size === '2') assert.match(state.ticket.preorder, /招牌焖饭/)
      await shot('desk' + size)
      await frame.getByRole('button', { name: '模拟核销入座' }).click()
      await frame.getByRole('button', { name: '离座' }).waitFor()
      const seated = await read()
      assert.equal(seated.phase, 'seated')
      assert.equal(seated.ticket.seated, true)
      assert.equal(seated.served, size === '2' ? '01' : null)
      assert.equal(seated.ticket.token, state.ticket.token)
      assert.ok(seated.eye[2] < 1.31)
      await wait(600)
      await shot('seated' + size)
      await leave()
      await page.waitForFunction(() =>
        document.getElementById('opsCCheckinBtn').textContent.includes('已模拟核销'),
      )
      await shot('return' + size)
      await page.click('#s03Entry')
      await ready()
      assert.equal((await read()).phase, 'seated')
      await leave()
      await page.click('#opsCResetBtn')
      await page.waitForSelector('#opsCTicketBtn')
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(requests, [])
    console.log('S03_VISIT_OK')
  } catch (e) {
    if (browser.contexts()[0]?.pages()[0])
      await browser
        .contexts()[0]
        .pages()[0]
        .screenshot({ path: path.join(out, 'failure.png') })
        .catch(() => {})
    throw e
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
