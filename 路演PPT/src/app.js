/**
 * TwinFlow Roadshow HTML PPT — Director's Cut Cinematic 10-Act Offline Engine
 * Continuous Single-Take 2.5D Engine (`journeyP` in [0.0, 9.0]):
 *   0.0: P1 序幕 (18:10 正弘城北广场 · 5 real Nano Banana 3 RGBA layers + Hitchcock Dolly Zoom)
 *   1.0: P2 风暴 (18:10 -> 18:35 花园路蓝调鸟瞰 · auto-rolling drizzle + Swiss 3D hairline pins)
 *   2.0: P3 破局 (18:36 正弘城双塔 · 5 real Nano Banana 3 RGBA layers + Z-occluded golden flow)
 *   3.0: P4 孪生 (18:38 实景 vs 73,700-particle building-integrated LiDAR laser scan curtain · open-center cinema sweep)
 *   4.0: P5 立体 (18:50 交行雨后倒影 · 5 real Nano Banana 3 layers + 3-tier elevation + 4 night stressors)
 *   5.0: P6 抉择 (18:40 国贸360雨夜街角 · 5 real Nano Banana 3 layers + dramatic 2-table swap chain)
 *   6.0: P7 同行 (18:52 国贸360双塔全景 · 4 real Nano Banana 3 layers + 6-step zero-teleport companion)
 *   7.0: P8 回响 (21:30 交行钟楼近景 · animated 6 relay store gains + 10-scenario sensitivity matrix)
 *   8.0: P9 边界 (21:40 建筑细节 · AI disclosure, compliance & 9/9 deterministic unit audit)
 *   9.0: P10 终章 (21:45 花园路金色暮光全景 · centered CinemaScope finale + launch 31.41 MiB twin)
 */

import * as THREE from 'three';
import { createCinemaAudio } from './cinema-audio.js';
import { createP1Scene } from './scene-p1.js';
import { createP2Scene } from './scene-p2.js';
import { createP3Scene } from './scene-p3.js';
import { createP4Scene } from './scene-p4.js';
import { createP5Scene } from './scene-p5.js';
import { createP6Scene } from './scene-p6.js';
import { createP7Scene } from './scene-p7.js';
import { createP8Scene } from './scene-p8.js';
import { createP9Scene } from './scene-p9.js';
import { createP10Scene } from './scene-p10.js';

const CHRONICLE_META = [
  { time: '18:10', act: '正弘城北广场', place: '正弘城北广场', barRest: 0, alert: false, rain: 0.0 },
  { time: '18:35', act: '晚高峰仿真 · 突发细雨', place: '花园路走廊 · 突发细雨', barRest: 0, alert: true, rain: 0.85 },
  { time: '18:36', act: '全局网络流调度', place: '正弘城双塔 · 全局调度', barRest: 0, alert: false, rain: 0.15 },
  { time: '18:38', act: '三维数字孪生', place: '实景与 73,700 粒点云同源', barRest: 0, alert: false, rain: 0.0 },
  { time: '18:50', act: '立体三层拓扑', place: '立体三层拓扑', barRest: 0, alert: false, rain: 0.72 },
  { time: '18:40', act: '稀缺桌置换链', place: '国贸 360 街角 · 仅剩两桌', barRest: 0, alert: true, rain: 0.65 },
  { time: '18:52', act: 'C 端随行护送', place: '国贸 360 · 在途连续绕行', barRest: 0, alert: false, rain: 0.25 },
  { time: '21:30', act: '晚高峰门店实证', place: '整条街区的增收回响', barRest: 0, alert: false, rain: 0.0 },
  { time: '21:40', act: '工程可靠与合规', place: '纯离线确定性求解', barRest: 0, alert: false, rain: 0.0 },
  { time: '21:45', act: '花园路夜色', place: '雨歇夜深 · 从容运转', barRest: 0, alert: false, rain: 0.0 },
];

const STRATEGIES = {
  baseline: {
    m1: '63.2',
    m1Unit: '%',
    m1Sub: '163 / 258 组按时入座',
    m2: '88',
    m2Unit: '组',
    m2Sub: '晚高峰弃单占比 34.1%',
    m3: '17.0',
    m3Unit: '%',
    m3Sub: '正弘 B1 承接 0 组',
  },
  greedy: {
    m1: '80.2',
    m1Unit: '%',
    m1Sub: '较基线 +17.0pp',
    m2: '50',
    m2Unit: '组',
    m2Sub: '稀缺桌易饿死未带伞客组',
    m3: '83.9',
    m3Unit: '%',
    m3Sub: '缺乏跨客组稀缺让渡',
  },
  mcmf: {
    m1: '81.0',
    m1Unit: '%',
    m1Sub: '较基线 +17.8pp（+46 组）',
    m2: '48',
    m2Unit: '组',
    m2Sub: '较基线 -45.5%',
    m3: '82.1',
    m3Unit: '%',
    m3Sub: '原基线仅 17.0%',
  },
};

const STRATEGY_ORDER = ['baseline', 'greedy', 'mcmf'];

const P5_EVENTS = {
  drizzle: {
    clock: '18:35',
    act: '突发细雨',
    alert: false,
    rain: 0.85,
    k1Val: '0.88×',
    k1Lbl: '雨天步速衰减',
    k2Val: '72%',
    k2Lbl: '未带伞零露天',
    k3Val: '实时剪枝',
    k3Lbl: '耐雨上限过滤',
  },
  jhClosure: {
    clock: '18:50',
    act: '通道封控模拟',
    alert: true,
    rain: 0.35,
    k1Val: '6 条',
    k1Lbl: '封闭有向通道',
    k2Val: '+48 秒',
    k2Lbl: '地面过街增量',
    k3Val: '自动绕行',
    k3Lbl: '情景开关模拟',
  },
  metroPulse: {
    clock: '19:20',
    act: '东风路脉冲',
    alert: false,
    rain: 0.20,
    k1Val: '+18 组',
    k1Lbl: '15 分钟集中涌入',
    k2Val: '258 组',
    k2Lbl: '晚高峰同源压测',
    k3Val: '平滑疏解',
    k3Lbl: '跨店均衡承接',
  },
  mallClosing: {
    clock: '21:15',
    act: '双 Mall 收口',
    alert: false,
    rain: 0.08,
    k1Val: '21:35',
    k1Lbl: '正弘城停取号',
    k2Val: '21:45',
    k2Lbl: '国贸 360 停取号',
    k3Val: '23:45',
    k3Lbl: '农科夜宵接力',
  },
};

const P5_EVENT_ORDER = ['drizzle', 'jhClosure', 'metroPulse', 'mallClosing'];

const P6_MODES = {
  greedy: {
    num: '1',
    unit: '组',
    lead: '带伞客组先占室内桌，未带伞客组被迫弃单',
  },
  mcmf: {
    num: '2',
    unit: '组',
    lead: '跨客组主动让渡，实现双赢入座',
  },
  counterfactual: {
    num: '2→1',
    unit: '组',
    lead: '取消让渡立跌 1 组，验证全局调度因果',
  },
};

const P6_MODE_ORDER = ['greedy', 'mcmf', 'counterfactual'];

const P7_STEPS = [
  {
    title: '正弘城取号，即时识别排爆风险',
    s1Val: '34 分钟',
    s1Lbl: '原店等位预警',
    s2Val: '0 秒露天',
    s2Lbl: '未带伞硬约束',
    s3Val: '自主选择',
    s3Lbl: '零强迫换店',
  },
  {
    title: '双目标路网寻优，透明解释排除原因',
    s1Val: '双目标剪枝',
    s1Lbl: '耗时与露天联合寻优',
    s2Val: '8 类原因',
    s2Lbl: '透明公示剔除依据',
    s3Val: '3–6 分钟',
    s3Lbl: '附近室内空桌直达',
  },
  {
    title: '双版本乐观锁，先锁新桌再释原号',
    s1Val: '先锁后释',
    s1Lbl: '冲突保留原排队号',
    s2Val: '双版本校验',
    s2Lbl: '防并发抢桌超卖',
    s3Val: '22 分钟',
    s3Lbl: '专属核销宽限窗',
  },
  {
    title: '第一人称 3D 街面随行跟拍',
    s1Val: '1.2 m/s',
    s1Lbl: '真实步行速度采样',
    s2Val: 'L0 地面锁',
    s2Lbl: '绝不上 7.15 m 高架',
    s3Val: '实景导览',
    s3Lbl: '自动避让建筑遮挡',
  },
  {
    title: '按已走米数原地连续重算',
    s1Val: '锁定路段',
    s1Lbl: '实时追踪在途位置',
    s2Val: '连续接续',
    s2Lbl: '按已走弧长平滑绕行',
    s3Val: '零瞬移',
    s3Lbl: '绝不回跳出发门店',
  },
  {
    title: '无真实支付预点单，到店幂等核销',
    s1Val: '模拟预点单',
    s1Lbl: '零真实支付纯仿真',
    s2Val: '幂等核销',
    s2Lbl: '单客单席原子守恒',
    s3Val: '双端同步',
    s3Lbl: '余桌库存实时刷新',
  },
];

const SPEAKER_NOTES = [
  {
    title: '演讲者提词：ACT I 序幕 · 18:10（0:00 至 0:15）',
    text: '各位评委好，我们是河南财经政法大学没毛病队（JS2026-0090），今天用一段晚高峰实录，带大家走进郑州花园路 1.91 公里商业走廊的三维数字孪生调度系统《TwinFlow 智巡》。按 R 重放希区柯克变焦，按 X 展开 5 层实景，按空格拉升进入 18:10 的晚高峰全景。',
  },
  {
    title: '演讲者提词：ACT I 风暴 · 18:35（0:15 至 0:45）',
    text: '这是我们雨夜在正弘城拍的照片。在牛YO，我们拿到 A238 号，取号单上显示还有 53 桌在等。站在门口，我们想知道，附近哪家店能更快坐下，路上还不用淋雨？我们把这个问题放进晚高峰仿真。设定 18:35 开始下雨，258 组客流按人工方式调度，88 组超时弃单，而步行 3 到 6 分钟范围内的余桌承接率只有 17.0%。',
  },
  {
    title: '演讲者提词：ACT II 破局 · 18:36（0:45 至 1:15）',
    text: '18:36 全局网络流介入，不再只看单店排队，而是用多目标非支配搜索结合整数 MCMF 把 1.91 公里作为整体求解。同源 258 组仿真下，按时入座率从 63.2% 跃升至 81.0%（+17.8pp / +46 组），弃单下降 45.5%，周边与 B1 利用率升至 82.1%。',
  },
  {
    title: '演讲者提词：ACT II 孪生 · 18:38（1:15 至 1:55）',
    text: '这背后是一座全自主建模、仅 31.41 MiB 的纯离线三维数字孪生。大家可以看到金线自动扫过像素锁定的实景与 73,700 粒子建筑融合 GPU 混合 LiDAR 点云：0 新增城市顶点；新版模型补齐凯旋双塔、国贸 360 金色礼带与招银大厦、丹尼斯与农业路高架、东风路 F 口，并支持 4 种天气（含雪天）与 20 个地标机位，1080p 巡游实测 59.83 fps，覆盖 14 锚点、19 节点、46 条有向边与 12 家零穿模门店。',
  },
  {
    title: '演讲者提词：ACT II 立体 · 18:50（1:55 至 2:30）',
    text: '真实商圈是立体的：农业路高架 +7.15 m、L0 地面层 0.79 至 0.84 m、B1 零露天地下层 -3.80 m 严格物理隔离。按 E 可依次推演 18:35 突发细雨、18:50 关虎屯 J/H 封控（明确标定为锚定维修公告的假设演练开关）、19:20 东风路脉冲 +18 组与 21:15 双 Mall 收口。',
  },
  {
    title: '演讲者提词：ACT III 抉择 · 18:40（2:30 至 3:15）',
    text: '把镜头拉近到 18:40 国贸雨夜街角：此刻走廊仅剩两张空桌。局部贪心让带伞双人组先占正弘 B1，未带伞客组被迫淋雨弃单（仅入座 1 组）；AI 通过 0.28 稀缺机会成本引导带伞组让渡万达坊，为未带伞组守住正弘 B1 实现 2 组双赢；按 E 执行反事实强制占满，入座立刻由 2 跌回 1 组。',
  },
  {
    title: '演讲者提词：ACT III 同行 · 18:52（3:15 至 4:00）',
    text: '再切入消费者随行视角：从取号预警、透明排除解释、双版本乐观锁防抢桌，到 3D 街面跟拍护送；即使走到一半突发 J/H 通道封控，系统按当前边与已走弧长原地连续绕行、绝不瞬移，最终完成无真实支付模拟预点单与幂等核销。',
  },
  {
    title: '演讲者提词：ACT IV 回响 · 21:30（4:00 至 4:25）',
    text: '晚高峰收官，受益的不止食客：正弘 B1 从 0 激活至 18 组、科源路 5→16 组（3.2×）、万达坊 11→21 组（+90.9%）、丹尼斯 12→20 组、国贸 B1 9→18 组、农科夜宵酒馆 8→11 组。按 E 切 10 组敏感性矩阵：换店意愿 0% 严格收敛 55.6% 零强迫，严苛零露天优势扩大至 +1.0pp。',
  },
  {
    title: '演讲者提词：ACT IV 边界 · 21:40（4:25 至 4:45）',
    text: '我们坚持坦诚克制的工程边界：核心算法纯本地确定性求解，辅助生成工具全部如实披露并经复核；严守赛道一纯离线仿真红线。9/9 单元测试全绿（摘要哈希 6447b64e-f5d2562e），GLB 压缩 75.1%，单文件 HTML 压缩 63.0%。',
  },
  {
    title: '演讲者提词：FINALE 终章 · 21:45（4:45 至 5:00）',
    text: '雨歇夜深，花园路归于从容。现在直接点击屏幕中央主按钮，切入 31.41 MiB 真三维离线数字孪生沙盘进行实景漫游与现场交互演示；答辩随时按 Q 调出高频 8 问速查。谢谢各位评委！',
  },
];

const JUDGE_QA = [
  {
    q: 'Q1：AI 全局最优（81.0%）比局部贪心（80.2%）高 0.8pp，值得用复杂网络流吗？',
    a: '第一，采用同源公平对照，贪心与 MCMF 共享同一候选生成器；相对人工基线（63.2%）提升 +17.8pp（+46 组）。第二，严苛零露天敏感性场景下 MCMF 领先贪心扩大至 +1.0pp；在 18:40 稀缺桌快照中，贪心会直接饿死 0 露天 B 组，MCMF 通过跨客组让渡实现双赢，且凸边际公平正则保障中小店均衡受益。',
  },
  {
    q: 'Q2：没有接入美团或高德真实接口，未来如何落地真实商圈？',
    a: '严格遵守赛道一红线不接入真实商业平台，但工程上按生产边界解耦：LiveTransactionManager 已实现 tableVersion + networkVersion 双版本乐观并发锁与原子事务状态机；路网支持 fieldVerifiedOnly 开关。落地时仅需对接商户余桌 Webhook 与市政公告，底层 MCMF 与 3D 引擎零重写。',
  },
  {
    q: 'Q3：三维场景是自己建的吗？怎样保证高架桥与 B1 地下层不穿模？',
    a: '全自主构建（非基准简模）：1.91×0.75 km 核心区在 Blender 5.3 真米制建模并经 Colab GPU 烘焙，WebP+Draco 压为 31.41 MiB 单文件。12 家门店按墙前 0.55m 采样地面高程实现零穿模；农业路高架实测 7.15m，人行过街边锁在 L0 层，单测第 3 条明确断言跟拍机位远低于 7.15m。',
  },
  {
    q: 'Q4：两人同时抢最后一张 B1 桌，或走到一半通道封了怎么办？',
    a: '双硬机制防超卖与防瞬移：commitAcceptOffer() 校验 tableVersion 与 networkVersion，冲突时原排队号安全保留不释放；在途封控读取当前边 edgeId 与已走弧长 edgeProgressM 连续重规划，绝不瞬移回原店。',
  },
  {
    q: 'Q5：31.41 MiB 单文件含整座商圈和 7.37 万粒子点云，评委笔记本跑得动吗？',
    a: 'GLB 从 143.16 MiB 压至 35.63 MiB（-75.1%），单文件 31.41 MiB 流式 gzip + 并行 Draco Worker 解码；静动态合批与共享 Shader 缓存消除切机位卡顿；混合 LiDAR 表面代理 0 新增城市顶点，高空俯视（y>=65m）才切入，1080p 巡游实测 59.83 fps。',
  },
  {
    q: 'Q6：人工智能在作品里具体起了什么作用？',
    a: '分核心决策智能与辅助资产生成两层：核心层用多目标非支配路网搜索、整数 MCMF、稀缺机会成本、凸边际公平与反事实检验替代人工短视经验；辅助层诚实披露 GPT ImageGen、Google Flow、Edge TTS 与 Colab 烘焙，全部经代码校验与人工复核。',
  },
  {
    q: 'Q7：18:50 关虎屯 J/H 封控和 21:15 双 Mall 闭店是实时政务接口吗？',
    a: '不是实时接口，在源码、界面说明与文档中均明确标定为锚定郑州地铁维修公告的假设演练情景开关，支持一键开关测试韧性，并提供仅用已核验通道复选框。',
  },
  {
    q: 'Q8：若真实顾客换店意愿低于 72%，方案还有效吗？',
    a: '10 组多参数敏感性矩阵实测：换店意愿 0% 时三策略严格收敛至 55.6%（绝不强迫分流）；意愿 40% 即有 +4.0pp 净增益，60% 达 +11.1pp；翻台快慢正负 20% 波动下仍稳居 +10.6 至 +15.7pp 优势。',
  },
];

// Camera speed-ramp choreography across all 9 continuous transitions (0->1 through 8->9)
const SEAM_CONFIG = [
  { center: [0.72, 0.68], dir: -1.0, velocity: 0.028 }, // 0 -> 1: Crane Pull-Out from 正弘城入口 up to 1.91km aerial
  { center: [0.74, 0.69], dir: 1.0, velocity: 0.030 },  // 1 -> 2: Aerial Dive straight into 正弘城双塔
  { center: [0.62, 0.56], dir: -1.0, velocity: 0.025 }, // 2 -> 3: Pull-Out from twin towers to Real/LiDAR X-ray
  { center: [0.64, 0.48], dir: 1.0, velocity: 0.025 },  // 3 -> 4: Push-In down to 交行雨后倒影 topology
  { center: [0.58, 0.52], dir: 1.0, velocity: 0.024 },  // 4 -> 5: Push-In southward to 国贸360雨夜街角
  { center: [0.56, 0.50], dir: -1.0, velocity: 0.024 }, // 5 -> 6: Pull-Out from corner to 国贸360全景 plaza
  { center: [0.74, 0.52], dir: 1.0, velocity: 0.023 },  // 6 -> 7: Push-In to 交行钟楼 empirical citywide echo
  { center: [0.54, 0.50], dir: 1.0, velocity: 0.023 },  // 7 -> 8: Push-In to architectural manifesto & audit
  { center: [0.54, 0.50], dir: -1.0, velocity: 0.028 }, // 8 -> 9: Grand Crane Pull-Out to golden Huayuan Road finale
];

// Director's Cut auto-screening dwell duration per scene (ms)
const DIRECTOR_DWELL_MS = [5600, 7600, 6800, 7200, 7400, 8200, 7800, 6600, 6200, 0];

// Scheme C: Apple-Keynote minimalist optical depth dissolve (zero RGB split, zero flare, zero dark shutter dip)
function createZoomMatchCompositor() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uTexA: { value: null },
    uTexB: { value: null },
    uMix: { value: 0.0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uDir: { value: 1.0 },
    uVelocity: { value: 0.004 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uTexA;
      uniform sampler2D uTexB;
      uniform float uMix;
      uniform vec2 uCenter;
      uniform float uDir;
      uniform float uVelocity;
      varying vec2 vUv;

      vec3 sampleSoft(sampler2D tex, vec2 uv, vec2 center, float amt) {
        vec2 cUv = clamp(uv, 0.001, 0.999);
        if (amt < 0.00025) return texture2D(tex, cUv).rgb;
        vec2 d = (uv - center) * amt;
        vec3 acc = texture2D(tex, cUv).rgb * 0.44;
        acc += texture2D(tex, clamp(uv + d * 0.5, 0.001, 0.999)).rgb * 0.18;
        acc += texture2D(tex, clamp(uv - d * 0.5, 0.001, 0.999)).rgb * 0.18;
        acc += texture2D(tex, clamp(uv + d, 0.001, 0.999)).rgb * 0.10;
        acc += texture2D(tex, clamp(uv - d, 0.001, 0.999)).rgb * 0.10;
        return acc;
      }

      void main() {
        float t = clamp(uMix, 0.0, 1.0);
        float bell = sin(t * 3.14159265);
        float blurAmt = bell * min(uVelocity, 0.0045);

        // Restrained ±2.2% depth breath + linear-space cross-dissolve (exact brightness match with rest frames!)
        float signDir = uDir < 0.0 ? -1.0 : 1.0;
        float scaleA = 1.0 - signDir * 0.022 * t;
        float scaleB = 1.0 + signDir * 0.022 * (1.0 - t);
        vec2 uvA = uCenter + (vUv - uCenter) * scaleA;
        vec2 uvB = uCenter + (vUv - uCenter) * scaleB;

        vec3 colA = sampleSoft(uTexA, uvA, uCenter, blurAmt);
        vec3 colB = sampleSoft(uTexB, uvB, uCenter, blurAmt);
        vec3 col = mix(colA, colB, smoothstep(0.08, 0.92, t));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  scene.add(quad);
  return { scene, camera, uniforms };
}

function dataUriToBlobUrl(uri) {
  if (!uri || typeof uri !== 'string' || !uri.startsWith('data:')) return null;
  const comma = uri.indexOf(',');
  if (comma < 0) return null;
  const mimeMatch = uri.slice(0, comma).match(/^data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'video/mp4';
  const bin = atob(uri.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: mime }));
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const isScreenshot = params.get('screenshot') === '1';
  const isCleanBg = params.get('cleanBg') === '1';
  if (isScreenshot) document.body.classList.add('is-instant');
  if (isCleanBg) document.body.classList.add('is-clean-bg');
  const prefersReduced =
    params.get('reducedMotion') === '1' ||
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const stageShell = document.getElementById('stage-shell');
  const canvas = document.getElementById('webgl-stage');
  const transitionVideo = document.getElementById('transition-video');
  const siteHeader = document.getElementById('site-header');
  const edgeTicksWrap = document.getElementById('edge-ticks');
  const slideOverlays = Array.from(document.querySelectorAll('.slide-overlay'));
  const chapterLinks = Array.from(document.querySelectorAll('.chapter-link'));
  const edgeTicks = Array.from(document.querySelectorAll('.edge-tick'));

  // Cinema Chrome DOM
  const chronicleStamp = document.getElementById('chronicle-stamp');
  const chronicleTime = document.getElementById('chronicle-time');
  const chronicleAct = document.getElementById('chronicle-act');
  const slideIndexEl = document.getElementById('slide-index');
  const transitWhisper = document.getElementById('transit-whisper');
  const transitClock = document.getElementById('transit-clock');
  const transitPlace = document.getElementById('transit-place');

  const explodeLegends = {
    0: document.getElementById('p1-explode-legend'),
    2: document.getElementById('p3-explode-legend'),
    4: document.getElementById('p5-explode-legend'),
    5: document.getElementById('p6-explode-legend'),
    6: document.getElementById('p7-explode-legend'),
    7: document.getElementById('p8-explode-legend'),
    8: document.getElementById('p9-explode-legend'),
    9: document.getElementById('p10-explode-legend'),
  };

  // P2 DOM
  const p2Slider = document.getElementById('p2-time-slider');
  const p2TimeReadout = document.getElementById('p2-time-readout');
  const p2WeatherLabel = document.getElementById('p2-weather-label');
  const p2StatHot = document.getElementById('p2-stat-hot');
  const btnP2Crisis = document.getElementById('btn-p2-crisis');

  // P3 DOM
  const p3SegButtons = Array.from(document.querySelectorAll('[data-strategy]'));
  const p3Ledger = document.getElementById('p3-ledger');
  const p3M1Val = document.getElementById('p3-m1-val');
  const p3M1Sub = document.getElementById('p3-m1-sub');
  const p3M2Val = document.getElementById('p3-m2-val');
  const p3M2Sub = document.getElementById('p3-m2-sub');
  const p3M3Val = document.getElementById('p3-m3-val');
  const p3M3Sub = document.getElementById('p3-m3-sub');

  // P4 DOM
  const p4Slider = document.getElementById('p4-scan-slider');
  const p4ScanPct = document.getElementById('p4-scan-pct');
  const btnP4AutoScan = document.getElementById('btn-p4-autoscan');

  // P5 DOM
  const p5EventButtons = Array.from(document.querySelectorAll('[data-event]'));
  const p5Ledger = document.getElementById('p5-ledger');
  const p5K1Val = document.getElementById('p5-k1-val');
  const p5K1Lbl = document.getElementById('p5-k1-lbl');
  const p5K2Val = document.getElementById('p5-k2-val');
  const p5K2Lbl = document.getElementById('p5-k2-lbl');
  const p5K3Val = document.getElementById('p5-k3-val');
  const p5K3Lbl = document.getElementById('p5-k3-lbl');
  const p5EventNote = document.getElementById('p5-event-note');

  // P6 DOM
  const p6ModeButtons = Array.from(document.querySelectorAll('[data-causal]'));
  const p6Diagram = document.getElementById('p6-diagram');
  const p6SvgLayers = Array.from(document.querySelectorAll('.causal-layer'));
  const p6Verdict = document.getElementById('p6-verdict');
  const p6OutcomeNum = document.getElementById('p6-outcome-num');
  const p6OutcomeLead = document.getElementById('p6-outcome-lead');
  const p6OutcomeNote = document.getElementById('p6-outcome-note');

  // P7 DOM
  const p7StepButtons = Array.from(document.querySelectorAll('[data-step]'));
  const p7TrackFill = document.getElementById('p7-track-fill');
  const p7StepTitle = document.getElementById('p7-step-title');
  const p7StepProse = document.getElementById('p7-step-prose');
  const p7S1Val = document.getElementById('p7-s1-val');
  const p7S1Lbl = document.getElementById('p7-s1-lbl');
  const p7S2Val = document.getElementById('p7-s2-val');
  const p7S2Lbl = document.getElementById('p7-s2-lbl');
  const p7S3Val = document.getElementById('p7-s3-val');
  const p7S3Lbl = document.getElementById('p7-s3-lbl');
  const p7Footnote = document.getElementById('p7-footnote');

  // P8 DOM
  const p8Col = document.getElementById('p8-col');
  const p8ViewButtons = Array.from(document.querySelectorAll('[data-p8view]'));
  const p8ViewStores = document.getElementById('p8-view-stores');
  const p8ViewMatrix = document.getElementById('p8-view-matrix');

  // Presenter & Cinema Dock DOM
  const btnSlideAction = document.getElementById('btn-slide-action');
  const btnExplode = document.getElementById('btn-explode');
  const btnLite = document.getElementById('btn-lite');
  const btnAudio = document.getElementById('btn-audio');
  const btnDirector = document.getElementById('btn-director');
  const studioDock = document.getElementById('studio-dock');
  const notesDrawer = document.getElementById('notes-drawer');
  const notesTitle = document.getElementById('notes-title');
  const notesBody = document.getElementById('notes-body');
  const qaDrawer = document.getElementById('qa-drawer');
  const qaList = document.getElementById('qa-list');
  const timerPill = document.getElementById('timer-pill');

  qaList.innerHTML = JUDGE_QA.map(
    (item) => `<div class="qa-item"><div class="qa-q">${item.q}</div><div class="qa-a">${item.a}</div></div>`
  ).join('');

  function fitStage() {
    const scale = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
    document.documentElement.style.setProperty('--stage-scale', String(scale));
  }
  fitStage();
  window.addEventListener('resize', fitStage);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setSize(1920, 1080, false);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1.0;

  const canHalfFloat =
    renderer.capabilities.isWebGL2 &&
    (renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float'));
  const rtOpts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: canHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
  };
  const rtA = new THREE.WebGLRenderTarget(1920, 1080, rtOpts);
  const rtB = new THREE.WebGLRenderTarget(1920, 1080, rtOpts);
  const compositor = createZoomMatchCompositor();
  const audio = createCinemaAudio();

  const assets = window.__TWINFLOW_ASSETS__;
  const transVideos = {
    '0->1': dataUriToBlobUrl(assets.trans_0_1),
    '1->2': dataUriToBlobUrl(assets.trans_1_2),
    '2->3': dataUriToBlobUrl(assets.trans_2_3),
    '3->4': dataUriToBlobUrl(assets.trans_3_4),
    '4->5': dataUriToBlobUrl(assets.trans_4_5),
    '5->6': dataUriToBlobUrl(assets.trans_5_6),
    '6->7': dataUriToBlobUrl(assets.trans_6_7),
    '7->8': dataUriToBlobUrl(assets.trans_7_8),
    '8->9': dataUriToBlobUrl(assets.trans_8_9),
  };
  let preloadedVideoKey = null;
  let activeVideoTransition = null;
  let videoFadingOut = false;
  let videoFadeTimer = null;
  function preloadOpeningVideo(key) {
    if (!transitionVideo || !transVideos[key] || preloadedVideoKey === key) return;
    if (activeVideoTransition || videoFadingOut || transitionVideo.classList.contains('is-visible')) return;
    preloadedVideoKey = key;
    transitionVideo.src = transVideos[key];
    transitionVideo.load();
  }
  function preloadNextVideoForSlide(idx) {
    if (isScreenshot || activeVideoTransition) return;
    const nextKey = `${idx}->${idx + 1}`;
    if (transVideos[nextKey]) {
      preloadOpeningVideo(nextKey);
    }
  }
  if (!isScreenshot && transVideos['0->1']) {
    preloadOpeningVideo('0->1');
  }
  const [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10] = await Promise.all([
    createP1Scene(assets),
    createP2Scene(assets),
    createP3Scene(assets),
    createP4Scene(assets),
    createP5Scene(assets),
    createP6Scene(assets),
    createP7Scene(assets),
    createP8Scene(assets),
    createP9Scene(assets),
    createP10Scene(assets),
  ]);
  const scenes = [p1, p2, p3, p4, p5, p6, p7, p8, p9, p10];
  const MAX_P = scenes.length - 1; // 9.0

  // Continuous single-take camera journey state + Scheme B opening 3D video handoff
  let journeyP = 0.0;
  let targetJourneyP = 0.0;
  let glideAnim = null;
  let wheelSettleTimer = null;
  let currentSlide = 0;
  let currentStrategy = 'mcmf';
  let currentP4Auto = false;
  let currentP5Event = 'drizzle';
  let currentP6Mode = 'mcmf';
  let currentP7Step = 0;
  let currentP8View = 'stores';
  let liteMode = false;
  let pointer = { nx: 0, ny: 0 };

  // Auto-choreographed story beat timers & Director's Cut auto-screening
  let beatTimers = [];
  let directorMode = false;
  let directorTimer = null;
  let p1ArriveElapsed = 0;

  function clearBeatTimers() {
    beatTimers.forEach((id) => clearTimeout(id));
    beatTimers = [];
  }

  function addBeatTimer(fn, ms) {
    const id = setTimeout(() => {
      beatTimers = beatTimers.filter((x) => x !== id);
      fn();
    }, ms);
    beatTimers.push(id);
  }

  function stopDirectorMode() {
    if (!directorMode) return;
    directorMode = false;
    if (directorTimer) {
      clearTimeout(directorTimer);
      directorTimer = null;
    }
    btnDirector?.classList.remove('is-on');
    if (btnDirector) btnDirector.textContent = '自动放映 (A)';
  }

  function scheduleDirectorAdvance(slideIdx) {
    if (!directorMode) return;
    if (directorTimer) {
      clearTimeout(directorTimer);
      directorTimer = null;
    }
    const dwell = DIRECTOR_DWELL_MS[slideIdx] || 0;
    if (dwell <= 0 || slideIdx >= MAX_P) {
      stopDirectorMode();
      return;
    }
    directorTimer = setTimeout(() => {
      if (!directorMode) return;
      goToSlide(slideIdx + 1, { fromDirector: true });
    }, dwell);
  }

  function toggleDirectorMode() {
    if (directorMode) {
      stopDirectorMode();
      return;
    }
    directorMode = true;
    btnDirector?.classList.add('is-on');
    if (btnDirector) btnDirector.textContent = '停止放映 (A)';
    const cur = Math.round(journeyP);
    if (cur >= MAX_P) {
      goToSlide(0, { fromDirector: true });
    } else {
      scheduleSceneStoryBeat(cur);
      scheduleDirectorAdvance(cur);
    }
  }

  function toggleAudio() {
    const on = audio.toggle();
    btnAudio?.classList.toggle('is-on', on);
    if (btnAudio) btnAudio.textContent = on ? '静音配乐 (S)' : '影院配乐 (S)';
    if (on) {
      const meta = CHRONICLE_META[currentSlide];
      const rain = currentSlide === 1 ? p2.getCrisisValue() : meta.rain;
      audio.setSceneMood(currentSlide, rain);
    }
  }

  // 5:00 Presenter Timer
  let timerSec = 300;
  let timerRunning = false;
  let timerInterval = null;

  function renderTimer() {
    const m = Math.floor(Math.max(0, timerSec) / 60);
    const s = Math.max(0, timerSec) % 60;
    timerPill.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  function toggleTimer() {
    timerRunning = !timerRunning;
    if (timerRunning) {
      timerInterval = setInterval(() => {
        if (timerSec > 0) {
          timerSec -= 1;
          renderTimer();
        }
      }, 1000);
    } else if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }
  function resetTimer() {
    timerSec = 300;
    renderTimer();
  }
  timerPill.addEventListener('click', toggleTimer);

  // ==================== CHRONICLE TIMECODE STAMP ====================
  function updateChronicleStamp(slideIdx, customTime = null, customAct = null, isAlert = null) {
    const meta = CHRONICLE_META[slideIdx] || CHRONICLE_META[0];
    if (chronicleTime) chronicleTime.textContent = customTime ?? meta.time;
    if (chronicleAct) chronicleAct.textContent = customAct ?? meta.act;
    if (chronicleStamp) chronicleStamp.classList.toggle('is-alert', isAlert ?? meta.alert);
  }

  // ==================== P2 HUD ====================
  function syncP2Hud(val01) {
    const pct = Math.round(val01 * 100);
    if (document.activeElement !== p2Slider) {
      p2Slider.value = String(pct);
    }
    p2Slider.style.setProperty('--pct', `${pct}%`);
    p2Slider.style.setProperty('--fill-col', val01 > 0.55 ? 'var(--semantic-alert)' : 'var(--accent-gold)');

    const mins = Math.round(10 + val01 * 25);
    const clockStr = `18:${String(mins).padStart(2, '0')}`;
    p2TimeReadout.textContent = clockStr;

    const isRain = val01 > 0.55;
    p2WeatherLabel.classList.toggle('is-rain', isRain);
    p2StatHot.classList.toggle('is-hot', isRain);

    if (val01 < 0.25) {
      p2WeatherLabel.textContent = '晚霞晴朗';
    } else if (val01 < 0.65) {
      p2WeatherLabel.textContent = '高峰汇聚';
    } else {
      p2WeatherLabel.textContent = '突发细雨，双核排爆';
    }

    const done = val01 > 0.8;
    btnP2Crisis?.classList.toggle('is-on', done);

    if (currentSlide === 1) {
      updateChronicleStamp(1, clockStr, isRain ? CHRONICLE_META[1].act : '晚高峰仿真 · 晚霞晴朗', isRain);
      audio.setRainLevel(val01 * 0.9);
    }
  }

  p2Slider.addEventListener('input', () => {
    clearBeatTimers();
    stopDirectorMode();
    const v = Number(p2Slider.value) / 100;
    p2.setCrisisTarget(v);
    syncP2Hud(v);
  });

  // Keep the field notes inside P2, independent of the simulated clock and slide count.
  const fieldViewer = document.getElementById('field-viewer');
  const fieldShots = Array.from(document.querySelectorAll('.field-photo img'));
  let shotIndex = 0;
  function showFieldShot(index) {
    shotIndex = (index + fieldShots.length) % fieldShots.length;
    const shot = fieldShots[shotIndex];
    const image = fieldViewer.querySelector('img');
    image.src = shot.src;
    image.alt = shot.alt;
    fieldViewer.querySelector('p').textContent = shot.alt;
    fieldViewer.querySelector('.tabular').textContent = `${shotIndex + 1} / ${fieldShots.length}`;
  }
  fieldShots.forEach((shot, index) => {
    shot.closest('button').addEventListener('click', () => {
      stopDirectorMode();
      showFieldShot(index);
      fieldViewer.showModal();
    });
  });
  fieldViewer.querySelector('[data-close]').onclick = () => fieldViewer.close();
  fieldViewer.querySelector('[data-prev]').onclick = () => showFieldShot(shotIndex - 1);
  fieldViewer.querySelector('[data-next]').onclick = () => showFieldShot(shotIndex + 1);
  fieldViewer.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') showFieldShot(shotIndex - 1);
    if (ev.key === 'ArrowRight' || ev.key === 'PageDown') showFieldShot(shotIndex + 1);
  });

  // ==================== P3 STRATEGY ====================
  function applyStrategy(key, instant = false) {
    if (!STRATEGIES[key]) return;
    currentStrategy = key;
    p3Ledger.dataset.strategy = key;
    const d = STRATEGIES[key];
    p3M1Val.innerHTML = `${d.m1}<span class="ledger-unit">${d.m1Unit}</span>`;
    p3M1Sub.textContent = d.m1Sub;
    p3M2Val.innerHTML = `${d.m2}<span class="ledger-unit">${d.m2Unit}</span>`;
    p3M2Sub.textContent = d.m2Sub;
    p3M3Val.innerHTML = `${d.m3}<span class="ledger-unit">${d.m3Unit}</span>`;
    p3M3Sub.textContent = d.m3Sub;

    p3SegButtons.forEach((btn) => {
      const active = btn.dataset.strategy === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    p3.setStrategy(key, instant);
  }

  // ==================== P4 LIDAR SCAN ====================
  function syncP4Hud(v01) {
    const clamped = THREE.MathUtils.clamp(v01, 0.06, 0.94);
    const pct = Math.round(clamped * 100);
    if (document.activeElement !== p4Slider) {
      p4Slider.value = String(pct);
    }
    const sliderNorm = ((clamped - 0.06) / (0.94 - 0.06)) * 100;
    p4Slider.style.setProperty('--pct', `${sliderNorm.toFixed(1)}%`);
    p4Slider.style.setProperty('--fill-col', 'var(--accent-gold)');
    if (p4ScanPct) p4ScanPct.textContent = `${pct}%`;
  }

  function applyP4Scan(v01, instant = false) {
    const clamped = THREE.MathUtils.clamp(v01, 0.06, 0.94);
    p4.setScanPos?.(clamped, instant);
    syncP4Hud(clamped);
  }

  p4Slider.addEventListener('input', () => {
    clearBeatTimers();
    stopDirectorMode();
    const v = Number(p4Slider.value) / 100;
    if (currentP4Auto) {
      currentP4Auto = false;
      p4.toggleAutoScan?.();
      btnP4AutoScan?.classList.remove('is-on');
      if (btnP4AutoScan) btnP4AutoScan.textContent = '自动扫描 (E)';
    }
    applyP4Scan(v, false);
  });

  function toggleP4AutoScan() {
    clearBeatTimers();
    const nextState = p4.toggleAutoScan?.();
    currentP4Auto = typeof nextState === 'boolean' ? nextState : !currentP4Auto;
    btnP4AutoScan?.classList.toggle('is-on', currentP4Auto);
    if (btnP4AutoScan) btnP4AutoScan.textContent = currentP4Auto ? '停止自动扫描 (E)' : '自动扫描 (E)';
    if (currentSlide === 3) btnSlideAction.classList.toggle('is-on', currentP4Auto);
  }

  // ==================== P5 EVENTS ====================
  function applyP5Event(key, instant = false) {
    const cfg = P5_EVENTS[key];
    if (!cfg) return;
    currentP5Event = key;
    p5Ledger.dataset.event = key;
    p5K1Val.textContent = cfg.k1Val;
    p5K1Lbl.textContent = cfg.k1Lbl;
    p5K2Val.textContent = cfg.k2Val;
    p5K2Lbl.textContent = cfg.k2Lbl;
    p5K3Val.textContent = cfg.k3Val;
    p5K3Lbl.textContent = cfg.k3Lbl;
    if (p5EventNote && cfg.note) p5EventNote.textContent = cfg.note;

    p5EventButtons.forEach((btn) => {
      const active = btn.dataset.event === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    p5.setEvent?.(key, instant);
    if (currentSlide === 4) {
      updateChronicleStamp(4, cfg.clock, cfg.act, cfg.alert);
      audio.setRainLevel(cfg.rain);
    }
  }

  // ==================== P6 CAUSAL MODES ====================
  function applyP6Mode(key, instant = false) {
    const cfg = P6_MODES[key];
    if (!cfg) return;
    currentP6Mode = key;
    p6Diagram.dataset.mode = key;
    p6Verdict.dataset.mode = key;
    p6OutcomeNum.innerHTML = `${cfg.num}<span class="ledger-unit">${cfg.unit}</span>`;
    p6OutcomeLead.textContent = cfg.lead;
    if (p6OutcomeNote && cfg.note) p6OutcomeNote.textContent = cfg.note;

    p6SvgLayers.forEach((layer) => {
      layer.classList.toggle('is-active', layer.dataset.layer === key);
    });
    p6ModeButtons.forEach((btn) => {
      const active = btn.dataset.causal === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    p6.setMode?.(key, instant);
    if (currentSlide === 5 && !instant) {
      audio.triggerAccent(key === 'mcmf' ? 'resolve' : 'alert');
    }
  }

  // ==================== P7 6-STEP C-END LOOP ====================
  function applyP7Step(stepIdx, instant = false) {
    const idx = Math.max(0, Math.min(P7_STEPS.length - 1, Number(stepIdx) || 0));
    currentP7Step = idx;
    const cfg = P7_STEPS[idx];
    p7StepTitle.textContent = cfg.title;
    if (p7StepProse && cfg.prose) p7StepProse.textContent = cfg.prose;
    p7S1Val.textContent = cfg.s1Val;
    p7S1Lbl.textContent = cfg.s1Lbl;
    p7S2Val.textContent = cfg.s2Val;
    p7S2Lbl.textContent = cfg.s2Lbl;
    p7S3Val.textContent = cfg.s3Val;
    p7S3Lbl.textContent = cfg.s3Lbl;
    if (p7Footnote && cfg.foot) p7Footnote.textContent = cfg.foot;

    const pct = (idx / (P7_STEPS.length - 1)) * 100;
    p7TrackFill.style.width = `${pct}%`;
    p7TrackFill.classList.toggle('is-reroute', idx === 4);
    p7TrackFill.classList.toggle('is-done', idx === 5);

    p7StepButtons.forEach((btn) => {
      const stepNum = Number(btn.dataset.step);
      const active = stepNum === idx;
      btn.classList.toggle('is-active', active);
      btn.classList.toggle('is-passed', stepNum < idx);
      btn.setAttribute('aria-selected', String(active));
    });
    p7.setStep?.(idx, instant);
    if (currentSlide === 6 && !instant && idx === 4) {
      audio.triggerAccent('alert');
    }
  }

  // ==================== P8 EMPIRICAL VIEWS ====================
  function applyP8View(viewKey, instant = false) {
    const key = viewKey === 'matrix' ? 'matrix' : 'stores';
    currentP8View = key;
    p8Col?.classList.toggle('is-matrix', key === 'matrix');
    p8ViewStores.hidden = key !== 'stores';
    p8ViewMatrix.hidden = key !== 'matrix';

    p8ViewButtons.forEach((btn) => {
      const active = btn.dataset.p8view === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    p8.setView?.(key, instant);
  }

  function isSceneExploded(idx) {
    return Boolean(scenes[idx]?.isExploded?.());
  }

  function clearAllExplodes(instant = false) {
    scenes.forEach((s, idx) => {
      s.setExploded?.(false, instant);
      explodeLegends[idx]?.classList.remove('is-visible');
      slideOverlays[idx]?.classList.remove('is-exploded');
    });
  }

  // ==================== AUTO-CHOREOGRAPHED CINEMA STORY BEATS ====================
  function scheduleSceneStoryBeat(slideIdx) {
    clearBeatTimers();
    if (isScreenshot || prefersReduced) return;

    if (slideIdx === 1) {
      // P2 Storm: arrive in calm 18:10 dusk, then automatically roll 18:35 sudden drizzle!
      p2.setCrisisTarget(0, true);
      syncP2Hud(0);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 1) return;
        p2.triggerAutoCrisis();
      }, 900);
    } else if (slideIdx === 2) {
      // P3 Breakthrough: arrive seamlessly on golden AI Global Optimal state (presenter may press E to toggle baseline/greedy)
      applyStrategy('mcmf', false);
      audio.triggerAccent('resolve');
    } else if (slideIdx === 3) {
      // P4 X-Ray Twin: perform one graceful LiDAR laser sweep across the open center band
      applyP4Scan(0.18, true);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 3) return;
        applyP4Scan(0.80, false);
        audio.triggerAccent('lidar');
      }, 420);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 3) return;
        applyP4Scan(0.48, false);
      }, 2100);
    } else if (slideIdx === 4 && directorMode) {
      // P5 Topology in Director's Cut: drizzle -> 18:50 J/H closure pulse
      applyP5Event('drizzle', false);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 4) return;
        applyP5Event('jhClosure', false);
        audio.triggerAccent('alert');
      }, 3200);
    } else if (slideIdx === 5) {
      // P6 Rainy-Night Dilemma: show greedy tragedy (1 group) -> dramatic AI global swap (2 groups)!
      applyP6Mode('greedy', false);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 5) return;
        applyP6Mode('mcmf', false);
      }, 1500);
      if (directorMode) {
        addBeatTimer(() => {
          if (Math.round(journeyP) !== 5) return;
          applyP6Mode('counterfactual', false);
        }, 5200);
      }
    } else if (slideIdx === 6) {
      // P7 Companion Loop: open on 3D walk -> trigger live in-transit J/H reroute!
      applyP7Step(3, false);
      addBeatTimer(() => {
        if (Math.round(journeyP) !== 6) return;
        applyP7Step(4, false);
      }, 1350);
      if (directorMode) {
        addBeatTimer(() => {
          if (Math.round(journeyP) !== 6) return;
          applyP7Step(5, false);
          audio.triggerAccent('resolve');
        }, 4800);
      }
    }
  }

  // ==================== CHAPTER META, LETTERBOX & DOM SYNC ====================
  function updateChapterMeta(idx) {
    currentSlide = idx;
    stageShell.dataset.act = String(idx);
    if (slideIndexEl) slideIndexEl.textContent = `${String(idx + 1).padStart(2, '0')} / ${scenes.length}`;
    const note = SPEAKER_NOTES[currentSlide];
    notesTitle.textContent = note.title;
    notesBody.textContent = note.text;

    if (idx === 4) {
      const ev = P5_EVENTS[currentP5Event];
      updateChronicleStamp(4, ev.clock, ev.act, ev.alert);
    } else {
      updateChronicleStamp(idx);
    }

    const actionLabels = [
      '5 层景深展开 (E)',
      '演播突发细雨 (E)',
      '切换调度策略 (E)',
      '实景/点云自动扫描 (E)',
      '切换突发事件 (E)',
      '切换置换因果模式 (E)',
      '步进 C 端闭环 (E)',
      '切换门店/矩阵视图 (E)',
      '评委高频问答 (E)',
      '评委高频问答 (E)',
    ];
    btnSlideAction.textContent = actionLabels[currentSlide];
    btnSlideAction.classList.toggle('is-on', currentSlide === 3 && currentP4Auto);

    const explodeSupported = typeof scenes[currentSlide]?.toggleExplode === 'function';
    btnExplode.style.opacity = explodeSupported ? '1' : '0.35';
    btnExplode.classList.toggle('is-on', isSceneExploded(currentSlide));

    chapterLinks.forEach((btn, i) => btn.classList.toggle('is-active', i === currentSlide));
    edgeTicks.forEach((btn, i) => btn.classList.toggle('is-active', i === currentSlide));

    const meta = CHRONICLE_META[idx];
    const rain = idx === 1 ? p2.getCrisisValue() : idx === 4 ? P5_EVENTS[currentP5Event].rain : meta.rain;
    audio.setSceneMood(idx, rain);
  }

  function syncCinemaBarsAndWhisper() {
    stageShell.style.setProperty('--cine-bar', '0px');
    if (transitWhisper) transitWhisper.style.opacity = '0';
  }

  function cancelVideoTransition() {
    if (!activeVideoTransition) return;
    const tr = activeVideoTransition;
    activeVideoTransition = null;
    if (tr.safetyTimer) clearTimeout(tr.safetyTimer);
    if (tr.swapTimer) clearTimeout(tr.swapTimer);
    if (tr.revealTimer) clearTimeout(tr.revealTimer);
    if (tr.vfcId != null && typeof transitionVideo?.cancelVideoFrameCallback === 'function') {
      try {
        transitionVideo.cancelVideoFrameCallback(tr.vfcId);
      } catch (_) {}
    }
    if (transitionVideo) {
      transitionVideo.onended = null;
      transitionVideo.onplaying = null;
      transitionVideo.onerror = null;
      try {
        transitionVideo.pause();
      } catch (_) {}
      if (transitionVideo.classList.contains('is-visible')) {
        videoFadingOut = true;
        transitionVideo.classList.remove('is-visible');
        if (videoFadeTimer) clearTimeout(videoFadeTimer);
        videoFadeTimer = setTimeout(() => {
          videoFadeTimer = null;
          videoFadingOut = false;
          if (!activeVideoTransition) preloadNextVideoForSlide(currentSlide);
        }, 230);
      }
    }
  }

  function finishOpeningVideoHandoff() {
    if (!activeVideoTransition || activeVideoTransition.handoffDone) return;
    const tr = activeVideoTransition;
    tr.handoffDone = true;
    if (tr.safetyTimer) {
      clearTimeout(tr.safetyTimer);
      tr.safetyTimer = null;
    }
    if (tr.swapTimer) {
      clearTimeout(tr.swapTimer);
      tr.swapTimer = null;
    }
    if (tr.revealTimer) {
      clearTimeout(tr.revealTimer);
      tr.revealTimer = null;
    }
    if (tr.vfcId != null && typeof transitionVideo?.cancelVideoFrameCallback === 'function') {
      try {
        transitionVideo.cancelVideoFrameCallback(tr.vfcId);
      } catch (_) {}
      tr.vfcId = null;
    }
    const toIdx = tr.to;
    activeVideoTransition = null;

    if (transitionVideo) {
      transitionVideo.onended = null;
      transitionVideo.onplaying = null;
      transitionVideo.onerror = null;
      videoFadingOut = true;
      transitionVideo.classList.remove('is-visible');
      if (videoFadeTimer) clearTimeout(videoFadeTimer);
      videoFadeTimer = setTimeout(() => {
        videoFadeTimer = null;
        videoFadingOut = false;
        if (!activeVideoTransition) {
          try {
            transitionVideo.pause();
          } catch (_) {}
          preloadNextVideoForSlide(toIdx);
        }
      }, 240);
    }

    journeyP = toIdx;
    targetJourneyP = toIdx;
    scenes[toIdx].resetAnimation(true);
    updateChapterMeta(toIdx);
    syncDomToJourney(toIdx);
    onSlideSettled(toIdx);
  }

  function playOpeningVideoTransition(fromIdx, toIdx) {
    const key = `${fromIdx}->${toIdx}`;
    const blobUrl = transVideos[key];
    if (!transitionVideo || !blobUrl) return false;

    cancelVideoTransition();
    if (videoFadeTimer) {
      clearTimeout(videoFadeTimer);
      videoFadeTimer = null;
    }
    videoFadingOut = false;
    glideAnim = null;

    // Quiet departing slide chrome so the 3D one-take camera flight commands 100% of the frame
    slideOverlays.forEach((el) => {
      el.classList.remove('is-active');
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      el.style.pointerEvents = 'none';
    });
    siteHeader.classList.remove('is-visible');
    edgeTicksWrap.classList.remove('is-visible');

    const tr = {
      key,
      from: fromIdx,
      to: toIdx,
      revealed: false,
      swappedUnderneath: false,
      handoffDone: false,
      safetyTimer: null,
      swapTimer: null,
      revealTimer: null,
      vfcId: null,
    };
    activeVideoTransition = tr;
    targetJourneyP = toIdx;
    audio.triggerTransition(1);

    const swapUnderneathToDest = () => {
      if (activeVideoTransition !== tr || tr.swappedUnderneath) return;
      tr.swappedUnderneath = true;
      journeyP = toIdx;
      if (toIdx === 1) {
        p2.setCrisisTarget(0, true);
        syncP2Hud(0);
      } else if (toIdx === 2) {
        applyStrategy('mcmf', true);
      } else if (toIdx === 3) {
        applyP4Scan(0.18, true);
      } else if (toIdx === 4) {
        applyP5Event('drizzle', true);
      } else if (toIdx === 5) {
        applyP6Mode('greedy', true);
      } else if (toIdx === 6) {
        applyP7Step(3, true);
      } else if (toIdx === 7) {
        applyP8View('stores', true);
      }
      scenes[toIdx].resetAnimation(true);
    };

    const revealVideo = () => {
      if (activeVideoTransition !== tr || tr.revealed) return;
      tr.revealed = true;
      if (tr.revealTimer) {
        clearTimeout(tr.revealTimer);
        tr.revealTimer = null;
      }
      transitionVideo.classList.add('is-visible');
      // Wait until the video opacity fade-in fully covers WebGL before swapping underneath to destination rest pose
      tr.swapTimer = setTimeout(swapUnderneathToDest, 210);
    };

    if (preloadedVideoKey !== key) {
      preloadedVideoKey = key;
      transitionVideo.src = blobUrl;
    }
    transitionVideo.currentTime = 0;
    transitionVideo.onplaying = () => {
      if (activeVideoTransition !== tr) return;
      if (typeof transitionVideo.requestVideoFrameCallback === 'function') {
        tr.vfcId = transitionVideo.requestVideoFrameCallback(() => {
          tr.vfcId = null;
          revealVideo();
        });
        tr.revealTimer = setTimeout(revealVideo, 80);
      } else {
        revealVideo();
      }
    };
    transitionVideo.onended = () => {
      if (activeVideoTransition === tr) finishOpeningVideoHandoff();
    };
    transitionVideo.onerror = () => {
      if (activeVideoTransition === tr) finishOpeningVideoHandoff();
    };
    tr.safetyTimer = setTimeout(() => {
      if (activeVideoTransition === tr) finishOpeningVideoHandoff();
    }, 3600);

    const playPromise = transitionVideo.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (activeVideoTransition === tr) finishOpeningVideoHandoff();
      });
    }
    return true;
  }

  function syncDomToJourney(p) {
    const nearest = Math.round(THREE.MathUtils.clamp(p, 0, MAX_P));
    const explodedOpen = isSceneExploded(nearest);
    const showChrome = p > 0.35 && !explodedOpen;
    siteHeader.classList.toggle('is-visible', showChrome);
    edgeTicksWrap.classList.toggle('is-visible', p > 0.35 && !explodedOpen);

    slideOverlays.forEach((el, idx) => {
      const delta = p - idx;
      const dist = Math.abs(delta);
      const alpha = THREE.MathUtils.clamp(1 - dist * 3.1, 0, 1);
      const visible = alpha > 0.01;
      el.classList.toggle('is-active', dist < 0.28);
      el.style.opacity = String(alpha);
      el.style.visibility = visible ? 'visible' : 'hidden';
      el.style.pointerEvents = alpha > 0.85 ? 'auto' : 'none';
      el.style.transform = `translate3d(0, ${(-delta * 32).toFixed(1)}px, 0)`;
    });

    if (nearest !== currentSlide) {
      updateChapterMeta(nearest);
    }

    Object.entries(explodeLegends).forEach(([k, legend]) => {
      const idx = Number(k);
      if (Math.abs(p - idx) > 0.08) {
        legend?.classList.remove('is-visible');
        slideOverlays[idx]?.classList.remove('is-exploded');
      }
    });

    syncCinemaBarsAndWhisper(p);
  }

  function easeInOutQuart(x) {
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  }

  function onSlideSettled(idx) {
    preloadNextVideoForSlide(idx);
    scheduleSceneStoryBeat(idx);
    if (directorMode) {
      scheduleDirectorAdvance(idx);
    }
  }

  function goToSlide(index, { instant = false, fromDirector = false } = {}) {
    if (!fromDirector) stopDirectorMode();
    const target = Math.max(0, Math.min(MAX_P, index));
    const wasVideoPlaying = Boolean(activeVideoTransition);
    cancelVideoTransition();
    if (wheelSettleTimer) {
      clearTimeout(wheelSettleTimer);
      wheelSettleTimer = null;
    }
    clearBeatTimers();
    clearAllExplodes(instant);

    if (instant || prefersReduced) {
      glideAnim = null;
      journeyP = target;
      targetJourneyP = target;
      scenes[target].resetAnimation(true);
      updateChapterMeta(target);
      syncDomToJourney(journeyP);
      return;
    }

    const fromRounded = Math.round(journeyP);
    const dist = Math.abs(target - journeyP);
    if (dist < 0.01 && !wasVideoPlaying) {
      if (target === 0) p1ArriveElapsed = 0;
      scenes[target].resetAnimation(false);
      onSlideSettled(target);
      return;
    }

    // Scheme B: Genuine 3D real-time-captured One-Take Drone Fly-Throughs across ALL 9 slide transitions (P1->P10)!
    const videoKey = `${fromRounded}->${target}`;
    if (
      !isScreenshot &&
      !wasVideoPlaying &&
      Math.abs(journeyP - fromRounded) < 0.08 &&
      Boolean(transVideos[videoKey])
    ) {
      if (playOpeningVideoTransition(fromRounded, target)) {
        return;
      }
    }

    if (target === 0) {
      p1ArriveElapsed = 0;
    }
    scenes[target].resetAnimation(false);

    const dir = target > journeyP ? 1 : -1;
    audio.triggerTransition(dir);

    // Scheme C: Crisp Apple-Keynote minimalist optical dissolve (580ms single step)
    glideAnim = {
      from: journeyP,
      to: target,
      startTs: performance.now(),
      durationMs: Math.min(820, 580 * Math.min(Math.max(dist, 0.7), 1.45)),
    };
    targetJourneyP = target;
    updateChapterMeta(target);
  }

  function replayCurrent() {
    stopDirectorMode();
    clearBeatTimers();
    const idx = Math.round(journeyP);
    if (idx === 0) p1ArriveElapsed = 0;
    goToSlide(idx, { instant: true });
    scenes[idx].resetAnimation(false);
    btnSlideAction.classList.remove('is-on');
    scheduleSceneStoryBeat(idx);
  }

  function toggleCurrentExplode() {
    stopDirectorMode();
    const idx = Math.round(journeyP);
    const sc = scenes[idx];
    if (typeof sc?.toggleExplode !== 'function') return;
    const on = sc.toggleExplode();
    explodeLegends[idx]?.classList.toggle('is-visible', on);
    slideOverlays[idx]?.classList.toggle('is-exploded', on);
    if (idx === 0) btnSlideAction.classList.toggle('is-on', on);
    btnExplode.classList.toggle('is-on', on);
    syncDomToJourney(journeyP);
  }

  function triggerSlideAction() {
    clearBeatTimers();
    stopDirectorMode();
    const idx = Math.round(journeyP);
    if (idx === 0) {
      toggleCurrentExplode();
    } else if (idx === 1) {
      const active = p2.triggerAutoCrisis();
      btnSlideAction.classList.toggle('is-on', active);
      if (!active) syncP2Hud(0);
    } else if (idx === 2) {
      const nextStrat = STRATEGY_ORDER[(STRATEGY_ORDER.indexOf(currentStrategy) + 1) % STRATEGY_ORDER.length];
      applyStrategy(nextStrat);
    } else if (idx === 3) {
      toggleP4AutoScan();
    } else if (idx === 4) {
      const nextEvt = P5_EVENT_ORDER[(P5_EVENT_ORDER.indexOf(currentP5Event) + 1) % P5_EVENT_ORDER.length];
      applyP5Event(nextEvt);
    } else if (idx === 5) {
      const nextMode = P6_MODE_ORDER[(P6_MODE_ORDER.indexOf(currentP6Mode) + 1) % P6_MODE_ORDER.length];
      applyP6Mode(nextMode);
    } else if (idx === 6) {
      applyP7Step((currentP7Step + 1) % P7_STEPS.length);
    } else if (idx === 7) {
      applyP8View(currentP8View === 'stores' ? 'matrix' : 'stores');
    } else {
      qaDrawer.hidden = !qaDrawer.hidden;
    }
  }

  function toggleLiteMode() {
    liteMode = !liteMode;
    document.body.classList.toggle('is-lite', liteMode);
    btnLite.classList.toggle('is-on', liteMode);
    renderer.setPixelRatio(liteMode ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
  }

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  document.addEventListener('click', (ev) => {
    const gotoBtn = ev.target.closest('[data-goto]');
    if (gotoBtn) {
      goToSlide(Number(gotoBtn.dataset.goto));
      return;
    }
    const segBtn = ev.target.closest('[data-strategy]');
    if (segBtn) {
      clearBeatTimers();
      stopDirectorMode();
      applyStrategy(segBtn.dataset.strategy);
      return;
    }
    const evtBtn = ev.target.closest('[data-event]');
    if (evtBtn) {
      clearBeatTimers();
      stopDirectorMode();
      applyP5Event(evtBtn.dataset.event);
      return;
    }
    const causalBtn = ev.target.closest('[data-causal]');
    if (causalBtn) {
      clearBeatTimers();
      stopDirectorMode();
      applyP6Mode(causalBtn.dataset.causal);
      return;
    }
    const stepBtn = ev.target.closest('[data-step]');
    if (stepBtn) {
      clearBeatTimers();
      stopDirectorMode();
      applyP7Step(Number(stepBtn.dataset.step));
      return;
    }
    const p8Btn = ev.target.closest('[data-p8view]');
    if (p8Btn) {
      clearBeatTimers();
      stopDirectorMode();
      applyP8View(p8Btn.dataset.p8view);
      return;
    }
    const btn = ev.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.dataset.action;
    if (act === 'next') goToSlide(Math.round(targetJourneyP) + 1);
    else if (act === 'prev') goToSlide(Math.round(targetJourneyP) - 1);
    else if (act === 'replay') replayCurrent();
    else if (act === 'slide-action' || act === 'p2-crisis') triggerSlideAction();
    else if (act === 'p4-autoscan') toggleP4AutoScan();
    else if (act === 'toggle-explode') toggleCurrentExplode();
    else if (act === 'toggle-director') toggleDirectorMode();
    else if (act === 'toggle-audio') toggleAudio();
    else if (act === 'toggle-notes') notesDrawer.hidden = !notesDrawer.hidden;
    else if (act === 'toggle-qa') qaDrawer.hidden = !qaDrawer.hidden;
    else if (act === 'toggle-lite') toggleLiteMode();
    else if (act === 'toggle-fs') toggleFullscreen();
    else if (act === 'timer-toggle') toggleTimer();
    else if (act === 'timer-reset') resetTimer();
  });

  // Continuous inertial scroll scrubbing with gentle magnetic settle onto chapters
  window.addEventListener(
    'wheel',
    (ev) => {
      if (fieldViewer.open || !notesDrawer.hidden || !qaDrawer.hidden) return;
      stopDirectorMode();
      cancelVideoTransition();
      clearBeatTimers();
      glideAnim = null;
      clearAllExplodes(false);

      const step = THREE.MathUtils.clamp(ev.deltaY, -180, 180) * 0.00145;
      targetJourneyP = THREE.MathUtils.clamp(targetJourneyP + step, 0, MAX_P);

      if (wheelSettleTimer) clearTimeout(wheelSettleTimer);
      wheelSettleTimer = setTimeout(() => {
        const snapTarget = Math.round(targetJourneyP);
        if (Math.abs(snapTarget - journeyP) > 0.008) {
          glideAnim = {
            from: journeyP,
            to: snapTarget,
            startTs: performance.now(),
            durationMs: Math.max(480, Math.abs(snapTarget - journeyP) * 860),
          };
          targetJourneyP = snapTarget;
        } else {
          onSlideSettled(snapTarget);
        }
      }, 360);
    },
    { passive: true }
  );

  stageShell.addEventListener('pointermove', (ev) => {
    const rect = stageShell.getBoundingClientRect();
    const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
    pointer.nx = THREE.MathUtils.clamp(nx, -1, 1);
    pointer.ny = THREE.MathUtils.clamp(ny, -1, 1);
  });
  stageShell.addEventListener('pointerleave', () => {
    pointer.nx = 0;
    pointer.ny = 0;
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target && ['INPUT', 'TEXTAREA'].includes(ev.target.tagName)) return;
    const k = ev.key;
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === ' ') {
      ev.preventDefault();
      goToSlide(Math.round(targetJourneyP) + 1);
    } else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') {
      ev.preventDefault();
      goToSlide(Math.round(targetJourneyP) - 1);
    } else if (k >= '1' && k <= '9') {
      goToSlide(Number(k) - 1);
    } else if (k === '0') {
      goToSlide(9);
    } else if (k === 'a' || k === 'A') {
      toggleDirectorMode();
    } else if (k === 's' || k === 'S') {
      toggleAudio();
    } else if (k === 'r' || k === 'R') {
      replayCurrent();
    } else if (k === 'e' || k === 'E') {
      triggerSlideAction();
    } else if (k === 'x' || k === 'X') {
      toggleCurrentExplode();
    } else if (k === 'h' || k === 'H') {
      studioDock.classList.toggle('is-pinned');
    } else if (k === 'n' || k === 'N') {
      notesDrawer.hidden = !notesDrawer.hidden;
    } else if (k === 'q' || k === 'Q') {
      qaDrawer.hidden = !qaDrawer.hidden;
    } else if (k === 'm' || k === 'M') {
      toggleLiteMode();
    } else if (k === 'f' || k === 'F') {
      toggleFullscreen();
    } else if (k === 'Escape') {
      stopDirectorMode();
      qaDrawer.hidden = true;
      notesDrawer.hidden = true;
      studioDock.classList.remove('is-pinned');
    }
  });

  window.__DECK_API__ = {
    goToSlide,
    setJourneyP: (val) => {
      stopDirectorMode();
      cancelVideoTransition();
      clearBeatTimers();
      glideAnim = null;
      journeyP = THREE.MathUtils.clamp(val, 0, MAX_P);
      targetJourneyP = journeyP;
      scenes.forEach((s) => s.resetAnimation(true));
      syncDomToJourney(journeyP);
    },
    getJourneyP: () => journeyP,
    getVideoState: () => ({
      active: Boolean(activeVideoTransition),
      key: activeVideoTransition?.key || null,
      visible: Boolean(transitionVideo?.classList.contains('is-visible')),
      paused: Boolean(transitionVideo?.paused),
      currentTime: transitionVideo ? Number(transitionVideo.currentTime.toFixed(3)) : 0,
      duration: transitionVideo && Number.isFinite(transitionVideo.duration) ? Number(transitionVideo.duration.toFixed(3)) : 0,
      hasVideos: {
        '0->1': Boolean(transVideos['0->1']),
        '1->2': Boolean(transVideos['1->2']),
        '2->3': Boolean(transVideos['2->3']),
        '8->9': Boolean(transVideos['8->9']),
      },
    }),
    replayCurrent,
    triggerSlideAction,
    toggleCurrentExplode,
    toggleDirectorMode,
    toggleAudio,
    setP2Crisis: (v, instant = false) => {
      clearBeatTimers();
      p2.setCrisisTarget(v, instant);
      syncP2Hud(v);
    },
    setStrategy: (key, instant = false) => {
      clearBeatTimers();
      applyStrategy(key, instant);
    },
    setP4Scan: (v01, instant = false) => {
      clearBeatTimers();
      applyP4Scan(v01, instant);
    },
    setP5Event: (key, instant = false) => {
      clearBeatTimers();
      applyP5Event(key, instant);
    },
    setP6Mode: (key, instant = false) => {
      clearBeatTimers();
      applyP6Mode(key, instant);
    },
    setP7Step: (idx, instant = false) => {
      clearBeatTimers();
      applyP7Step(idx, instant);
    },
    setP8View: (key, instant = false) => {
      clearBeatTimers();
      applyP8View(key, instant);
    },
    getSlide: () => Math.round(journeyP),
  };

  // Deterministic initialization from URL params
  const initP = params.has('p')
    ? THREE.MathUtils.clamp(Number(params.get('p')), 0, MAX_P)
    : params.has('scene')
      ? THREE.MathUtils.clamp(Number(params.get('scene')), 0, MAX_P)
      : 0.0;
  const initCrisis = params.has('crisis') ? Number(params.get('crisis')) : 0;
  const initExplode = params.get('explode') === '1';
  const initStrategy = params.get('strategy') || 'mcmf';
  const initScan = params.has('scan') ? Number(params.get('scan')) : 0.48;
  const initEvent = params.get('event') || 'drizzle';
  const initCausal = params.get('causal') || 'mcmf';
  const initStep = params.has('step') ? Number(params.get('step')) : 4;
  const initP8View = params.get('p8view') || 'stores';
  const hasExplicitT = params.has('t');
  const initAnimT = hasExplicitT ? Number(params.get('t')) : null;

  applyStrategy(initStrategy, isScreenshot);
  applyP4Scan(initScan, isScreenshot);
  applyP5Event(initEvent, isScreenshot);
  applyP6Mode(initCausal, isScreenshot);
  applyP7Step(initStep, isScreenshot);
  applyP8View(initP8View, isScreenshot);

  journeyP = initP;
  targetJourneyP = initP;

  if (hasExplicitT) {
    scenes.forEach((s) => s.setAnimTime(initAnimT));
    p1ArriveElapsed = initAnimT;
  } else if (isScreenshot || initP > 0.001) {
    scenes.forEach((s) => s.resetAnimation(true));
    p1ArriveElapsed = 3.5;
  } else {
    scenes.forEach((s, idx) => s.resetAnimation(idx !== 0));
    p1ArriveElapsed = 0;
  }

  p2.setCrisisTarget(initCrisis, isScreenshot);
  syncP2Hud(initCrisis);

  if (initExplode) {
    const initIdx = Math.round(initP);
    if (typeof scenes[initIdx]?.setExploded === 'function') {
      scenes[initIdx].setExploded(true, isScreenshot);
      explodeLegends[initIdx]?.classList.add('is-visible');
      slideOverlays[initIdx]?.classList.add('is-exploded');
    }
  }

  updateChapterMeta(Math.round(journeyP));
  syncDomToJourney(journeyP);

  let lastTs = performance.now();
  let elapsed = 0;

  function renderFrame(dt, nowMs = performance.now()) {
    elapsed += dt;
    if (journeyP < 0.05 && !isScreenshot) {
      p1ArriveElapsed += dt;
    }

    // Monitor Scheme B opening 3D video for crisp sub-frame handoff into live WebGL
    if (activeVideoTransition && transitionVideo && !activeVideoTransition.handoffDone) {
      const dur = transitionVideo.duration;
      if (Number.isFinite(dur) && dur > 0.3 && dur - transitionVideo.currentTime <= 0.16) {
        finishOpeningVideoHandoff();
      }
    }

    if (glideAnim) {
      const t = THREE.MathUtils.clamp((nowMs - glideAnim.startTs) / glideAnim.durationMs, 0, 1);
      journeyP = THREE.MathUtils.lerp(glideAnim.from, glideAnim.to, easeInOutQuart(t));
      if (t >= 1) {
        const landed = glideAnim.to;
        journeyP = landed;
        glideAnim = null;
        syncDomToJourney(journeyP);
        onSlideSettled(landed);
      } else {
        syncDomToJourney(journeyP);
      }
    } else if (!activeVideoTransition && Math.abs(targetJourneyP - journeyP) > 0.0005) {
      journeyP += (targetJourneyP - journeyP) * Math.min(1, dt * 8.5);
      if (Math.abs(targetJourneyP - journeyP) <= 0.0005) journeyP = targetJourneyP;
      syncDomToJourney(journeyP);
    }

    const opts = {
      lite: liteMode,
      reducedMotion: prefersReduced || (isScreenshot && !hasExplicitT),
      freezeAnimTime: isScreenshot && hasExplicitT,
      onCrisisSync: (v) => syncP2Hud(v),
      onScanSync: (v) => syncP4Hud(v),
    };

    const seg = Math.min(MAX_P - 1, Math.floor(journeyP));
    const frac = THREE.MathUtils.clamp(journeyP - seg, 0, 1);

    // Rest states render directly to screen with zero FBO cost & full MSAA sharpness
    if (frac <= 0.001) {
      scenes[seg].update(dt, elapsed, pointer, opts, 0);
      if (seg === 3 && currentP4Auto && p4.getScanPos) syncP4Hud(p4.getScanPos());
      renderer.setRenderTarget(null);
      renderer.render(scenes[seg].scene, scenes[seg].camera);
      return;
    }
    if (frac >= 0.999) {
      const next = seg + 1;
      scenes[next].update(dt, elapsed, pointer, opts, 0);
      if (next === 3 && currentP4Auto && p4.getScanPos) syncP4Hud(p4.getScanPos());
      renderer.setRenderTarget(null);
      renderer.render(scenes[next].scene, scenes[next].camera);
      return;
    }

    // Continuous Anamorphic Cinema Speed-Ramp Push-In / Pull-Out across all 9 seams.
    // Freeze incoming destination scene's animTime while transition blur is heavy so the
    // FULL Hitchcock Dolly Zoom + orbital arc erupts in razor-sharp focus upon arrival!
    const seam = SEAM_CONFIG[seg] || SEAM_CONFIG[0];
    const destIdx = glideAnim ? glideAnim.to : targetJourneyP >= journeyP ? seg + 1 : seg;
    const freezeIncoming = !isScreenshot && Math.abs(journeyP - destIdx) > 0.16;
    const optsSeg = freezeIncoming && destIdx === seg ? { ...opts, freezeAnimTime: true } : opts;
    const optsNext = freezeIncoming && destIdx === seg + 1 ? { ...opts, freezeAnimTime: true } : opts;

    if (seg === 0) {
      p1.update(dt, elapsed, pointer, optsSeg, frac);
      p2.update(dt, elapsed, pointer, optsNext, -(1 - frac));
    } else if (seg === 1) {
      p2.update(dt, elapsed, pointer, optsSeg, frac);
      p3.update(dt, elapsed, pointer, optsNext, 1 - frac);
    } else if (seg === 2) {
      p3.update(dt, elapsed, pointer, optsSeg, 0);
      p4.update(dt, elapsed, pointer, optsNext, -(1 - frac));
    } else {
      scenes[seg].update(dt, elapsed, pointer, optsSeg, frac);
      scenes[seg + 1].update(dt, elapsed, pointer, optsNext, -(1 - frac));
    }

    compositor.uniforms.uCenter.value.set(seam.center[0], seam.center[1]);
    compositor.uniforms.uDir.value = seam.dir;
    compositor.uniforms.uVelocity.value = liteMode ? 0.0 : 0.0038;

    renderer.setRenderTarget(rtA);
    renderer.render(scenes[seg].scene, scenes[seg].camera);

    renderer.setRenderTarget(rtB);
    renderer.render(scenes[seg + 1].scene, scenes[seg + 1].camera);

    compositor.uniforms.uTexA.value = rtA.texture;
    compositor.uniforms.uTexB.value = rtB.texture;
    compositor.uniforms.uMix.value = frac;

    renderer.setRenderTarget(null);
    renderer.render(compositor.scene, compositor.camera);
  }

  if (isScreenshot) {
    await document.fonts?.ready;
    renderFrame(0.016);
    requestAnimationFrame(() => {
      renderFrame(0.016);
      document.body.id = 'screenshot-ready';
    });
    return;
  }

  function tick(now) {
    requestAnimationFrame(tick);
    if (document.hidden) {
      lastTs = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    renderFrame(dt, now);
    lastTs = now;
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) lastTs = performance.now();
  });

  requestAnimationFrame(tick);
}

init().catch((err) => console.error('TwinFlow Deck init failed:', err));
