let loadPromise = null;
let loadedData = null;

function decodeBase64Bytes(b64) {
  if (typeof Uint8Array.fromBase64 === 'function') {
    return Uint8Array.fromBase64(b64);
  }
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function decodeFringeGroup(view, cursor, endOffset) {
  if (cursor.pos + 4 > endOffset) throw new Error('Truncated TFCX fringe header');
  const count = view.getUint32(cursor.pos, true);
  cursor.pos += 4;
  const out = new Array(count);
  for (let i = 0; i < count; i++) {
    if (cursor.pos + 4 > endOffset) throw new Error('Truncated TFCX polyline header');
    const metric = view.getUint16(cursor.pos, true) / 10;
    const ptLen = view.getUint16(cursor.pos + 2, true);
    cursor.pos += 4;
    if (cursor.pos + ptLen * 4 > endOffset) throw new Error('Truncated TFCX polyline points');
    const pts = new Array(ptLen);
    if (ptLen > 0) {
      let x = view.getInt16(cursor.pos, true);
      let z = view.getInt16(cursor.pos + 2, true);
      cursor.pos += 4;
      pts[0] = [x / 10, z / 10];
      for (let j = 1; j < ptLen; j++) {
        x += view.getInt16(cursor.pos, true);
        z += view.getInt16(cursor.pos + 2, true);
        cursor.pos += 4;
        pts[j] = [x / 10, z / 10];
      }
    }
    out[i] = [metric, pts];
  }
  return out;
}

function decodeTFCX(buf) {
  if (buf.byteLength < 20) throw new Error('Invalid TFCX buffer: too short');
  const view = new DataView(buf);
  const magic = view.getUint32(0, true);
  if (magic !== 0x54464358) {
    throw new Error('Invalid TFCX magic: 0x' + magic.toString(16));
  }
  const ringsLen = view.getUint32(4, true);
  const rgbLen = view.getUint32(8, true);
  const emitLen = view.getUint32(12, true);
  const fringeLen = view.getUint32(16, true);
  const total = 20 + ringsLen + rgbLen + emitLen + fringeLen;
  if (total !== buf.byteLength) {
    throw new Error(`TFCX length mismatch: expected ${total}, got ${buf.byteLength}`);
  }
  const rgbOffset = 20 + ringsLen;
  const emitOffset = rgbOffset + rgbLen;
  const fringeOffset = emitOffset + emitLen;
  const rings = new Uint8Array(buf.slice(20, rgbOffset));
  const groundRgbUrl = URL.createObjectURL(
    new Blob([new Uint8Array(buf, rgbOffset, rgbLen)], { type: 'image/webp' }),
  );
  const groundEmitUrl = URL.createObjectURL(
    new Blob([new Uint8Array(buf, emitOffset, emitLen)], { type: 'image/webp' }),
  );
  const cursor = { pos: fringeOffset };
  const fringeBuildings = decodeFringeGroup(view, cursor, total);
  const fringeWays = decodeFringeGroup(view, cursor, total);
  if (cursor.pos !== total) {
    throw new Error('Trailing bytes in TFCX fringe payload');
  }
  return { rings, groundRgbUrl, groundEmitUrl, fringeBuildings, fringeWays };
}

async function loadContextInternal() {
  if (document.readyState === 'loading') {
    await (
      window.__twinPreload?.domReady ??
      new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }))
    );
  }
  const el = document.getElementById('contextData');
  if (!el) throw new Error('Missing payload element #contextData');
  const compression = el.dataset.compression || '';
  const b64 = el.textContent.trim();
  el.textContent = '';
  el.remove();
  const rawBytes = decodeBase64Bytes(b64);
  const buf =
    compression === 'gzip'
      ? await new Response(
          new Blob([rawBytes]).stream().pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer()
      : rawBytes.buffer.slice(rawBytes.byteOffset, rawBytes.byteOffset + rawBytes.byteLength);
  loadedData = decodeTFCX(buf);
  return loadedData;
}

/**
 * Singleton async loader for the deferred static context (#contextData TFCX payload).
 */
export function loadContextData() {
  if (loadedData) return Promise.resolve(loadedData);
  if (!loadPromise) {
    loadPromise = loadContextInternal().catch((err) => {
      loadPromise = null;
      throw err;
    });
  }
  return loadPromise;
}

/**
 * Returns already-loaded static context data synchronously, or null if not yet loaded.
 */
export function getContextDataSync() {
  return loadedData;
}
