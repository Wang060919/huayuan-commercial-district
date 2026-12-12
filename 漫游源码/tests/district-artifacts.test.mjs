import { Vector3, Matrix4 } from 'three';
import { NETWORK_NODES } from '../src/ops/network.js';
import { buildVisualGuidePoints } from '../src/ops/storefronts.js';
import { roadLayout } from '../src/road-layout.js';
import { viewports } from '../src/tour.js';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { NodeIO, Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';

const district = new URL('../../新版-Colab升级优化版/', import.meta.url);
const glb = readFileSync(new URL('花园路商圈·Colab升级版-web.glb', district));
const linked = new URL('../../正弘B1暖食店/商圈漫游·正弘B1样板.html', import.meta.url);

function checkEmbeddedModel(url) {
  const html = readFileSync(url, 'utf8');
  const tag = /<script\b[^>]*\bid=["']modelbytes["'][^>]*>/i.exec(html);
  assert.ok(tag, 'missing modelbytes script');
  assert.match(tag[0], /data-compression=["']gzip["']/i);
  const start = tag.index + tag[0].length;
  const end = html.indexOf('</script>', start);
  assert.ok(end > start, 'empty or unterminated modelbytes script');
  const model = gunzipSync(Buffer.from(html.slice(start, end), 'base64'));
  assert.ok(model.equals(glb), 'embedded district differs from the shipped Web GLB');
}

test('offline district embeds the current GLB', () => {
  checkEmbeddedModel(new URL('商圈漫游-Colab升级版.html', district));
});

test('B1 walkthrough embeds the current district GLB', { skip: !existsSync(linked) }, () => {
  checkEmbeddedModel(linked);
});

test('rebuilt sites and retained landmarks contain finite, indexed geometry after Draco decoding', async () => {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
  const root = (await io.readBinary(glb)).getRoot();
  const scene = root.getDefaultScene() ?? root.listScenes()[0];
  const nodes = new Map();
  scene.traverse(node => nodes.set(node.getName(), node));

  for (const proxy of ['丹尼斯百货 · 建筑', '街区建筑 · 53dbaf6a', '街区建筑 · d9e07384', '744245342 · 建筑']) {
    assert.ok(!nodes.has(proxy), 'leftover proxy ' + proxy);
  }
  for (const name of [
    '正弘城 · 东北角幕墙', '国贸 · 花园路玻璃礼盒', '交通银行 · 钟楼窗格与石栏',
    '东风路口 · 花园路过街衔接', '凯旋中心 · 双塔与万达坊', '丹尼斯百货 · 花园路店',
    '关虎屯站 · 街面出入口', '农科路口 · 关虎屯站过街线', '花园路 · 分隔带过街衔接',
    '农业路高架 · 隔声罩与梁体', '世玺中心 · 东风路商业组团', '花园路 · 商业步道',
  ]) {
    const site = nodes.get(name);
    assert.ok(site, name);
    let triangles = 0;
    site.traverse(node => {
      for (const prim of node.getMesh()?.listPrimitives() ?? []) {
        const label = node.getName();
        const positions = prim.getAttribute('POSITION');
        assert.equal(prim.getMode(), Primitive.Mode.TRIANGLES, label);
        assert.equal(positions?.getType(), 'VEC3', label);
        assert.ok(positions.getCount() >= 3, label);
        for (const attr of prim.listAttributes()) {
          assert.equal(attr.getCount(), positions.getCount(), label);
          assert.ok(attr.getArray()?.every(Number.isFinite), label);
        }
        const indices = prim.getIndices()?.getArray();
        assert.ok(indices?.length && indices.length % 3 === 0, label);
        assert.ok(indices.every(i => i >= 0 && i < positions.getCount()), label);
        triangles += indices.length / 3;
      }
    });
    assert.ok(triangles > 0, name);
  }

  // Verify the delivered geometry, not just the route data. The first riser
  // must start on the navigation node and extend below the surface of the paving.
  function points(name) {
    const node = nodes.get(name);
    const world = new Matrix4().fromArray(node.getWorldMatrix());
    return node.getMesh().listPrimitives().flatMap(prim => {
      const attr = prim.getAttribute('POSITION');
      return Array.from({length: attr.getCount()}, (_,i) =>
        new Vector3().fromArray(attr.getArray(),3*i).applyMatrix4(world));
    });
  }
  const steps = points('关虎屯 · 火烧面台阶');
  const signs = points('关虎屯 · 站名灯箱');
  for (const [x,z,,station,letter] of roadLayout.subway) {
    if (station !== '关虎屯') continue;
    const threshold = steps.filter(p=>Math.abs(p.z-z)<.002 && Math.abs(p.x-x)<3);
    assert.ok(threshold.some(p=>p.y<.34) && threshold.some(p=>p.y>.47), 'floating or missing step '+letter);
    assert.ok(signs.some(p=>Math.abs(p.x-x)<2.1 && Math.abs(p.z-z-1.749)<.005 && p.y>3), 'missing sign '+letter);
  }
  const stripes = points('农科路口 · 关虎屯站过街线');
  const crossing = NETWORK_NODES.A07E.z;
  for (const x of [230,244,257]) {
    const section = stripes.filter(p=>Math.abs(p.x-x)<.75 && p.y>.78);
    assert.ok(section.some(p=>p.z<crossing-2) && section.some(p=>p.z>crossing+2), 'broken crossing at '+x);
  }

  // Inspect decoded world coordinates, including retained street / vehicle geometry.
  const a = new Vector3(), b = new Vector3(), c = new Vector3(), world = new Matrix4();
  let badFaces = 0;
  const roofs = [0, 0];
  scene.traverse(node => {
    world.fromArray(node.getWorldMatrix());
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      const pos = prim.getAttribute('POSITION').getArray();
      const index = prim.getIndices().getArray();
      for (let i=0; i<index.length; i+=3) {
        a.fromArray(pos,index[i]*3).applyMatrix4(world);
        b.fromArray(pos,index[i+1]*3).applyMatrix4(world);
        c.fromArray(pos,index[i+2]*3).applyMatrix4(world);
        if (a.x>157 && a.x<208 && a.z>-475 && a.z<-325) {
          const tower = a.z < -400 ? 0 : 1;
          roofs[tower] = Math.max(roofs[tower], a.y);
        }
        if (!(b.sub(a).cross(c.sub(a)).lengthSq() > 4e-24)) badFaces++;
      }
    }
  });
  assert.equal(badFaces, 0, 'nonfinite or collapsed faces after Web compression');
  for (const roof of roofs) assert.ok(Math.abs(roof - 148) < .005, 'missing 148 m office roof');
});

test('subway signs, transfer nodes and walking routes agree at both Guanhutun portals', () => {
  for (const [letter, nodeId, segment] of [
    ['H', 'A07W', 'E_A06_A07W_F'], ['J', 'A07E', 'E_A04_A07E_F'],
  ]) {
    const entrances = roadLayout.subway.filter(s => s[3] === '关虎屯' && s[4] === letter);
    assert.equal(entrances.length, 1);
    const destination = entrances[0].slice(0,2);
    for (const id of [nodeId, nodeId + '_B1']) {
      const node = NETWORK_NODES[id];
      assert.deepEqual([node.x,node.z], destination);
    }
    const end = buildVisualGuidePoints({edges:[segment]}).at(-1);
    assert.deepEqual([end.x,end.z], destination);
  }
  const sidewalk = buildVisualGuidePoints({edges:['E_A05_A06_F']});
  assert.ok(sidewalk.length > 25);
  assert.ok(sidewalk.every(p => p.x > 222 && p.x < 228.4));
});

test('all 20 camera presets have a menu button and finite viewing geometry', () => {
  const page = readFileSync(new URL('../src/page.html',import.meta.url),'utf8');
  assert.equal(Object.keys(viewports).length, 20);
  for (const [id, view] of Object.entries(viewports)) {
    assert.equal(page.split('id="'+id+'"').length, 2, id);
    assert.ok([...view.eye,...view.aim,view.fov].every(Number.isFinite));
    assert.ok(view.fov > 0 && view.fov < 140);
  }
});
