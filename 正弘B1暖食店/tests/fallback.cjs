// App-specific compatibility checks for the two accelerated startup paths.
const assert = require('node:assert/strict')
const { assertRoomVisible } = require('./visible.cjs')
const { offline, root } = require('../tools/offline.cjs')
const site = process.env.SITE || root

async function shop(page) {
  await page.waitForSelector('#loading.done', { state: 'attached' })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#loading')).opacity === '0')
  await assertRoomVisible(await page.screenshot())
  assert.ok(await page.evaluate(() => window.s03.info.render.triangles > 1000000))
  await page.click('#floorplan')
  assert.equal(await page.locator('#plan button').count(), 5)
  await page.click('[data-no="04"]')
  await page.click('#action')
  await page.getByRole('button', { name: '离座' }).waitFor()
  console.log('S03_MAIN_THREAD_OK')
}

async function district(page) {
  await page.waitForFunction(() => window.modelReady)
  // Fail just the first iframe after the parent has released its bytes.
  // A retry must be able to reuse decoded buffers without parsing them again.
  await page.evaluate(() => {
    const link = document.querySelector('#s03Frame').shopHub
    const get = link.assets
    link.assets = () => {
      link.assets = get
      return get().then(() => {
        throw Error('simulated room startup error')
      })
    }
  })
  await page.click('#s03Entry')
  const notice = page.locator('#s03Message')
  await notice.getByText('载入失败', { exact: false }).waitFor()
  assert.equal(await page.locator('#roomGLB').count(), 0)
  await notice.getByRole('button', { name: '返回商圈' }).click()
  await page.click('#s03Entry')
  const frame = page.frameLocator('#s03Frame')
  await frame.locator('#loading.done').waitFor({ state: 'attached' })
  await page.waitForFunction(() => {
    const w = document.querySelector('#s03Frame').contentWindow
    return w.getComputedStyle(w.document.querySelector('#loading')).opacity === '0'
  })
  await assertRoomVisible(await page.screenshot())
  await frame.locator('#floorplan').click()
  assert.equal(await frame.locator('#plan button').count(), 5)
  await frame.locator('#toCity').click()
  await page.locator('#s03Dialog[open]').waitFor({ state: 'detached' })
  console.log('S03_RETRY_OK')
}

async function isolated(page) {
  await page.waitForFunction(() => window.modelReady)
  await page.evaluate(() => {
    const frame = document.querySelector('#s03Frame')
    frame.setAttribute('sandbox', 'allow-scripts')
    // Load a blank document just once, as if the embedded module never started.
    Object.defineProperty(frame, 'srcdoc', {
      configurable: true,
      set() {
        delete this.srcdoc
        this.srcdoc = '<!doctype html><body></body>'
      },
    })
    // The second attempt fails *after* transfer has detached the buffers.
    const link = frame.shopHub
    const ready = link.ready
    link.ready = () => {
      link.ready = ready
      link.failed()
    }
  })
  await page.click('#s03Entry')
  const notice = page.locator('#s03Message')
  await notice.getByText('进入超时', { exact: false }).waitFor({ timeout: 38000 })
  await page.click('#s03Retry')
  await notice.getByText('载入失败', { exact: false }).waitFor({ timeout: 12000 })
  assert.equal(await page.locator('#roomGLB').count(), 1)
  await page.click('#s03Retry')
  await notice.waitFor({ state: 'hidden', timeout: 12000 })
  const frame = page.frameLocator('#s03Frame')
  await frame.locator('#loading.done').waitFor({ state: 'attached' })
  await page.waitForTimeout(500)
  await assertRoomVisible(await page.screenshot())
  assert.equal(await page.locator('#roomGLB, #s03Payload').count(), 0)
  await frame.locator('#toCity').click()
  await page.locator('#s03Dialog').waitFor({ state: 'hidden' })
  console.log('S03_ISOLATED_RETRY_OK')
}

async function run() {
  await offline(
    'shop',
    site,
    shop,
    () => {
      window.Worker = undefined
      window.createImageBitmap = undefined
      Uint8Array.fromBase64 = undefined
    },
    true,
  )
  await offline('city', site, district, () => {
    const proto = WebGL2RenderingContext.prototype
    const get = proto.getExtension
    proto.getExtension = function (name) {
      return name === 'KHR_parallel_shader_compile' ? null : get.call(this, name)
    }
    if (window.parent !== window) {
      const error = console.error
      console.error = (...args) => {
        if (args[0]?.message !== 'simulated room startup error') error(...args)
      }
    }
  })
  if (process.env.EMBED === '1') await offline('city', site, isolated)
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
