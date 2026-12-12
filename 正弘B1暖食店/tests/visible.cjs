const { createRequire } = require('node:module')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')
const sharp = createRequire(resolve(__dirname, '../../漫游源码/package.json'))('sharp')

// A successful WebGL fence does not guarantee that the iframe's canvas was
// composited. Sample the displayed pixels in the middle, away from the HUD.
async function assertRoomVisible(png) {
  const { data } = await sharp(png)
    .resize(80, 60, { fit: 'fill' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  let lit = 0,
    samples = 0
  for (let y = 12; y < 48; y++)
    for (let x = 8; x < 72; x++) {
      const pos = (y * 80 + x) * 3
      if (data[pos] + data[pos + 1] + data[pos + 2] > 250) lit++
      samples++
    }
  const ratio = lit / samples
  assert.ok(ratio > 0.28, '店铺未正确显示，中心区域亮像素占比 ' + ratio.toFixed(3))
  return ratio
}
module.exports = { assertRoomVisible }
