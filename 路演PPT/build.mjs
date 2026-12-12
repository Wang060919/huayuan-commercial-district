#!/usr/bin/env node
/**
 * Single-file offline bundler for TwinFlow Roadshow HTML PPT (Full 10-Slide Edition).
 * - Reuses local esbuild & Three.js from ../漫游源码/node_modules (zero CDN, zero file:// CORS).
 * - Embeds all 1080p WebP layers & architectural plates as base64 Data URIs for instant offline WebGL textures.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = __dirname;
const vendorNodeModules = path.resolve(rootDir, '../漫游源码/node_modules');
const require = createRequire(path.join(vendorNodeModules, 'esbuild/package.json'));
const esbuild = require(path.join(vendorNodeModules, 'esbuild'));

const srcDir = path.join(rootDir, 'src');
const layersDir = path.join(rootDir, 'assets/layers');
const transitionsDir = path.join(rootDir, 'assets/transitions');
const outHtmlPath = path.join(rootDir, 'TwinFlow智巡-路演PPT-完整10页.html');

function encodeWebpDataUri(filename, directory = layersDir) {
  const filePath = path.join(directory, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing image asset: ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  return `data:image/webp;base64,${buf.toString('base64')}`;
}

function encodeOptionalMp4DataUri(filename) {
  const filePath = path.join(transitionsDir, filename);
  if (!fs.existsSync(filePath)) {
    return '';
  }
  const buf = fs.readFileSync(filePath);
  return `data:video/mp4;base64,${buf.toString('base64')}`;
}

async function build() {
  const t0 = Date.now();
  const assets = {
    p1_bg: encodeWebpDataUri('p1_bg.webp'),
    p1_layer1: encodeWebpDataUri('p1_layer1.webp'),
    p1_layer2: encodeWebpDataUri('p1_layer2.webp'),
    p1_layer3: encodeWebpDataUri('p1_layer3.webp'),
    p1_layer4: encodeWebpDataUri('p1_layer4.webp'),
    p2_aerial: encodeWebpDataUri('p2_aerial.webp'),
    p3_bg: encodeWebpDataUri('p3_bg.webp'),
    p3_layer1: encodeWebpDataUri('p3_layer1.webp'),
    p3_layer2: encodeWebpDataUri('p3_layer2.webp'),
    p3_layer3: encodeWebpDataUri('p3_layer3.webp'),
    p3_layer4: encodeWebpDataUri('p3_layer4.webp'),
    p4_real: encodeWebpDataUri('p4_real.webp'),
    p4_lidar: encodeWebpDataUri('p4_lidar.webp'),
    p5_bg: encodeWebpDataUri('p5_bg.webp'),
    p5_layer1: encodeWebpDataUri('p5_layer1.webp'),
    p5_layer2: encodeWebpDataUri('p5_layer2.webp'),
    p5_layer3: encodeWebpDataUri('p5_layer3.webp'),
    p5_layer4: encodeWebpDataUri('p5_layer4.webp'),
    p6_bg: encodeWebpDataUri('p6_bg.webp'),
    p6_layer1: encodeWebpDataUri('p6_layer1.webp'),
    p6_layer2: encodeWebpDataUri('p6_layer2.webp'),
    p6_layer3: encodeWebpDataUri('p6_layer3.webp'),
    p6_layer4: encodeWebpDataUri('p6_layer4.webp'),
    p7_bg: encodeWebpDataUri('p7_bg.webp'),
    p7_layer1: encodeWebpDataUri('p7_layer1.webp'),
    p7_layer2: encodeWebpDataUri('p7_layer2.webp'),
    p7_layer3: encodeWebpDataUri('p7_layer3.webp'),
    p8_bg: encodeWebpDataUri('p8_bg.webp'),
    p8_layer1: encodeWebpDataUri('p8_layer1.webp'),
    p8_layer2: encodeWebpDataUri('p8_layer2.webp'),
    p8_layer3: encodeWebpDataUri('p8_layer3.webp'),
    p8_layer4: encodeWebpDataUri('p8_layer4.webp'),
    p9_corridor: encodeWebpDataUri('p9_corridor.webp'),
    p10_bg: encodeWebpDataUri('p10_bg.webp'),
    p10_layer1: encodeWebpDataUri('p10_layer1.webp'),
    p10_layer2: encodeWebpDataUri('p10_layer2.webp'),
    p10_layer3: encodeWebpDataUri('p10_layer3.webp'),
    p10_layer4: encodeWebpDataUri('p10_layer4.webp'),
    trans_0_1: encodeOptionalMp4DataUri('t0_1.mp4'),
    trans_1_2: encodeOptionalMp4DataUri('t1_2.mp4'),
    trans_2_3: encodeOptionalMp4DataUri('t2_3.mp4'),
    trans_3_4: encodeOptionalMp4DataUri('t3_4.mp4'),
    trans_4_5: encodeOptionalMp4DataUri('t4_5.mp4'),
    trans_5_6: encodeOptionalMp4DataUri('t5_6.mp4'),
    trans_6_7: encodeOptionalMp4DataUri('t6_7.mp4'),
    trans_7_8: encodeOptionalMp4DataUri('t7_8.mp4'),
    trans_8_9: encodeOptionalMp4DataUri('t8_9.mp4'),
  };

  const result = await esbuild.build({
    entryPoints: [path.join(srcDir, 'app.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    target: ['es2022'],
    nodePaths: [vendorNodeModules],
    write: false,
    logLevel: 'info',
  });

  const jsCode = result.outputFiles[0].text;
  const cssCode = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
  const templateHtml = fs.readFileSync(path.join(srcDir, 'template.html'), 'utf8');

  const assetScript = `window.__TWINFLOW_ASSETS__=${JSON.stringify(assets)};`;

  const finalHtml = templateHtml
    .replace(/src="(assets\/field\/[\w-]+\.webp)"/g, (_, file) => `src="${encodeWebpDataUri(file, rootDir)}"`)
    .replace('/*__INLINE_CSS__*/', () => cssCode)
    .replace('/*__INLINE_ASSETS__*/', () => assetScript)
    .replace('/*__INLINE_JS__*/', () => jsCode);

  fs.writeFileSync(outHtmlPath, finalHtml, 'utf8');
  const bytes = fs.statSync(outHtmlPath).size;
  console.log(
    `✓ Built ${path.basename(outHtmlPath)} (${(bytes / 1024 / 1024).toFixed(2)} MiB / ${bytes.toLocaleString()} B) in ${Date.now() - t0} ms`
  );
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
