// Exercise the real single-file H5 offline and a subpath deployment using
// local responses. No web server, external service, booking or payment.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chrome, google } from './chromium.mjs';
import { assertRoomVisible } from '../../正弘B1暖食店/tests/visible.cjs';

const output = resolve(process.env.TWINFLOW_OUT || fileURLToPath(new URL('..', import.meta.url)));
const offline = pathToFileURL(join(output, 'TwinFlow智巡-C端随行小程序.html')).href;
const site = join(output, 'H5发布版');
const host = 'https://twinflow.test/huayuan/';
const shots = process.env.TWINFLOW_SCREENSHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const browser = await chrome.launch({
  executablePath: process.env.TWINFLOW_CHROMIUM || google,
  args: [
    '--disable-dev-shm-usage',
    '--use-gl=angle',
    '--use-angle=gl',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
  ],
});

async function check(
  {
    name,
    width,
    height,
    dpr = 1,
    local = false,
    deep = false,
    noGL = false,
    legacy = false,
    missing = false,
    delay = false,
  },
  run,
) {
  const mobile = width < 1080,
    requests = [],
    errors = [];
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    offline: local,
    isMobile: mobile,
    hasTouch: mobile,
    locale: 'zh-CN',
    reducedMotion: 'reduce',
  });
  const start = local ? offline : host;
  const find = (selector) => page.locator(selector);
  const app = find('#warmVisit');
  const frame = page.frameLocator('#warmVisit iframe');
  let unblock;
  const blocked = delay
    ? new Promise((resolve) => {
        unblock = resolve;
      })
    : null;
  const press = async (target) => {
    const button = typeof target === 'string' ? find(target) : target;
    if (mobile) await button.tap();
    else await button.click();
  };
  const shot = async (id, room = false) => {
    const data = await page.screenshot(shots ? { path: join(shots, name + '-' + id + '.png') } : {});
    if (room) await assertRoomVisible(data);
  };
  const inside = async () => {
    await page.waitForSelector('#warmVisit[open][data-mode=scene] .visitWait[hidden]', { state: 'attached' });
    await frame.locator('#loading.done').waitFor({ state: 'attached' });
    await page.waitForTimeout(220);
    const bounds = await find('.visitWorld').boundingBox();
    const viewport = await frame
      .locator('canvas')
      .evaluate((c) => [c.clientWidth, c.clientHeight, devicePixelRatio]);
    assert.deepEqual(
      viewport,
      [Math.round(bounds.width), Math.round(bounds.height), dpr],
      '漫游画布与手机视口尺寸不符',
    );
  };
  const exited = async () => {
    await app.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => location.hash !== '#nuanshi');
  };
  const exit = async () => {
    await press('[data-room-action=exit]');
    await exited();
  };
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 260));
  });
  page.on('request', (r) => requests.push(r.url()));
  await page.route(/^https?:/, async (r) => {
    const url = r.request().url().split('?')[0];
    const file = url.slice(host.length) || 'index.html';
    if (
      local ||
      !url.startsWith(host) ||
      !/^(?:index\.html|assets\/(?:nuanshi\.html|view-\d+\.webp))$/.test(file)
    ) {
      errors.push('Unexpected request ' + url.slice(0, 180));
      return r.abort();
    }
    if (file === 'assets/nuanshi.html') {
      if (missing) return r.fulfill({ body: '<p>unavailable</p>', contentType: 'text/html' });
      if (blocked) await blocked;
    }
    return r.fulfill({ path: join(site, file) });
  });
  try {
    if (noGL)
      await page.addInitScript(() => {
        window.WebGL2RenderingContext = undefined;
      });
    if (legacy)
      await page.addInitScript(() => {
        window.DecompressionStream = undefined;
        HTMLDialogElement.prototype.showModal = undefined;
      });
    await page.clock.install();
    await page.goto(start + (deep ? '#nuanshi' : ''));
    if (!deep) {
      assert.deepEqual(requests, [start]);
      assert.equal(await find('iframe').count(), 0);
      assert.equal(await find('#sheetBody [data-act=visitRoom][data-val=S03]').count(), 1);
      const fits = await find('.visitRoom.feature').evaluate((button) => {
        const box = button.getBoundingClientRect();
        return box.bottom <= document.querySelector('#compliance').getBoundingClientRect().top + 1;
      });
      assert.ok(fits, '看店入口被裁切');
    }
    await run({ page, frame, app, find, press, shot, inside, exit, exited, requests, unblock });
    if (local)
      assert.deepEqual(
        requests.map((url) => url.split('#')[0]),
        [offline],
      );
    assert.deepEqual(errors, []);
    console.log('PASS', name, width + '×' + height, 'requests', requests.length);
  } catch (e) {
    if (shots) await shot('failure').catch(() => {});
    console.error(name, errors);
    throw e;
  } finally {
    unblock?.();
    await page.close();
  }
}

async function swipe(page, target) {
  const box = await target.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: x
        ? [
            {
              x: box.x + box.width * x,
              y: box.y + box.height * 0.48,
            },
          ]
        : [],
    });
  try {
    await touch('touchStart', 0.7);
    await touch('touchMove', 0.5);
    await touch('touchMove', 0.32);
    await touch('touchEnd');
  } finally {
    await cdp.detach();
  }
}

async function slowRoom({ page, frame, find, press, shot, inside, exit, requests, unblock }) {
  await press('.visitRoom.feature');
  await shot('loading', true);
  await press('.visitWait [data-room-action=photos]');
  await find('.visitPhoto img').evaluate((img) => img.decode());
  await swipe(page, find('.visitPhoto'));
  assert.equal(await find('.visitCaption h3').innerText(), '四人卡座');
  unblock();
  // Loading may finish with the iframe hidden. It must not steal focus or
  // force the guest out of the album, even when the page is rotated.
  await frame.locator('#loading.done').waitFor({ state: 'attached' });
  assert.equal(await find('.visitCaption h3').innerText(), '四人卡座');
  await page.setViewportSize({ width: 844, height: 390 });
  await press('.visitModes [data-room-action=scene]');
  await inside();
  await shot('landscape', true);
  await page.setViewportSize({ width: 390, height: 844 });
  await press(frame.locator('[data-key=door]'));
  await inside();
  await shot('portrait', true);
  await swipe(page, frame.locator('canvas'));
  await frame.locator('#views .current').waitFor({ state: 'detached' });
  await exit();
  assert.equal(requests.filter((r) => r.includes('nuanshi.html')).length, 1);
  await page.clock.fastForward(46000);
  assert.equal(await find('#warmVisit iframe').count(), 0);
  await press('.visitRoom.feature');
  await inside();
  await shot('reopen', true);
  await exit();
  assert.equal(requests.filter((r) => r.includes('nuanshi.html')).length, 2);
}

async function explore({ page, frame, app, find, press, shot, inside, exit, exited }) {
  await shot('home');
  await press('.visitRoom.feature');
  await inside();
  await shot('interior', true);
  assert.ok(page.url().endsWith('#nuanshi'));
  assert.equal(await frame.locator('#views .current').getAttribute('data-key'), 'door');
  await press(frame.locator('#floorplan'));
  assert.equal(await frame.locator('#plan button').count(), 5);
  await press(frame.locator('[data-no="04"]'));
  await frame.getByRole('button', { name: '就座视角' }).waitFor();
  await press(frame.locator('#action'));
  await frame.getByRole('button', { name: '离座' }).waitFor();
  await page.waitForTimeout(240);
  await shot('table', true);
  await press('.visitModes [data-room-action=photos]');
  await find('.visitPhoto img').evaluate((img) => img.decode());
  assert.equal(await find('.visitRail button').count(), 7);
  await press('[data-room-action=next]');
  assert.equal(await find('.visitCaption h3').innerText(), '四人卡座');
  await find('.visitPhoto img').evaluate((img) => img.decode());
  await shot('gallery', true);
  if (await find('[data-room-action=fit]').isVisible()) {
    await press('[data-room-action=fit]');
    assert.equal(await find('.visitPhoto img').evaluate((e) => getComputedStyle(e).objectFit), 'contain');
  }
  await press('.visitModes [data-room-action=scene]');
  await inside();
  await frame.getByRole('button', { name: '离座' }).waitFor();
  await shot('resumed', true);
  await press(frame.locator('#action'));
  await press(frame.locator('[data-key=right]'));
  await page.waitForTimeout(410);
  assert.equal(await frame.locator('#views .current').getAttribute('data-key'), 'right');
  await shot('window', true);
  await page.goBack();
  await exited();
  assert.equal(await find('#sheet').getAttribute('data-mode'), 'home');
  await press('#pins [data-val=S03]');
  await press('#popup [data-act=visitRoom]');
  await inside();
  await exit();
  assert.equal(await find('#popup h3').innerText(), '正弘 B1 暖食');
  assert.equal(await app.isVisible(), false);
}

async function journey({ page, frame, find, press, inside, shot, exit, exited, requests }) {
  await press('[data-act=needs]');
  await press('[data-act=recommend]');
  assert.equal(await find('.offer [data-act=visitRoom]').count(), 1);
  await press('.offer [data-act=visitRoom]');
  await inside();
  await shot('quote', true);
  await exit();
  const offer = await find('.offer.chosen').getAttribute('data-offer');
  assert.equal(offer, 'S03');
  await press('[data-act=lock][data-val=S03]');
  await press('[data-act=combo][data-val=S03-C1]');
  await press('#sheetBody [data-act=visitRoom]');
  await inside();
  await shot('locked', true);
  const time = await find('#warmTime').innerText();
  assert.ok(time.includes('锁桌剩余'));
  await page.clock.fastForward(3200);
  await page.waitForFunction((old) => document.getElementById('warmTime').textContent !== old, time);
  await exit();
  assert.equal(await find('#sheet').getAttribute('data-mode'), 'walking');
  assert.equal(await find('[data-act=combo][data-val=S03-C1]').getAttribute('aria-pressed'), 'true');
  await press('[data-act=visitRoom]');
  await inside();
  await page.clock.fastForward(90000);
  await exited();
  await find('.pass code').waitFor();
  const token = await find('.pass code').innerText();
  assert.match(token, /^LIVE_S03_2p_/);
  await press('.pass [data-act=visitRoom]');
  await inside();
  await press(frame.locator('#tour'));
  await frame.getByRole('button', { name: '停止导览' }).waitFor();
  await press(frame.locator('#tour'));
  await exit();
  assert.equal(await find('.pass code').innerText(), token);
  assert.equal(requests.filter((r) => r.includes('nuanshi.html')).length, 1);
}

async function album({ page, find, press, shot, exit, requests }) {
  await find('.visitAlert').waitFor({ state: 'visible' });
  assert.equal(await find('iframe').count(), 0);
  assert.equal(await find('.visitRail button').count(), 7);
  await find('.visitPhoto img').evaluate((e) => e.decode());
  await shot('album', true);
  await press('[data-room-action=prev]');
  assert.equal(await find('.visitCaption h3').innerText(), '全店布局');
  await page.keyboard.press('ArrowRight');
  assert.equal(await find('.visitCaption h3').innerText(), '堂食区');
  assert.equal(requests.filter((r) => r.includes('view-')).length, 7);
  await exit();
}

try {
  await check({ name: 'offline', width: 390, height: 844, local: true, dpr: 2 }, explore);
  await check({ name: 'static', width: 320, height: 640, dpr: 3 }, explore);
  await check({ name: 'booking', width: 1440, height: 900 }, journey);
  await check({ name: 'slow', width: 390, height: 844, delay: true }, slowRoom);
  await check(
    { name: 'file-link', width: 390, height: 844, local: true, deep: true },
    async ({ inside, exit }) => {
      await inside();
      await exit();
    },
  );
  await check(
    { name: 'direct', width: 390, height: 844, deep: true },
    async ({ inside, shot, exit, requests }) => {
      await inside();
      await shot('entry', true);
      await exit();
      assert.equal(requests.length, 2);
    },
  );
  await check({ name: 'no-webgl', width: 390, height: 844, deep: true, noGL: true }, album);
  await check({ name: 'older-webview', width: 375, height: 667, deep: true, legacy: true }, album);
  await check({ name: 'unavailable', width: 320, height: 640, deep: true, missing: true }, album);
} finally {
  await browser.close();
}
