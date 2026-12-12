import { ANCHORS, STORE_MAP } from '../../漫游源码/src/ops/scenarios.js';
import { NETWORK_NODES, getUniqueEdgePairs, sampleEdgePose } from '../../漫游源码/src/ops/network.js';
import { ENTRIES, environment } from './domain.mjs';
import { segments } from './journey.mjs';
import { btn, iconBtn, pressed } from './icons.mjs';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const points = poly => poly.map(p => p.join(',')).join(' ');
const POLY = (poly, attrs) => `<polyline points="${points(poly)}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${attrs}/>`;
const PAIRS = getUniqueEdgePairs();
const names = ['正弘热店', '首层轻食', '正弘 B1', '科源路面馆', '万达坊', '农科西口', '农科东口', '夜宵酒馆', '关虎屯', '丹尼斯', '国贸热店', '国贸 B1'];
const directions = [[-1,-25],[1,11],[-1,12],[-1,0],[1,0],[-1,-8],[1,-16],[1,17],[1,-11],[1,3],[-1,0],[1,11]];
const color = { red: '#d93025', amber: '#cf7500', green: '#188448', off: '#80868b' };
const roads = [
  [-854,'东风路',39], [-498,'科源路',22], [-235,'农科路',28], [379,'农业路',43],
];
const palette = ['#f0f1ef','#eeefee','#f2f3f2','#eef1f1','#f4f0e8','#e1f1df','#eff0ef'];

// 装饰街坊和地块为示意底图。所有可选门店、门户、路径与顾客位置均按路网米制坐标等比投影。
function blocks(cx, cz, sx, sz) {
  let out = '';
  const minX = Math.floor((cx - sx - 244) / 172), maxX = Math.ceil((cx + sx - 244) / 172);
  const minZ = Math.floor((cz - sz + 854) / 175), maxZ = Math.ceil((cz + sz + 854) / 175);
  for (let i = minX; i < maxX; i++) for (let j = minZ; j < maxZ; j++) {
    const code = Math.abs(i * 53 + j * 17 + i * j * 3);
    const x = Math.round(244 + i * 172 + Math.sin(j * .62 + i) * 12);
    const z = Math.round(-854 + j * 175 + Math.cos(i * .7 + j) * 12);
    const w = 147 + code % 10, h = 149 + code % 9;
    const fill = palette[code % palette.length];
    out += `<g transform="translate(${x + 9} ${z + 9})">
      <rect width="${w}" height="${h}" rx="9" fill="${fill}"/>`;
    if (sx < 1950) {
      const shift = 42 + code % 35, gap = code % 3 ? 6 : 9;
      const cross = 57 + code % 53;
      out += `<path d="M${shift-6} -8v${cross}q0 8 10 8H${w+7} M-6 ${cross+12}h${shift+26}v${h-cross-5}" fill="none" stroke="#fff" stroke-width="${gap}"/>
        <g fill="${code%11===2?'#dfebdd':'#e0e4e4'}" stroke="#dce1e1" stroke-width="1">
        <rect x="8" y="9" width="${shift-22}" height="${cross-15}" rx="3"/>
        <path d="M${shift+4} 8H${w-10}v${cross*.44}h-25v-11H${shift+4}Z"/>
        <rect x="${shift+4}" y="${cross*.55}" width="${w-shift-19}" height="${cross*.34}" rx="3"/>
        <path d="M8 ${cross+22}h${shift+6}V${h-9}H8Z M${shift+36} ${cross+8}H${w-9}V${h-9}H${shift+36}Z"/></g>`;
      if ((code + i * i + j * j * 5) % 11 === 1) out += `<path d="M4 5H${w-9}L${shift} ${h-7}H5Z" fill="#cfead4"/>
        <path d="M9 ${h-22}L${shift+20} 14" fill="none" stroke="#fff" stroke-width="4"/>`;
    }
    out += '</g>';
  }
  return out;
}

function streetPlan(project, layer, bounds, scale) {
  const [cx, cz, sx, sz] = bounds, [ox, oz] = project(0, 0);
  const muted = layer === 'B1';
  const arteries = roads.map(([z, , width]) => POLY([[-2600,z+10],[220,z],[265,z],[2700,z-18]], `stroke="#d5dcdf" stroke-width="${width+4}"`)
    + POLY([[-2600,z+10],[220,z],[265,z],[2700,z-18]], `stroke="white" stroke-width="${width}"`)).join('');
  const center = [[240,-2600],[242,-860],[243,-739],[244,-235],[245,379],[245,650],[239,2600]];
  let crosswalks = '';
  for (const e of PAIRS.filter(e => e.isCrosswalk && e.layer === 'L0')) {
    const [x1,z1] = e.polyline[0], [x2,z2] = e.polyline.at(-1);
    crosswalks += POLY([[Math.max(225,x1),z1],[Math.min(261,x2),z2]], 'stroke="#c3cbd1" stroke-dasharray="3 3" stroke-width="9" stroke-linecap="butt"');
  }
  return `<g transform="translate(${ox} ${oz}) scale(${scale})" opacity="${muted ? '.44' : '1'}">
    ${blocks(cx,cz,sx,sz)}
    <g fill="#cdebcf" stroke="#c4dfc8" stroke-width="1.2">
      <path d="M-75-796H46Q62-790 53-756L13-661H-66Z M319-647h111l-9 116-71-4-37-67Z M34-372l28-55h95l-12 57-52 24-55-6Z"/>
      <path d="M376-183h87v139l-44-10-53-79Z M83 69h93v94H53z M-48 509h103v169h-88Z M304 562l79-18 126 33-65 75H324Z"/>
    </g>
    <g stroke="#dbd6c5" stroke-width="2" fill="#f7e9cb">
      <path d="M72-803H168L201-772V-637L141-612H78L58-645V-768Z"/>
      <path d="M278-808H370V-748L343-697H281Z" fill="#e8e4f4"/>
      <path d="M154-587H203V-523H112V-554H154Z"/>
      <path d="M80-453H188L206-414V-321H140L84-361Z"/>
      <path d="M136-298H209V-255H136Z M290-217H402V-163H302Z"/>
      <path d="M289 213H417V338H291Z M78 463H197V555L170 630H76L37 522Z"/>
    </g>
    ${arteries}${POLY(center, 'stroke="#c2cdd0" stroke-width="46"')}
    ${POLY(center, 'stroke="#fffdf7" stroke-width="42"')}
    ${POLY(center, 'stroke="#c4e1bd" stroke-width="6"')}
    <path d="M-2600 384L242 379 2700 363" stroke="#b5c1ce" stroke-width="22" fill="none"/>
    <path d="M-2600 384L242 379 2700 363" stroke="#edf1f5" stroke-width="17" fill="none"/>
    ${crosswalks}
    </g>
    ${scale > .65 ? venueDetail(ox,oz,scale,muted) : ''}`;
}

// 近景用轻量室内示意图表达换层关系，不添加可通行边或额外门店。
function venueDetail(ox,oz,scale,b1) {
  const local = (x,z,farWest) => `<g transform="translate(${x} ${z})">
    <path d="M-91-64H-28L14-49 33-31V19L15 52H-91z" stroke="#d6dfe8" stroke-width="1.1" fill="${b1?'#edf3fb':'#faf0d9'}"/>
    <path d="M-87-32H6L31-19M-91 2H0L30-2H49M-50-62V49M-5-47V-4L-27 35V50M-88 27H18" fill="none" stroke="white" stroke-width="6" stroke-linejoin="round"/>
    <g fill="${b1?'#dbe8f8':'#efe2c3'}" stroke="${b1?'#c9daee':'#e5d5ac'}" stroke-width=".55">
      <rect x="-43" y="-58" width="13" height="19" rx="1.5"/><rect x="-28" y="-55" width="15" height="16" rx="1.5"/>
      <path d="M1-43 25-30V-26L5-36H1Z"/><rect x="-45" y="-26" width="21" height="20" rx="1.7"/>
      <rect x="-22" y="-26" width="12" height="20" rx="1.7"/><path d="M3-25H7L21-17V-10H3Z"/>
      <path d="M-44 8H-18L-26 22H-44Z"/><path d="M3 7h19v13H-5z"/>
      <rect x="-20" y="33" width="13" height="14" rx="1.5"/><path d="M-4 33H18L11 48H-4Z"/>
    </g>
    <path d="M38 -26h8v35h-8zM36 15h5v14h-5z" fill="#c9e6cc"/>
    <g fill="#b4dcb9"><circle cx="42" cy="-20" r="3"/><circle cx="42" cy="-10" r="3"/><circle cx="42" cy="1" r="3"/></g>
    ${b1 ? `<path d="M-${farWest}-83L-21-41 0 0 30-4" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/>`:''}
  </g>`;
  return `<g transform="translate(${ox} ${oz}) scale(${scale})">
    ${local(175,-735,44)}${local(190,597,22)}
    <g fill="#f4e7cc" stroke="#e8d9b9" stroke-width=".8">
      <path d="M182-309h31v38h-31ZM158-268h55v23h-55ZM285-285h62v35h-62zM277-214h28v37h-28ZM312-215h51v39h-51z"/>
    </g>
    </g>`;
}

function routeArt(route, project, closed, layer, rain, tour) {
  let out = '';
  for (const e of PAIRS) {
    const underground = e.layer !== 'L0';
    if (underground && layer === 'L0' && !closed) continue;
    if (!underground && layer === 'B1') continue;
    const pts = e.polyline.map(p => project(...p));
    if (underground && layer === 'B1') {
      out += POLY(pts, 'stroke="#ffffff" stroke-width="9"') + POLY(pts, 'stroke="#5a8bd4" stroke-width="5"');
      for (const [x, y] of [pts[0], pts.at(-1)])
        out += `<circle cx="${x}" cy="${y}" r="5" fill="white" stroke="#1a73e8" stroke-width="2.5"/>`;
    }
  }
  const parts = segments(route);
  for (const { edge, start, end } of parts) {
    const steps = Math.max(2, Math.ceil((end - start) / 5));
    const pts = Array.from({ length: steps + 1 }, (_, i) => {
      const p = sampleEdgePose(edge, start + (end - start) * i / steps);
      return project(p.x, p.z);
    });
    // openRatio 只有边级占比，按占比示意分色，避免把有雨棚的整条街画成露天。
    const n = Math.round(steps * edge.openRatio);
    const outsideFirst = edge.id.endsWith('_R') !== (edge.pairId === 'E_A01_A03');
    const outside = outsideFirst ? pts.slice(0,n+1) : pts.slice(steps-n);
    const inside = outsideFirst ? pts.slice(n) : pts.slice(0,steps-n+1);
    const tint = rain ? '#c17200' : '#1a73e8';
    out += POLY(pts, 'stroke="white" stroke-width="9"');
    if (inside.length>1) out += POLY(inside, 'stroke="#1a73e8" stroke-width="5"') +
      POLY(inside, 'stroke="#b4d8fe" stroke-dasharray="2 18" stroke-width="2.6" class="flow"');
    if (outside.length>1) out += POLY(outside, `stroke="${tint}" stroke-width="5" stroke-dasharray="7 8" class="flow"`);
    if (tour) {
      const [x, y] = pts.at(-1);
      out += `<circle cx="${x}" cy="${y}" r="5" fill="white" stroke="#1a73e8" stroke-width="3"/>`;
    }
  }
  if (closed) {
    const edge = PAIRS.find(e => e.pairId === 'E_JH_CORRIDOR_B1');
    const [x, y] = project(...edge.polyline[1]), width = Math.max(18, Math.abs(project(...edge.polyline[0])[0] - x));
    const offset = layer === 'L0' && parts.some(p => p.edge.pairId === 'E_A07_CROSS_L0') ? -14 : 0;
    out += `<g class="closure" transform="translate(${x} ${y+offset})"><path d="M-${width} 0H${width}" stroke="#d93025" stroke-width="3" stroke-dasharray="5 4"/>
      <circle r="9" fill="white" stroke="#d93025" stroke-width="2"/><path d="m-3-3 6 6m0-6-6 6" fill="none" stroke="#d93025" stroke-width="2.5" stroke-linecap="round"/></g>`;
  }
  return out;
}

export class StreetMap {
  constructor(root) {
    this.el = root;
    this.base = root.querySelector('#mapBase');
    this.pins = root.querySelector('#pins');
    this.dot = root.querySelector('#you');
    this.tools = document.querySelector('#mapTools');
    this.layer = 'L0';
    this.pointers = new Map();
    this.bind();
    new ResizeObserver(() => this.draw()).observe(this.el);
  }

  set(model, reset = false) {
    this.model = model;
    if (reset) { this.camera = null; this.full = false; }
    this.draw();
  }

  project(x, z) {
    const { cx, cz, scale } = this.cam;
    return [(x - cx) * scale + this.w / 2, (z - cz) * scale + this.h / 2];
  }

  focus() {
    const { route, opts, target } = this.model;
    const start = NETWORK_NODES[ENTRIES[opts.entry].node];
    if (this.full) return { cx: 244, cz: -36, scale: (this.h - 22) / 1910 };
    if (target || route) {
      const coords = segments(route).flatMap(({ edge, start, end }) => {
        const a = sampleEdgePose(edge, start), b = sampleEdgePose(edge, end);
        return [[a.x,a.z],[b.x,b.z]];
      });
      if (!coords.length) coords.push([start.x, start.z]);
      if (target) coords.push([STORE_MAP[target].x, STORE_MAP[target].z]);
      const xs = coords.map(p => p[0]), zs = coords.map(p => p[1]);
      const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...zs), d = Math.max(...zs);
      const scale = clamp(Math.min((this.w - 145) / Math.max(1,b-a), (this.h - 114) / Math.max(1,d-c)), .10, 3.4);
      return { cx: (a+b)/2 + 10 / scale, cz: (c+d)/2 + 5 / scale, scale };
    }
    const south = start.z > 0;
    return { cx: 239, cz: opts.entry === 'jh' ? -246 : south ? 330 : -523,
      scale: Math.max(.18, (this.h - 82) / (south ? 790 : 704)) };
  }

  draw() {
    if (!this.model) return;
    this.w = this.el.clientWidth;
    this.h = this.el.clientHeight - 14;
    if (this.w < 100 || this.h < 55) return;
    this.cam = this.camera || this.focus();
    const { cx, cz, scale } = this.cam;
    const project = this.project.bind(this);
    const { frame, opts, route, target, tour } = this.model;
    const { weather, netState } = environment(opts);
    const closed = netState.jhClosed, b1 = this.layer === 'B1';
    const W = this.w, H = this.h;
    const stores = Object.values(frame.stores);
    const visible = stores.filter(s => {
      const [x, y] = project(s.x,s.z);
      return x >= -5 && x <= W+5 && y >= -7 && y <= H+5 && (!b1 || s.layer === 'B1' || s.id === target);
    });
    let labels = '', art = '', markers = '';
    const cuts = [];
    const hit = (x,y,w,h) => cuts.some(b => Math.abs(b.x-x)*2 < b.w+w+5 && Math.abs(b.y-y)*2 < b.h+h+5);
    const reserve = (x,y,w,h) => cuts.push({ x,y,w,h });
    reserve(W-34,44,59,85);
    reserve(W-29,H-83,49,151);
    if (H<252) reserve(W-42,H-105,77,38);
    reserve(route ? 86:59,H-15,route ? 172:118,34);
    reserve(W-94,H-14,89,25);
    if (closed || b1) { const [x,y] = project(244,-235); reserve(x,y,26,27); }
    const start = this.model.pose || NETWORK_NODES[ENTRIES[opts.entry].node];
    const [mx,my] = project(start.x,start.z);
    reserve(mx,my,27,27);

    const defs = Object.entries(color).map(([key,c]) => `<radialGradient id="heat-${key}">
      <stop offset="0" stop-color="${c}" stop-opacity="${key === 'red' ? '.52' : '.34'}"/>
      <stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('');
    art += streetPlan(project, this.layer, [cx,cz,W/(2*scale)+200,H/(2*scale)+210], scale);
    for (const s of visible) {
      if (!s.open || target && target !== s.id) continue;
      const [x,y] = project(s.x,s.z);
      art += `<circle cx="${x}" cy="${y}" r="${(s.tone === 'red' ? 52 : 38) + Math.min(12,s.queue*2)}" fill="url(#heat-${s.tone})"/>`;
    }
    art += routeArt(route,project,closed,this.layer,weather === 'drizzle',tour);
    const detailed = !this.full && scale > .22;
    const label = (x,y,t,cls='',width=t.length*11+6,h=15) => {
      if (x-width/2<4 || x+width/2>W-4 || y<10 || y>H-10 || hit(x,y,width,h)) return false;
      reserve(x,y,width,h);
      labels += `<text class="mapLabel ${cls}" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central">${t}</text>`;
      return true;
    };
    const compact = W < 360 || this.full;
    const pw = compact ? 94 : 109, ph = compact ? 23 : 26;
    for (const s of visible.sort((a,b) => Number(b.id === target) - Number(a.id === target))) {
      const [x,y] = project(s.x,s.z);
      const i = +s.id.slice(1)-1;
      const [dir, off] = directions[i];
      const selected = s.id === target;
      if ((tour || target && !selected) && !this.full) continue;
      const txt = s.open ? s.wait + '分' : s.upcoming ? '未开' : '停号';
      const desiredY = y + (selected ? -43 : off);
      let box;
      for (let step = 0; step < 8 && !box; step++) {
        for (const sign of [1,-1]) for (const side of [dir,-dir]) {
          const py = clamp(desiredY + step*sign*(ph+4), ph/2+6,H-ph/2-6);
          const boundary = py < 104 || py > H-163 ? W-64 : W-7;
          const px = clamp(x+side*(pw/2 + (selected ? 24 : 19)),pw/2+6,boundary-pw/2);
          if (!box && !hit(px,py,pw,ph) && (this.full || Math.abs(py-y) < 69)) box = [px,py];
        }
      }
      if (!box && !selected) continue;
      const [px,py] = box || [W/2,H/2-23];
      reserve(px,py,pw,ph);
      const tx = px + (px<x ? 1 : -1)*(pw/2 - 9);
      art += `<path d="M${x} ${y}L${tx} ${py}" fill="none" stroke="${color[s.tone]}" opacity=".54" stroke-width="1.35"/>
        <circle cx="${x}" cy="${y}" r="${selected?5:3.5}" stroke="white" stroke-width="1.6" fill="${color[s.tone]}"/>`;
      markers += btn('store', `<strong>${names[i]}</strong><span>${txt}</span>`, `mapPin ${s.tone} ${selected?'dest':''} ${compact?'small':''}`, s.id,
        `style="left:${px}px;top:${py}px;width:${pw}px;height:${ph}px" aria-label="${s.shortName} · ${s.status}"`);
    }

    const feature = (x,z,name,cls='') => {
      const [u,v] = project(x,z);
      for (const [dx,dy] of [[0,0],[0,-18],[0,18],[-29,0],[29,0]]) if (label(u+dx,v+dy,name,cls)) break;
    };
    if (tour && !this.full) {
      tour.points.forEach((stop,i) => {
        const node = NETWORK_NODES[stop.node];
        const [x,y] = project(node.x,node.z);
        const dx = clamp(x,68,W-125);
        const dy = y + (i%2 ? 41 : -41);
        if (dy < 16 || dy > H-16 || hit(dx,dy,112,26)) return;
        reserve(dx,dy,112,26);
        art += `<path d="M${x} ${y}L${dx} ${dy}" stroke="#5084ca" stroke-width="1.3"/>`;
        markers += `<span class="tourLabel" style="left:${dx}px;top:${dy}px"><b>${i+1}</b>${stop.name}</span>`;
      });
    }
    if (b1) {
      feature(170,-787,'正弘 B1 · C 口','subway');
      feature(238,-305,closed?'J/H 地下封控 · 假设':'J/H 地下通道','subway');
      feature(180,536,'国贸 B1 · 直梯','subway');
      feature(202,-680,'广场 ⇅ B1','subway');
      feature(244,-172,'H ⇅   ⇅ J','subway');
      feature(180,674,'首层 ⇅ B1','subway');
      if (scale > 1) {
        feature(210,-756,'正弘城广场','mall');
        feature(183,-705,'B1 暖食街','subway');
        feature(204,-723,'⇅ 直梯','subway');
        feature(157,-769,'东风路站厅','subway');
        feature(203,613,'国贸首层','mall');
        feature(175,580,'B1 接待厅','subway');
      }
    } else {
      feature(347,-733,'交行钟楼','landmark');
      if (scale > 1) {
        feature(167,-762,'正弘城 · 内街','mall');
        feature(200,-706,'正弘城广场','mall');
        feature(196,-755,'首层 ⇅ B1','subway');
        feature(199,586,'国贸 360 广场','mall');
        feature(313,-255,'农科路东段','landmark');
        feature(219,-262,'关虎屯 H 口','subway');
      }
      feature(104,-658,'正弘城','mall');
      feature(244,-235,'关虎屯 J/H','subway');
      feature(155,502,'国贸 360','mall');
      feature(372,260,'丹尼斯花园店','mall');
      for (const a of ANCHORS.filter(a => ['A01','A05','A09','A12'].includes(a.id))) {
        const [x,y] = project(a.x,a.z);
        const name = {A01:'东风路 F 口', A05:'东风路 B 口', A09:'关虎屯 A 口', A12:'关虎屯 C 口'}[a.id];
        if (Math.abs(x-W/2) > W/2 || y<0 || y>H) continue;
        for (const [dx,dy] of [[-26,-6],[40,-11],[-20,-23],[10,19]]) if (label(x+dx,y+dy,name,'subway',63,15)) break;
      }
    }
    if (detailed && !b1) {
      for (const [z, name] of roads) {
        const y = project(0,z)[1];
        for (const x of [W*.13,W*.76,W*.52]) if (label(x, y, z === 379 ? '农业路高架 +7.15m' : name,'road',z === 379 ? 96 : 43)) break;
      }
      const x = project(244,0)[0];
      for (const y of [H*.45,H*.64,H*.76,H*.34]) {
        if (x>10 && x<W-66 && !hit(x,y,12,50)) {
          labels += `<text class="mapLabel road" letter-spacing="3" transform="translate(${x} ${y})" writing-mode="tb" text-anchor="middle">花园路</text>`;
          break;
        }
      }
    }
    this.base.innerHTML = `<svg width="100%" height="100%" aria-hidden="true"><defs>${defs}</defs>${art}${labels}</svg>`;
    this.pins.innerHTML = markers;
    this.moveDot(start);
    const scaleM = [10,20,50,100,200,500].find(v => v*scale >= 35) || 500;
    this.tools.innerHTML = `<div class="layerSwitch">
      ${btn('layer','L0 地面','', 'L0', pressed(!b1))}${btn('layer','B1 地下','', 'B1', pressed(b1))}
      </div><div class="mapButtons"><div class="zoomSet">${iconBtn('zoom','plus','放大','','1')}${iconBtn('zoom','minus','缩小','','-1')}</div>
      ${iconBtn('overview','full',this.full?'回到附近':'全览 1.91 km 走廊',this.full?'on':'')}
      ${iconBtn('locate','gps','复位地图','locate')}</div>
      <div class="mapKey">${route ? `<i></i>避雨 <i class="open"></i>露天 · ${b1?'B1':'路线'}示意` :
        b1 ? '⇅ 换层 · B1 示意' : '商圈示意 · 1.91 km'}</div>
      <div class="scale" style="width:${scaleM*scale}px">${scaleM} m</div>`;
  }

  moveDot(pose) {
    if (!this.cam || !pose) return;
    const [x, y] = this.project(pose.x,pose.z);
    this.dot.style.transform = `translate(${x}px, ${y}px)`;
    this.model.pose = pose;
  }

  zoom(factor, u = this.w/2, v = this.h/2) {
    const { cx, cz, scale } = this.cam;
    const next = clamp(scale * factor, .125, 5);
    this.camera = { cx: cx+(u-this.w/2)*(1/scale-1/next), cz: cz+(v-this.h/2)*(1/scale-1/next), scale: next };
    this.full = false;
    this.draw();
  }

  pan(dx,dz) {
    const { cx,cz,scale } = this.cam;
    this.camera = { cx: clamp(cx-dx/scale,-230,710), cz: clamp(cz-dz/scale,-970,935), scale };
    this.full = false;
    this.draw();
  }

  bind() {
    const el = this.el;
    el.addEventListener('wheel', e => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      this.zoom(e.deltaY < 0 ? 1.2 : 1/1.2,e.clientX-rect.left,e.clientY-rect.top);
    }, { passive: false });
    el.addEventListener('keydown', e => {
      const delta = { ArrowLeft:[30,0], ArrowRight:[-30,0], ArrowUp:[0,30], ArrowDown:[0,-30] }[e.key];
      if (delta) { e.preventDefault(); this.pan(...delta); }
    });
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId,[e.clientX,e.clientY]);
    });
    el.addEventListener('pointermove', e => {
      const old = this.pointers.get(e.pointerId);
      if (!old) return;
      this.pointers.set(e.pointerId,[e.clientX,e.clientY]);
      if (this.pointers.size === 2) {
        const [x,y] = [...this.pointers].find(([id]) => id !== e.pointerId)[1];
        this.zoom(clamp(Math.hypot(e.clientX-x,e.clientY-y)/Math.max(1,Math.hypot(old[0]-x,old[1]-y)),.85,1.18));
      } else this.pan(e.clientX-old[0],e.clientY-old[1]);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture'])
      el.addEventListener(event, e => this.pointers.delete(e.pointerId));
  }
}
