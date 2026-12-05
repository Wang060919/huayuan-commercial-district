/**
 * @fileoverview 花园路商圈分层（L0 地面 / B1 地下示意 / TRANSFER 门户）有向步行路网与地面高程采样。
 * 所有边保存米制长度、折线坐标、遮蔽率、信号等灯时间、无障碍属性及核验状态。
 */

import { ANCHOR_MAP } from './scenarios.js';

/**
 * 与 street-life.js 一致的底座地面高度采样（L0 地面 ~0.79-0.84m，B1 层固定 -3.8m）。
 */
export function groundYAt(x, z, layer = 'L0') {
  if (layer === 'B1') return -3.8;
  const smoothstep = (edge0, edge1, v) => {
    const t = Math.max(0, Math.min(1, (v - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };
  const outside = Math.max(Math.abs(x) - 374.8, Math.abs(z) - 954.1);
  const h = 0.82 - 0.94 * smoothstep(-2.5, 3, outside);
  if (x < 228 || x > 258 || z > -848.8 || z < -919.5) return h;
  const t = (Math.abs(z) - 848.8) / 70.7;
  return h + 0.83 * Math.sin(Math.PI * t) ** 2;
}

/** 路网节点全集（含 14 主空间锚点及显式分层/过街门户节点） */
export const NETWORK_NODES = {
  A01: { id: 'A01', anchorId: 'A01', label: '东风路站 F 口', x: 131.462, z: -818.826, layer: 'L0' },
  A02: { id: 'A02', anchorId: 'A02', label: '正弘城入口广场', x: 205, z: -739, layer: 'L0' },
  A03: { id: 'A03', anchorId: 'A03', label: '东风路站 C 口 / 正弘城 B1', x: 175, z: -735, layer: 'B1' },
  A04: { id: 'A04', anchorId: 'A04', label: '交行钟楼街角', x: 276, z: -735, layer: 'L0' },
  A05: { id: 'A05', anchorId: 'A05', label: '科源路口 / 东风路站 B 口', x: 215, z: -498, layer: 'L0' },
  A06: { id: 'A06', anchorId: 'A06', label: '万达坊沿街候位点', x: 224, z: -355, layer: 'L0' },
  A07W: { id: 'A07W', anchorId: 'A07', label: '农科路花园路口西侧 (L0)', x: 222, z: -235, layer: 'L0' },
  A07E: { id: 'A07E', anchorId: 'A07', label: '农科路花园路口东侧 (L0)', x: 267, z: -235, layer: 'L0' },
  A07W_B1: { id: 'A07W_B1', anchorId: 'A07', label: '关虎屯站 H 口地下门户 (B1)', x: 222, z: -235, layer: 'B1' },
  A07E_B1: { id: 'A07E_B1', anchorId: 'A07', label: '关虎屯站 J 口地下门户 (B1)', x: 267, z: -235, layer: 'B1' },
  A08: { id: 'A08', anchorId: 'A08', label: '农科路东段宵夜节点', x: 325, z: -230, layer: 'L0' },
  A09: { id: 'A09', anchorId: 'A09', label: '关虎屯站 A 口', x: 268.465, z: 171.234, layer: 'L0' },
  A10: { id: 'A10', anchorId: 'A10', label: '丹尼斯花园店沿街入口', x: 282, z: 300, layer: 'L0' },
  A11: { id: 'A11', anchorId: 'A11', label: '农业路桥下西侧地面 (L0)', x: 223, z: 379, layer: 'L0' },
  A11E: { id: 'A11E', anchorId: 'A11', label: '农业路桥下东侧地面 (L0)', x: 266, z: 379, layer: 'L0' },
  A12: { id: 'A12', anchorId: 'A12', label: '关虎屯站 C 口', x: 224, z: 345, layer: 'L0' },
  A13: { id: 'A13', anchorId: 'A13', label: '国贸 360 街角广场', x: 195, z: 609, layer: 'L0' },
  A13E: { id: 'A13E', anchorId: 'A13', label: '花园路南段东侧过街口', x: 265, z: 609, layer: 'L0' },
  A14: { id: 'A14', anchorId: 'A14', label: '国贸 360 首层 / B1 接待', x: 190, z: 597, layer: 'B1' },
};

function polylineLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return Math.max(1, Math.round(len * 10) / 10);
}

function makeBidirectionalEdges(specs) {
  const edges = [];
  for (const s of specs) {
    const lengthM = s.lengthM ?? polylineLength(s.polyline);
    const revPolyline = [...s.polyline].reverse();
    edges.push({
      id: `${s.id}_F`,
      pairId: s.id,
      from: s.from,
      to: s.to,
      layer: s.layer,
      polyline: s.polyline,
      lengthM,
      shelterType: s.shelterType,
      openRatio: s.openRatio,
      hasStairs: Boolean(s.hasStairs),
      accessible: s.accessible !== false,
      signalWaitSec: s.signalWaitSec ?? 0,
      transferSec: s.transferSec ?? 0,
      closeableBy: s.closeableBy ?? null,
      verified: s.verified !== false,
      isCrosswalk: Boolean(s.isCrosswalk),
      provenance: s.provenance ?? '米制路网',
    });
    edges.push({
      id: `${s.id}_R`,
      pairId: s.id,
      from: s.to,
      to: s.from,
      layer: s.layer,
      polyline: revPolyline,
      lengthM,
      shelterType: s.shelterType,
      openRatio: s.openRatio,
      hasStairs: Boolean(s.hasStairs),
      accessible: s.accessible !== false,
      signalWaitSec: s.signalWaitSec ?? 0,
      transferSec: s.transferSec ?? 0,
      closeableBy: s.closeableBy ?? null,
      verified: s.verified !== false,
      isCrosswalk: Boolean(s.isCrosswalk),
      provenance: s.provenance ?? '米制路网',
    });
  }
  return edges;
}

const EDGE_SPECS = [
  // 北核：东风路站 F 口 <-> 正弘城
  {
    id: 'E_A01_A02',
    from: 'A01',
    to: 'A02',
    layer: 'L0',
    polyline: [[131.462, -818.826], [186, -774], [205, -739]],
    shelterType: 'canopy',
    openRatio: 0.78,
    signalWaitSec: 14,
    verified: true,
    provenance: '东风路站 F 口至正弘广场地面步道（源码锚点）',
  },
  // 东风路地铁站地下通道 F -> C/B1
  {
    id: 'E_A01_A03',
    from: 'A01',
    to: 'A03',
    layer: 'TRANSFER',
    polyline: [[131.462, -818.826], [154, -772], [175, -735]],
    lengthM: 112,
    shelterType: 'indoor',
    openRatio: 0.12,
    hasStairs: false,
    accessible: true,
    transferSec: 36,
    verified: false,
    provenance: '东风路站 F 口至 C 口地下站厅换乘（公开资料示意）',
  },
  // 正弘城入口广场 <-> 正弘 B1（无障碍直梯+扶梯，0 露天）
  {
    id: 'E_A02_A03',
    from: 'A02',
    to: 'A03',
    layer: 'TRANSFER',
    polyline: [[205, -739], [190, -737], [175, -735]],
    lengthM: 58,
    shelterType: 'indoor',
    openRatio: 0,
    hasStairs: false,
    accessible: true,
    transferSec: 28,
    verified: false,
    provenance: '正弘城入口与 B1 / 地铁 C 口竖向换层（公开资料示意）',
  },
  // 正弘广场 <-> 交行钟楼街角（斑马线）
  {
    id: 'E_A02_A04',
    from: 'A02',
    to: 'A04',
    layer: 'L0',
    polyline: [[205, -739], [225, -739], [262, -737], [276, -735]],
    shelterType: 'open',
    openRatio: 1.0,
    signalWaitSec: 36,
    isCrosswalk: true,
    verified: true,
    provenance: '花园路×东风路口地面人行横道',
  },
  // 花园路西侧步道：正弘城 -> 科源路/B 口（部分雨棚/廊下遮蔽）
  {
    id: 'E_A02_A05',
    from: 'A02',
    to: 'A05',
    layer: 'L0',
    polyline: [[205, -739], [218, -708], [218, -566], [215, -498]],
    shelterType: 'arcade',
    openRatio: 0.42,
    signalWaitSec: 16,
    verified: true,
    provenance: '花园路西侧正弘裙房外廊至科源路口步道',
  },
  // 科源路/B 口 <-> 万达坊沿街
  {
    id: 'E_A05_A06',
    from: 'A05',
    to: 'A06',
    layer: 'L0',
    polyline: [[215, -498], [220, -425], [224, -355]],
    shelterType: 'canopy',
    openRatio: 0.56,
    signalWaitSec: 12,
    verified: true,
    provenance: '花园路西侧科源路至万达坊沿街步道',
  },
  // 万达坊 <-> 农科路西口
  {
    id: 'E_A06_A07W',
    from: 'A06',
    to: 'A07W',
    layer: 'L0',
    polyline: [[224, -355], [223, -295], [222, -235]],
    shelterType: 'canopy',
    openRatio: 0.72,
    signalWaitSec: 14,
    verified: true,
    provenance: '万达坊至农科路口西侧步道',
  },
  // 农科路口地面过街（露天斑马线）
  {
    id: 'E_A07_CROSS_L0',
    from: 'A07W',
    to: 'A07E',
    layer: 'L0',
    polyline: [[222, -235], [244, -235], [267, -235]],
    shelterType: 'open',
    openRatio: 1.0,
    signalWaitSec: 34,
    isCrosswalk: true,
    verified: true,
    provenance: '农科路×花园路口地面斑马线',
  },
  // 关虎屯站 J/H 地下过街通道（18:50 封控假设 & 现场未核验开关受控边）
  {
    id: 'E_JH_PORTAL_W',
    from: 'A07W',
    to: 'A07W_B1',
    layer: 'TRANSFER',
    polyline: [[222, -235], [222, -235]],
    lengthM: 22,
    shelterType: 'indoor',
    openRatio: 0,
    hasStairs: true,
    accessible: false,
    transferSec: 26,
    closeableBy: 'jhClosure',
    verified: false,
    provenance: '关虎屯 H 口台阶换层（需现场复核位置与开放状态）',
  },
  {
    id: 'E_JH_CORRIDOR_B1',
    from: 'A07W_B1',
    to: 'A07E_B1',
    layer: 'B1',
    polyline: [[222, -235], [244, -235], [267, -235]],
    lengthM: 52,
    shelterType: 'indoor',
    openRatio: 0,
    hasStairs: false,
    accessible: false,
    transferSec: 10,
    closeableBy: 'jhClosure',
    verified: false,
    provenance: '关虎屯站 J/H 过街通道 B1 示意（锚定维修公告，18:50 假设封控）',
  },
  {
    id: 'E_JH_PORTAL_E',
    from: 'A07E_B1',
    to: 'A07E',
    layer: 'TRANSFER',
    polyline: [[267, -235], [267, -235]],
    lengthM: 22,
    shelterType: 'indoor',
    openRatio: 0,
    hasStairs: true,
    accessible: false,
    transferSec: 26,
    closeableBy: 'jhClosure',
    verified: false,
    provenance: '关虎屯 J 口台阶换层（需现场复核）',
  },
  // 农科路东口 <-> 农科路东段宵夜街区（完全露天餐饮街）
  {
    id: 'E_A07E_A08',
    from: 'A07E',
    to: 'A08',
    layer: 'L0',
    polyline: [[267, -235], [295, -233], [325, -230]],
    shelterType: 'open',
    openRatio: 1.0,
    signalWaitSec: 6,
    verified: true,
    provenance: '农科路东段露天夜间商业街步行道',
  },
  // 花园路东侧北段：交行钟楼 <-> 农科路口东侧
  {
    id: 'E_A04_A07E',
    from: 'A04',
    to: 'A07E',
    layer: 'L0',
    polyline: [[276, -735], [269, -560], [267, -380], [267, -235]],
    shelterType: 'open',
    openRatio: 0.88,
    signalWaitSec: 22,
    verified: true,
    provenance: '花园路东侧北段人行步道',
  },
  // 花园路东侧中段：农科路东侧 <-> 关虎屯 A 口
  {
    id: 'E_A07E_A09',
    from: 'A07E',
    to: 'A09',
    layer: 'L0',
    polyline: [[267, -235], [268, -40], [268.465, 171.234]],
    shelterType: 'open',
    openRatio: 0.86,
    signalWaitSec: 18,
    verified: true,
    provenance: '花园路东侧中段人行步道',
  },
  // 关虎屯 A 口 <-> 丹尼斯花园店
  {
    id: 'E_A09_A10',
    from: 'A09',
    to: 'A10',
    layer: 'L0',
    polyline: [[268.465, 171.234], [274, 236], [282, 300]],
    shelterType: 'canopy',
    openRatio: 0.78,
    signalWaitSec: 8,
    verified: true,
    provenance: '关虎屯 A 口至丹尼斯花园店沿街步道',
  },
  // 丹尼斯花园店 <-> 农业路高架桥下东侧
  {
    id: 'E_A10_A11E',
    from: 'A10',
    to: 'A11E',
    layer: 'L0',
    polyline: [[282, 300], [270, 342], [266, 379]],
    shelterType: 'open',
    openRatio: 0.85,
    signalWaitSec: 12,
    verified: true,
    provenance: '农业路北侧丹尼斯至桥下东侧过街口',
  },
  // 花园路西侧中段：农科路西口 <-> 关虎屯 C 口
  {
    id: 'E_A07W_A12',
    from: 'A07W',
    to: 'A12',
    layer: 'L0',
    polyline: [[222, -235], [223, 0], [224, 180], [224, 345]],
    shelterType: 'open',
    openRatio: 0.84,
    signalWaitSec: 20,
    verified: true,
    provenance: '花园路西侧中段人行步道',
  },
  // 关虎屯 C 口 <-> 农业路桥下西侧
  {
    id: 'E_A12_A11',
    from: 'A12',
    to: 'A11',
    layer: 'L0',
    polyline: [[224, 345], [223.5, 362], [223, 379]],
    shelterType: 'canopy',
    openRatio: 0.6,
    signalWaitSec: 8,
    verified: true,
    provenance: '关虎屯 C 口至农业路桥下西侧接续步道',
  },
  // 农业路高架桥下地面东西过街（L0 桥下，高架桥面 y=7.15m 严格隔离不连步行边）
  {
    id: 'E_A11_CROSS_L0',
    from: 'A11',
    to: 'A11E',
    layer: 'L0',
    polyline: [[223, 379], [244.5, 379], [266, 379]],
    shelterType: 'arcade',
    openRatio: 0.45,
    signalWaitSec: 42,
    isCrosswalk: true,
    closeableBy: 'nongyeGround',
    verified: true,
    provenance: '农业路高架桥下 L0 地面斑马线（与桥面机动车隔离）',
  },
  // 农业路桥下西侧 <-> 国贸 360 街角广场
  {
    id: 'E_A11_A13',
    from: 'A11',
    to: 'A13',
    layer: 'L0',
    polyline: [[223, 379], [218, 492], [202, 578], [195, 609]],
    shelterType: 'canopy',
    openRatio: 0.74,
    signalWaitSec: 18,
    verified: true,
    provenance: '花园路西侧南段至国贸 360 沿街步道',
  },
  // 农业路桥下东侧 <-> 花园路南段东侧
  {
    id: 'E_A11E_A13E',
    from: 'A11E',
    to: 'A13E',
    layer: 'L0',
    polyline: [[266, 379], [263, 495], [265, 609]],
    shelterType: 'open',
    openRatio: 0.85,
    signalWaitSec: 18,
    verified: true,
    provenance: '花园路东侧南段人行步道',
  },
  // 国贸 360 街角 <-> 南段东侧过街口
  {
    id: 'E_A13_CROSS_L0',
    from: 'A13',
    to: 'A13E',
    layer: 'L0',
    polyline: [[195, 609], [232, 609], [265, 609]],
    shelterType: 'open',
    openRatio: 1.0,
    signalWaitSec: 34,
    isCrosswalk: true,
    verified: true,
    provenance: '国贸 360 南段花园路斑马线',
  },
  // 国贸 360 街角广场 <-> 国贸首层/B1（无障碍直梯/扶梯，0 露天）
  {
    id: 'E_A13_A14',
    from: 'A13',
    to: 'A14',
    layer: 'TRANSFER',
    polyline: [[195, 609], [192.5, 603], [190, 597]],
    lengthM: 34,
    shelterType: 'indoor',
    openRatio: 0,
    hasStairs: false,
    accessible: true,
    transferSec: 24,
    verified: true,
    provenance: '国贸 360 街角入口至首层/B1 接待厅室内换层',
  },
];

export const NETWORK_EDGES = makeBidirectionalEdges(EDGE_SPECS);
export const EDGE_MAP = Object.fromEntries(NETWORK_EDGES.map((e) => [e.id, e]));

/** 按起点索引的出边邻接表 */
export const ADJACENCY = (() => {
  const map = {};
  for (const id of Object.keys(NETWORK_NODES)) map[id] = [];
  for (const edge of NETWORK_EDGES) {
    map[edge.from].push(edge);
  }
  return map;
})();

/**
 * 判断某条边在当前路网控制状态（核验模式 + 动态事件）下是否开放。
 * fieldVerifiedOnly=true 时默认禁用所有未实地核验边（如 J/H 过街通道）。
 */
export function isEdgeOpen(edge, netState = {}) {
  if (netState.fieldVerifiedOnly && !edge.verified) return false;
  if (edge.closeableBy === 'jhClosure' && netState.jhClosed) return false;
  if (edge.closeableBy === 'nongyeGround' && netState.nongyeClosed) return false;
  return true;
}

/**
 * 沿边的折线按累计米制距离采样三维位置与朝向。
 * @param {object} edge 路网边
 * @param {number} distM 从起点算起的距离（米）
 * @returns {{x: number, y: number, z: number, heading: number, progress: number}}
 */
export function sampleEdgePose(edge, distM) {
  const pts = edge.polyline;
  const totalGeom = polylineLength(pts);
  const ratio = edge.lengthM > 0 ? Math.max(0, Math.min(1, distM / edge.lengthM)) : 0;
  let target = ratio * totalGeom;
  if (pts.length < 2) {
    const p = pts[0] || [0, 0];
    return { x: p[0], y: groundYAt(p[0], p[1], edge.layer === 'B1' ? 'B1' : 'L0'), z: p[1], heading: 0, progress: ratio };
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (target <= seg || i === pts.length - 1) {
      const u = seg > 1e-5 ? Math.max(0, Math.min(1, target / seg)) : 0;
      const x = a[0] + (b[0] - a[0]) * u;
      const z = a[1] + (b[1] - a[1]) * u;
      const layer =
        edge.layer === 'B1'
          ? 'B1'
          : edge.layer === 'TRANSFER'
            ? (EDGE_START_IS_B1(edge) ? -3.8 * (1 - ratio) + groundYAt(x, z, 'L0') * ratio : groundYAt(x, z, 'L0') * (1 - ratio) - 3.8 * ratio)
            : groundYAt(x, z, 'L0');
      const y = typeof layer === 'number' ? layer : groundYAt(x, z, layer);
      const heading = Math.atan2(b[0] - a[0], b[1] - a[1]);
      return { x, y, z, heading, progress: ratio };
    }
    target -= seg;
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: groundYAt(last[0], last[1], edge.layer === 'B1' ? 'B1' : 'L0'), z: last[1], heading: 0, progress: 1 };
}

function EDGE_START_IS_B1(edge) {
  return NETWORK_NODES[edge.from]?.layer === 'B1';
}

/** 获取用于可视化的路网基础边对（去重方向） */
export function getUniqueEdgePairs() {
  const seen = new Set();
  const out = [];
  for (const e of NETWORK_EDGES) {
    if (seen.has(e.pairId)) continue;
    seen.add(e.pairId);
    out.push(e);
  }
  return out;
}
