/**
 * @fileoverview 情景版本、14 个真米制空间锚点、12 家匿名模拟餐饮商铺与 4 大突发冲击定义。
 * 所有商铺名称、桌位容量、营业窗及到客流均为仿真模拟配置，不代表真实商业运营数据。
 */

export const SCENARIO_VERSION = '2026.12.v1';
export const NETWORK_VERSION = 'huayuan-tiered-v1';
export const POLICY_VERSION = 'mcmf-v1';

/** 16:00:00 到 23:00:00 到客，23:25:00 完成全天结算（单位：当日秒数） */
export const SIM_START_SEC = 16 * 3600;       // 57600
export const ARRIVAL_END_SEC = 23 * 3600;     // 82800
export const SETTLE_END_SEC = 23 * 3600 + 25 * 60; // 84300
export const ON_TIME_LIMIT_SEC = 25 * 60;     // 1500s (25 分钟主指标阈值)
export const LOCK_HOLD_SEC = 22 * 60;         // 锁桌最晚核销宽限 22 分钟

export const WEATHER_LABELS = { clear: '晴朗', wet: '雨后', drizzle: '细雨', snow: '雪天' };

// 雪天沿用细雨的模拟步速、露天暴露和稀缺室内桌位规则。
export const isPrecipitating = (weather) => weather === 'drizzle' || weather === 'snow';

/** 三档默认仿真负荷 */
export const LOAD_PRESETS = {
  180: { id: 180, label: '180 组 · 常规晚高峰', totalParties: 180 },
  240: { id: 240, label: '240 组 · 周末强高峰', totalParties: 240 },
  300: { id: 300, label: '300 组 · 极限潮汐压测', totalParties: 300 },
};

/**
 * 四类真实情景锚定的仿真冲击事件（支持独立/叠加开关与情景时间定制）。
 * 18:50 关虎屯 J/H 通道封闭在默认情景中显式标注为「基于维修公告的假设情景」。
 */
export const DEFAULT_EVENTS = {
  drizzle: {
    id: 'drizzle',
    title: '突发细雨',
    shortLabel: '18:35 突发细雨',
    timeSec: 18 * 3600 + 35 * 60, // 66900
    enabled: true,
    evidenceTag: 'weather-preset',
    desc: '触发细雨与路面水膜，步速降至 0.88x，强制校验客组露天暴露上限。',
  },
  jhClosure: {
    id: 'jhClosure',
    title: 'J/H 过街封控',
    shortLabel: '18:50 J/H 封控 (假设)',
    timeSec: 18 * 3600 + 50 * 60, // 67800
    enabled: true,
    evidenceTag: 'hypothesis-from-zzmetro-4822',
    desc: '假设情景（锚定郑州地铁关虎屯 J/H 口维修公告）：封闭农科路过街通道并触发在途重规划。',
  },
  metroPulse: {
    id: 'metroPulse',
    title: '东风路脉冲',
    shortLabel: '19:20 地铁脉冲',
    timeSec: 19 * 3600 + 20 * 60, // 69600
    enabled: true,
    sameTotalAblation: false,
    extraGroups: 18,
    evidenceTag: 'north-hub-pulse',
    desc: '东风路站 F/C 口 15 分钟内集中涌入 18 组北核晚餐客流（支持同总量改分布消融）。',
  },
  mallClosing: {
    id: 'mallClosing',
    title: '双 Mall 收口',
    shortLabel: '21:15 闭店接力',
    timeSec: 21 * 3600 + 15 * 60, // 76500
    enabled: true,
    zhenghongStopSec: 21 * 3600 + 35 * 60, // 21:35
    guomaoStopSec: 21 * 3600 + 45 * 60,    // 21:45
    evidenceTag: 'night-economy-relay',
    desc: '正弘 21:35 / 国贸 21:45 停止新取号，夜间需求由农科路东段宵夜营业窗接力承接。',
  },
};

/** 三个帕累托多目标预设 */
export const OBJECTIVE_PRESETS = {
  max_seated: {
    id: 'max_seated',
    label: '入座率最大',
    desc: '词典序优先最大化 25 分钟内入座客组数 Q，其次压缩总耗时与露天代价。',
    weights: { w: 0.35, e: 0.20, p: 0.20, r: 0.10, f: 0.15 },
    zeroOutdoorOnRain: false,
    qBonus: 3.2,
    zBonus: 0.40,
  },
  zero_rain: {
    id: 'zero_rain',
    label: '雨雪零露天优先',
    desc: '雨雪状态下新推荐严格过滤任何露天路段，保护未带伞及老人/亲子客组。',
    weights: { w: 0.30, e: 0.05, p: 0.20, r: 0.20, f: 0.25 },
    zeroOutdoorOnRain: true,
    qBonus: 1.70,
    zBonus: 0.40,
  },
  merchant_fair: {
    id: 'merchant_fair',
    label: '商户均衡共赢',
    desc: '加大商户边际凸成本 F 权重，避免大店独揽客源或承接小店长期空转。',
    weights: { w: 0.25, e: 0.15, p: 0.15, r: 0.10, f: 0.35 },
    zeroOutdoorOnRain: false,
    qBonus: 1.35,
    zBonus: 0.35,
  },
};

/** 三层策略对照定义 */
export const STRATEGIES = {
  baseline: {
    id: 'baseline',
    label: '人工经验基线',
    shortLabel: '人工基线',
    desc: '原店 FIFO + 迎宾口头推荐固定 1~2 家熟悉近店，无全局余桌与通道联动感知。',
  },
  greedy: {
    id: 'greedy',
    label: '规则贪心',
    shortLabel: '规则贪心',
    desc: '共享同候选生成器与约束，按取号顺序逐组抢占个体最低代价空桌，不可回退。',
  },
  mcmf: {
    id: 'mcmf',
    label: 'AI 全局匹配',
    shortLabel: 'AI 全局',
    desc: '离线滚动时域整数最小费用最大流，通过增广置换为受限客组保留可达稀缺桌。',
  },
};

/**
 * 14 个花园路真实米制 (x, z) 空间锚点（北侧 z 更小）。
 * source: '源码' | '候选' | '示意'
 */
export const ANCHORS = [
  {
    id: 'A01',
    code: '01',
    name: '东风路站 F 口',
    shortName: '东风路 F 口',
    x: 131.462,
    z: -818.826,
    layer: 'L0',
    source: '源码',
    role: 'arrival',
    desc: '北核地铁到达门户（road-layout.js 实测坐标），19:20 地铁大客流脉冲起点。',
  },
  {
    id: 'A02',
    code: '02',
    name: '正弘城入口广场',
    shortName: '正弘城广场',
    x: 205,
    z: -739,
    layer: 'L0',
    source: '源码',
    role: 'north_hub',
    desc: '北核热店取号中心与 C 端沿街 3D 跟拍北端起点，衔接雕塑广场步行流。',
  },
  {
    id: 'A03',
    code: '03',
    name: '东风路站 C 口 / 正弘城 B1',
    shortName: '正弘 B1 / C 口',
    x: 175,
    z: -735,
    layer: 'B1',
    source: '示意',
    role: 'scarce_indoor',
    desc: '依据郑州地铁 C 口直连正弘 B1 资料建立的地下示意层，雨峰 0 露天稀缺资源点。',
  },
  {
    id: 'A04',
    code: '04',
    name: '交行钟楼街角',
    shortName: '交行钟楼',
    x: 276,
    z: -735,
    layer: 'L0',
    source: '候选',
    role: 'crossing',
    desc: '花园路东侧公共街角与钟楼机位参照节点，承载东西向过街与北段东侧绕行。',
  },
  {
    id: 'A05',
    code: '05',
    name: '科源路口 / 东风路站 B 口',
    shortName: '科源路 / B 口',
    x: 215,
    z: -498,
    layer: 'L0',
    source: '候选',
    role: 'portal',
    desc: 'L0 门户衔接 B1 地下通道（参考地铁 B 口资料），联系正弘南翼与万达坊。',
  },
  {
    id: 'A06',
    code: '06',
    name: '万达坊沿街候位点',
    shortName: '万达坊沿街',
    x: 224,
    z: -355,
    layer: 'L0',
    source: '候选',
    role: 'relay',
    desc: '中北段独立承接餐饮节点，承担高容忍度客组自正弘城向南的分流缓冲。',
  },
  {
    id: 'A07',
    code: '07',
    name: '农科路花园路口 / J·H 过街',
    shortName: '农科路 J/H 口',
    x: 222,
    z: -235,
    eastX: 267,
    eastZ: -235,
    layer: 'L0',
    source: '候选',
    role: 'corridor_gate',
    desc: '独立重锚的农科路口东西双门户（修正旧模型 H 偏移），18:50 J/H 封控演练开关节点。',
  },
  {
    id: 'A08',
    code: '08',
    name: '农科路东段宵夜节点',
    shortName: '农科路东段',
    x: 325,
    z: -230,
    layer: 'L0',
    source: '候选',
    role: 'night_hub',
    desc: '露天酒吧与夜间餐饮街区节点（模拟最晚取号 22:55），21:15 双 Mall 收口后夜经济主力。',
  },
  {
    id: 'A09',
    code: '09',
    name: '关虎屯站 A 口',
    shortName: '关虎屯 A 口',
    x: 268.465,
    z: 171.234,
    layer: 'L0',
    source: '源码',
    role: 'arrival',
    desc: '中南东侧地铁口实测坐标（road-layout.js），联系农科路与丹尼斯花园店。',
  },
  {
    id: 'A10',
    code: '10',
    name: '丹尼斯花园店沿街入口',
    shortName: '丹尼斯花园店',
    x: 282,
    z: 300,
    layer: 'L0',
    source: '候选',
    role: 'relay',
    desc: '农业路桥北东北角餐饮入口，南核客组须经开放的跨农业路地面或过街通道方可达。',
  },
  {
    id: 'A11',
    code: '11',
    name: '农业路高架桥下节点',
    shortName: '农业路桥下',
    x: 223,
    z: 379,
    eastX: 266,
    eastZ: 379,
    layer: 'L0',
    source: '候选',
    role: 'viaduct_cross',
    desc: 'L0 桥下地面步道与斑马线过街门户，与上方 y=7.15m 机动车高架桥面严格物理隔离。',
  },
  {
    id: 'A12',
    code: '12',
    name: '关虎屯站 C 口',
    shortName: '关虎屯 C 口',
    x: 224,
    z: 345,
    layer: 'L0',
    source: '候选',
    role: 'arrival',
    desc: '农业路西北角出入口定位复核点，承接桥北与国贸 360 之间的西侧步行接续。',
  },
  {
    id: 'A13',
    code: '13',
    name: '国贸 360 街角广场',
    shortName: '国贸 360 广场',
    x: 195,
    z: 609,
    layer: 'L0',
    source: '源码',
    role: 'south_hub',
    desc: '南核热店候位广场与弧形媒体屏转角，南段 C 端沿街跟拍核心起点。',
  },
  {
    id: 'A14',
    code: '14',
    name: '国贸 360 首层 / B1 接待',
    shortName: '国贸首层/B1',
    x: 190,
    z: 597,
    layer: 'B1',
    source: '候选',
    role: 'scarce_indoor',
    desc: '国贸南核室内首层与 B1 接待点，在细雨时提供南段 0 露天稀缺承接能力。',
  },
];

export const ANCHOR_MAP = Object.fromEntries(ANCHORS.map((a) => [a.id, a]));

/**
 * 12 家匿名模拟餐饮商铺（严格遵守不使用真实商户名称与数据的合规原则）。
 * tableMix: 物理桌位构成；isHotHub: 是否为排队溢出源；shelterGrade: 门店到达末端遮蔽属性。
 */
export const STORES = [
  {
    id: 'S01',
    name: '正弘北核热门川渝正餐（模拟）',
    shortName: '北核热门正餐',
    anchorId: 'A02',
    nodeId: 'A02',
    x: 201,
    z: -735,
    layer: 'L0',
    cuisine: '正餐',
    zone: '正弘城商圈',
    isHotHub: true,
    mallControlled: 'zhenghong',
    openStartSec: 16 * 3600,
    lastCallSec: 21 * 3600 + 35 * 60,
    closeSec: 22 * 3600 + 30 * 60,
    avgMealMin: 52,
    cleanSec: 210,
    baseWaitMin: 34,
    tableMix: [
      { type: '2p', capacity: 2, count: 5 },
      { type: '4p', capacity: 4, count: 6 },
      { type: '6p', capacity: 6, count: 2 },
    ],
    preorderCombos: [
      { id: 'S01-C1', name: '双人快速锅底套餐（免等备料）', prepMin: 9, mockOnly: true },
      { id: 'S01-C2', name: '四人招牌毛肚拼盘预点', prepMin: 11, mockOnly: true },
    ],
    evidenceNote: '模拟北核高排队溢出热店',
  },
  {
    id: 'S02',
    name: '正弘首层内街轻食铺（模拟）',
    shortName: '正弘首层轻食',
    anchorId: 'A02',
    nodeId: 'A02',
    x: 193,
    z: -744,
    layer: 'L0',
    cuisine: '轻食',
    zone: '正弘城商圈',
    isHotHub: false,
    mallControlled: 'zhenghong',
    openStartSec: 16 * 3600,
    lastCallSec: 21 * 3600 + 35 * 60,
    closeSec: 22 * 3600 + 15 * 60,
    avgMealMin: 34,
    cleanSec: 180,
    baseWaitMin: 6,
    tableMix: [
      { type: '2p', capacity: 2, count: 2 },
      { type: '4p', capacity: 4, count: 2 },
    ],
    preorderCombos: [
      { id: 'S02-C1', name: '温热谷物能量碗 + 热饮', prepMin: 6, mockOnly: true },
    ],
    evidenceNote: '正弘同体低排队轻承接',
  },
  {
    id: 'S03',
    name: '正弘 B1 暖食简餐铺（模拟）',
    shortName: '正弘 B1 暖食',
    anchorId: 'A03',
    nodeId: 'A03',
    x: 175,
    z: -735,
    layer: 'B1',
    cuisine: '简餐',
    zone: '正弘城 B1 地下',
    isHotHub: false,
    isZeroOutdoorScarce: true,
    mallControlled: 'zhenghong',
    openStartSec: 16 * 3600,
    lastCallSec: 21 * 3600 + 35 * 60,
    closeSec: 22 * 3600 + 15 * 60,
    avgMealMin: 32,
    cleanSec: 160,
    baseWaitMin: 3,
    tableMix: [
      { type: '2p', capacity: 2, count: 3 },
      { type: '4p', capacity: 4, count: 2 },
    ],
    preorderCombos: [
      { id: 'S03-C1', name: '招牌焖饭 + 菌菇例汤（到桌即出）', prepMin: 6, mockOnly: true },
      { id: 'S03-C2', name: '双人番茄牛腩煲预点单', prepMin: 8, mockOnly: true },
    ],
    evidenceNote: '0 露天雨峰稀缺承接店（地铁 C 口连通示意）',
  },
  {
    id: 'S04',
    name: '科源路口手打面馆（模拟）',
    shortName: '科源路手打面',
    anchorId: 'A05',
    nodeId: 'A05',
    x: 213,
    z: -498,
    layer: 'L0',
    cuisine: '简餐',
    zone: '东风路南翼',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600 + 30 * 60,
    closeSec: 23 * 3600 + 15 * 60,
    avgMealMin: 26,
    cleanSec: 120,
    baseWaitMin: 2,
    tableMix: [
      { type: '2p', capacity: 2, count: 4 },
      { type: '4p', capacity: 4, count: 4 },
    ],
    preorderCombos: [
      { id: 'S04-C1', name: '浓汤烩面 + 卤味双拼预点', prepMin: 7, mockOnly: true },
    ],
    evidenceNote: '可经 B1/B 口或沿街遮蔽可达的中北承接店',
  },
  {
    id: 'S05',
    name: '万达坊沿街特色餐吧（模拟）',
    shortName: '万达坊餐吧',
    anchorId: 'A06',
    nodeId: 'A06',
    x: 220,
    z: -355,
    layer: 'L0',
    cuisine: '正餐',
    zone: '万达坊片区',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600 + 15 * 60,
    closeSec: 23 * 3600,
    avgMealMin: 40,
    cleanSec: 180,
    baseWaitMin: 3,
    tableMix: [
      { type: '2p', capacity: 2, count: 4 },
      { type: '4p', capacity: 4, count: 5 },
      { type: '6p', capacity: 6, count: 2 },
    ],
    preorderCombos: [
      { id: 'S05-C1', name: '铁板黑椒牛柳双人预点餐', prepMin: 9, mockOnly: true },
    ],
    evidenceNote: '北段主力跨体承接点（对带伞/高容忍组友好）',
  },
  {
    id: 'S06',
    name: '农科路西口风味小馆（模拟）',
    shortName: '农科西风味馆',
    anchorId: 'A07',
    nodeId: 'A07W',
    x: 219,
    z: -235,
    layer: 'L0',
    cuisine: '正餐',
    zone: '农科路西口',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600 + 30 * 60,
    closeSec: 23 * 3600 + 10 * 60,
    avgMealMin: 38,
    cleanSec: 160,
    baseWaitMin: 3,
    tableMix: [
      { type: '2p', capacity: 2, count: 3 },
      { type: '4p', capacity: 4, count: 4 },
      { type: '6p', capacity: 6, count: 1 },
    ],
    preorderCombos: [
      { id: 'S06-C1', name: '豫味小炒双拼 + 凉菜先上', prepMin: 8, mockOnly: true },
    ],
    evidenceNote: '农科路西侧承接节点',
  },
  {
    id: 'S07',
    name: '农科路东口露天简餐（模拟）',
    shortName: '农科东口简餐',
    anchorId: 'A08',
    nodeId: 'A08',
    x: 318,
    z: -232,
    layer: 'L0',
    cuisine: '简餐',
    zone: '农科路东段',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600 + 40 * 60,
    closeSec: 23 * 3600 + 20 * 60,
    avgMealMin: 32,
    cleanSec: 150,
    baseWaitMin: 2,
    tableMix: [
      { type: '2p', capacity: 2, count: 4 },
      { type: '4p', capacity: 4, count: 4 },
    ],
    preorderCombos: [
      { id: 'S07-C1', name: '招牌拌饭 + 烤串简享盒', prepMin: 7, mockOnly: true },
    ],
    evidenceNote: '晴天畅通承接，细雨露天超限自动被 AI 排除',
  },
  {
    id: 'S08',
    name: '农科路夜宵炭烤酒馆（模拟）',
    shortName: '农科夜宵酒馆',
    anchorId: 'A08',
    nodeId: 'A08',
    x: 332,
    z: -228,
    layer: 'L0',
    cuisine: '夜宵',
    zone: '农科路东段夜经济',
    isHotHub: false,
    isNightRelay: true,
    mallControlled: null,
    openStartSec: 18 * 3600,
    lastCallSec: 22 * 3600 + 55 * 60,
    closeSec: 23 * 3600 + 45 * 60,
    avgMealMin: 44,
    cleanSec: 160,
    baseWaitMin: 2,
    tableMix: [
      { type: '2p', capacity: 2, count: 5 },
      { type: '4p', capacity: 4, count: 6 },
      { type: '6p', capacity: 6, count: 2 },
    ],
    preorderCombos: [
      { id: 'S08-C1', name: '深夜炭烤双人先烤拼盘（免等炭火）', prepMin: 10, mockOnly: true },
    ],
    evidenceNote: '21:15 双 Mall 收口后夜经济营业窗接力主力',
  },
  {
    id: 'S09',
    name: '关虎屯 A 口轻食茶饮（模拟）',
    shortName: '关虎屯轻食',
    anchorId: 'A09',
    nodeId: 'A09',
    x: 270,
    z: 171,
    layer: 'L0',
    cuisine: '轻食',
    zone: '关虎屯站区',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600 + 30 * 60,
    closeSec: 23 * 3600 + 10 * 60,
    avgMealMin: 24,
    cleanSec: 120,
    baseWaitMin: 2,
    tableMix: [
      { type: '2p', capacity: 2, count: 4 },
      { type: '4p', capacity: 4, count: 3 },
    ],
    preorderCombos: [
      { id: 'S09-C1', name: '暖胃鸡丝汤粉 + 热茶', prepMin: 5, mockOnly: true },
    ],
    evidenceNote: '中南段地铁口轻承接点',
  },
  {
    id: 'S10',
    name: '丹尼斯花园店沿街餐厅（模拟）',
    shortName: '丹尼斯餐厅',
    anchorId: 'A10',
    nodeId: 'A10',
    x: 282,
    z: 300,
    layer: 'L0',
    cuisine: '正餐',
    zone: '农业路桥北',
    isHotHub: false,
    mallControlled: null,
    openStartSec: 16 * 3600,
    lastCallSec: 22 * 3600,
    closeSec: 22 * 3600 + 45 * 60,
    avgMealMin: 40,
    cleanSec: 170,
    baseWaitMin: 3,
    tableMix: [
      { type: '2p', capacity: 2, count: 4 },
      { type: '4p', capacity: 4, count: 5 },
      { type: '6p', capacity: 6, count: 2 },
    ],
    preorderCombos: [
      { id: 'S10-C1', name: '家常砂锅双人餐预点单', prepMin: 8, mockOnly: true },
    ],
    evidenceNote: '桥北东北角承接点，验证跨农业路高架地面过街',
  },
  {
    id: 'S11',
    name: '国贸 360 街角热门粤川馆（模拟）',
    shortName: '国贸热门正餐',
    anchorId: 'A13',
    nodeId: 'A13',
    x: 195,
    z: 609,
    layer: 'L0',
    cuisine: '正餐',
    zone: '国贸 360 商圈',
    isHotHub: true,
    mallControlled: 'guomao',
    openStartSec: 16 * 3600,
    lastCallSec: 21 * 3600 + 45 * 60,
    closeSec: 22 * 3600 + 40 * 60,
    avgMealMin: 50,
    cleanSec: 200,
    baseWaitMin: 31,
    tableMix: [
      { type: '2p', capacity: 2, count: 5 },
      { type: '4p', capacity: 4, count: 5 },
      { type: '6p', capacity: 6, count: 2 },
    ],
    preorderCombos: [
      { id: 'S11-C1', name: '双人啫啫煲招牌预点', prepMin: 10, mockOnly: true },
    ],
    evidenceNote: '模拟南核高排队溢出热店',
  },
  {
    id: 'S12',
    name: '国贸 B1 暖胃简餐铺（模拟）',
    shortName: '国贸 B1 简餐',
    anchorId: 'A14',
    nodeId: 'A14',
    x: 190,
    z: 597,
    layer: 'B1',
    cuisine: '简餐',
    zone: '国贸 360 B1',
    isHotHub: false,
    isZeroOutdoorScarce: true,
    mallControlled: 'guomao',
    openStartSec: 16 * 3600,
    lastCallSec: 21 * 3600 + 45 * 60,
    closeSec: 22 * 3600 + 30 * 60,
    avgMealMin: 32,
    cleanSec: 160,
    baseWaitMin: 3,
    tableMix: [
      { type: '2p', capacity: 2, count: 3 },
      { type: '4p', capacity: 4, count: 2 },
    ],
    preorderCombos: [
      { id: 'S12-C1', name: '热汤米线 + 小食立享餐', prepMin: 6, mockOnly: true },
    ],
    evidenceNote: '南核 0 露天室内/B1 稀缺承接店',
  },
];

export const STORE_MAP = Object.fromEntries(STORES.map((s) => [s.id, s]));

/**
 * 根据情景时间返回各商业体动态停取号截止时刻（响应 21:15 双 Mall 收口事件）。
 */
export function getStoreSchedule(store, events = DEFAULT_EVENTS) {
  let lastCallSec = store.lastCallSec;
  let closeSec = store.closeSec;
  const closing = events?.mallClosing;
  if (store.mallControlled === 'zhenghong' && closing?.enabled) {
    lastCallSec = closing.zhenghongStopSec ?? (21 * 3600 + 35 * 60);
  } else if (store.mallControlled === 'guomao' && closing?.enabled) {
    lastCallSec = closing.guomaoStopSec ?? (21 * 3600 + 45 * 60);
  } else if (store.mallControlled && !closing?.enabled) {
    lastCallSec = 22 * 3600 + 30 * 60;
    closeSec = 23 * 3600 + 15 * 60;
  }
  return { openStartSec: store.openStartSec, lastCallSec, closeSec };
}

/** 格式化当日秒数为 HH:MM 或 HH:MM:SS */
export function formatSimClock(sec, withSeconds = false) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return withSeconds ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(h)}:${pad(m)}`;
}

/**
 * 将运营仿真时钟 (16:00 - 23:00+) 连续映射为 environment.js 的四档光照 key [0..3]。
 * 0 = 午后 16:30 | 1 = 日落 18:10 | 2 = 蓝调 18:50 | 3 = 深宵 21:30
 */
export function simSecToEnvKey(sec) {
  const pts = [
    [16 * 3600 + 30 * 60, 0],
    [18 * 3600 + 10 * 60, 1],
    [18 * 3600 + 50 * 60, 2],
    [21 * 3600 + 30 * 60, 3],
  ];
  if (sec <= pts[0][0]) return 0;
  if (sec >= pts[3][0]) return 3;
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, k0] = pts[i];
    const [t1, k1] = pts[i + 1];
    if (sec <= t1) {
      return k0 + ((sec - t0) / (t1 - t0)) * (k1 - k0);
    }
  }
  return 2;
}
