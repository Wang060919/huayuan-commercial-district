import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, writeFile, readFile, stat, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';
import { optimizeCar } from './optimize-car.mjs';
import { fitShowroom } from './showroom.mjs';
import { refineBank } from './bank-detail.mjs';
import { closeJunction } from './junction.mjs';
import { refineGuomao } from './guomao-detail.mjs';
import { rebuildZhenghong } from './zh-facade.mjs';
import { clearReplacementSites } from './replacement-sites.mjs';
import { buildPromenades } from './promenades.mjs';
import { cleanCollapsedFaces, POSITION_BITS } from './mesh-quality.mjs';
import { buildShixi } from './shixi.mjs';
import { buildGuanhutun } from './guanhutun.mjs';
import { buildKaixuan } from './kaixuan.mjs';
import { buildDennis } from './dennis.mjs';
import { viewports } from '../src/tour.js';

const execFileAsync = promisify(execFile);

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');
const hasCliArgs = Boolean(process.argv[2]);
const defaultInputCandidates = [
  resolve(projectRoot, '../新版-Colab升级优化版/花园路商圈·Colab升级版.glb'),
  resolve(projectRoot, '../../_archive/legacy-binaries/新版-Colab原始源/花园路商圈·Colab升级版.glb'),
];
const inputPath = resolve(
  process.argv[2] || defaultInputCandidates.find((p) => existsSync(p)) || defaultInputCandidates[0],
);
const outputPath = resolve(
  process.argv[3] || resolve(projectRoot, '../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb'),
);
const magickBin = process.env.MAGICK_BIN || 'magick';

if (inputPath === outputPath) {
  throw new Error('输入与输出路径不能相同：' + inputPath);
}

const DEAD_LIT_TEXTURE_RE = /^(?:clay|office|porcelain|cream|works)-lit$/i;

function collectUsedTexCoords(material, { forceTexCoord0 = true } = {}) {
  const used = new Set(forceTexCoord0 ? [0] : []); // Preserve TEXCOORD_0 for building/road procedural shaders
  if (!material) return used;
  for (const info of [
    material.getBaseColorTextureInfo(),
    material.getMetallicRoughnessTextureInfo(),
    material.getNormalTextureInfo(),
    material.getOcclusionTextureInfo(),
    material.getEmissiveTextureInfo(),
  ]) {
    if (info) used.add(info.getTexCoord());
  }
  return used;
}

/**
 * Unbinds textures that are unused at runtime (overwritten by blocks.js or roads.js)
 * while restoring realistic Frame-1 fallback PBR factors on road materials.
 */
function unbindDeadTextures(doc) {
  const root = doc.getRoot();
  let unboundRoadOrm = 0;
  let unboundLit = 0;
  for (const mat of root.listMaterials()) {
    const mrTex = mat.getMetallicRoughnessTexture();
    if (mrTex && mrTex.getName() === '花园路 · 沥青湿度ORM') {
      mat.setMetallicRoughnessTexture(null);
      mat.setMetallicFactor(0.012);
      mat.setRoughnessFactor(Math.max(mat.getRoughnessFactor(), 0.72));
      unboundRoadOrm++;
    }
    const emTex = mat.getEmissiveTexture();
    if (emTex && DEAD_LIT_TEXTURE_RE.test(emTex.getName())) {
      mat.setEmissiveTexture(null);
      unboundLit++;
    }
  }
  return { unboundRoadOrm, unboundLit };
}

/**
 * Deduplicates byte-identical textures across differing texture names by SHA-256 hash,
 * rewiring all material/property references to the canonical texture before disposal.
 */
function deduplicateTexturesByHash(doc) {
  const root = doc.getRoot();
  const byHash = new Map();
  let merged = 0;
  for (const tex of root.listTextures()) {
    const bytes = tex.getImage();
    if (!bytes) continue;
    const hash = createHash('sha256').update(bytes).digest('hex');
    const canonical = byHash.get(hash);
    if (!canonical) {
      byHash.set(hash, tex);
      continue;
    }
    for (const parent of new Set(tex.listParents())) {
      if (parent !== root) {
        parent.swap(tex, canonical);
      }
    }
    tex.dispose();
    merged++;
  }
  return merged;
}

function disposeNodeSubtree(node, root) {
  const meshesToCheck = new Set();
  const nodesToDispose = [];
  const collect = (cur) => {
    for (const child of cur.listChildren()) collect(child);
    const mesh = cur.getMesh();
    if (mesh) meshesToCheck.add(mesh);
    nodesToDispose.push(cur);
  };
  collect(node);
  for (const n of nodesToDispose) {
    n.dispose();
  }
  let disposedMeshes = 0;
  for (const mesh of meshesToCheck) {
    if (mesh.listParents().filter((p) => p !== root).length === 0) {
      mesh.dispose();
      disposedMeshes++;
    }
  }
  return { disposedNodes: nodesToDispose.length, disposedMeshes };
}

// The showroom convertible has an open top. Its cabin is visible through
// the centre pane, including the floor and the backs of the wheel wells.
function cleanupSceneNodes(doc) {
  const root = doc.getRoot();
  const allNodes = root.listNodes();

  const showroomRoots = allNodes.filter((n) => n.getName().startsWith('正弘展车'));
  const showroomNodes = new Set();
  const collectShowroom = (n) => {
    if (showroomNodes.has(n)) return;
    showroomNodes.add(n);
    for (const c of n.listChildren()) collectShowroom(c);
  };
  for (const r of showroomRoots) collectShowroom(r);

  const dessertTargets = allNodes.filter((n) => {
    const name = n.getName();
    return name !== 'Colab_GI_Carrier' && name.includes('甜品') && name.includes('独立店招');
  });

  let removedDessert = 0;
  for (const node of dessertTargets) {
    removedDessert += disposeNodeSubtree(node, root).disposedNodes;
  }

  const showroomMeshes = new Set();
  for (const n of showroomNodes) {
    const mesh = n.getMesh();
    if (
      mesh &&
      mesh.listParents().every((p) => p === root || showroomNodes.has(p))
    ) {
      showroomMeshes.add(mesh);
    }
  }

  return { removedDessert, showroomMeshes };
}

async function hasAlphaChannel(tmpFile) {
  try {
    const { stdout } = await execFileAsync(magickBin, ['identify', '-format', '%[opaque]', tmpFile]);
    return stdout.trim().toLowerCase() === 'false';
  } catch {
    return false;
  }
}

async function convertTexturesToWebP(doc) {
  const root = doc.getRoot();
  const textures = root.listTextures();
  const workDir = await mkdtemp(join(tmpdir(), 'twinflow-webp-'));
  let converted = 0;
  let savedBytes = 0;

  try {
    for (let i = 0; i < textures.length; i++) {
      const tex = textures[i];
      const bytes = tex.getImage();
      const mime = tex.getMimeType();
      if (!bytes || bytes.byteLength <= 16384 || mime === 'image/webp') continue;

      const name = tex.getName() || `tex_${i}`;
      const ext = mime === 'image/png' ? 'png' : 'jpg';
      const srcFile = join(workDir, `${i}.${ext}`);
      const dstFile = join(workDir, `${i}.webp`);
      await writeFile(srcFile, bytes);

      const isResize512 =
        /^(?:road-albedo|road-normal|granite|bank_granite_normal|bank_granite_albedo|bank_granite_orm|plaza_granite_normal|plaza_granite_albedo|roof_membrane_albedo|paving-orm|bank_limestone_albedo|bank_limestone_normal|花园路 · 地砖湿度ORM)$/i.test(
          name,
        );
      const isResize1024x512 = /^podium_shop_(?:emissive|albedo)$/i.test(name);
      const isLightMap2k = /^.+_(?:gi|ao)_2k$/i.test(name);

      const isNormal = /normal/i.test(name);
      const isOrmOrHumidity = /orm|湿度/i.test(name);
      const isAlpha = mime === 'image/png' && (await hasAlphaChannel(srcFile));
      const isMaskOrMicro = /激光微孔|遮罩/.test(name);

      const args = [srcFile, '-strip'];
      if (isResize512) {
        args.push('-resize', '512x512>');
      } else if (isResize1024x512) {
        args.push('-resize', '1024x512>');
      } else if (isLightMap2k) {
        args.push('-resize', '1024x1024>');
      }

      if (isAlpha || isMaskOrMicro) {
        args.push('-define', 'webp:lossless=true', '-define', 'webp:method=5');
      } else if (isLightMap2k) {
        args.push('-quality', '80', '-define', 'webp:method=5');
      } else if (isNormal) {
        args.push('-quality', '87', '-define', 'webp:method=5');
      } else if (isOrmOrHumidity) {
        args.push('-quality', '86', '-define', 'webp:method=5');
      } else if (isResize1024x512 || /^(?:road-albedo|granite)$/i.test(name)) {
        args.push('-quality', '82', '-define', 'webp:method=5');
      } else {
        args.push('-quality', '83', '-define', 'webp:method=5');
      }
      args.push(dstFile);

      await execFileAsync(magickBin, args);
      const webpBytes = await readFile(dstFile);
      if (webpBytes.byteLength < bytes.byteLength) {
        savedBytes += bytes.byteLength - webpBytes.byteLength;
        tex.setImage(new Uint8Array(webpBytes)).setMimeType('image/webp');
        converted++;
      }
    }
    if (converted > 0) {
      doc.createExtension(EXTTextureWebP).setRequired(true);
    }
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
  return { converted, savedBytes };
}

async function main() {
  const t0 = performance.now();
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const doc = await io.read(inputPath);
  const root = doc.getRoot();

  const countPrims = () =>
    root.listMeshes().reduce((sum, m) => sum + m.listPrimitives().length, 0);
  const countTexBytes = () =>
    root.listTextures().reduce((sum, t) => sum + (t.getImage()?.byteLength || 0), 0);

  const beforePrims = countPrims();
  const beforeTexCount = root.listTextures().length;
  const beforeTexBytes = countTexBytes();

  const deadStats = unbindDeadTextures(doc);
  const dedupedTextures = deduplicateTexturesByHash(doc);
  const nodeStats = cleanupSceneNodes(doc);
  fitShowroom(root);
  rebuildZhenghong(doc);
  refineBank(doc);
  refineGuomao(doc);
  if (root.listNodes().some(n => n.getName() === "Colab_GI_Carrier")) {
    clearReplacementSites(doc);
    buildShixi(doc);
    await buildKaixuan(doc);
    await buildDennis(doc);
    buildPromenades(doc);
    buildGuanhutun(doc);
  }

  let strippedTangents = 0;
  let strippedTexcoords = 0;
  for (const mesh of root.listMeshes()) {
    const isShowroomCarMesh = nodeStats.showroomMeshes.has(mesh);
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (prim.getAttribute('TANGENT') && !mat?.getNormalTexture()) {
        prim.setAttribute('TANGENT', null);
        strippedTangents++;
      }
      const usedTC = collectUsedTexCoords(mat, { forceTexCoord0: !isShowroomCarMesh });
      if (usedTC.size === 0) {
        for (const sem of prim.listSemantics()) {
          if (sem.startsWith('TEXCOORD_')) {
            prim.setAttribute(sem, null);
            strippedTexcoords++;
          }
        }
      } else {
        const maxUsedTC = Math.max(...usedTC);
        for (const sem of prim.listSemantics()) {
          if (!sem.startsWith('TEXCOORD_')) continue;
          const idx = Number(sem.slice(9));
          // Keep TEXCOORD indices continuous [0..maxUsedTC] to satisfy glTF 2.0 continuity rules.
          if (Number.isInteger(idx) && idx > maxUsedTC) {
            prim.setAttribute(sem, null);
            strippedTexcoords++;
          }
        }
      }
    }
  }

  closeJunction(doc);
  console.log('清理量化前后退化三角面', cleanCollapsedFaces(doc));
  await doc.transform(
    dedup({
      keepUniqueNames: true,
      propertyTypes: [
        PropertyType.ACCESSOR,
        PropertyType.MESH,
        PropertyType.TEXTURE,
        PropertyType.MATERIAL,
      ],
    }),
    prune({
      keepAttributes: true,
      keepExtras: true,
      keepLeaves: true,
      keepSolidTextures: true,
    }),
  );

  // This optional master keeps the source precision and image formats for
  // DCC editing. Never write into, or overwrite, the archived input.
  if (process.env.TWINFLOW_MASTER) {
    const masterDir = resolve(process.env.TWINFLOW_MASTER);
    const master = join(masterDir, 'district-source.glb');
    if (master === inputPath || master === outputPath) throw Error('母版路径冲突');
    await writeFile(master, await io.writeBinary(doc), {flag: 'wx'});
    await writeFile(join(masterDir, 'viewports.json'), JSON.stringify(viewports, null, 2), {flag: 'wx'});
  }

  const webpStats = await convertTexturesToWebP(doc);

  await doc.transform(
    draco({
      method: 'edgebreaker',
      encodeSpeed: 0,
      decodeSpeed: 7,
      quantizePosition: POSITION_BITS,
      quantizeNormal: 10,
      quantizeTexcoord: 14,
      quantizeGeneric: 10,
    }),
  );

  const afterPrims = countPrims();
  const afterTexCount = root.listTextures().length;
  const afterTexBytes = countTexBytes();
  const outBytes = await io.writeBinary(doc);
  const tempPath = join(dirname(outputPath), '.twinflow-glb-' + randomUUID() + '.glb');
  try {
    await writeFile(tempPath, outBytes);
    await rename(tempPath, outputPath);
  } finally {
    await rm(tempPath, { force: true });
  }

  const inBytes = (await stat(inputPath)).size;
  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(
    `GLB 优化完成 (${elapsed}s): ${(inBytes / 1048576).toFixed(2)} MiB (${inBytes} B) -> ${(outBytes.byteLength / 1048576).toFixed(2)} MiB (${outBytes.byteLength} B)` +
      ` | 纹理: ${beforeTexCount} -> ${afterTexCount} (${(beforeTexBytes / 1048576).toFixed(2)} MiB -> ${(afterTexBytes / 1048576).toFixed(2)} MiB, 去重 ${dedupedTextures}, 解绑路湿 ${deadStats.unboundRoadOrm}/lit ${deadStats.unboundLit})` +
      ` | Primitives: ${beforePrims} -> ${afterPrims}` +
      ` | 移除节点: 甜品店招 ${nodeStats.removedDessert}` +
      ` | 移除 TANGENT: ${strippedTangents}, TEXCOORD: ${strippedTexcoords}` +
      ` | WebP 转换: ${webpStats.converted} 张 (省 ${(webpStats.savedBytes / 1048576).toFixed(2)} MiB)`,
  );

  if (!hasCliArgs) {
    await optimizeCar();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
