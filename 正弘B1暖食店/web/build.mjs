import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve, dirname, join } from 'node:path'
import { buildRoomPage } from './room-page.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const dest = process.env.SITE || resolve(here, '..')
const { shop, cityOptions } = await buildRoomPage({
  input: process.env.GLB || undefined,
  capture: process.env.S03_CAPTURE === '1',
})
await writeFile(join(dest, '正弘B1暖食店·三维预览.html'), shop)
console.log('S03_WEB_OK', Buffer.byteLength(shop))

if (process.env.CITY !== '0') {
  const { buildCity } = await import('./city.mjs')
  const programs = process.env.S03_COLD_GPU
    ? null
    : await readFile(join(here, 'assets/district.glsl.gz')).catch((e) => {
        if (e.code !== 'ENOENT') throw e
        return null
      })
  const combined = await buildCity({ ...cityOptions(), programs })
  await writeFile(join(dest, '商圈漫游·正弘B1样板.html'), combined)
  console.log('S03_CITY_OK', Buffer.byteLength(combined))
}
