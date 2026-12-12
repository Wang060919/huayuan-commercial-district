import { icon } from './icons.mjs';

const route = '#nuanshi';
const markup = () => `
  <header class="visitBar">
    <button type="button" data-room-action="exit" aria-label="返回随行" autofocus>${icon('back', 19)}<span>返回</span></button>
    <div class="visitTitle"><h2 id="visitTitle">正弘 B1 暖食</h2><small id="warmTime" hidden></small></div>
    <div class="visitModes" role="group" aria-label="浏览方式">
      <button type="button" data-room-action="scene" aria-label="3D 漫游">${icon('cube', 16)}3D</button>
      <button type="button" data-room-action="photos">${icon('photos', 16)}图集</button>
    </div>
  </header>
  <div class="visitStage">
    <div class="visitWorld"></div>
    <div class="visitWait">
      <p role="status"><i class="visitSpinner"></i><span>正在进入暖食</span></p>
      <button type="button" data-room-action="photos">先看店内图集 ${icon('chevron', 14)}</button>
    </div>
    <section class="visitAlbum" aria-label="暖食店内图集" hidden>
      <p class="visitAlert" role="status" hidden></p>
      <div class="visitPhoto"><img alt="" draggable="false">
        <button type="button" data-room-action="fit" aria-pressed="false">${icon('full', 14)}<span>看全图</span></button>
        <button type="button" data-room-action="prev" aria-label="上一张">${icon('chevron', 21)}</button>
        <button type="button" data-room-action="next" aria-label="下一张">${icon('chevron', 21)}</button>
      </div>
      <div class="visitCaption" aria-live="polite"><span></span><h3></h3><p></p></div>
      <div class="visitRail" role="group" aria-label="选择店内视角"></div>
      <small>暖食为模拟门店，图集取自同一 3D 模型</small>
    </section>
  </div>`;

export function createVisit(canOpen, onOpen) {
  const dialog = document.createElement('dialog');
  const native = typeof dialog.showModal === 'function';
  if (!native) {
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
  }
  dialog.id = 'warmVisit';
  dialog.setAttribute('aria-labelledby', 'visitTitle');
  dialog.innerHTML = markup();
  document.body.append(dialog);
  const get = (selector) => dialog.querySelector(selector);
  const world = get('.visitWorld'),
    wait = get('.visitWait'),
    album = get('.visitAlbum');
  const modes = get('.visitModes'),
    rail = get('.visitRail'),
    photo = get('.visitPhoto');
  const alert = get('.visitAlert');
  let media, images, frame, timeout, handshake, release, opener, touch;
  let ready = false,
    failed = false,
    index = 0;
  const send = (value) => frame?.contentWindow?.postMessage('s03:' + value, '*');
  const active = () => dialog.hasAttribute('open');
  function dispose() {
    clearTimeout(timeout);
    clearTimeout(handshake);
    clearTimeout(release);
    frame?.remove();
    frame = null;
    ready = false;
  }
  function showImage(n) {
    index = (n + images.length) % images.length;
    const item = images[index],
      image = photo.querySelector('img');
    image.src = item.src;
    image.alt = '暖食 · ' + item.name;
    get('.visitCaption span').textContent = index + 1 + ' / ' + images.length;
    get('.visitCaption h3').textContent = item.name;
    get('.visitCaption p').textContent = item.detail;
    for (const [i, button] of [...rail.children].entries())
      button.setAttribute('aria-pressed', String(i === index));
    const chosen = rail.children[index];
    rail.scrollLeft = chosen.offsetLeft - (rail.clientWidth - chosen.offsetWidth) / 2;
  }
  function showAlbum() {
    if (!images) {
      images = JSON.parse(media.content.textContent);
      for (const [i, item] of images.entries()) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.roomAction = 'select';
        button.dataset.index = i;
        button.setAttribute('aria-label', item.name);
        const thumb = new Image();
        thumb.alt = '';
        thumb.src = item.src;
        button.append(thumb);
        rail.append(button);
      }
    }
    showImage(index);
  }
  function setMode(name) {
    const photos = name === 'photos';
    dialog.dataset.mode = name;
    for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.roomAction === name));
    album.hidden = !photos;
    // Keep the canvas sized behind the opaque album. A display:none iframe
    // can finish loading at 0 × 0 and lose its first frame after rotation.
    world.toggleAttribute('inert', photos);
    wait.hidden = photos || ready;
    alert.hidden = !failed;
    if (photos) {
      send('pause');
      showAlbum();
    } else if (ready) {
      send('resume');
      frame.focus({ preventScroll: true });
    }
  }
  function fallback() {
    dispose();
    failed = true;
    if (!active()) return;
    alert.textContent = '暂时无法打开 3D，先看看店内图集。';
    setMode('photos');
  }
  function enterScene() {
    if (!active() || !media) return;
    failed = false;
    setMode('scene');
    if (frame) return;
    if (!window.WebGL2RenderingContext || !window.DecompressionStream) return fallback();
    get('.visitWait span').textContent = '正在进入暖食';
    frame = document.createElement('iframe');
    frame.title = '正弘 B1 暖食 · 店内三维漫游';
    // Both versions contain our own bundled viewer. Keep it in the same
    // rendering context so the phone viewport and pixel scale agree.
    frame.referrerPolicy = 'no-referrer';
    const current = frame;
    frame.onerror = () => {
      if (frame === current) fallback();
    };
    // A missing static asset can load an HTML error page and never fire
    // iframe.onerror. Expect the viewer to announce its module on load.
    frame.addEventListener('load', () => {
      if (frame !== current || current.dataset.started) return;
      handshake = setTimeout(() => {
        if (frame === current && !current.dataset.started) fallback();
      }, 2500);
    });
    if (media.dataset.room) frame.src = media.dataset.room;
    else frame.srcdoc = document.getElementById('warmDocument').content.textContent;
    world.append(frame);
    // The standalone host may be copied to a slow mobile connection. Keep
    // the album available throughout, even before the frame has loaded.
    timeout = setTimeout(fallback, 180000);
  }
  window.addEventListener('message', (event) => {
    if (!frame || event.source !== frame.contentWindow) return;
    if (event.data === 's03:loading' || event.data === 's03:ready') {
      clearTimeout(handshake);
      frame.dataset.started = '1';
    }
    if (event.data === 's03:loading') get('.visitWait span').textContent = '正在绘制店内细节';
    if (event.data === 's03:failed') return fallback();
    if (!active()) return;
    if (event.data === 's03:exit') return close();
    if (event.data !== 's03:ready') return;
    clearTimeout(timeout);
    ready = true;
    wait.hidden = true;
    send(album.hidden ? 'resume' : 'pause');
    if (album.hidden) frame.focus({ preventScroll: true });
  });

  function open() {
    if (active() || !canOpen()) return;
    opener = document.activeElement;
    if (location.hash !== route) {
      try {
        history.pushState({ warmVisit: true }, '', route);
      } catch {
        /* Some file viewers restrict history. */
      }
    }
    clearTimeout(release);
    if (native) dialog.showModal();
    else {
      dialog.setAttribute('open', '');
      get('[autofocus]').focus();
    }
    onOpen();
    const start = () => {
      if (!active()) return;
      media = document.getElementById('warmMedia');
      if (!media) return;
      if (failed) setMode('photos');
      else enterScene();
    };
    // The single-file version places its inert model after the working H5.
    if (document.readyState === 'loading')
      document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
  function close(historyNavigation = false) {
    if (!active()) return;
    send('pause');
    if (!ready) dispose();
    else release = setTimeout(dispose, 45000);
    if (native) dialog.close();
    else dialog.removeAttribute('open');
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    if (!historyNavigation && location.hash === route) {
      if (history.state?.warmVisit) history.back();
      else {
        // With a shared deep link there may be a different site behind us.
        // Leave the user in the H5 and preserve any query or host state.
        try {
          history.replaceState(history.state, '', location.href.split('#')[0]);
        } catch {
          location.replace('#');
        }
      }
    }
  }
  function bindRoute() {
    const sync = () => {
      if (location.hash === route) open();
      else close(true);
    };
    window.addEventListener('hashchange', sync);
    if (location.hash === route) open();
  }
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dialog.addEventListener('click', (e) => {
    const b = e.target.closest('[data-room-action]');
    if (!b || (!media && b.dataset.roomAction !== 'exit')) return;
    switch (b.dataset.roomAction) {
      case 'exit':
        close();
        break;
      case 'scene':
        enterScene();
        break;
      case 'photos':
        setMode('photos');
        break;
      case 'prev':
        showImage(index - 1);
        break;
      case 'next':
        showImage(index + 1);
        break;
      case 'select':
        showImage(Number(b.dataset.index));
        break;
      case 'fit': {
        const whole = photo.classList.toggle('whole');
        b.setAttribute('aria-pressed', String(whole));
        b.querySelector('span').textContent = whole ? '放大看' : '看全图';
        break;
      }
    }
  });
  dialog.addEventListener('keydown', (e) => {
    if (!native && e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (!album.hidden && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault();
      showImage(index + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  photo.addEventListener('pointerdown', (e) => {
    if (e.isPrimary && !e.target.closest('button')) {
      photo.setPointerCapture(e.pointerId);
      touch = [e.clientX, e.clientY];
    }
  });
  photo.addEventListener('pointerup', (e) => {
    if (!touch || !e.isPrimary) return;
    const dx = e.clientX - touch[0],
      dy = e.clientY - touch[1];
    if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) showImage(index + (dx < 0 ? 1 : -1));
    touch = null;
  });
  photo.addEventListener('pointercancel', () => {
    touch = null;
  });
  return {
    open,
    close,
    bindRoute,
    get active() {
      return active();
    },
  };
}
