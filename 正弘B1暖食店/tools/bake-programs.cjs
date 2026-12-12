// Record the exact Three.js shader inputs used by the district's first frame.
// Deduplicate GLSL lines before gzip. No vendor-specific binaries are stored.
const { writeFile, mkdir } = require('node:fs/promises')
const { gzipSync } = require('node:zlib')
const { join } = require('node:path')
const { capture, root } = require('./offline.cjs')

async function readPrograms(page) {
  await page.waitForFunction(() => window.modelReady === true)
  return page.evaluate(() => {
    if (!window.__s03Log?.length) throw Error('没有采集到商圈首帧着色器')
    const lines = [],
      ids = new Map()
    function encode(src) {
      return src.split('\n').map((line) => {
        if (!ids.has(line)) {
          ids.set(line, lines.length)
          lines.push(line)
        }
        return ids.get(line)
      })
    }
    const programs = window.__s03Log.map(([v, f, k]) => [encode(v), encode(f), k])
    return [lines, programs]
  })
}
async function run() {
  const contents = await capture('city', readPrograms)
  const packed = gzipSync(Buffer.from(JSON.stringify(contents)), { level: 9 })
  const dir = join(root, 'web', 'assets')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, 'district.glsl.gz'), packed)
  console.log('S03_PROGRAMS_OK', contents[1].length, packed.length)
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
