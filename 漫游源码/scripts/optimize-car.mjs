import { writeFile, stat, rm, rename } from 'node:fs/promises';
import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, '..');

export const DEFAULT_CAR_INPUT = resolve(projectRoot, 'assets/car.glb');
export const DEFAULT_CAR_OUTPUT = resolve(projectRoot, 'assets/car-web.glb');

/**
 * Invisible cabin interior meshes behind tinted Glass_Gray (not referenced by assembleHeroCar).
 * Exterior parts (body, glass, chrome, lights, lights_red, leds, brakes, grills, metal,
 * plastic_gray, trim, wipers, yellow_trim, blue, wheel_fl/fr/rl/rr and rim_*) stay intact.
 */
const HERO_INTERIOR_RE =
  /^(?:interior_light|interior_dark|leather|steering_.*|carbon_fibre_trim|carbon fibre|carpet)$/i;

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

function collectMaterialTexCoords(material) {
  const used = new Set();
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
 * Optimizes the standalone hero car GLB by removing occluded cabin interior geometry,
 * stripping unused vertex attributes, deduplicating/pruning, and applying tight Draco compression.
 */
export async function optimizeCar(
  inputPath = DEFAULT_CAR_INPUT,
  outputPath = DEFAULT_CAR_OUTPUT,
) {
  const resolvedInput = resolve(inputPath);
  const resolvedOutput = resolve(outputPath);
  if (resolvedInput === resolvedOutput) {
    throw new Error('输入与输出路径不能相同：' + resolvedInput);
  }

  const t0 = performance.now();
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({
      'draco3d.decoder': await draco3d.createDecoderModule(),
      'draco3d.encoder': await draco3d.createEncoderModule(),
    });

  const doc = await io.read(resolvedInput);
  const root = doc.getRoot();
  const countPrims = () =>
    root.listMeshes().reduce((sum, m) => sum + m.listPrimitives().length, 0);
  const beforePrims = countPrims();

  // Remove only top-most matching interior subtrees so children aren't visited after disposal.
  const allNodes = root.listNodes();
  const matchSet = new Set(
    allNodes.filter(
      (n) =>
        HERO_INTERIOR_RE.test(n.getName()) ||
        (n.getMesh() && HERO_INTERIOR_RE.test(n.getMesh().getName())),
    ),
  );
  const topTargets = [...matchSet].filter((n) => {
    for (let p = n.listParents().find((x) => x.propertyType === PropertyType.NODE); p; ) {
      if (matchSet.has(p)) return false;
      p = p.listParents().find((x) => x.propertyType === PropertyType.NODE);
    }
    return true;
  });

  let removedNodes = 0;
  let removedMeshes = 0;
  for (const target of topTargets) {
    const res = disposeNodeSubtree(target, root);
    removedNodes += res.disposedNodes;
    removedMeshes += res.disposedMeshes;
  }

  let strippedTangents = 0;
  let strippedTexcoords = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (prim.getAttribute('TANGENT')) {
        prim.setAttribute('TANGENT', null);
        strippedTangents++;
      }
      const usedTC = collectMaterialTexCoords(prim.getMaterial());
      for (const sem of prim.listSemantics()) {
        if (!sem.startsWith('TEXCOORD_')) continue;
        const idx = Number(sem.slice(9));
        if (!Number.isInteger(idx) || !usedTC.has(idx)) {
          prim.setAttribute(sem, null);
          strippedTexcoords++;
        }
      }
    }
  }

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
    draco({
      method: 'edgebreaker',
      encodeSpeed: 0,
      decodeSpeed: 7,
      quantizePosition: 12,
      quantizeNormal: 8,
      quantizeTexcoord: 10,
      quantizeGeneric: 10,
    }),
  );

  const afterPrims = countPrims();
  const outBytes = await io.writeBinary(doc);
  const tempPath = join(dirname(resolvedOutput), '.twinflow-car-' + randomUUID() + '.glb');
  try {
    await writeFile(tempPath, outBytes);
    await rename(tempPath, resolvedOutput);
  } finally {
    await rm(tempPath, { force: true });
  }

  const inBytes = (await stat(resolvedInput)).size;
  const elapsed = ((performance.now() - t0) / 1000).toFixed(2);
  console.log(
    `Hero Car 优化完成 (${elapsed}s): ${(inBytes / 1048576).toFixed(2)} MiB (${inBytes} B) -> ${(outBytes.byteLength / 1048576).toFixed(2)} MiB (${outBytes.byteLength} B)` +
      ` | Primitives: ${beforePrims} -> ${afterPrims}` +
      ` | 移除内饰节点/网格: ${removedNodes}/${removedMeshes}` +
      ` | 移除 TANGENT: ${strippedTangents}, TEXCOORD: ${strippedTexcoords}`,
  );
  return { inBytes, outBytes: outBytes.byteLength, beforePrims, afterPrims };
}

const isEntrypoint =
  process.argv[1] &&
  realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));

if (isEntrypoint) {
  optimizeCar(process.argv[2] || DEFAULT_CAR_INPUT, process.argv[3] || DEFAULT_CAR_OUTPUT).catch(
    (err) => {
      console.error(err);
      process.exitCode = 1;
    },
  );
}
