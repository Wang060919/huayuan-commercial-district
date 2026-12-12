// Build a variant in memory. Each insertion must match exactly once so a changed
// upstream viewer fails at build time instead of breaking live tickets silently.
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

function replaceOnce(text, pattern, make) {
  let count = 0
  const patched = text.replace(pattern, (...args) => {
    count++
    return make(...args)
  })
  if (count !== 1) throw Error('商圈接入点已变化 ' + pattern + ' (' + count + ')')
  return patched
}
function patchMain(code, here) {
  const runtime = JSON.stringify(join(here, 'district.js'))
  code = replaceOnce(
    code,
    /import \{ mergeGeometries \} from 'three\/addons\/utils\/BufferGeometryUtils.js';/g,
    () => `import {batchSource, mergeDistrict, parallelImages} from ${runtime};`,
  )
  code = replaceOnce(
    code,
    /const g = o\.geometry\.clone\(\);\s*if \(!isIdentityMatrix\(matrixWorld\)\) g\.applyMatrix4\(matrixWorld\);/g,
    () => 'const g = batchSource(o.geometry, matrixWorld, isIdentityMatrix(matrixWorld));',
  )
  code = replaceOnce(code, /mergeGeometries\(gs, false\)/g, () => 'mergeDistrict(gs)')
  code = replaceOnce(
    code,
    /const modelPromise = Promise\.all/g,
    (text) => 'const districtImages = [];\n  ' + text,
  )
  code = replaceOnce(
    code,
    /new GLTFLoader\(\)\.setDRACOLoader\(draco\)\.parseAsync\(modelBuf, ''\)/g,
    () =>
      "new GLTFLoader().setDRACOLoader(draco).register(parallelImages(districtImages)).parseAsync(modelBuf, '')",
  )
  code = replaceOnce(
    code,
    /const canvas = byId\('canvas'\);/g,
    (text) => text + "\n  canvas.style.visibility='hidden';",
  )
  code = replaceOnce(
    code,
    /const atmosphere = setupAtmosphere\(renderer, scene\);/g,
    (text) => `renderer.capabilities.getMaxAnisotropy();
    ${text}
    const shaderStartup = window.__s03Zone.programs;
    if (!filmMode) void shaderStartup.start(renderer).catch(()=>shaderStartup.finish(renderer));`,
  )
  code = replaceOnce(
    code,
    /firstFrameReady = true;/g,
    (text) => 'await Promise.all(districtImages);\n  ' + text,
  )
  code = replaceOnce(
    code,
    /byId\('loading'\)\.hidden = true;/g,
    (text) => "shaderStartup.finish(renderer); canvas.style.visibility='';\n  " + text,
  )
  code = replaceOnce(
    code,
    /if \(handling \|\| move \|\| playStart !== null \|\| timeControl.active/g,
    (text) => text.replace('if (', 'if (window.__s03Zone.active || '),
  )
  return replaceOnce(
    code,
    /if \(external\) return;/g,
    (original) =>
      original +
      `
    if (window.__s03Zone.active) {
      if (!document.hidden) opsController?.tick(dt);
      dirty = true;
      return;
    }`,
  )
}
function patchController(source) {
  source = replaceOnce(
    source,
    /if \(role === 'C'\) startJourneyGuide\(transit\);/g,
    (text) => text + "\n    if (party.targetStoreId === 'S03') window.__s03Zone.prepare();",
  )
  const withArrival = replaceOnce(
    source,
    /guideArrived = true;/g,
    (original) =>
      original +
      `
    if (party.targetStoreId === 'S03') queueMicrotask(() => window.__s03Zone.arrive());`,
  )
  return replaceOnce(
    withArrival,
    /return \{ init, tick, selectEntity, getState, dispose \};/g,
    (original) =>
      `
    window.__s03Zone.connect({
      read() {
        if (!party || party.targetStoreId !== 'S03') return null;
        const seated = party.status === 'seated';
        if (!seated && (!guideArrived || party.status !== 'walking' || lockSec <= 0)) return null;
        const pre=party.preorder;
        const valid=pre && !pre.needsReconfirm && pre.storeId==='S03' && pre.tokenId===party.lockedTokenId;
        return { id: party.id, store: party.targetStoreId, token: party.lockedTokenId,
          seated, combo: valid ? pre.comboId : null, preorder: valid ? pre.name : null };
      },
      submit(id, token) {
        return enqueue(async () => {
          if (party?.id !== id || party?.lockedTokenId !== token || party?.targetStoreId !== 'S03'
              || !guideArrived || party.status !== 'walking' || lockSec <= 0) {
            return { ok:false, reason:'预留已过期或已改变' };
          }
          await checkIn();
          return {ok:party?.status === 'seated' && party.lockedTokenId === token, reason:journeyNote};
        });
      }
    });
    ` + original,
  )
}
// Patch only the in-memory bundle, never the installed Three.js dependency.
// If Three's internals change, fail at build time rather than link stale shaders.
function reusePrograms(source) {
  source = replaceOnce(source, /const program = gl\.createProgram\(\);/g, () => '')
  source = replaceOnce(
    source,
    /const glVertexShader = WebGLShader\(/g,
    () => `
    const attr = parameters.index0AttributeName ?? (parameters.hasPositionAttribute ? 'position' : null);
    const early = renderer.debug.s03Take?.(vertexGlsl,fragmentGlsl,attr);
    const program = early?.program || gl.createProgram();
    const glVertexShader = early?.vs || WebGLShader(`,
  )
  source = replaceOnce(
    source,
    /const glFragmentShader = WebGLShader\(/g,
    () => 'const glFragmentShader = early?.fs || WebGLShader(',
  )
  return replaceOnce(
    source,
    /gl\.attachShader\( program, glVertexShader \);[\s\S]*?gl\.linkProgram\( program \);/g,
    (text) => 'if(!early){' + text + '}',
  )
}
export async function buildCity({ here, city, build, pack, decoder, assets, shop, programs }) {
  const recording = process.env.S03_CAPTURE_PROGRAMS === '1'
  const file = resolve(city, '..', '新版-Colab升级优化版', '商圈漫游-Colab升级版.html')
  // The close button is already the dialog's first focusable control.
  // An autofocus request on page load is blocked by embedded viewers.
  const original = (await readFile(file, 'utf8')).replace(
    '<form method="dialog"><button autofocus>',
    '<form method="dialog"><button>',
  )
  const application = await build({
    absWorkingDir: city,
    nodePaths: [join(city, 'node_modules')],
    entryPoints: ['src/main.js'],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    define: { 'import.meta.url': 'document.baseURI' },
    plugins: [
      {
        name: 's03-preview',
        setup(b) {
          if (programs || recording)
            b.onLoad({ filter: /\/three\/build\/three\.module\.js$/ }, async ({ path }) => ({
              loader: 'js',
              contents: reusePrograms(await readFile(path, 'utf8')),
            }))
          b.onLoad({ filter: /\/src\/(?:main|ops\/controller)\.js$/ }, async ({ path }) => {
            const source = await readFile(path, 'utf8')
            return {
              loader: 'js',
              contents: path.endsWith('/main.js') ? patchMain(source, here) : patchController(source),
            }
          })
        },
      },
    ],
  })
  const bridge = await build({
    entryPoints: [join(here, 'city-bridge.js')],
    define: { __S03_RECORD__: String(recording) },
    write: false,
    bundle: true,
    minify: true,
    format: 'iife',
  })
  const archive = programs
    ? '<script id="s03Programs" type="application/octet-stream">' + programs.toString('base64') + '</script>'
    : ''
  const shell =
    decoder +
    archive +
    (await readFile(join(here, 'city-shell.html'), 'utf8')).replace(
      '##BRIDGE##',
      () => bridge.outputFiles[0].text,
    )
  let html = replaceOnce(
    original,
    /(<script type="application\/octet-stream" id="appJS" data-compression="gzip">)[^<]*(<\/script>)/g,
    (_, open, close) => shell + open + pack(application.outputFiles[0].text) + close,
  )
  html = replaceOnce(
    html,
    /(<div class="ops-search-results" id="opsSearchResults" hidden><\/div>\s*<\/div>)/g,
    (slot) =>
      slot +
      `<button disabled id="s03Entry" type="button" title="进入正弘 B1 暖食店" aria-label="进入正弘 B1 暖食店"><svg viewBox="0 0 40 40" stroke="currentColor" fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21h30C31 34 10 34 5 21Zm9 13h12M19 16c5-5-5-6 1-12M12 16c4-4-4-5 0-9M27 16c4-4-4-5 0-9"/></svg><span>正弘 B1 暖食</span></button>`,
  )
  // Let the district boot before the browser has parsed the store model.
  // Only a small shell crosses the iframe boundary on the first visit.
  const store = '<script type="application/octet-stream" id="s03Payload">' + pack(shop) + '</script>'
  return replaceOnce(html, /<\/body>\s*<\/html>\s*$/g, (end) => store + assets + end)
}
