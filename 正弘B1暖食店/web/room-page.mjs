import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { resolve, dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { splitModel, restoreModel } from './pack.mjs'
import { readProbe } from './reflection-cache.mjs'
import { makeManifest } from './manifest.mjs'
const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const city = resolve(root, '..', '漫游源码')
const require = createRequire(join(city, 'package.json'))
const { build } = require('esbuild')
const pack = (value) => gzipSync(value, { level: Number(process.env.LEVEL || 9) }).toString('base64')

export async function buildRoomPage({
  input = join(root, '模型', '正弘B1暖食店.glb'),
  capture = false,
  guest = false,
  extraStyles = '',
} = {}) {
  const decoder = await build({
    entryPoints: [join(here, 'decode.js')],
    bundle: true,
    write: false,
    minify: true,
    format: 'iife',
    globalName: 'S03Decoder',
    target: 'es2022',
  })
  const code = await build({
    define: { __S03_CAPTURE__: String(capture), __S03_GUEST__: String(guest) },
    entryPoints: [join(here, 'viewer.js')],
    nodePaths: [join(city, 'node_modules')],
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
    target: 'es2022',
    legalComments: 'inline',
  })
  const doc = await readFile(join(here, 'shop.html'), 'utf8')
  const bytes = await readFile(input)
  const { geometry, images } = splitModel(bytes)
  if (!restoreModel(geometry, images).equals(bytes)) throw new Error('暖食店 GLB 无损往返校验失败')
  const compressed = pack(geometry)
  const probe = capture ? null : await readProbe(bytes, city)
  const THREE = await import(pathToFileURL(join(city, 'node_modules/three/build/three.module.js')))
  const manifest = makeManifest(bytes, THREE)
  manifest.baked = !!probe
  console.log('S03_REFLECTION', probe?.length || 'live')
  const viewer =
    '<script type="module" async>' +
    code.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script>'
  const decodeScript =
    '<script id="roomDecoder">' +
    decoder.outputFiles[0].text.replaceAll('</script', '<\\/script') +
    '</script>'
  const assets = (standalone) =>
    [
      standalone ? decodeScript : '',
      standalone
        ? '<script>window.s03Loader=S03Decoder.loader();window.s03Assets=new Promise(resolve=>window.s03Loader.publish=resolve);window.s03Assets.catch(()=>{})</script>'
        : '',
      '<script type="application/octet-stream" id="roomGLB">' + compressed + '</script>',
      standalone ? '<script>window.s03Loader.start()</script>' : '',
      standalone ? viewer : '',
      ...images.map(
        (image) =>
          '<script type="application/octet-stream" data-s03-image="image/jpeg">' +
          image.toString('base64') +
          '</script>',
      ),
      probe
        ? '<script type="application/octet-stream" id="roomProbe">' + probe.toString('base64') + '</script>'
        : '',
    ].join('\n')
  const css = await readFile(join(here, 'shop.css'), 'utf8')
  const template = doc
    .replace('##STYLE##', () => css + extraStyles)
    .replace('##LAYOUT##', () => JSON.stringify(manifest).replaceAll('<', '\\u003c'))
  const shop = template.replace(
    '##ASSETS##',
    () =>
      assets(true) +
      '\n<script>window.s03Loader.publish(window.s03Loader.finish());delete window.s03Loader</script>',
  )
  return {
    shop,
    cityOptions: () => ({
      here,
      city,
      build,
      pack,
      decoder: decodeScript,
      assets: assets(false),
      shop: template.replace('<body>', '<body data-district>').replace('##ASSETS##', () => viewer),
    }),
  }
}
