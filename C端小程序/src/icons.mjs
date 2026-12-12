const shapes = {
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  photos: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m3 17 5-4 3 2 5-6 5 6"/>',
  pin: '<path d="M20 10c0 5.5-8 12-8 12S4 15.5 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  rain: '<path d="M5 15a4.4 4.4 0 0 1-.5-8.5A6.5 6.5 0 0 1 17 7a4.1 4.1 0 1 1 1.5 8H17m-8-2-1.5 4M14 13l-2.5 7m5-2-1 3m-10-1-.5 1"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon: '<path d="M20.7 14.8A9 9 0 0 1 9.2 3.3a9 9 0 1 0 11.5 11.5ZM17 3v6m-3-3h6"/>',
  closed: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.8 9 8 11 4.2-2 8-6 8-11V5Z"/><path d="m8.5 12 2.3 2.3 4.9-5"/>',
  panels: '<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="M10 4v16"/>',
  phone: '<rect x="5.5" y="2" width="13" height="20" rx="3"/><path d="M11 18.5h2"/>',
  reset: '<path d="M3 5v6h6M3.6 10a8.5 8.5 0 1 1 1.8 8"/>',
  scan: '<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M3 12h18m-14-4h10M7 16h7"/>',
  train: '<rect x="5" y="3" width="14" height="15" rx="4"/><path d="M5 11h14M12 4v7m-4 7-2 3m10-3 2 3M9 15h.1m5.9 0h.1"/>',
  building: '<path d="M4 21V5l10-3v19M14 9h6v12M2 21h20M8 8h2m-2 4h2m-2 4h2m6-3h1m-1 4h1"/>',
  ticket: '<path d="M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3"/>',
  layers: '<path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  gps: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  spark: '<path d="M10 4c.9 5.7 2.4 7.2 8 8.3-5.6.9-7.1 2.6-8 8.2-.9-5.6-2.4-7.3-8-8.2C7.6 11.2 9.1 9.7 10 4Z" fill="currentColor" stroke="none"/><path d="M19 2v6m-3-3h6m-3 12v4m-2-2h4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  walk: '<circle cx="14" cy="4" r="1.8"/><path d="m7 22 3-6 2-8-5 3-1 3m6-6 3.5 4H19M11 14l4 2 2 6"/>',
  umbrella: '<path d="M2 12a10 9 0 0 1 20 0c-2-2-4.5-2-6.6 0a4.6 4.6 0 0 0-6.8 0A4.5 4.5 0 0 0 2 12ZM12 11v8a2 2 0 0 1-4 0m4-17v1"/>',
  filter: '<path d="M3 6h18M6 12h12M9 18h6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  forward: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
  food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-3 1-5 5-5 10h5"/>',
  coffee: '<path d="M4 8h13v5a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6zM17 9h1.5a3 3 0 0 1 0 6H17M7 2v2m4-2v2m4-2v2M3 22h16"/>',
  soup: '<path d="M2 12h20c0 5-4 8-10 8S2 17 2 12Zm7 10h6M7 3c-3 3 3 3 0 6m5-7c-3 3 3 4 0 7m5-6c-3 3 3 3 0 6"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v9h14v-9M12 8v13M12 8C1 8 6-3 12 8c6-11 11 0 0 0Z"/>',
  bell: '<path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM9 20a4 4 0 0 0 6 0"/>',
  bolt: '<path d="M14 2 4 14h7l-1 8 10-13h-7z"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  route: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M8 6h9a3 3 0 1 1 0 6H7a3 3 0 1 0 0 6h9"/>',
  chart: '<path d="M3 20h18M6 16v-4m6 4V4m6 12V8"/>',
  swap: '<path d="M3 6h3c6 0 6 12 12 12h3m-4-4 4 4-4 4M3 18h3c2 0 3-1.5 4-3M14 9c1-2 2-3 4-3h3m-4-4 4 4-4 4"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3.5"/>',
  play: '<path d="m6 4 13 8-13 8Z" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.2"/>',
  nav: '<path d="m4 11 16-7-7 16-2-7z" fill="currentColor"/>',
  leave: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
  more: '<path d="M5 12h.1m6.9 0h.1m6.9 0h.1" stroke-width="3.6"/>',
};
export function icon(name, size = 16) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
}
export const logo = `<svg class="logo" width="26" height="28" viewBox="0 0 28 30" fill="none" aria-hidden="true">
<path d="M14 29C11 25.5 2.5 18.8 2.5 12A11.5 11.5 0 0 1 14 .5v7A4.5 4.5 0 0 0 9.5 12C9.5 15.5 14 18.5 14 18.5Z" fill="#1a73e8"/>
<path d="M14 .5A11.5 11.5 0 0 1 25.5 12h-7A4.5 4.5 0 0 0 14 7.5Z" fill="#fbbc04"/>
<path d="M25.5 12c0 6.8-8.5 13.5-11.5 17V18.5s4.5-3 4.5-6.5Z" fill="#34a853"/><circle cx="14" cy="12" r="2.5" fill="#ea4335"/></svg>`;

export const pill = (text, tone = '') => `<span class="badge ${tone}">${text}</span>`;
export const btn = (action, content, cls = '', val = '', attrs = '') =>
  `<button type="button" class="${cls}" data-act="${action}" data-val="${val}" ${attrs}>${content}</button>`;
export const iconBtn = (action, glyph, name, cls = '', val = '') =>
  btn(action, icon(glyph, 18), 'ib ' + cls, val, `aria-label="${name}" title="${name}"`);
export const pressed = on => `aria-pressed="${on}"`;
