// Build both distributions from the real S03 viewer and the same Blender stills.
// The static site only loads the large room document when a guest opens the door.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { buildRoomPage } from '../正弘B1暖食店/web/room-page.mjs';

const directory = fileURLToPath(new URL('../正弘B1暖食店/效果预览/精渲/', import.meta.url));
const sharp = createRequire(new URL('../漫游源码/package.json', import.meta.url))('sharp');
const gallery = [
  ['23', '堂食区', '入口右侧是迎宾台，穿过中间的通道就能看到明档。'],
  ['03', '四人卡座', '山水壁画下的两组卡座，适合朋友聚餐。'],
  ['17', '月窗双人座', '靠窗一侧设有三张双人桌，可以看看桌间距离。'],
  ['05', '开放明档', '从用餐区可以看到备餐台和出餐口。'],
  ['07', '餐桌细节', '从 04 桌近看焖饭、配菜和汤碗。'],
  ['18', '店铺门面', '暖食位于正弘 B1，木格栅和灯箱围出入口。'],
  ['19', '全店布局', '5 张餐桌、14 个座位，中央通道连接入口和明档。'],
];
const inlineImage = (data) => 'data:image/webp;base64,' + data.toString('base64');
const escaped = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
function versioned(path, data) {
  return path + '?v=' + createHash('sha256').update(data).digest('hex').slice(0, 12);
}
export async function roomAssets(site) {
  const extraStyles = await readFile(new URL('./src/room-guest.css', import.meta.url), 'utf8');
  const { shop: page } = await buildRoomPage({ guest: true, extraStyles });
  const policy =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";
  const shop = page.replace(
    '<head>',
    () => '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">',
  );
  const files = join(site, 'assets');
  await mkdir(files, { recursive: true });
  await writeFile(join(files, 'nuanshi.html'), shop);
  // One small image serves both the entry card and the slow-network view.
  const cover = await sharp(join(directory, '17.png'))
    .resize({ width: 840 })
    .webp({ quality: 77 })
    .toBuffer();
  const inline = [],
    hosted = [];
  for (const [id, name, detail] of gallery) {
    const path = 'view-' + id + '.webp';
    const image = await sharp(join(directory, id + '.png'))
      .resize({ width: 1600, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
    await writeFile(join(files, path), image);
    inline.push({ name, detail, src: inlineImage(image) });
    hosted.push({ name, detail, src: versioned('assets/' + path, image) });
  }
  const media = (images, url) =>
    '<template id="warmMedia" data-room="' + url + '">' + escaped(JSON.stringify(images)) + '</template>';
  return {
    cover: inlineImage(cover),
    web: media(hosted, versioned('assets/nuanshi.html', shop)),
    offline: media(inline, '') + '<template id="warmDocument">' + escaped(shop) + '</template>',
  };
}
