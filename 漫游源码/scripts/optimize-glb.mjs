import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, readFile, stat, rm, rename } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { dedup, prune, draco } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

const execFileAsync = promisify(execFile);

const inputPath = resolve(process.argv[2] || '../新版-Colab升级优化版/花园路商圈·Colab升级版.glb');
const outputPath = resolve(process.argv[3] || '../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb');
const magickBin = process.env.MAGICK_BIN || 'magick';

if (inputPath === outputPath) {
  throw new Error('输入与输出路径不能相同：' + inputPath);
}

function collectUsedTexCoords(material) {
  const used = new Set([0]); // Always preserve TEXCOORD_0 for procedural shaders (blocks.js, roads.js, etc.)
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

      const isRoadAlbedo = /^road-albedo$/i.test(name);
      const isRoadNormal = /^road-normal$/i.test(name);
      const isGranite = /^granite$/i.test(name);
      const isLightMap2k = /^.+_(?:gi|ao)_2k$/i.test(name);
      const isTileOrMembrane1k =
        /^(?:bank_granite_(?:normal|albedo|orm)|roof_membrane_albedo|plaza_granite_normal|paving-orm)$/i.test(
          name,
        );

      const isTech = /normal|orm|湿度|激光微孔|遮罩/i.test(name);
      const isAlpha = mime === 'image/png' && (await hasAlphaChannel(srcFile));
      const isMaskOrMicro = /激光微孔|遮罩|湿度/.test(name);

      const args = [srcFile, '-strip'];
      if (isRoadAlbedo || isRoadNormal || isGranite) {
        args.push('-resize', '512x512>');
      } else if (isLightMap2k || isTileOrMembrane1k) {
        args.push('-resize', '1024x1024>');
      }

      if (isAlpha || isMaskOrMicro) {
        args.push('-define', 'webp:lossless=true', '-define', 'webp:method=5');
      } else if (isRoadNormal) {
        args.push('-quality', '88', '-define', 'webp:method=5');
      } else if (isRoadAlbedo || isGranite) {
        args.push('-quality', '82', '-define', 'webp:method=5');
      } else if (isLightMap2k) {
        args.push('-quality', '80', '-define', 'webp:method=5');
      } else if (isTech) {
        args.push('-quality', '92', '-define', 'webp:method=5');
      } else {
        args.push('-quality', '84', '-define', 'webp:method=5');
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
  const beforeTexBytes = countTexBytes();

  let strippedTangents = 0;
  let strippedTexcoords = 0;
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial();
      if (mat && !mat.getNormalTexture() && prim.getAttribute('TANGENT')) {
        prim.setAttribute('TANGENT', null);
        strippedTangents++;
      }
      const usedTC = collectUsedTexCoords(mat);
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

  const webpStats = await convertTexturesToWebP(doc);

  await doc.transform(
    draco({
      method: 'edgebreaker',
      encodeSpeed: 5,
      decodeSpeed: 10,
      quantizePosition: 14,
      quantizeNormal: 9,
      quantizeTexcoord: 12,
      quantizeGeneric: 11,
    }),
  );

  const afterPrims = countPrims();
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
    `GLB 优化完成 (${elapsed}s): ${(inBytes / 1048576).toFixed(2)} MiB -> ${(outBytes.byteLength / 1048576).toFixed(2)} MiB` +
    ` | 纹理: ${(beforeTexBytes / 1048576).toFixed(2)} MiB -> ${(afterTexBytes / 1048576).toFixed(2)} MiB` +
    ` | Primitives: ${beforePrims} -> ${afterPrims}` +
    ` | 移除冗余 TANGENT: ${strippedTangents}, 冗余 TEXCOORD: ${strippedTexcoords}` +
    ` | WebP 转换: ${webpStats.converted} 张 (省 ${(webpStats.savedBytes / 1048576).toFixed(2)} MiB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
