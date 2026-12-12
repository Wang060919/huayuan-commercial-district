// A fresh Chrome profile per launch. Never depend on a development server
// or a cached resource when checking or rebuilding the offline preview.
const { chromium } = require('playwright')
const { mkdtemp, rm } = require('node:fs/promises')
const { execFileSync } = require('node:child_process')
const { join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { tmpdir } = require('node:os')
const root = resolve(__dirname, '..')
const glb = process.env.GLB ? resolve(process.env.GLB) : join(root, '模型', '正弘B1暖食店.glb')
const files = { city: '商圈漫游·正弘B1样板.html', shop: '正弘B1暖食店·三维预览.html' }

async function offline(kind, site, check, init, profile = false) {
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
  const errors = []
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 360))
    })
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 360)))
    await page.route(/^https?:/, (r) => {
      errors.push(r.request().url().slice(0, 350))
      return r.abort()
    })
    if (init) await page.addInitScript(init)
    const url = pathToFileURL(join(site, files[kind]))
    if (profile) url.searchParams.set('profile', '1')
    page.setDefaultTimeout(90000)
    await page.goto(url.href, { waitUntil: 'commit' })
    const result = await check(page, browser.version())
    if (errors.length) throw Error(errors.join('\n'))
    return result
  } finally {
    await browser.close()
  }
}

async function capture(kind, check) {
  const site = await mkdtemp(join(tmpdir(), 's03-build-'))
  const city = kind === 'city'
  try {
    execFileSync(process.execPath, ['web/build.mjs'], {
      cwd: root,
      stdio: 'inherit',
      env: {
        ...process.env,
        GLB: glb,
        SITE: site,
        LEVEL: '1',
        CITY: city ? '1' : '0',
        S03_CAPTURE: city ? '0' : '1',
        S03_COLD_GPU: '1',
        S03_CAPTURE_PROGRAMS: city ? '1' : '0',
      },
    })
    return await offline(kind, site, check)
  } finally {
    await rm(site, { recursive: true, force: true })
  }
}
module.exports = { offline, capture, root, glb, files }
