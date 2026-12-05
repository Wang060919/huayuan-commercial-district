# TwinFlow 智巡 · 郑州花园路商圈三维实景漫游（Colab 升级与性能优化版）

覆盖郑州市金水区花园路核心商圈（正弘城、交通银行河南省分行钟楼、新田 360 广场国贸店及周边 1.91 × 0.75 km 街区与远景天际线）的纯离线 WebGL 三维实景漫游系统。

## 目录结构

```text
花园路商圈/
├── 新版-Colab升级优化版/             # 【当前主推】Colab 升级与性能优化版交付目录
│   ├── 商圈漫游-Colab升级版.html      # 36.58 MiB 单文件离线漫游网页（Git 追踪）
│   ├── 花园路商圈·Colab升级版-web.glb # 29.39 MiB WebP + Draco 压缩场景（Git 追踪）
│   ├── 效果预览/                      # 新版 4K 渲染对比图与细节图
│   ├── 花园路商圈·Colab升级版.glb     # 原始未压缩 GLB（143.16 MiB，托管于 Release）
│   └── 花园路商圈·Colab升级版.blend   # 升级版 Blender 工程（72.96 MiB，托管于 Release）
├── 旧版-建筑展示版/                  # 初始建筑展示版归档目录
│   ├── 效果预览/                      # 旧版 4K 效果图与细节对照图（Git 追踪）
│   ├── 商圈漫游.html                  # 旧版单文件漫游网页（52.78 MiB，托管于 Release）
│   ├── 花园路商圈·建筑展示版.glb       # 旧版 GLB（106.60 MiB，托管于 Release）
│   ├── 花园路商圈·建筑展示版.blend     # 旧版 Blender 工程（48.06 MiB，托管于 Release）
│   └── 花园路商圈·建筑巡游.mp4         # 1080p 巡游成片视频（132.58 MiB，托管于 Release）
├── 漫游源码/                         # Three.js 运行时源码、GLB 压缩、打包与导出脚本
└── Colab云端升级/                    # Colab 云端光照烘焙 Notebook、脚本与贴图资产
```

## 离线打开方式

直接用现代桌面浏览器（Chrome / Edge，需开启 WebGL 2 硬件加速）双击或通过 `file://` 打开：

- [新版-Colab升级优化版/商圈漫游-Colab升级版.html](新版-Colab升级优化版/商圈漫游-Colab升级版.html)（**36.58 MiB**，单文件内嵌全部源码、Draco 解码器、车辆模型与 gzip 压缩 WebP/Draco 场景 GLB，零外部网络请求）

效果预览图分别归档于 [新版-Colab升级优化版/效果预览/](新版-Colab升级优化版/效果预览/) 与 [旧版-建筑展示版/效果预览/](旧版-建筑展示版/效果预览/)。

操作说明：
- **左键拖动**：场景平移；**右键 / Shift + 左键拖动**：原地转向；**滚轮**：沿光标方向缩放；**Alt + 左键**：绕点击构件旋转
- **位置与视角**：内置商圈全景、正弘城、正弘城入口、路口·交行钟楼、钟楼路面倒影、国贸 360、国贸街角 7 个预设，支持保存与恢复自定义视角
- **环境控制**：支持 4 个时段（午后 16:30 / 日落 18:10 / 蓝调 18:50 / 深宵 21:30）与 3 种天气（晴朗 / 雨后 / 细雨）连续过渡

---

## 主要性能优化措施

1. **Web 资产管线重构（[漫游源码/scripts/optimize-glb.mjs](漫游源码/scripts/optimize-glb.mjs)、[build.mjs](漫游源码/build.mjs)、[src/page.html](漫游源码/src/page.html)）**
   - 剔除尾部未使用的多余 `TEXCOORD` 属性，执行 `dedup` 与 `prune`，按贴图用途将 48 张纹理转码为 `EXT_texture_webp`（法线/ORM/遮罩采用无损或高质量压缩），并应用 Draco Edgebreaker 网格压缩，产出 [新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb](新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb)（**143.16 MiB → 29.39 MiB**）。
   - `build.mjs` 自动启用 gzip 压缩并在 `main.js` 中通过流式 `DecompressionStream('gzip')` + `Uint8Array.fromBase64` 与并行 Draco Worker 解码还原，单文件 HTML 体积由 **84.87 MiB 降至 36.58 MiB（-56.9%）**。

2. **着色器统一与零运行时卡顿（[atmosphere.js](漫游源码/src/atmosphere.js)、[blocks.js](漫游源码/src/blocks.js)、[bank-lighting.js](漫游源码/src/bank-lighting.js)、[landmarks.js](漫游源码/src/landmarks.js)、[wet-reflections.js](漫游源码/src/wet-reflections.js)、[plaza-probe.js](漫游源码/src/plaza-probe.js)）**
   - 将原先按参数/材质名/实例生成的定制 GLSL 常量拆分为共享 `uniform` 与统一 `customProgramCacheKey`，同时将 `OutputPass + displayDither` 合并为 `FinalOutputPass`。
   - 保持 `plaza-probe.js` 烘焙通道开启主场景一致的 `shadowMap` 宏并在初始化阶段预编译雨后平面反射场景，消除首次切换机位时的运行时 Shader 编译掉帧。

3. **几何合批、纹理与 CPU 热路径优化（[main.js](漫游源码/src/main.js)、[roads.js](漫游源码/src/roads.js)、[fleet.js](漫游源码/src/fleet.js)、[street-life.js](漫游源码/src/street-life.js)、[city-fringe.js](漫游源码/src/city-fringe.js)）**
   - 将主场景静态不透明纯色/纯 AO 材质按 3 分区（`north` / `mid` / `south`）+ `global` 合并顶点颜色、`aPbr` 与 `aEmissive` 属性合批提交；合并车辆静态构件与静态跑车部件，缩减行人脚底吸附采样顶点数，剔除无效 `CastShadow` 与未使用属性。
   - 重写 `roads.js` 1024² 道路微观纹理生成为查表 + `DataTexture` 直接上传，批处理 `city-fringe.js` Canvas 路径并消除数千次 `shadowBlur` 调用；为拾取射线加入 `worldBox` 距离排序早停。

---

## 性能实测对比

测试环境：Linux Chrome Headless（`--use-gl=angle --use-angle=gl --ignore-gpu-blocklist`），GPU：`ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 4060 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)`，分辨率：`1920 × 1080`（`renderScale = 1`，`HalfGTAO` 开启），全程拦截外部 HTTP/HTTPS 请求（0 请求、0 报错）。

| 指标 | 优化前基线 | 优化后实测 | 变化 |
| :--- | :--- | :--- | :--- |
| 单文件 HTML 体积 | `84.87 MiB` | `36.58 MiB`（`38,354,888` bytes） | **-56.9%** |
| 场景 GLB 体积 | `143.16 MiB`（原版） | `29.39 MiB`（`-web.glb`） | **-79.5%** |
| `DOMContentLoaded` | `2,249 ms` | `1,659 ms`（热启动）/ `1,865 ms`（首次） | **-26.2%** |
| 模型可交互就绪（暖缓存） | `10,544 ms`（冷缓存 `33,489 ms`） | `7,368 ms`（首轮含预编译 `11,180 ms`） | **-30.1%** |
| 着色器 Program 数（初始 → 漫游后） | `172 → 218` | `166 → 167` | **消除运行时重编** |
| `entry` / `bank` 切换峰值卡顿（P95） | `941.6 ms` / `625.9 ms` | `14.9 ms` / `16.8 ms`（`renderStill+rAF`） | **-98% / -97%** |
| 4 秒巡游 `rAF` 帧率与峰值 Draw Calls | `60.03 fps` · 峰值 `972 calls` | `59.83 fps` · 峰值 `706 calls` | **Draw Calls -27.4%** |

各 preset 视角 Draw Calls（`1920 × 1080`）：
- **正弘城（`north`）**：`685 → 530`
- **正弘城入口（`entry`）**：`679..972 → 472`（交互）/ `519`（定帧）
- **路口 · 交行钟楼（`bank`）**：`393..692 → 269`（交互）/ `334`（定帧）
- **钟楼路面倒影（`bankReflection`）**：`631..925 → 430`（交互）/ `511`（定帧）
- **国贸街角（`corner`）**：`452 → 291`（交互）/ `339`（定帧）
- **国贸 360（`south`）**：`397 → 299`（交互）/ `302`（定帧）
- **商圈全景（`all`）**：`753 → 583`

---

## 本地重新构建

系统依赖：`Node.js`、`ImageMagick`（用于 WebP 贴图压缩，需在系统 `/usr/bin/magick` 或 `PATH` 中可用）。

```bash
cd 漫游源码
npm ci
npm run build          # 默认打包新版 ../新版-Colab升级优化版/商圈漫游-Colab升级版.html
npm run optimize-glb   # 基于原版 Colab GLB 生成 ../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb
npm run build:colab    # 压缩 Web GLB 并重新生成新版 HTML
npm run build:legacy   # 重新构建旧版 ../旧版-建筑展示版/商圈漫游.html
```

---

## GitHub Release 大文件交付资产（`v1.0-assets`）

由于单文件体积极限（100 MiB），以下原始三维工程、未压缩模型与巡游视频文件已托管于本仓库 Release `v1.0-assets`：

- `花园路商圈·建筑巡游.mp4`（132.58 MiB，1080p 建筑巡游成片）
- `花园路商圈·Colab升级版.glb`（143.16 MiB，Colab 云端烘培升级原始未压缩 GLB）
- `花园路商圈·Colab升级版.blend`（72.96 MiB，Blender 升级工程文件）
- `花园路商圈·建筑展示版.glb`（106.60 MiB，基础建筑展示版 GLB）
- `花园路商圈·建筑展示版.blend`（48.06 MiB，基础建筑展示版 Blender 工程）
- `商圈漫游.html`（52.78 MiB，优化前原版单文件漫游 HTML）
