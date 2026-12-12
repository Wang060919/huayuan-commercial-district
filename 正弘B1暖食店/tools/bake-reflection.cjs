// Optional offline speed-up. Requires Playwright and Chrome with WebGL2.
// Render only the reflection cube from the real room, including every mip.
const { readFile, writeFile, mkdir } = require('node:fs/promises')
const { gzipSync } = require('node:zlib')
const { resolve, dirname } = require('node:path')
const { capture, root, glb } = require('./offline.cjs')

async function readReflection(page) {
  await page.waitForFunction(() => window.captureProbe && document.querySelector('#loading.done'))
  const data = await page.evaluate(() => {
    const { renderer, probe, half } = window.captureProbe
    const gl = renderer.getContext()
    const levels = probe.texture.mipmaps
    if (levels.length !== 6 || levels[0].width !== 256) throw new Error('Unexpected PMREM layout')
    const pixels = new Uint16Array(levels.reduce((n, m) => n + m.width * m.height, 0) * 6 * 4)
    let p = 0
    // Three reflects the X axis for cube maps loaded from files. Invert this
    // convention here, keeping the full precision of the render target.
    for (let face = 0; face < 6; face++) {
      for (const [level, { width, height }] of levels.entries()) {
        renderer.setRenderTarget(probe, face < 2 ? 1 - face : face, level)
        const buffer = new Float32Array(width * height * 4)
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, buffer)
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Could not read HDR reflection pixels')
        for (let y = 0; y < height; y++)
          for (let x = width - 1; x >= 0; x--) {
            const src = (y * width + x) * 4
            for (let c = 0; c < 4; c++) pixels[p++] = half(buffer[src + c])
          }
      }
    }
    renderer.setRenderTarget(null)
    return new Uint8Array(pixels.buffer).toBase64()
  })
  return Buffer.from(data, 'base64')
}

async function run() {
  const { cachePath, probeKey } = await import('../web/reflection-cache.mjs')
  const key = await probeKey(await readFile(glb), resolve(root, '../漫游源码'))
  const raw = await capture('shop', readReflection)
  // Separate high and low bytes to expose coherent half-float exponents.
  const planar = Buffer.allocUnsafe(raw.length)
  for (let i = 0; i < raw.length; i++) planar[(i & 7) * (raw.length / 8) + (i >> 3)] = raw[i]
  const packed = gzipSync(planar, { level: 9 })
  await mkdir(dirname(cachePath), { recursive: true })
  await writeFile(cachePath, Buffer.concat([key, packed]))
  console.log('S03_PROBE_OK', raw.length, packed.length)
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
