import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const cachePath = fileURLToPath(new URL('./assets/room.pmrem', import.meta.url))

// A new asset, material shader, serving layout or version of Three invalidates
// the capture. Builds still work without it using the live PMREM generator.
export async function probeKey(glb, city) {
  const hash = createHash('sha256').update(glb)
  for (const file of ['materials.js', 'reflection.js', 'room.js', 'serving.js', 'batches.mjs']) {
    hash.update(await readFile(new URL(file, import.meta.url)))
  }
  hash.update(await readFile(join(city, 'node_modules/three/package.json')))
  return hash.digest()
}
export async function readProbe(glb, city) {
  let cache
  try {
    cache = await readFile(cachePath)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return null
  }
  const key = await probeKey(glb, city)
  return cache.subarray(0, key.length).equals(key) ? cache.subarray(key.length) : null
}
