import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { restoreModel, splitModel } from '../web/pack.mjs'
import { planBatches, assemble } from '../web/batches.mjs'
import { filterGLB } from '../web/filter.mjs'
import test from 'node:test'
import {
  canWalk,
  connect,
  guestEntrance,
  view,
  presets,
  tableView,
  lift,
  concourse,
  approach,
  checkin,
  inside,
} from '../web/poses.js'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const site = process.env.SITE || root
const open = (file) => readFile(resolve(site, file))
const glb = process.env.GLB ? await readFile(process.env.GLB) : await open('模型/正弘B1暖食店.glb')
const len = glb.readUInt32LE(12)
const scene = JSON.parse(glb.subarray(20, 20 + len))
const tables = scene.nodes
  .filter((n) => n.extras?.capacity)
  .map(({ extras: t }) => ({
    no: t.tableNo,
    x: t.centerX,
    y: t.centerY,
    seats: t.capacity,
    width: t.tableW,
    depth: t.tableD,
  }))
test('S03 has the project table mix, four staff/guest figures and self-contained PBR assets', () => {
  assert.equal(glb.toString('ascii', 0, 4), 'glTF')
  assert.equal(glb.readUInt32LE(4), 2)
  assert.equal(glb.readUInt32LE(8), glb.length)
  assert.ok(!scene.buffers.some((b) => b.uri))
  assert.ok(scene.images.every((i) => Number.isInteger(i.bufferView) && !i.uri))
  assert.equal(scene.scenes[0].extras.merchantId, 'S03')
  assert.deepEqual(tables.map((t) => t.no).sort(), ['01', '02', '03', '04', '05'])
  assert.deepEqual(tables.map((t) => t.seats).sort(), [2, 2, 2, 4, 4])
  assert.equal(scene.nodes.filter((n) => n.extras?.actor).length, 4)
  const dishes = scene.nodes.filter((n) => n.extras?.dish)
  assert.equal(dishes.length, 8)
  assert.ok(dishes.every((n) => n.extras.tableNo !== '03'))
  assert.deepEqual(
    dishes
      .map((n) => n.extras.dish)
      .filter((d) => d !== 'bowl')
      .sort(),
    ['broth', 'rice'],
  )
  for (const mesh of scene.meshes)
    for (const prim of mesh.primitives) {
      const attributes = prim.attributes
      assert.equal(scene.accessors[attributes.POSITION].count, scene.accessors[attributes.COLOR_0].count)
      assert.equal(scene.accessors[attributes.POSITION].count, scene.accessors[attributes.NORMAL].count)
    }
})
test('the shipped indoor GLB and district payloads match and are independently portable', async () => {
  const shop = (await open('正弘B1暖食店·三维预览.html')).toString()
  const city = (await open('商圈漫游·正弘B1样板.html')).toString()
  const original = (
    await readFile(resolve(root, '../新版-Colab升级优化版/商圈漫游-Colab升级版.html'))
  ).toString()
  const payload = (page, id) => {
    const start = page.indexOf('id="' + id + '"')
    assert.ok(start >= 0, id + ' missing')
    return page.slice(page.indexOf('>', start) + 1, page.indexOf('</script>', start))
  }
  const decode = (page, id) => gunzipSync(Buffer.from(payload(page, id), 'base64'))
  const shell = decode(city, 's03Payload').toString()
  const scripts = (page, name) =>
    [...page.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(([, attrs]) => attrs.includes(name))
      .map(([, , body]) => body)
  for (const page of [shop, city]) {
    const images = scripts(page, 'data-s03-image').map((data) => Buffer.from(data, 'base64'))
    const recovered = restoreModel(decode(page, 'roomGLB'), images)
    assert.ok(recovered.equals(glb), 'all GLB bytes including embedded textures must match')
    assert.equal(scripts(page, 'id="roomGLB"').length, 1)
  }
  assert.equal(scripts(shell, 'id="roomGLB"').length, 0)
  assert.ok(shell.includes('<body data-district>'))
  assert.ok(!shop.includes('<body data-district>'))
  assert.ok(payload(shell, 'roomLayout') === payload(shop, 'roomLayout'))
  assert.ok(scripts(shop, 'type="module"')[0] === scripts(shell, 'type="module"')[0])
  assert.ok(payload(shop, 'roomDecoder') === payload(city, 'roomDecoder'))
  if (JSON.parse(payload(shop, 'roomLayout')).baked) {
    assert.ok(payload(shop, 'roomProbe') === payload(city, 'roomProbe'))
    assert.equal(
      decode(shop, 'roomProbe').length,
      6 * 8 * (256 ** 2 + 128 ** 2 + 64 ** 2 + 32 ** 2 + 16 ** 2 + 8 ** 2),
    )
  }
  assert.ok(city.indexOf('id="roomGLB"') > city.indexOf('window.__twinBootModel?.()'))
  assert.ok(payload(original, 'modelbytes') === payload(city, 'modelbytes'))
  assert.ok(payload(original, 'opsWorkerJS') === payload(city, 'opsWorkerJS'))
})
test('prefilter restores exact bytes in a view with a nonzero offset', () => {
  const larger = new Uint8Array(glb.length + 12).fill(0x97)
  const bytes = larger.subarray(8, -4)
  bytes.set(glb)
  filterGLB(bytes, true)
  filterGLB(bytes, false)
  assert.ok(glb.equals(bytes))
  assert.ok(larger.slice(0, 8).every((v) => v === 0x97))
  assert.ok(larger.slice(-4).every((v) => v === 0x97))
  const { geometry, images } = splitModel(glb)
  assert.throws(() => restoreModel(geometry, images.slice(1)), /贴图/)
})
test('every original vertex, index, UV and material survives batching', async () => {
  const html = (await open('正弘B1暖食店·三维预览.html')).toString()
  const plan = planBatches(scene)
  const manifest = JSON.parse(html.match(/id="roomLayout">([^<]*)<\/script>/)[1])
  const binary = glb.byteOffset + 28 + len
  const batches = assemble(scene, binary, glb.buffer, plan)
  assert.deepEqual(scene.materials, manifest.materials)
  assert.deepEqual(scene.textures, manifest.textures)
  assert.deepEqual(plan.tables, manifest.tables)
  assert.equal(batches.length, manifest.batches.length)
  const raw = (id, Type) => {
    const view = scene.bufferViews[scene.accessors[id].bufferView]
    return new Type(glb.buffer, binary + (view.byteOffset || 0), view.byteLength / Type.BYTES_PER_ELEMENT)
  }
  const seen = new Set()
  for (const [batchIndex, group] of plan.groups.entries()) {
    const layout = manifest.batches[batchIndex]
    const { arrays, material, dish, outside } = batches[batchIndex]
    assert.equal(material, layout.material)
    assert.deepEqual(dish, layout.dish)
    assert.equal(outside, layout.outside)
    let vertex = 0,
      offset = 0
    for (const part of group.parts) {
      assert.ok(!seen.has(part))
      seen.add(part)
      assert.equal(part.material, material)
      for (const [attr, name, width] of [
        ['POSITION', 'position', 3],
        ['NORMAL', 'normal', 3],
        ['TEXCOORD_0', 'uv', 2],
        ['COLOR_0', 'color', 4],
      ]) {
        if (part.attributes[attr] == null) {
          assert.equal(arrays[name], undefined)
          continue
        }
        const src = raw(part.attributes[attr], arrays[name].constructor)
        const actual = arrays[name].subarray(vertex * width, vertex * width + src.length)
        assert.ok(
          Buffer.from(src.buffer, src.byteOffset, src.byteLength).equals(
            Buffer.from(actual.buffer, actual.byteOffset, actual.byteLength),
          ),
        )
      }
      const src = raw(
        part.indices,
        scene.accessors[part.indices].componentType === 5123 ? Uint16Array : Uint32Array,
      )
      for (let i = 0; i < src.length; i++)
        if (arrays.index[offset++] !== src[i] + vertex) assert.fail('wrong triangle index')
      vertex += scene.accessors[part.attributes.POSITION].count
    }
    const [x, y, z, r] = layout.bounds
    const pos = arrays.position
    for (let i = 0; i < pos.length; i += 3) {
      if ((pos[i] - x) ** 2 + (pos[i + 1] - y) ** 2 + (pos[i + 2] - z) ** 2 > r * r + 1e-9)
        assert.fail('nonconservative bounds')
    }
    assert.equal(offset, arrays.index.length)
    assert.equal(vertex, arrays.position.length / 3)
  }
  assert.equal(
    seen.size,
    scene.meshes.reduce((sum, m) => sum + m.primitives.length, 0),
  )
})
test('all fixed views are connected through the open door and clear aisles', () => {
  const stops = [
    lift,
    concourse,
    approach,
    checkin,
    inside,
    guestEntrance(),
    ...Object.keys(presets).map(view),
    ...tables.map((t) => tableView(t)),
  ]
  for (const from of stops) {
    assert.ok(canWalk(...from))
    for (const to of stops) {
      let last = from
      for (const p of connect(from, to)) {
        for (let i = 1; i <= 256; i++) {
          const x = last[0] + ((p[0] - last[0]) * i) / 256
          const y = last[1] + ((p[1] - last[1]) * i) / 256
          assert.ok(canWalk(x, y), 'blocked at ' + x + ',' + y)
        }
        last = p
      }
    }
  }
  assert.ok(!canWalk(2.3, 0))
  assert.ok(!canWalk(0, 7.55))
  assert.ok(canWalk(0, 0))
})
if (process.env.QA_DIR)
  test('no captured tour frame intersects the entry or furniture clearance envelopes', async () => {
    const frames = JSON.parse(await readFile(process.env.QA_DIR + '/tour.json', 'utf8')).points
    assert.ok(frames.length > 60)
    assert.ok(frames.every((p) => canWalk(...p)))
  })
