import { readFile, writeFile, rename, rm } from 'node:fs/promises';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';

const root = dirname(fileURLToPath(import.meta.url));
const model = process.argv[2] ? resolve(process.argv[2]) : resolve(root, '..', '新版-Colab升级优化版', '花园路商圈·Colab升级版-web.glb');
const output = process.argv[3] ? resolve(process.argv[3]) : resolve(root, '..', '新版-Colab升级优化版', '商圈漫游-Colab升级版.html');
if (process.argv.length > 4 || !output.toLowerCase().endsWith('.html') || output === model) {
  throw new Error('用法：node build.mjs [展示版.glb] [新文件.html]');
}
const template = await readFile(join(root, 'src', 'page.html'), 'utf8');
const marker = /##([a-z][a-z\d]*)##/gi;
const keys = [...template.matchAll(marker)].map(match => match[1]);
for (const key of ['GLB', 'OPSWORKER', 'JS']) {
  if (!keys.includes(key)) throw new Error('页面模板缺少占位符 ' + key);
}
if (keys.length !== new Set(keys).size) throw new Error('页面模板含重复占位符');

const decoder = join(root, 'node_modules', 'three', 'examples', 'jsm', 'libs', 'draco', 'gltf');
const files = new Map([
  ['GLB', model],
  ['carbytes', join(root, 'assets', 'car.glb')],
  ['dracoJS', join(decoder, 'draco_wasm_wrapper.js')],
  ['dracoWASM', join(decoder, 'draco_decoder.wasm')],
]);

let glbCache = null;
async function loadGlbPayload() {
  if (glbCache) return glbCache;
  const bytes = await readFile(model);
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error('文件不是完整的 glTF 2.0 二进制模型：' + model);
  }
  const gz = gzipSync(bytes, { level: 6 });
  const useGzip = gz.length < bytes.length * 0.97;
  glbCache = {
    data: (useGzip ? gz : bytes).toString('base64'),
    comp: useGzip ? 'gzip' : '',
  };
  return glbCache;
}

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
    return result.outputFiles[0].text.replace(/<\/script/gi, match => '<\\/' + match.slice(2));
  }
  if (key === 'GLB') return (await loadGlbPayload()).data;
  if (key === 'GLBCOMP') return (await loadGlbPayload()).comp;
  if (key === 'OPSCSS') return readFile(join(root, 'src', 'ops', 'ops.css'), 'utf8');
  const path = files.get(key);
  if (!path) throw new Error('未识别的页面占位符 ' + key);
  const bytes = await readFile(path);
  if (key === 'carbytes') {
    if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
        bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
      throw new Error('文件不是完整的 glTF 2.0 二进制模型：' + path);
    }
  }
  return bytes.toString('base64');
}
const values = new Map(await Promise.all(keys.map(async key => [key, await valueFor(key)])));
// A callback preserves generated JavaScript literals such as "$&" and "$1".
const html = template.replace(marker, (_, key) => values.get(key));
const temporary = join(dirname(output), '.twinflow-' + randomUUID() + '.html');
try {
  await writeFile(temporary, html, { encoding: 'utf8', flag: 'wx' });
  await rename(temporary, output);
} finally {
  await rm(temporary, { force: true });
}
console.log('已生成 ' + output + '（' + (Buffer.byteLength(html) / 1048576).toFixed(1) + ' MiB）');
