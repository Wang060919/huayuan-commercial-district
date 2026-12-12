#!/usr/bin/env node
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, statSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { roomAssets } from './room-assets.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const vendor = resolve(root, '../漫游源码/node_modules');
const require = createRequire(join(vendor, 'esbuild/package.json'));
const esbuild = require(join(vendor, 'esbuild'));
const read = file => readFileSync(join(root, 'src', file), 'utf8');
const output = resolve(process.env.TWINFLOW_OUT || root);
const out = join(output, 'TwinFlow智巡-C端随行小程序.html');
const site = join(output, 'H5发布版');
mkdirSync(site,{recursive:true});
const bundle = await esbuild.build({
  entryPoints: [join(root, 'src/app.mjs')],
  write: false, format: 'iife', platform: 'browser', target: ['es2020'], charset: 'utf8',
  bundle: true, minify: true, metafile: true, legalComments: 'none',
});
const sources = Object.keys(bundle.metafile.inputs);
if (sources.some(path => /node_modules|\/three\//.test(path))) throw Error('构建混入外部运行时依赖');
for (const name of ['scenarios', 'network', 'routing', 'matching', 'simulation']) {
  if (!sources.some(path => path.endsWith('/ops/' + name + '.js'))) throw Error('缺少共享引擎 ' + name);
}
// 只读提取原项目完整的 :root Token，不将 3D 场景样式引入 H5。
const tokens = readFileSync(resolve(root, '../漫游源码/src/ops/ops.css'), 'utf8').match(/:root\s*\{[^}]*\}/)?.[0];
if (!tokens?.includes('--ops-blue:')) throw Error('未能读取 ops.css 视觉变量');
const css = await esbuild.transform([tokens,read('styles.css'),read('visit.css')].join('\n'), { loader: 'css', minify: true, charset: 'utf8' });
const room = await roomAssets(site);
const html = read('template.html')
  .replace('/*__CSS__*/', () => css.code + ':root{--warm-cover:url("'+room.cover+'")}')
  .replace('/*__JS__*/', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script'));
if (/__\w+__\*\/|(?:src|href)=["']https?:|@import\s|url\(\s*["']?https?:/i.test(html))
  throw Error('构建仍含占位符或外部资源');
writeFileSync(out, html.replace('<!--ROOM-->',()=>room.offline));
const index = join(site,'index.html');
writeFileSync(index,html.replace('<!--ROOM-->',()=>room.web));
console.log(`已构建 ${out} · ${statSync(out).size} B · 离线单文件`);
console.log(`已构建 ${index} · ${statSync(index).size} B · 按需载入暖食`);
