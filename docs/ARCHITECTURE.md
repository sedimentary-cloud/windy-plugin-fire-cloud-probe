# 架构

## 数据流

```text
Windy point API
  → windy/pointForecast.ts       请求 + payload 解包
  → lib/crossPoint.ts            每个点 → CrossPoint（levels 的 z 是 MSL）
  → windy/sectionLoader.ts       并发 5 / abort / 序号 / 缓存 / 失败统计
  → lib/crossSection.ts          21 点 × 65 个高度 → CrossSection 网格
       ├─ lib/profileFromPoint.ts    → Profile（z 转 AGL）→ SoundingPanel
       ├─ lib/cloudTable.ts          → 云层/habit 行
       │     └─ lib/fireCloud.ts     → 光路/光谱
       │           └─ lib/fireGlow.ts→ 50 条 GLOW 曲线
       │                 └─ lib/firePalette.ts → palette
       └─ render/crossSection.ts     → Canvas（render/colors 色标）
```

`plugin.svelte` 只负责 Windy 生命周期、跨组件状态和布局；不直接取数、不画 Canvas。

## 目录

```text
src/
  plugin.svelte                 组合根
  pluginConfig.ts               Windy 插件元数据
  components/
    SectionControls             model/variable/barbs/图层开关
    TimeControls                时间/日出日落/气溶胶/云 overlap/方位角/错误
    CrossSectionCanvas          Canvas、hover、tooltip、点击
    CloudLayerPanel             云层卡片、GLOW、palette
    SoundingPanel               Skew-T、Hodograph、parcels、指标
    HabitIcon / SkewT / Hodograph
  lib/                          纯领域（无 Windy 网络/DOM 访问）
    crossSection.ts             大圆几何、网格、双线性采样
    crossPoint.ts               payload → CrossPoint
    soundingPayload.ts          payload 类型 + 解包
    profile.ts                  Profile 类型
    profileFromPoint.ts         CrossPoint → Skew-T profile（AGL）
    thermo.ts                   热力学、parcel、CAPE、Bunkers
    cloudBands.ts               云区间
    cloudTable.ts               0 km 云层表 + habit
    iceHabit/                   冰晶 habit（types / schemes / classify / labels / taxonomy）
    cloudOverlap.ts             ER/Markov 云量→几何遮挡
    fireCloud.ts                光路、消光、光谱 → RGB
    fireGlow.ts                 太阳事件选择 + GLOW 时间序列
    firePalette.ts              火烧云调色盘
    skyScattering.ts            天空单次散射近似
    sun.ts                      NOAA 太阳几何
    stability.ts                稳定度叠色
    color.ts                    RGB/亮度/hex/自适应曝光
    format.ts                   显示格式化
    hover.ts                    hover 采样
    vertical.ts                 按高度插值
    barbs.ts / skewt.ts / hodograph.ts / viewGeometry.ts / interaction.ts
  render/
    crossSection.ts             Canvas 绘制（ctx 传入，可录制）
    colors.ts                   T/RH/cloud 色标
  windy/
    pointForecast.ts            @windy/fetch 边界
    sectionCache.ts             LRU + 时间覆盖
    sectionLoader.ts            并发/abort/序号/统计
    calendar.ts                 Calendar 范围/tier
    mapOverlay.ts               Leaflet 线/点/原点
```

## 坐标约定

| 类型 | 高度语义 |
|---|---|
| `Level.z` | 米 MSL |
| `CrossPoint.elevation` | 米 MSL |
| `ProfileLevel.z` | 米 AGL |
| `CloudTableRow.baseZ/topZ` | 米 AGL |
| `FireRay.points[].z` | 米 MSL |
| `manualFireBaseZ` | 米 MSL |

转换集中在 `profileFromPoint.ts`（MSL→AGL）、`cloudTableAtOrigin`（MSL→AGL）和
`fireGlow`/`fireCloud`（AGL+地面海拔→MSL）。不要把 AGL 直接当 MSL 用。

## 状态归属

- `SectionLoader`：请求、并发、abort、缓存、失败统计。
- `plugin.svelte`：`section`、status/stats、model、variable、图层开关、azimuth、
  selectedDistanceKm、selectedCloudLayer、manualFireBaseZ、sunEvents、时间。
- `SoundingPanel`：选中 profile 派生、parcels、LCL、custom parcel、manual motion、指标。
- `CloudLayerPanel`：GLOW 选中、palette 选中/悬停/复制。
- `CrossSectionCanvas`：hover、tooltip、Canvas 尺寸、ResizeObserver。
- 地图 hover marker 仍由 plugin 持有，Canvas 通过 `hoverposition` 事件通知。

## 加载语义

- 并发上限 5，单请求 20 s 超时；新 load 会 abort 旧 load。
- 旧 section 在 loading 期间保留；全部点失败才进入 error。
- 缓存 key = `model|lat.toFixed(5)|lon.toFixed(5)`，上限 60，LRU。
- payload 的时间网格覆盖 targetTs 才命中。
- 每点日志保留 `[cross] point i/N …`、`cache hit …`、失败 warning。

## 构建与测试

- Rollup + Svelte 4 + SWC；入口 `src/plugin.svelte`。
- `npm run typecheck`：`tsc -p tsconfig.check.json`（skipLibCheck）。
- `npm test`：CJS 编译到 `build-test/`，运行 `validate-cross.ts`（纯函数 + 录制 Canvas）。
- `npm run check:bundle`：检查顶层 `W`/`L` 遮蔽，并用 stub 执行 bundle。
- Canvas 回归：`scripts/test/recordingContext.ts` 记录绘制调用；
  `scripts/fixtures/cross-section-render.golden.json` 存调用指纹。
- `npm run check:svelte`：Svelte 4 兼容的 svelte-check（需要 devDependencies）。

## 已知结构性债务

- `CloudLayerPanel.svelte` 仍较大（云层卡片 + GLOW + palette），可再拆子组件。
- `@sedimentary-cloud/cloud-genus` 已发布到 GitHub Packages（`^1.0.0`）；
  干净安装需要 `NODE_AUTH_TOKEN`（`read:packages`），发布步骤见
  [workspace PUBLISHING.md](../../docs/PUBLISHING.md)。
- `SkewT.svelte`、`Hodograph.svelte`、`thermo.ts` 等与 `sounding-lab` 仍有逐字重复；
  共享包抽取是独立项目。
- `.ssh/` 私钥仍在工程目录内（已被 gitignore，未进历史），发布前应移出。
