# TwinFlow 智巡 · 花园路商圈三维数字孪生调度系统

覆盖郑州市金水区花园路核心商圈（正弘城、交通银行河南省分行钟楼、新田 360 广场国贸店及周边 **1.91 × 0.75 km** 街区与远景天际线）的纯离线 WebGL 三维数字孪生与 B/C 双端闭环调度系统（数智金水·青年黑客松 赛道一参赛作品）。

## 目录结构

```text
花园路商圈/
├── 新版-Colab升级优化版/                  # 【当前主推】数字孪生交付目录
│   ├── 商圈漫游-Colab升级版.html           # 17.88 MiB（18,749,207 B）单文件离线数字孪生程序（Git 追踪）
│   ├── 花园路商圈·Colab升级版-web.glb      # 15.66 MiB（16,416,236 B）WebP + Draco 压缩场景（Git 追踪）
│   ├── 效果预览/                           # 新版 4K 渲染图与细节对照图（Git 追踪）
│   ├── TwinFlow智巡-花园路商圈-演示视频.mp4 # 138.98 MiB（145,728,751 B · 158.80 s）1080p 演示成片（托管于 Release）
│   ├── 花园路商圈·Colab升级版.glb          # 原始未压缩 GLB（143.16 MiB，托管于 Release）
│   └── 花园路商圈·Colab升级版.blend        # 升级版 Blender 工程（72.96 MiB，托管于 Release）
├── 路演PPT/                               # 10 页交互式 WebGL 路演演示系统与构建源码
│   ├── TwinFlow智巡-路演PPT-完整10页.html  # 17.63 MiB（18,491,429 B）单文件离线交互式路演 PPT
│   ├── build.mjs                          # 路演 PPT 打包脚本
│   ├── src/                               # 10 幕场景模块、声画同步与提词/答辩抽屉源码
│   └── assets/                            # 分层图层与过渡动画资产
├── 漫游源码/                              # Three.js 运行时、TwinFlow 运营调度引擎、测试与打包脚本
└── archive/                               # 历史归档目录
    ├── 旧版-建筑展示版/                    # 初始建筑展示版 4K 效果图（大体积 .blend/.glb/.html/.mp4 托管于 Release）
    └── Colab云端升级/                     # Colab 云端光照烘焙 Notebook、脚本与 2K 烘焙贴图资产
```

---

## 核心交付入口

- **三维数字孪生单文件程序**：[新版-Colab升级优化版/商圈漫游-Colab升级版.html](新版-Colab升级优化版/商圈漫游-Colab升级版.html)（**17.88 MiB** / `18,749,207 B`，零外部网络请求，双击即可在现代桌面浏览器离线运行）
- **10 页交互式路演 PPT**：[路演PPT/TwinFlow智巡-路演PPT-完整10页.html](路演PPT/TwinFlow智巡-路演PPT-完整10页.html)（**17.63 MiB** / `18,491,429 B`，内置 2.5D 视差转场、互动推演控件与 `N` 提词 / `Q` 答辩速查）
- **效果预览图集**：[新版-Colab升级优化版/效果预览/](新版-Colab升级优化版/效果预览/) 与归档旧版 [archive/旧版-建筑展示版/效果预览/](archive/旧版-建筑展示版/效果预览/)

---

## 离线打开与数字孪生功能说明

直接用现代桌面浏览器（Chrome / Edge，需开启 WebGL 2 硬件加速）双击或通过 `file://` 打开 [新版-Colab升级优化版/商圈漫游-Colab升级版.html](新版-Colab升级优化版/商圈漫游-Colab升级版.html)（内嵌全部源码、Draco 解码器、轻量化车辆模型、12 店实景内饰图集、二进制压缩外围街区数据、运营调度 Web Worker 与 gzip 压缩 WebP/Draco 场景 GLB，零外部网络请求）。

核心交互说明：
- **基础漫游操作**：**左键拖动**平移；**右键 / Shift + 左键拖动**原地转向；**滚轮**沿光标方向缩放；**Alt + 左键**绕点击构件旋转。
- **B 端指挥与混合 LiDAR**：支持 16:00–23:00 滚动推演、`人工基线 / 局部贪心 / AI 全局最优（MCMF）` 同源对比（258 组客流 25 分钟内入座率 `63.2% → 81.0%`，弃单 `88 → 48` 组，承接利用率 `17.0% → 82.1%`）、4 类突发事件开关（细雨 / J·H 封控假设 / 地铁脉冲 / 双 Mall 闭店接力）、增广置换链与反事实校验、高空混合 LiDAR 粒子点云（`65,000` 粒子）及离线 HTML 诊断报告导出。
- **C 端随行闭环**：支持无支付模拟取号、防冲突原子锁桌、12 家零穿模门店引导、3D 沿街跟拍避障（`1× / 4× / 8×`）、在途封控重规划与到店幂等核销。
- **环境与机位预设**：支持 4 个时段（午后 16:30 / 日落 18:10 / 蓝调 18:50 / 深宵 21:30）、3 种天气（晴朗 / 雨后 / 细雨）及 7 个地标预设机位。

---

## 主要性能优化与工程重构

1. **Web 资产与外围上下文管线重构（[漫游源码/scripts/optimize-glb.mjs](漫游源码/scripts/optimize-glb.mjs)、[optimize-car.mjs](漫游源码/scripts/optimize-car.mjs)、[build.mjs](漫游源码/build.mjs)、[src/context-loader.js](漫游源码/src/context-loader.js)）**
   - 剔除冗余 `TANGENT` 与未使用的尾部 `TEXCOORD` 属性，执行 `dedup` 与 `prune`，按贴图用途转码为 `EXT_texture_webp` 并应用 Draco Edgebreaker 压缩，将核心场景 GLB 从 **143.16 MiB 压至 15.66 MiB（-89.1%）**，车辆模型同步轻量化为 `car-web.glb`（`756 KiB`）。
   - 将外围街区与远景上下文数据序列化为紧凑二进制包并在浏览器端流式解压加载，单文件离线 HTML 体积由优化前历史基线 **84.87 MiB 降至 17.88 MiB（`18,749,207 B`，-78.9%）**。

2. **着色器统一与零运行时卡顿（[atmosphere.js](漫游源码/src/atmosphere.js)、[blocks.js](漫游源码/src/blocks.js)、[bank-lighting.js](漫游源码/src/bank-lighting.js)、[landmarks.js](漫游源码/src/landmarks.js)、[wet-reflections.js](漫游源码/src/wet-reflections.js)、[plaza-probe.js](漫游源码/src/plaza-probe.js)）**
   - 将定制 GLSL 常量拆分为共享 `uniform` 与统一 `customProgramCacheKey`，合并 `OutputPass + displayDither` 为 `FinalOutputPass`，预编译雨后平面反射场景与混合 LiDAR 代理，消除首次切换机位时的运行时 Shader 编译掉帧。

3. **几何合批、混合 LiDAR 与门店零穿模工程（[main.js](漫游源码/src/main.js)、[pointcloud.js](漫游源码/src/ops/pointcloud.js)、[storefronts.js](漫游源码/src/ops/storefronts.js)）**
   - 按分区合并静态不透明网格与顶点属性；混合 LiDAR 点云表面代理复用水密世界网格实现 **0 新增城市顶点**；`prepareStorefrontGlb` 与 `resolveStorePose` 精确剔除冲突构件并采样墙前地面高程，完成 12 家门店内饰整合与零穿模布置。

---

## 资产体积对比与单元测试验收

| 指标 | 优化前基线 | 当前交付实测 | 变化 |
| :--- | :--- | :--- | :--- |
| 单文件 HTML 体积 | `84.87 MiB`（历史优化前基线） | **`17.88 MiB`**（`18,749,207` bytes） | **-78.9%** |
| 场景 Web GLB 体积 | `143.16 MiB`（`150,110,832` bytes） | **`15.66 MiB`**（`16,416,236` bytes） | **-89.1%** |
| 运营调度确定性单元测试（`node --test tests/`） | — | **6/6 全部通过**（`0 fail, 0 skipped`） | 验证锚点、MCMF 单调性、桥下隔离、反事实、敏感性矩阵与 C 端单席守恒 |

> 附：在 Linux Chrome Headless（`NVIDIA GeForce RTX 4060 Laptop GPU`, `1920 × 1080`, `renderScale = 1`, `HalfGTAO` 开启、外部请求 0 拦截）下实测 4 秒巡游 **`59.83 fps`**，峰值 Draw Calls 降至 `706 calls`（-27.4%），`entry/bank` 切机位 P95 峰值卡顿降至 `14.9 ms / 16.8 ms`。

---

## 本地构建与测试

系统依赖：`Node.js >= 18`、`ImageMagick`（用于 WebP 贴图压缩，需在系统 `/usr/bin/magick` 或 `PATH` 中可用）。

```bash
cd 漫游源码
npm ci
node --test tests/     # 运行全部 6 项确定性调度与拓扑单元测试
npm run build          # 默认打包新版 ../新版-Colab升级优化版/商圈漫游-Colab升级版.html
npm run optimize-glb   # 基于原版 Colab GLB 生成 ../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb
npm run build:colab    # 压缩 Web GLB 并重新生成新版 HTML
npm run build:legacy   # 重新构建旧版 ../archive/旧版-建筑展示版/商圈漫游.html
```

---

## GitHub Release 大文件交付资产（`v1.0-assets`）

由于 GitHub 单文件体积极限（100 MiB），以下演示成片视频、原始三维工程与未压缩模型托管于本仓库 Release `v1.0-assets`：

- `TwinFlow-demo-video.mp4`（138.98 MiB，1080p 赛道一演示成片，对应本地 `新版-Colab升级优化版/TwinFlow智巡-花园路商圈-演示视频.mp4`）
- `Colab.glb`（143.16 MiB，Colab 云端烘焙升级原始未压缩 GLB）
- `Colab.blend`（72.96 MiB，Blender 升级工程文件）
- `default.mp4`（132.58 MiB，1080p 旧版建筑巡游成片）
- `default.glb`（106.60 MiB，旧版基础建筑展示版 GLB）
- `default.blend`（48.06 MiB，旧版基础建筑展示版 Blender 工程）
- `default.html`（52.78 MiB，优化前原版单文件漫游 HTML）
