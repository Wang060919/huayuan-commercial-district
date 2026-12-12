// QR Code Model 2, version 1-L / byte mode / mask 0. 只编码本地 LIVE_ 桌位令牌，无外部链接。
function multiply(x, y) {
  let out = 0;
  for (; y; y >>= 1) {
    if (y & 1) out ^= x;
    x = (x << 1) ^ (x & 128 ? 0x11d : 0);
  }
  return out;
}

function codewords(token) {
  const bytes = new TextEncoder().encode(token);
  if (bytes.length > 17) throw Error('超出版本 1-L 令牌容量');
  const data = [0x40 | (bytes.length >> 4), (bytes.length & 15) << 4];
  for (const x of bytes) {
    data[data.length - 1] |= x >> 4;
    data.push((x & 15) << 4);
  }
  for (let i = 0; data.length < 19; i++) data.push(i % 2 ? 0x11 : 0xec);
  let generator = [1];
  for (let i = 0; i < 7; i++) {
    const next = [...generator, 0];
    generator.forEach((v, j) => { next[j + 1] ^= multiply(v, 1 << i); });
    generator = next;
  }
  const check = [...data, ...Array(7).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = check[i];
    generator.forEach((v, j) => { check[i + j] ^= multiply(lead, v); });
  }
  return data.concat(check.slice(19));
}

export function qrMatrix(token) {
  const grid = Array.from({ length: 21 }, () => Array(21).fill(null));
  for (const [cx, cy] of [[3, 3], [3, 17], [17, 3]]) {
    for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
      const x = cx + i, y = cy + j;
      if (x >= 0 && x < 21 && y >= 0 && y < 21)
        grid[y][x] = [0, 1, 3].includes(Math.max(Math.abs(i), Math.abs(j)));
    }
  }
  for (let i = 8; i < 13; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  const format = i => Boolean(0x77c4 & (1 << i));
  for (let i = 0; i < 15; i++) {
    if (i < 8) grid[8][20 - i] = format(i);
    else grid[6 + i][8] = format(i);
    if (i < 8) grid[i < 6 ? i : i + 1][8] = format(i);
    else grid[8][i === 8 ? 7 : 14 - i] = format(i);
  }
  grid[13][8] = true;
  const data = codewords(token);
  let k = 0, up = true;
  for (let col = 20; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < 21; i++) {
      const y = up ? 20 - i : i;
      for (let x = col; x >= col - 1; x--) if (grid[y][x] == null) {
        grid[y][x] = Boolean(data[k >> 3] & (128 >> (k & 7))) !== ((x + y) % 2 === 0);
        k++;
      }
    }
    up = !up;
  }
  return grid;
}

export function qrSvg(token) {
  let path = '';
  qrMatrix(token).forEach((row, y) => row.forEach((on, x) => {
    if (on) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  }));
  return `<svg class="qr" viewBox="0 0 29 29" shape-rendering="crispEdges" role="img" aria-label="模拟核销二维码 ${token}"><rect width="29" height="29" fill="white"/><path fill="#202124" d="${path}"/></svg>`;
}
