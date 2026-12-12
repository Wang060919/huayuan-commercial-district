# TwinFlow 智巡 · 花园路商圈

双击 [新版-Colab升级优化版/商圈漫游-Colab升级版.html](../新版-Colab升级优化版/商圈漫游-Colab升级版.html)（或归档旧版 [archive/旧版-建筑展示版/商圈漫游.html](../archive/旧版-建筑展示版/商圈漫游.html)），即可在支持 WebGL 2 的浏览器中离线查看场景。模型、纹理、车辆和解码程序都内嵌在页面里。Blender 工程保留了可编辑的建筑几何，GLB 用于在其他三维软件中打开或重新构建网页。

## 实景参照与机位

右上角打开时段天气菜单，展开「位置与视角预设」。选「正弘城街面仰视」并切换到「深宵」「细雨」，可从花园路地面查看和现场照片接近的角度。「正弘城转角幕墙」适合看玻璃分格与内退连廊。「国贸 360 花园路侧」和「东风路站 F 口」分别对准礼带幕墙和地铁入口。

从「关虎屯站 H 口」查看站前台阶、扶手和站厅灯箱，从「东风路沿街橱窗」查看店铺内部、门厅和街树。窄屏下可通过右上角的天气按钮选择视角。

对照路口航拍时，选择「花园路天际线」并切换到蓝调和晴朗。左侧钟楼后方是凯旋双塔，右侧横带高楼按世玺中心拟合。另有「凯旋广场」「万达坊街面」「东风路西段」「丹尼斯花园店」「国贸 360 俯瞰」「国贸 360 弧屏」。巡游会依次经过这批机位。

| 区域 | 构建方式 | 参考图文 |
| --- | --- | --- |
| 正弘城东北角及双塔 | [转角幕墙](scripts/zh-facade.mjs)与[立体标志](scripts/zh-monogram.mjs)生成玻璃肋、吊灯、发光面板、招牌遮光纹理、入口雨棚、三联灯箱和塔身灯线。原有立体字和商场海报继续使用。 | 现场雨夜照片、[金水区商圈全景](https://www.jinshui.gov.cn/bmdt/9798476.jhtml) |
| 交通银行和花园路交叉口 | [钟楼](scripts/bank-detail.mjs)细化拱窗、石栏、四面钟及门廊照明。[路口](scripts/junction.mjs)补齐两幅道路间的缺口。 | [郑州市城管局街景](https://zzcgj.zhengzhou.gov.cn/xwgz/9833799.jhtml)、[大河报花园路街景](https://henan.sina.com.cn/news/z/2026-02-09/detail-inhmenrt9444005.shtml) |
| 凯旋中心与万达坊 | [双塔、商业裙楼和步行街](scripts/kaixuan.mjs)按设计方公布的 148 米双塔、27 米裙楼建模，带屋顶标识、橱窗、圆屏和出入口。 | [王董集团](https://www.wongtung.com/cn/projects/kai-xuan-plaza-2/)、[商场更名](https://app.dahecube.com/nweb/news/20220930/141070n1f78a4f1e1e.htm?artid=141070) |
| 东风路西段 | [横带塔楼与沿街商业](scripts/shixi.mjs)按可能的世玺中心外形补齐。楼名、约 124 米的模型高度和位置仍有不确定性。 | [东风路沿线航拍](https://www.jinshui.gov.cn/bmdt/9798476.jhtml)、[世玺中心外观](https://www.zzsxzx.cn/) |
| 丹尼斯花园店、农业路高架 | [街角百货与桥体](scripts/dennis.mjs)包含圆转角、立体竖招、屋顶字、桥墩及隔声罩。高度和间距按图估算。 | [Windmemories，2026 年 2 月实拍](https://commons.wikimedia.org/wiki/File:20260204_Dennis_Department_Store,_Huayuan_Road.jpg) |
| 新田 360 广场国贸店 | [国贸北区](scripts/guomao-detail.mjs)和[东侧商业街](scripts/guomao-street.mjs)补齐礼带、连续屋面、设备、招银大厦、弧屏、街角竖屏及沿街门厅。 | [郑州晚报北区街景](https://wap.zzwb.cn/news/381106.html)、[赢商网三屏照片](https://m.winshang.com/news733242.html) |
| 关虎屯站 A、H、J 口 | [站口与顶棚](scripts/guanhutun.mjs)沿用项目点位，浅色护板、站名和入口台阶参照同站 G 口。站内仅建模可从地面看到的一段。农科路的斑马线按项目步行线路布置。 | [2026 年 2 月 4 日，关虎屯站 G 口](https://commons.wikimedia.org/wiki/File:20260204_Guanhutun_Station_-_Entrance_G.jpg) |
| 东风路站 F 口 | [地铁入口](src/dongfeng-exit.js)沿用原始站点坐标，重建折板白檐、倾斜玻璃、站牌、电梯和扶梯地面段。 | [2026 年 11 月出入口启用报道](https://k.sina.com.cn/article_2773591493_a551a5c50190169xq.html) |

照片用于核对轮廓和相对位置。图文发布日期不一定是拍摄日期，尺寸、局部构造、广告和灯光按照片及原场景估算。网页没有嵌入参考照片。建筑和[步道](scripts/promenades.mjs)在 Web GLB 压缩前生成，原始 Blender 工程与 Colab 烘焙文件保持不变。东风路站 F 口、增植树木、动态车流、行人雨伞和雨后反光由 HTML 运行时生成。单独导入 GLB 时看不到这些动态及街具细节。

## 雪天

在右上角天气菜单选择「雪天」，可搭配四个时段和所有机位。切换到「正弘城转角幕墙」看沿街车辙，或切换到「正弘城入口」看雕塑与广场积雪。原有 18:35 细雨事件和初始天气保持不变。手动天气会持续生效，点击运营面板的细雨事件可恢复事件控制。

[降雪](src/snow.js)按世界坐标计算近、远两层雪花，使用屋顶高度图遮挡。积雪按表面朝向、露天程度与轮迹分布，随晴雪切换淡入淡出。车辙使用车道几何估算，未逐车记录轨迹。雪天调度沿用细雨的模拟参数，步速取平时的 0.88 倍，露天时长受同样的上限约束。

## 蓝调时刻的渲染架构

页面打开后，加载器读取内嵌 GLB，在材质合批前分别处理地标、道路、街坊。建筑和街具使用同一套以米为单位的坐标，巡游和自由相机共享时钟、投影与画面管线。下面的模块可以独立修改，然后重新构建。

| 模块 | 数据与实现 |
| --- | --- |
| 天空、空气与后期 | GLSL 在方向向量上连续计算蓝紫天顶、云层和西侧暖色余晖。PMREM 从同一天空直接烘焙 256 像素的环境反射。FogExp2 结合视线高度衰减，让楼顶和地面的雾浓度产生差别。HDR 场景先绘制到带深度的半浮点缓冲，再执行半分辨率 GTAO、对完整线性 HDR 画面提取高光的 Bloom、ACES 输出和显示端抖动。Bloom 的阈值为 1.13，强度 0.36，半径 0.60。 |
| 花园路 | 道路贴图在浏览器中基于同一张 1024 × 1024 粒料场，生成颜色、粗糙度、微高度和切线空间法线。车辙与普通路面使用不同粗糙度。路缘截面带倒角；护栏在路口断开，灯具用各自的实例变换定位；路面灯光由透明纹理承接。 |
| 正弘城、国贸 360 与交通银行河南省分行钟楼 | 铝板粗糙度和明度按板块变化。玻璃之后有实际建模的楼板、门洞、展示台与扶梯，侧移镜头即可看到视差。LED 图像保留动态流光，玻璃、金属、雕塑漆面共享环境反射。交行七根科林斯柱分别接受柱脚投光，四面钟保留冰蓝背光和深色指针。门前花岗岩水膜按当帧建筑和灯光投射平面倒影。 |
| 街坊和远景 | 分型立面根据楼层和开间绘制帘幕与成组灯光。近距离保留退进橱窗、屋面设备和女儿墙；远处建筑轮廓合并绘制。研究区外围简模与更远处的示意剪影分两个尺度衔接。 |
| 车流、树木及绘制成本 | 331 辆车按车道采样，其中 28 辆行驶在农业路高架上。180 位行人按视距和模式分批显示。轿车、SUV 和公交车按几何部件实例化，车灯光斑跟随每辆车；一辆独立跑车保留可动轮组。树冠按高度排布多层枝叶，树池边石、灯具和重复街具用实例绘制。静态建筑按材质与顶点属性合批，接触阴影复用主画面深度。 |

## 操作

| 操作 | 输入方式 |
| --- | --- |
| 平移视点 | 按住左键拖动 |
| 原地转向 | 按住右键拖动，或按住 Shift 后拖动左键 |
| 靠近、远离构件 | 把指针移到构件上，滚动滚轮 |
| 临时绕一个构件旋转 | 指向构件，按住 Alt 拖动左键 |
| 触屏转向、缩放、平移 | 单指拖动转向，双指捏合缩放，双指同步拖动平移 |
| 回到地标或保存自己的视角 | 展开页面上的“位置与视角” |

## 重新生成建筑几何

在本目录调用 Blender 5.3 和 Node.js。生成器读取随附的升级前场景，按米生成构件，保存可编辑工程，并为带法线贴图的图元导出切线。网页使用动态车流，静态车辆保存在 Blender 工程中。修改玻璃参数、倒角宽度或植被生成逻辑后，可用同一输入重新生成。

```sh
blender -b "blender/构造升级前场景.blend" --python-exit-code 1 -P blender/export_scene.py -- ../archive/旧版-建筑展示版
npm ci
npm run build:legacy
```

| 调整项目 | 生成模块 |
| --- | --- |
| 九点钟楼地块、柱廊、钟面与街角铺装 | `blender/bank_clock.py` |
| 原始展车导入 | `blender/showroom.py` |
| Colab 网页版展车、展台与橱窗对位 | [scripts/showroom.mjs](scripts/showroom.mjs) |
| 场景重建、可编辑文件及 GLB 导出入口 | `blender/export_scene.py` |
| 住宅栏杆、百叶与屋顶花园的面数 | `blender/budget.py` |
| 微倒角、柱脚、塔裙交接、折板回边与背透 | `blender/architecture.py` |
| 单窗起鼓、法线倾角与入口雕塑支座 | `blender/glass_sculpture.py` |
| 无障碍缓坡、铺装开口及沿街缘石 | `blender/crossings.py`、`blender/kerbstones.py` |
| 米制 UV、接地与滴水遮罩、GLB 切线 | `blender/surfaces.py`、`blender/tangent_frames.py` |
| 行道树与人物 | `blender/street_life.py`、`src/adult-mesh.js`、`src/plants.js`、`src/street-life.js` |

展示版 GLB 保留原坐标、材质和米制尺寸。页面以 gzip 内嵌整份 GLB，在浏览器中解压，可离线双击打开。编辑交付的展示版工程后，使用上述导出脚本可保留切线补全和材质参数。

## 重新构建网页

需要 Node.js 18 或更新版本和 npm（若重新压缩 Web 贴图还需安装 ImageMagick）。在源码文件夹中执行以下命令。

```sh
npm ci
npm run build         # 打包新版 ../新版-Colab升级优化版/商圈漫游-Colab升级版.html
npm run build:colab   # 从新版原始 GLB 生成地标细节并压缩为 -web.glb，再打包新版网页
npm run build:legacy  # 构建旧版 ../archive/旧版-建筑展示版/商圈漫游.html
```

首次安装依赖时需要网络或已填充的 npm 缓存。`build.mjs` 默认读取 `../新版-Colab升级优化版/花园路商圈·Colab升级版-web.glb` 并写到 `../新版-Colab升级优化版/商圈漫游-Colab升级版.html`。要保留现有网页、另存一个版本，可以指定输入与输出。

```sh
node build.mjs "../archive/旧版-建筑展示版/花园路商圈·建筑展示版.glb" "../archive/旧版-建筑展示版/商圈漫游-调整版.html"
```

参数中的相对路径以当前工作目录为起点。默认模型路径和输出路径以上述源码文件夹为基准。改动建筑后，从 Blender 导出使用米制坐标、Y 轴向上的 GLB，保留模型原点、材质、内嵌纹理和对象自定义属性，再运行构建。

修改地标几何时需从原始 GLB 重建。脚本在新版目录和仓库旁的 `../_archive/legacy-binaries/新版-Colab原始源/` 查找源文件。仅修改页面、天气和机位时可直接执行 `npm run build`。如要更新 B1 联动版，在安装好 Playwright 的环境中到 `../正弘B1暖食店` 执行 `node tools/bake-programs.cjs` 和 `node web/build.mjs`，再回到本目录执行 `node --test tests/`，检查两份 HTML 内嵌模型和解码后的构件。

## 可编辑母版与位置检查

从同一次构建导出 Web GLB 和压缩前的母版。下列命令使用全新临时目录，保留原始归档和已交付的文件。脚本需要可用的中文字体、ImageMagick、Blender 5.3 及 uv。生成目录中包含原精度 GLB、机位清单和带 20 台相机的 Blender 工程，纹理随工程打包。母版以米为单位，使用静态日光。浏览器另行绘制的内容见上文。

```sh
out="$(mktemp -d)"
TWINFLOW_MASTER="$out" node scripts/optimize-glb.mjs \
  "../../_archive/legacy-binaries/新版-Colab原始源/花园路商圈·Colab升级版.glb" "$out/web.glb"
blender -b --factory-startup --python-exit-code 1 -P blender/rebuilt_master.py -- "$out" "$out/商圈.blend"
uv run --script scripts/check-positions.py "$out/district-source.glb" "$out/web.glb"
```

[量化清理](scripts/mesh-quality.mjs)检测原始和预测量化后的退化三角面。保留法线贴图对应的切线，位置、法线和 UV 分别用 22、10、14 位量化。最终由 [离线成品测试](tests/district-artifacts.test.mjs)在世界坐标中再次遍历解码结果。实景图片没有提供测绘控制点，无法据此给出实际建筑误差或测绘精度认证。

## 重新生成验收截图

在源码目录安装截图工具并准备 Chromium 后，运行以下命令可从离线 HTML 导出 24 张 3840 × 2160 JPEG。已有 Chrome 的机器也可用环境变量 `CHROME_BIN` 指定可执行文件。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/screenshots.cjs
```

截图脚本通过 `?film=1` 使用网页预设和固定街景时刻，保留图像底部的数据署名。脚本另以六个构造机位生成 `细节对照/建筑构造细节.jpg`，其中包含交行柱廊与四面钟。入口广场使用 `entry`，钟楼近景和雨后倒影分别使用 `bank` 和 `bankReflection`。

## 重新录制巡游

在源码目录执行以下命令。FFmpeg 需支持 H.264 编码，可通过 `FFMPEG_BIN` 指定完整路径。脚本以 1920 × 1080 打开成片模式，在网页上按 60 帧每秒渲染 65.2 秒巡游。第二个参数可指定带环境声的媒体文件。现有历史视频保留原镜头，录制时请指定新的输出目录或先备份。

```sh
node scripts/record.cjs ../新版-Colab升级优化版
```

## 文件

| 文件 | 内容 |
| --- | --- |
| `src/main.js` | 加载场景、鼠标操作、视角保存与各模块装配 |
| `src/page.html` | 中文界面、模型说明与资源插入位置 |
| `src/landmarks.js`、`src/blocks.js` | 商业地标与周边建筑的实时细节 |
| `src/bank-lighting.js`、`src/wet-reflections.js` | 钟面与柱廊照明、街角水膜、平面倒影的多重采样与 Mipmap 粗糙度预滤波 |
| `src/landmark-media.js`、`src/south-finishes.js`、`src/plaza-probe.js` | 动态媒体与漫反射补光、国贸住宅亮窗和入口环境反射 |
| `src/far-city.js` | 2.1 至 5 公里的远景轮廓与地面图集 |
| `src/adult-mesh.js` | 行人网格、服装分区及步态姿势 |
| `src/city-fringe.js`、`src/fringe-layout.js`、`src/fringe-nature.js` | 研究区外的道路和建筑轮廓、简化立面与估算高度 |
| `src/roads.js`、`src/road-layout.js` | 道路材质、标线、灯具、护栏和按地理坐标放置的街具 |
| `src/plants.js`、`src/trees-layout.js` | 植被和点位 |
| `src/atmosphere.js`、`src/emission.js` | 天空、空气透视及发光材质的后期效果 |
| `src/tour.js`、`src/street-life.js`、`src/fleet.js` | 巡游机位、行人及车流 |
| `assets/car.glb` | 巡游车辆资产 |
| `scripts/screenshots.cjs`、`scripts/record.cjs` | 离线网页的成片、细节图及视频导出 |
| `build.mjs`、`package.json`、`package-lock.json` | 单文件打包与依赖版本 |

## 数据与示意范围

场景覆盖郑州市金水区花园路沿线，范围约 1.91 × 0.75 公里。道路和部分建筑轮廓使用 OpenStreetMap；补充轮廓采用 Shi 等人的东亚建筑数据，经 Overture Maps 获取并裁切。部分楼高来自 Wu 等人 2020 年 CNBH-10m 遥感估算。[OpenStreetMap 署名与许可](https://www.openstreetmap.org/copyright) · [东亚建筑轮廓，CC BY 4.0](https://doi.org/10.5281/zenodo.8174931) · [CNBH-10m，CC BY 4.0](https://doi.org/10.5281/zenodo.7923866)

核心区之外保留半径 2.1 公里内的 7451 个公开建筑轮廓，6285 个使用 CNBH 栅格中位数估高，44 个优先采用 OSM 层数乘以 3 米，1122 个缺测轮廓按面积推定高度。1269 段路网、7 片水域和 47 片公园绘入背景地面，桥面高程在外圈省略。2.1 至 5 公里范围沿公开轮廓简化远景建筑和路网。动物园林冠与园路照明属于示意。

重点商场、写字楼与交通银行钟楼参照建筑实景。楼内商铺、扶梯、家具、广告、逐窗灯光、车流、人流、交通信号和附属构件包含展示性设计。关虎屯站 H/J 口沿用项目路网坐标，其他入口参考 OSM 点位。现场尺寸、当前租户和实际运营数据仍需实地核对。[郑州国贸建筑实景](https://www.zzitc.com.cn/product.html) · [Christian de Vietri 与 UAP，Between Heaven and Earth](https://www.uapcompany.com/projects/between-heaven-and-earth)

跑车模型 Ferrari 458 Italia 由 vicent091036 创作，经 Three.js 示例获取，使用时调整了材质和行驶动画。实时天空在浏览器中程序化生成。道路和广场材质参考 Poly Haven 的 Asphalt 04 与 Granite Tile 04。[车辆原示例](https://threejs.org/examples/webgl_materials_car.html) · [车辆许可，CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [道路材质](https://polyhaven.com/a/asphalt_04) · [花岗岩材质](https://polyhaven.com/a/granite_tile_04) · [Poly Haven 许可，CC0](https://polyhaven.com/license)

## 本版验收

- 新版 Web GLB 共 2,719,132 个三角面，Khronos glTF Validator 报告 0 错误、0 警告。两份 HTML 嵌入的 GLB 与交付文件一致。14 项自动化测试通过。
- 以同次导出的未量化母版为基准，逐图元计算每个原顶点到解码结果中最近顶点的世界坐标距离。共 4,542,403 个顶点样本，中位数 0.014 毫米，P95 为 0.193 毫米，最大值 0.525 毫米。只衡量数字模型的压缩偏差，顶点可能重合或共享。
- 24 张场景图和六格构造细节图均为 3840 × 2160。新机位、晴雨雪切换、点云开关和 B1 往返已在本机离线 Chrome 中验证。

## 前期验收记录

- 展示版 GLB 通过 Khronos glTF Validator 检查，得到 0 个错误、0 个警告。离线 HTML 内嵌的模型解压后与独立 GLB 逐字节一致。
- 模型射线命中街角花岗岩 0.530 米、院落地坪 0.300 米。两级山花各有 8 毫米屋面高差，原始展示版的展车轮胎最低点为 0.787 米。
- Colab 网页版在压缩时将[正弘城展车](../新版-Colab升级优化版/效果预览/细节对照/正弘城橱窗展车.png)沿椭圆灯环的长轴居中，四轮落在 0.735 米高的石台上，车身与玻璃、后柜各留约 24 厘米。原始 GLB 和 Blender 工程保留原位。
- 在本机 Edge 的 Playwright 触控模拟中检查了单指转向、双指缩放和平移。在 900 × 900 分屏下，两组交行镜头均保持原机位高度。网页拾取实测命中农业路高架桥面 7.15 米。
- 14 张预设成片及六格建筑构造细节图均为 3840 × 2160。巡游视频为 H.264、1920 × 1080、60 FPS，全长 36 秒。

## 升级前版本的桌面实测

在 NVIDIA GeForce RTX 4060 Laptop GPU 上，以 Chrome WebGL 2、1920 × 1080、设备像素比 1 运行升级前的页面。采样时从帧缓冲同步读取像素。下表为持续交互时的平均帧率和帧间隔第 95 百分位数，静止时程序降低重绘频率。评委设备上的刷新率取决于显卡、分辨率和浏览器。

| 镜头 | 鼠标原地转向 | 自动巡游 |
| --- | --- | --- |
| 正弘城入口 | 60.13 FPS，P95 19.6 ms | 59.95 FPS，P95 19.6 ms |
| 商圈鸟瞰 | 59.02 FPS，P95 21.4 ms | 60.02 FPS，P95 19.7 ms |

在禁用所有 HTTP 请求后，另行回归了左键平移、右键原地转向、指针方向缩放、窗口缩放、保存和恢复视角、拖动接管巡游。GLB 通过 Khronos 验证，错误和警告均为 0。该版模型中的 44 张图像内嵌于 GLB。
