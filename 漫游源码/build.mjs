import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { build, transformSync } from 'esbuild';
import { gzipSync } from 'node:zlib';
import { rings, groundRGB, groundEmission } from './src/far-city-data.js';
import { fringeBuildings, fringeWays } from './src/fringe-layout.js';

const root = dirname(fileURLToPath(import.meta.url));
const model = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '..', '新版-Colab升级优化版', '花园路商圈·Colab升级版-web.glb');
const output = process.argv[3] ? resolve(process.argv[3]) : resolve(root, '..', '新版-Colab升级优化版', '商圈漫游-Colab升级版.html');
if (process.argv.length > 4 || !output.toLowerCase().endsWith('.html') || output === model) {
  throw new Error('用法：node build.mjs [展示版.glb] [新文件.html]');
}
const template = await readFile(join(root, 'src', 'page.html'), 'utf8');
const marker = /##([a-z][a-z\d]*)##/gi;
const keys = [...template.matchAll(marker)].map(match => match[1]);
for (const key of ['GLB', 'OPSWORKER', 'JS', 'contextData']) {
  if (!keys.includes(key)) throw new Error('页面模板缺少占位符 ' + key);
}
if (keys.length !== new Set(keys).size) throw new Error('页面模板含重复占位符');

const decoder = join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
const carWebPath = join(root, 'assets', 'car-web.glb');
const files = new Map([
  ['GLB', model],
  ['carbytes', existsSync(carWebPath) ? carWebPath : join(root, 'assets', 'car.glb')],
  ['storefrontTex', join(root, 'assets', 'storefront-interiors.webp')],
  ['dracoJS', join(decoder, 'draco_wasm_wrapper.js')],
  ['dracoWASM', join(decoder, 'draco_decoder.wasm')],
]);

function assertUInt16(value, label) {
  if (!Number.isInteger(value) || value < 0 || value > 65535) {
    throw new RangeError(`${label} out of UInt16 range: ${value}`);
  }
  return value;
}

function assertInt16(value, label) {
  if (!Number.isInteger(value) || value < -32768 || value > 32767) {
    throw new RangeError(`${label} out of Int16 range: ${value}`);
  }
  return value;
}

function packFringePolylines(groups) {
  let totalBytes = 0;
  for (const [, items] of groups) {
    totalBytes += 4;
    for (const [, pts] of items) totalBytes += 4 + pts.length * 4;
  }
  const buf = Buffer.allocUnsafe(totalBytes);
  let offset = 0;
  for (const [label, items] of groups) {
    buf.writeUInt32LE(items.length, offset);
    offset += 4;
    for (let idx = 0; idx < items.length; idx++) {
      const [metric, pts] = items[idx];
      buf.writeUInt16LE(assertUInt16(Math.round(metric * 10), `${label}[${idx}].metric`), offset);
      buf.writeUInt16LE(assertUInt16(pts.length, `${label}[${idx}].length`), offset + 2);
      offset += 4;
      if (pts.length === 0) continue;
      let prevX = assertInt16(Math.round(pts[0][0] * 10), `${label}[${idx}][0].x`);
      let prevZ = assertInt16(Math.round(pts[0][1] * 10), `${label}[${idx}][0].z`);
      buf.writeInt16LE(prevX, offset);
      buf.writeInt16LE(prevZ, offset + 2);
      offset += 4;
      for (let i = 1; i < pts.length; i++) {
        const xi = Math.round(pts[i][0] * 10);
        const zi = Math.round(pts[i][1] * 10);
        buf.writeInt16LE(assertInt16(xi - prevX, `${label}[${idx}][${i}].dx`), offset);
        buf.writeInt16LE(assertInt16(zi - prevZ, `${label}[${idx}][${i}].dz`), offset + 2);
        offset += 4;
        prevX = xi;
        prevZ = zi;
      }
    }
  }
  if (offset !== totalBytes) {
    throw new Error(`Fringe buffer size mismatch: ${offset} !== ${totalBytes}`);
  }
  return buf;
}

function buildContextDataPayload() {
  const ringsBuf = Buffer.from(rings, 'base64');
  const rgbBuf = Buffer.from(groundRGB, 'base64');
  const emitBuf = Buffer.from(groundEmission, 'base64');
  const fringeBuf = packFringePolylines([['building', fringeBuildings], ['way', fringeWays]]);
  const header = Buffer.allocUnsafe(20);
  header.writeUInt32LE(0x54464358, 0);
  header.writeUInt32LE(ringsBuf.length, 4);
  header.writeUInt32LE(rgbBuf.length, 8);
  header.writeUInt32LE(emitBuf.length, 12);
  header.writeUInt32LE(fringeBuf.length, 16);
  const raw = Buffer.concat([header, ringsBuf, rgbBuf, emitBuf, fringeBuf]);
  const encoded = gzipSync(raw, { level: 9 }).toString('base64');
  return { rawBytes: raw.length, outBytes: Buffer.byteLength(encoded), encoded };
}

let glbCache = null;
async function loadGlbPayload() {
  if (glbCache) return glbCache;
  const bytes = await readFile(model);
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error('文件不是完整的 glTF 2.0 二进制模型：' + model);
  }
  const gz = gzipSync(bytes, { level: 9 });
  const useGzip = gz.length < bytes.length * 0.97;
  const encoded = (useGzip ? gz : bytes).toString('base64');
  glbCache = {
    data: encoded,
    comp: useGzip ? 'gzip' : '',
    rawBytes: bytes.length,
    outBytes: Buffer.byteLength(encoded),
  };
  return glbCache;
}

const breakdown = new Map();

async function valueFor(key) {
  if (key === 'JS' || key === 'OPSWORKER') {
    const result = await build({
      absWorkingDir: root,
      entryPoints: [key === 'JS' ? 'src/main.js' : 'src/ops/worker.js'],
      bundle: true,
      write: false,
      minify: true,
      format: 'iife',
      platform: 'browser',
      define: key === 'JS' ? { 'import.meta.url': 'document.baseURI' } : undefined,
    });
    const text = result.outputFiles[0].text.replace(/<\/script/gi, match => '<\\/' + match.slice(2));
    const rawBytes = Buffer.byteLength(text);
    if (key === 'JS') {
      const encoded = gzipSync(Buffer.from(text, 'utf8'), { level: 9 }).toString('base64');
      breakdown.set(key, { rawBytes, outBytes: Buffer.byteLength(encoded), comp: 'gzip' });
      return encoded;
    }
    breakdown.set(key, { rawBytes, outBytes: rawBytes, comp: 'plain' });
    return text;
  }
  if (key === 'GLB') {
    const glb = await loadGlbPayload();
    breakdown.set(key, { rawBytes: glb.rawBytes, outBytes: glb.outBytes, comp: glb.comp || 'raw-b64' });
    return glb.data;
  }
  if (key === 'GLBCOMP') return (await loadGlbPayload()).comp;
  if (key === 'contextData') {
    const ctx = buildContextDataPayload();
    breakdown.set(key, { rawBytes: ctx.rawBytes, outBytes: ctx.outBytes, comp: 'gzip' });
    return ctx.encoded;
  }
  if (key === 'OPSCSS') {
    const css = await readFile(join(root, 'src', 'ops', 'ops.css'), 'utf8');
    const minified = transformSync(css, { loader: 'css', minify: true }).code.trim();
    breakdown.set(key, { rawBytes: Buffer.byteLength(css), outBytes: Buffer.byteLength(minified), comp: 'min-css' });
    return minified;
  }
  const path = files.get(key);
  if (!path) throw new Error('未识别的页面占位符 ' + key);
  const bytes = await readFile(path);
  if (key === 'storefrontTex') {
    const encoded = bytes.toString('base64');
    breakdown.set(key, { rawBytes: bytes.length, outBytes: Buffer.byteLength(encoded), comp: 'webp-b64' });
    return encoded;
  }
  if (key === 'carbytes') {
    if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
        bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
      throw new Error('文件不是完整的 glTF 2.0 二进制模型：' + path);
    }
  }
  const encoded = gzipSync(bytes, { level: 9 }).toString('base64');
  breakdown.set(key, { rawBytes: bytes.length, outBytes: Buffer.byteLength(encoded), comp: 'gzip' });
  return encoded;
}
const values = new Map(await Promise.all(keys.map(async key => [key, await valueFor(key)])));
// A callback preserves generated JavaScript literals such as "$&" and "$1".
const html = template.replace(marker, (_, key) => {
  const val = values.get(key);
  if (val === undefined) throw new Error('占位符缺少替换值：' + key);
  return val;
});
const leftover = html.match(/##[a-z][a-z\d]*##/gi);
if (leftover) {
  throw new Error('构建产物残留未替换占位符：' + [...new Set(leftover)].join(', '));
}
const temporary = join(dirname(output), '.twinflow-' + randomUUID() + '.html');
try {
  await writeFile(temporary, html, { encoding: 'utf8', flag: 'wx' });
  await rename(temporary, output);
} finally {
  await rm(temporary, { force: true });
}
const totalBytes = Buffer.byteLength(html);
const fmtMiB = (b) => (b / 1048576).toFixed(3) + ' MiB';
console.log('已生成 ' + output + '（' + (totalBytes / 1048576).toFixed(2) + ' MiB）');
for (const key of ['GLB', 'JS', 'contextData', 'carbytes', 'storefrontTex', 'dracoWASM', 'dracoJS', 'OPSCSS', 'OPSWORKER']) {
  const item = breakdown.get(key);
  if (!item) continue;
  console.log(`  - ${key.padEnd(13)}: ${fmtMiB(item.rawBytes)} -> ${fmtMiB(item.outBytes)} [${item.comp}]`);
}
