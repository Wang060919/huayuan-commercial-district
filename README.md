# TwinFlow 智巡 · 花园路商圈三维数字孪生调度系统

覆盖郑州市金水区花园路核心商圈（正弘城、交通银行河南省分行钟楼、凯旋广场、丹尼斯花园店、新田 360 广场国贸店及周边 **1.91 × 0.75 km** 街区与远景天际线）的纯离线 WebGL 三维数字孪生与 B/C 双端闭环调度系统（数智金水·青年黑客松 赛道一参赛作品）。

## 目录结构

```text
花园路商圈/
├── 新版-Colab升级优化版/                  # 【核心底座】纯商圈轻量化三维数字孪生交付目录
│   ├── 商圈漫游-Colab升级版.html           # 31.41 MiB（32,940,253 B）单文件离线商圈数字孪生程序
│   ├── 花园路商圈·Colab升级版-web.glb      # 35.63 MiB（37,359,152 B）WebP + Draco 压缩商圈场景
│   └── 效果预览/                           # 新版 4K 渲染图与建筑/展车细节对照图
├── 正弘B1暖食店/                           # 【室内样板与联动】S03 正弘 B1 暖食店 3D 样板与商圈联动版
│   ├── 商圈漫游·正弘B1样板.html            # 46.22 MiB（48,469,853 B）商圈 + 正弘 B1 进店漫游联动版
│   ├── 正弘B1暖食店·三维预览.html          # 15.14 MiB（15,872,616 B）独立 3D 室内漫游预览
│   ├── 模型/                               # 正弘B1暖食店.glb（47.17 MiB）与本地 .blend 工程
│   ├── 效果预览/                           # 11 张 4K Cycles 精渲静帧 + 11 张离线实机截图
│   └── blender/ web/ tools/ tests/         # 场景生成、烘焙打包脚本与离线自动化验收测试
├── C端小程序/                              # 【移动端随行】C 端随行 H5、实时优惠推送与暖食云逛店
│   ├── TwinFlow智巡-C端随行小程序.html     # 17.06 MiB（17,885,166 B）单文件离线手机随行演示版
│   ├── TwinFlow智巡-暖食H5发布包.zip       # 12.36 MiB（12,964,374 B）静态网站一键发布压缩包
│   ├── H5发布版/                           # 按需加载静态站点目录（首页 277 KiB + assets/）
│   └── src/ tests/ build.mjs               # 小程序源码、自动化回归测试与打包脚本
├── 路演PPT/                                # 【路演演示】10 页交互式 WebGL 路演系统与答辩稿
│   ├── TwinFlow智巡-路演PPT-完整10页.html  # 62.74 MiB（65,791,590 B）含 9 段 3D 转场视频单文件 PPT
│   ├── TwinFlow智巡-7分钟路演答辩稿.md     # 7 分钟口播稿 + 技术/商业答辩速查 + 沙盘按钮实操指南
│   ├── build.mjs                           # 路演 PPT 单文件打包脚本
│   ├── src/                                # 10 幕 2.5D 视差场景、声画同步与提词/答辩抽屉源码
│   └── assets/                             # 实地调研图（field/）、38 张图层（layers/）、9 段转场（transitions/）
├── 漫游源码/                               # Three.js 运行时、TwinFlow 运营调度引擎、测试与打包脚本
└── archive/                                # 仓库内轻量历史归档（旧版效果图与 Colab 烘焙脚本）
    ├── 旧版-建筑展示版/                    # 初始建筑展示版 4K 效果图
    └── Colab云端升级/                      # Colab 云端光照烘焙 Notebook、脚本与 2K 烘焙贴图资产
```

> 本地超大原始源文件（原始 `.blend` / 未压缩 `.glb` / 12 月 6 日初赛演示视频）、旧版 PPT 废弃单层底图及初赛官网提交包，统一归档于仓库外同级目录 `../_archive/`（见 `../_archive/README.md`）。

---

## 核心交付入口

- **纯商圈数字孪生单文件**：[新版-Colab升级优化版/商圈漫游-Colab升级版.html](新版-Colab升级优化版/商圈漫游-Colab升级版.html)（**31.41 MiB** / `32,940,253 B`，零外部网络请求，双击离线运行）
- **商圈 + 正弘 B1 进店联动版**：[正弘B1暖食店/商圈漫游·正弘B1样板.html](正弘B1暖食店/商圈漫游·正弘B1样板.html)（**46.22 MiB** / `48,469,853 B`，完整商圈调度 + 点击进入正弘 B1 暖食店 3D 室内）
- **正弘 B1 暖食店独立 3D 预览**：[正弘B1暖食店/正弘B1暖食店·三维预览.html](正弘B1暖食店/正弘B1暖食店·三维预览.html)（**15.14 MiB** / `15,872,616 B`，说明见 [正弘B1暖食店/README.md](正弘B1暖食店/README.md)）
- **C 端随行小程序（离线单文件 / H5）**：[C端小程序/TwinFlow智巡-C端随行小程序.html](C端小程序/TwinFlow智巡-C端随行小程序.html)（**17.06 MiB** / `17,885,166 B`，静态部署见 [C端小程序/README.md](C端小程序/README.md)）
- **10 页交互式路演 PPT 与答辩稿**：[路演PPT/TwinFlow智巡-路演PPT-完整10页.html](路演PPT/TwinFlow智巡-路演PPT-完整10页.html)（**62.74 MiB** / `65,791,590 B`，内置 9 段 3D 转场视频、实地照片灯箱与 `N` 提词 / `Q` 答辩速查）· [路演PPT/TwinFlow智巡-7分钟路演答辩稿.md](路演PPT/TwinFlow智巡-7分钟路演答辩稿.md)
- **效果预览图集**：[新版-Colab升级优化版/效果预览/](新版-Colab升级优化版/效果预览/) · [正弘B1暖食店/效果预览/](正弘B1暖食店/效果预览/) · [archive/旧版-建筑展示版/效果预览/](archive/旧版-建筑展示版/效果预览/)

---

## 离线打开与数字孪生功能说明

直接用现代桌面浏览器（Chrome / Edge，需开启 WebGL 2 硬件加速）双击或通过 `file://` 打开 [新版-Colab升级优化版/商圈漫游-Colab升级版.html](新版-Colab升级优化版/商圈漫游-Colab升级版.html)（内嵌全部源码、Draco 解码器、轻量化车辆模型、12 店实景内饰图集、二进制压缩外围街区数据、运营调度 Web Worker 与 gzip 压缩 WebP/Draco 场景 GLB，零外部网络请求）。

核心交互说明：
- **基础漫游操作**：**左键拖动**平移；**右键 / Shift + 左键拖动**原地转向；**滚轮**沿光标方向缩放；**Alt + 左键**绕点击构件旋转。
- **B 端指挥与混合 LiDAR**：支持 16:00–23:00 滚动推演、`人工基线 / 局部贪心 / AI 全局最优（MCMF）` 同源对比（258 组客流 25 分钟内入座率 `63.2% → 81.0%`，弃单 `88 → 48` 组，承接利用率 `17.0% → 82.1%`）、4 类突发事件开关（细雨 / J·H 封控假设 / 地铁脉冲 / 双 Mall 闭店接力）、增广置换链与反事实校验、高空混合 LiDAR 粒子点云（`73,700` 粒子）及离线 HTML 诊断报告导出。
- **C 端随行闭环**：支持无支付模拟取号、防冲突原子锁桌、12 家模拟门店引导、3D 沿街跟拍避障（`1× / 4× / 8×`）、在途封控重规划与到店幂等核销。
- **环境与机位预设**：支持 4 个时段（午后 16:30 / 日落 18:10 / 蓝调 18:50 / 深宵 21:30）、4 种天气（晴朗 / 雨后 / 细雨 / 雪天）及 20 个地标预设机位。选择「关虎屯站 H 口」或「东风路沿街橱窗」可查看入口和店面。选择「雪天」可看飘雪、积雪和车辙。选择「正弘城街面仰视」并设为「深宵」「细雨」可查看雨夜街景。实景对照可选「花园路天际线」「国贸 360 俯瞰」「凯旋广场」「万达坊街面」「东风路西段」「丹尼斯花园店」或「国贸 360 弧屏」，[建模参考与复现步骤](漫游源码/README.md#实景参照与机位)见源码说明。

---

## 实景对照范围

根据街拍、航拍和设计方公开资料重建了商业建筑外部形态。凯旋双塔采用设计方公布的 148 米，正弘城西侧塔楼暂按世玺中心拟合。关虎屯 H、J 口按项目路网对齐。楼位、地坪、可见楼层、交通和广告含推定内容，尚无现场控制点、实测点云及竣工图校核。页面中的混合 LiDAR 是对模型的可视化采样。

[源码说明](漫游源码/README.md#实景参照与机位)列出资料和构建方法。[独立几何检查](漫游源码/scripts/check-positions.py)度量网页压缩相对于同版数字母版造成的顶点变化。它无法测量真实建筑与模型间的差异。

## 主要性能优化与工程重构

1. **Web 资产与外围上下文管线重构（[漫游源码/scripts/optimize-glb.mjs](漫游源码/scripts/optimize-glb.mjs)、[optimize-car.mjs](漫游源码/scripts/optimize-car.mjs)、[build.mjs](漫游源码/build.mjs)、[src/context-loader.js](漫游源码/src/context-loader.js)）**
   - 保留法线贴图的切线数据，剔除未使用的 `TEXCOORD` 属性，执行 `dedup` 与 `prune`，按贴图用途转码为 `EXT_texture_webp` 并应用 22 位位置量化的 Draco Edgebreaker 压缩，将核心场景 GLB 从 **143.16 MiB 压至 35.63 MiB（-75.1%）**，车辆模型同步轻量化为 `car-web.glb`（`756 KiB`）。
   - 将外围街区与远景上下文数据序列化为紧凑二进制包并在浏览器端流式解压加载，单文件离线 HTML 体积由优化前历史基线 **84.87 MiB 降至 31.41 MiB（`32,940,253 B`，-63.0%）**。

2. **着色器统一与零运行时卡顿（[atmosphere.js](漫游源码/src/atmosphere.js)、[blocks.js](漫游源码/src/blocks.js)、[bank-lighting.js](漫游源码/src/bank-lighting.js)、[landmarks.js](漫游源码/src/landmarks.js)、[wet-reflections.js](漫游源码/src/wet-reflections.js)、[plaza-probe.js](漫游源码/src/plaza-probe.js)）**
   - 将定制 GLSL 常量拆分为共享 `uniform` 与统一 `customProgramCacheKey`，合并 `OutputPass + displayDither` 为 `FinalOutputPass`，预编译雨后平面反射场景与混合 LiDAR 代理，消除首次切换机位时的运行时 Shader 编译掉帧。

3. **几何合批、混合 LiDAR 与模拟门店布置（[main.js](漫游源码/src/main.js)、[pointcloud.js](漫游源码/src/ops/pointcloud.js)、[storefronts.js](漫游源码/src/ops/storefronts.js)）**
   - 按分区合并静态不透明网格与顶点属性；混合 LiDAR 点云表面代理复用水密世界网格实现 **0 新增城市顶点**；`prepareStorefrontGlb` 与 `resolveStorePose` 精确剔除冲突构件并采样墙前地面高程，完成 12 家门店内饰整合和到店点布置。

---

## 资产体积对比与单元测试验收

| 指标 | 优化前基线 | 当前交付实测 | 变化 |
| :--- | :--- | :--- | :--- |
| 单文件 HTML 体积 | `84.87 MiB`（历史优化前基线） | **`31.41 MiB`**（`32,940,253` bytes） | **-63.0%** |
| 场景 Web GLB 体积 | `143.16 MiB`（`150,110,832` bytes） | **`35.63 MiB`**（`37,359,152` bytes） | **-75.1%** |
| 运营调度确定性单元测试（`node --test tests/`） | — | **9/9 全部通过**（`0 fail, 0 skipped`） | 验证锚点、MCMF 单调性、桥下隔离、反事实、敏感性矩阵、C 端单席守恒、雪天切换与露天限制 |
| 离线成品与几何一致性测试 | — | **5/5 全部通过** | 两份 HTML 内嵌 GLB 字节一致，十二组地标与街道构件、全景三角面、H/J 口、斑马线和 20 个机位通过检查 |

> 以下帧率和调用数采自本次地标精修前的版本。在 Linux Chrome Headless（`NVIDIA GeForce RTX 4060 Laptop GPU`, `1920 × 1080`, `renderScale = 1`, `HalfGTAO` 开启、外部请求 0 拦截）下实测 4 秒巡游 **`59.83 fps`**，峰值 Draw Calls 降至 `706 calls`（-27.4%），`entry/bank` 切机位 P95 峰值卡顿降至 `14.9 ms / 16.8 ms`。

---

## 本地构建与测试

系统依赖：`Node.js >= 18`、`ImageMagick`（用于 WebP 贴图压缩，需在系统 `/usr/bin/magick` 或 `PATH` 中可用）。

```bash
cd 漫游源码
npm ci
node --test tests/     # 运行 9 项调度与天气测试和 5 项离线成品测试
npm run build          # 默认打包新版 ../新版-Colab升级优化版/商圈漫游-Colab升级版.html
npm run optimize-glb   # 基于原版 Colab GLB 生成 ../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb
npm run build:colab    # 压缩 Web GLB 并重新生成新版 HTML
npm run build:legacy   # 重新构建旧版 ../archive/旧版-建筑展示版/商圈漫游.html
```

---

## GitHub Release 大文件交付资产（`v1.0-assets`）

由于 GitHub 单文件体积极限（100 MiB），以下原始三维工程与未压缩源模型托管于本仓库 Release `v1.0-assets`：

- `Colab.glb`（143.16 MiB，Colab 云端烘焙升级原始未压缩 GLB，本地已归档至 `../_archive/legacy-binaries/新版-Colab原始源/`）
- `Colab.blend`（72.96 MiB，Blender 升级工程文件，本地已归档至 `../_archive/legacy-binaries/新版-Colab原始源/`）
- `default.glb`（106.60 MiB，旧版基础建筑展示版 GLB）
- `default.blend`（48.06 MiB，旧版基础建筑展示版 Blender 工程）
- `default.html`（52.78 MiB，优化前原版单文件漫游 HTML）
