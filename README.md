# 火烧云探针（原型）

验证一条链路：

```text
固定时刻 + 1000 km 线 + 21 个点探空 → 拼成 distance × pressure 截面 → Canvas
```

不是正式 UI，也不是模式原生网格截面；目的只是确认 Windy 点 API 的请求量、耗时、缺测和渲染是否可行。

## 运行

```bash
cd cross-section-probe
npm install       # 本地原型目前复用了 ../cloud-probe/node_modules，可跳过
npm start         # https://localhost:9993/plugin.js
```

浏览器先访问一次 <https://localhost:9993/plugin.js> 接受自签名证书，然后到
<https://www.windy.com/developer-mode> 粘贴该 URL 加载。

HTTP fallback：<http://localhost:9992/plugin.js>。

## 做什么

- 默认以地图中心为原点、方位角 90°（向东）生成一条 **1000 km** 射线；
- **点击地图任意点**，把它设为新的原点，并在地图上显示橙白原点标记；
  同时监听 Windy `singleclick` 和地图原生 click，做 300ms 去重，兼容不同事件载荷；
- 面板上的 azimuth 滑杆（0=N，90=E）选择射线方位角；
- 从原点沿该方位角的大圆走 1000 km，沿线均匀取 **21 个点**；
- 方位角按局地北向定义；端点用球面大圆公式，距离尺度使用 WGS84 局地 Gaussian 半径做一点椭球修正；
- **原子加载**：新请求会中止旧请求；旧截面保留并盖 loading，只有 21 点全部完成后才一次性替换；
- **hover 联动**：鼠标在截面上移动时，显示经度、纬度、距原点距离、几何高度、地面海拔，
  以及 **T / RH / cloud / 原始风速风向**；后四项用 2×2 紧凑网格显示；
  信息框会根据自身尺寸自动夹在 canvas 边界内；地图上同步显示对应位置的圆点；
- **风羽图层**：从每个点的 wind / windDir 插值，默认每 2 km 高度、每隔 2 个水平采样点
  画一个风羽；默认把风投影到截面方向（沿截面分量），也可以切换为真实风向；
  风羽在 terrain 之下，地下部分会被地形遮住；
- **云存在性**：21 个探空各自做 cloud 区间识别（峰值 >1%，向两侧取 half-peak 和绝对 30% 中更宽者，
  再合并重叠区间）；**首/末样本上的边界极大值和 plateau 也会被识别**，
  可在截面上画半透明白色云区多边形；**默认关闭**，勾选 `clouds` 才显示；
- **Canvas z 顺序**：气象填色 → 云区 → 风羽 → 地形 mask → 坐标轴/色标；
  云区和风羽都在 terrain 下方，地形会遮住伸到地下的部分；
- **cloud cover 的稳定性叠色**：选择 cloud cover 时，对每个 250 m 小矩形计算
  `stability margin = Γ_moist − Γ_environment`（K/km）；≥1 K/km 不叠色（保持原 cloud cover 阴影），
  ≤0 叠鲜明橘黄，0–1 之间线性过渡；橘黄透明度再乘以 cloud cover，云量越小颜色越淡；
- **云层识别多边形**仍然只表示云存在性，保持半透明白色，不做稳定性着色；
- **日期/时间控件**：`datetime-local` 直接读写 Windy `store.timestamp`，不是第二套时间轴；
  min/max 来自所选产品/模型的 Windy Calendar，非 Premium 用户上限为 `premiumStart`；guest/free/premium 有标记；
- **日出/日落方位角**：用 NOAA 近似在本地计算所选点、所选时间轴日期的 sunrise/sunset 时刻和太阳方位角；
  两个按钮显示日期和时刻，点击后把全局时间轴跳到 **最近的整点**（16:31 → 17:00），
  并把截面方位角切到对应太阳方位；
  极昼/极夜时按钮禁用；
- **外部时间轴联动**：Windy 时间轴变化后 300 ms debounce，自动按新时间重建 21 点截面；
- **本地点缓存**：按 `model + lat + lon` 缓存 point forecast payload；只要缓存的时间网格覆盖目标时间，
  就直接复用，不再请求；缓存上限 60 个点，LRU 淘汰；
- 每个点请求同一 model、同一目标时间附近的一个 sounding：
  - `temp / dewPoint / rh / cloud / gh / wind / windDir`；
- 请求并发上限 5，单请求 20 s 超时；
- 画布显示：
  - **均匀几何高度轴（MSL，0–16 km，250 m 一格）**；
  - 气压层先取 `gh-<level>`（位势高度），转成几何高度；缺 `gh` 时用标准大气由 p 推位势高度；
  - 每个点的 T / RH / cloud 线性插值到 250 m 均匀几何高度；
  - 超出该点 native 垂直范围时 **zero hold**，保持边界值；
  - 低于该点地面海拔的格点做 **mask**，最后用灰色地形层盖在气象场前面；
  - 可选绘制 **temperature / RH / cloud**；
  - 气压已不再作为 y 轴。

## Skew-T / Hodograph / CAPE

- 截面点击后，在点击位置画一条垂直白色虚线，并选择最近的 21 点探空；
- 下方采用 Sounding Lab 风格的双栏布局：**Skew-T 左 55%**，**Hodograph 右 45% 并保持正方形**，
  CAPE/LCL/shear 等指标放在右下方的剩余空间；
- Skew-T 下方保留 SB/MU/ML parcel 开关、custom parcel 信息和图例；
- 显示 SBCAPE/SBCIN、MUCAPE/MUCIN、MLCAPE/MLCIN 和 LCL；
- `CAPE / parcel curves` 复选框默认开启，可取消状态曲线和 LCL 线，但 CAPE 指标仍保留；
- Skew-T 图上可 hover 读数、点击设置 custom parcel；custom parcel 有单独清除按钮；
- Hodograph 显示 Bunkers storm motion、RM/LM 和高度着色风矢端迹；可拖动设置手动 storm motion，并支持 reset。

## 火烧云 / 云底光谱

- 在截面和 Skew-T 之间插入固定的 **0 km 云层卡片**：
  按重要性展示云属/置信度、最大云量、云底–云顶、厚度、云内不稳定占比、glow 和冰晶大类型；
  内部保留 Cloud Probe 的 `Sc → Cu` 规则（不稳定厚度占比 >60%），前端不展示该规则或切换项；
- 冰晶类型沿用 Cloud Probe 的五套 habit 方案（`habit.ts`），
  假设云内至少冰面饱和（`si=0`），按多数方案取 plate/column/prism/equant/liquid 大类型；
  每层云内部按大类型从底到顶分层，保留所有薄层；
  卡片上用每行 2 个的紧凑 grid 展示该层**检测到的全部大类型**（去重），
  每类给出高度范围与检出厚度占比，不再只显示 primary；
  在 Cloud Probe 的潜在混合相态区间（0 ~ -38 °C）检测到的类型会加 `(Mixed Phase)` 后缀；
- 每种冰晶类型配一个小 SVG：
  - liquid：圆形液滴；
  - plate / prism / column：同一六棱柱的不同长宽比；
  - equant：带上下锥面的六棱柱（示意 {1,0,-1,1} 类晶面）；
  - uncertain 类型不显示；
- `fire rays` 高亮按钮控制是否绘制光路，默认开启；
- fire rays 开启时，点击截面图会把抛物线族云底切换到点击处的**高度**（x 固定为 0），
  即时重算光路、光谱和调色盘；点击表格里的层会恢复该层云底；
  关闭 fire rays 后，点击截面图恢复为选择 Skew-T 点；
- 表格里可用 `trace / selected` 选择**一层云**；只绘制该层云底的时间序列抛物线族，
  抛物线从所选云底出发（x=0），不会把所有云层的光路混在一起；
- 曲线族从 5 条增加到 **50 条**（10 倍于初版、2 倍于上一版），对应 50 个时间采样；
- GLOW 是一排连续、不圆角的色块；色块内部不再标时间，只在下方时间轴显示起点/中点/终点；
  时间轴自动选择离当前时间更近的当天日出或日落（相等/无法判断时默认日落）；
- 火光色块的光路采样从 **-0.1°** 到该云底的 **地平线顶点角**（顶点最远到 `sqrt(2Rh)`）；
  日出/日落事件时刻是视地平线（约 -0.83°），所以在事件两侧搜索目标高度角，再取最近时刻；
- 详情中显示 `sun@0km` 的地面太阳高度角，因此应为负值；
- 每层仍显示自己的 glow swatch；选中行高亮；
- 光路沿截面 +x 方向，按 **10 km** 采样（消光积分的真实路径步长）：

  - 地形遮挡：z 低于地形即中止，标记 blocked；
  - 大气消光：Rayleigh，`τ = 0.1 · airmass · (λ/550)^-4.08`；
  - 气溶胶：从 ASL=0 开始的指数分布，默认 `AOD₅₅₀=0.1`、`H=2 km`；
    `τ_a(λ) = AOD₅₅₀ · ∫exp(-z/H)ds/H · (λ/550)^-1.2`；
  - 云消光：`Σ cloud_fraction · ds · 1.0`，波长中性；
    本地高度角从 **0 km 地面海拔** 起算（不是云底），**>5°** 的云区不参与云消光积分；
  - 不考虑多次散射；
- 气溶胶 AOD₅₅₀ 和标高 H 在时间行下方可实时调整；
- `palette exposure` 固定为 **3.50**，前端滑杆已移除；
- 其余渲染参数固定为：
  `sky gain=0.12`、`haze desat=0.78`、`haze dim=0.55`、
  `saturation=1`、`city light=0.004`。
  改动会即时重新计算调色盘色块；
- 每个光路得到 400–700 nm 光谱，经 CIE XYZ → sRGB → gamma 得到云底颜色；
- 表中 swatch 是当前太阳高度角对应的主光路颜色，截面左边缘也有对应色点；
- GLOW 色块与调色盘左侧使用完全相同的亮度规则：稳定太阳参考 + 每条光谱自己的亮度 + exposure 3.5；
- 点击 GLOW 色块会展开详情：
  - 精确到秒的本地时间、太阳高度角、顶点位置；
  - `#RRGGBB`、云/气溶胶光学厚度、blocked 状态；
  - 400–700 nm 云底光谱折线；
  - **火烧云调色盘**：20×5 色块阵列，左上为所选云底阳光，右上是单次散射积分得到的天空光谱，
    横向是绝对光谱直接按 `skyMix` 加权：`(1−skyMix)·sun + skyMix·sky`，
    不再先各自归一化到亮度 1 再还原；混合权重用归一化 logistic sigmoid（k=8）；
    随后统一经过 exposure=3.5 的 sqrt 自适应曝光；
    向下是低云/霾消光导致的灰化与变暗；
  - 天空模型在 `skyScattering.ts`：
    - 沿垂直柱积分 Rayleigh + 气溶胶散射；
    - 每个高度的阳光先经过该高度以上大气的斜路径消光，低太阳时自然变黄、变暗；
    - 再经过源到地面的透过率；
    - 用基于总光学厚度和单次散射反照率的几何级数近似多次散射；
    - 太阳高度角和现有 AOD₅₅₀ / H 参数直接进入模型；
    - 太阳低于地平线时，天空光谱按 `exp(e/3)` 快速衰减为暮光；
  - 光谱折线区与调色盘等高，带横向/纵向网格线；
  - 纯阳光直接使用当前选中 GLOW 色块的云底光谱，包括云/大气/气溶胶消光，
    不再由调色盘重新计算；如果该光谱为零，左侧就是纯黑；
  - 自适应曝光严格按：光谱乘增益 → CIE-XYZ → 线性 RGB → 亮度 `L` →
    `r = sqrt(L)/L` → RGB × r；亮度自适应，但保留 RGB 比例；
  - 天空亮度直接使用单次散射积分结果，不再乘 0.12；色度仍采用校准的蓝色形状；
  - 霾用同亮度的平光谱近似，混入后再 dim；每个色块的最终光谱都单独走一遍自适应曝光；
  - hover 任意调色盘色块会在下方显示一块 100% 宽、40px 高的大色块及 hex/比例；
  - 点击任意调色盘色块，会复制该格 `#RRGGBB` 并显示 `copied`，
    同时在下方展开该格最终的 400–700 nm 光谱、sun/sky 比例和 haze 比例；
  - 接触表预览：![fire palette check](docs/fire-palette-check.png)
  - sun/sky 混合比例使用有界的 sky share（0–100%），不会出现巨大的 sky/sun 比率；
  - 阳光光谱保持真实：没有直射光时允许纯黑；钠光/城市灯光谱只作为调色盘内部的兜底，不加到云底阳光光谱上。

光路几何按经过云底、**开口向上**的抛物线，并保持原顶点 x 坐标：

```text
z = h + tan(elevation) · x + x² / (2 · R_eff)
```

- `x` 水平距离，`h` 云底 ASL；
- `R_eff = 1.15 × 6371 km`；
- 顶点横坐标为 `x = −R_eff · tan(elevation)`；
- 火烧云时段太阳高度角为负，因此顶点在 **x>0**；
- 高度角 0° 时顶点在 x=0；
- 更低的负高度角把顶点推向 `sqrt(2 R_eff h)`，最高顶点正好到地面；
- **每条抛物线使用自己的采样范围**：一直采样到该光路碰到地形、穿出模式顶或到达截面右边界，
  不再把所有光线截断在最短的 `sqrt(2 R_eff h)`；
- 碰到地形时在最后一个地面以上点停止，不把地下点连进曲线；

这是定性“火烧云”模型，不是严格辐射传输；参数（云增益 1.0（当前用于观察云消光效果）、R_eff 折射系数 1.15）集中在新模块中，便于后续单独校准。

## 页面上的验证指标

- `ok/21`：成功点数；
- `failed`：失败/缺 sounding 的点数；
- `fetch ms`：21 点总耗时；
- `cache hits/21`：本次有多少点直接命中了本地缓存；
- `valid`：最小有效时间；
- valid-time spread：各点最近时间索引的差异；
- 画布上可直接切换 `temperature / relative humidity / cloud cover`，默认显示 **cloud cover**；
- 默认绘制从 0 km 地面海拔出发的灰色虚线视角辅助线：
  `0° / 0.2° / 0.5° / 1° / 2° / 3° / 5°`；
- 辅助线按球形地球的直线视线绘制（`R=6371 km`，不含折射），
  因此 0° 视线也会随距离向上弯曲，100 km 处约抬升 785 m；
- 浏览器 Console 里每个点有一行：

```text
[cross] point 7/21 234 ms, 19 levels {lat, lon, ...}
```

如果 21 点总耗时稳定在几秒内、没有大量失败，这条链路就成立。

## 当前限制

- 水平方向是 21 个单柱探空的插值，不是模式网格；
- 大圆计算使用 WGS84 局地半径的球面近似，不是严格的椭球测地线；1000 km 尺度误差远小于模式分辨率；
- 垂直方向是 0–16 km、250 m 间隔的均匀几何高度，数据仍来自模式气压层插值；
- 已经有风羽，但还没有等温线/锋区识别；
- 风羽使用 Sounding Lab 的 4/2/20 m/s 风羽几何；projected 模式画的是沿截面分量，true direction 模式画原始风向；
- 云区只表示“有云/无云”，没有云属、相态、粒子谱；
- 云区多边形按每个点的区间向相邻点中点延伸，不做跨点层匹配；
- 日出/日落用 NOAA 近似，日期按浏览器本地日期；极区/异常情况请以实际天文数据为准；
- Windy Calendar 属于内部 API；如果 `products[model].calendar` 不可用，会退回当前时间 + 10 天的软范围，
  最终仍以 `store.set('timestamp', ...)` 是否接受为准；
- 缺测点不插值，直接留空；
- 目标时间取每个点最近的 1 小时步长，各点可能差一个步长；
- 地面海拔取每个点响应里的 `header.elevation`，缺失时按 0 处理；
- Windy 点 API 的限流行为只能在真实浏览器里测。

## 测试

```bash
npm test        # 纯函数/几何/Canvas 调用快照：大圆、21 点、位势/几何高度、zero hold、地形 mask、云区间、sun、色标、hover
npm run typecheck
npm run verify  # typecheck + build + bundle 检查 + test
```

## 发布

```bash
WINDY_API_KEY=... npm run release
# 只构建、打 tar 包并检查元数据，不上传：
WINDY_PUBLISH_DRY_RUN=1 npm run release
```

API key 在 <https://api.windy.com/keys> 创建。`WINDY_PLUGIN_REPO`
默认从 `git remote get-url origin` 推断，也可显式指定 `owner/repo`；
`WINDY_PLUGIN_OWNER` 默认取 repo 的 owner。

GitHub Actions 的 `publish-plugin` 暂缓：本仓库依赖 workspace 包
`@sedimentary-cloud/cloud-genus`，标准 GitHub runner 上的 `npm install`
无法解析 `workspace:*`；等共享包有可发布的来源后再加 workflow。

## 下一步（如果链路成立）

1. 画风羽和 RH；
2. 用更合适的垂直坐标（高度或 log p）；
3. 加等温线/锋区识别；
4. 再考虑正式 UI：画线、拖动端点、时间轴同步；
5. 如果 21 点请求太慢，再评估外部 GRIB/后端网格数据。
