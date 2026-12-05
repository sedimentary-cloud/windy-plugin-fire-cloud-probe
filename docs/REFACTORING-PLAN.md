# 火烧云探针重构计划（审计 + 分阶段方案）

> 审计日期：2026-12-05  
> 基线 commit：`a3ae72f`（`main`，工作区干净）  
> 目标：**结构可维护、可测试，但不改变现有功能、数值结果和视觉呈现。**

---

## 0. TL;DR

- **项目能跑，而且测试基础不错**：`npm test` 166/166 通过，`npm run build` 成功，`check:bundle` 通过。
- **最大的问题不是算法，而是职责集中**：`src/plugin.svelte` 3,112 行，同时承担 Windy I/O、缓存、并发、状态、Canvas 渲染、交互、业务派生、全部 UI 和 993 行样式。
- **最明显的浪费**：`src/lib/indices.ts`（307 行）和 `src/lib/profile.ts`（350 行）完全未使用，且是 `sounding-lab` 的逐字副本；另有约 3,000 行与 `sounding-lab` / `cloud-probe` 完全重复。
- **最危险的缺口**：Canvas 渲染、取数/缓存/中止、时间轴联动、日历范围都没有自动化测试；`.svelte` 完全不在 TypeScript 检查范围内。
- **建议路线**：先建安全网 → 删死代码/合并重复 → 抽出 I/O 与状态控制器 → 抽出 fire/glow 派生逻辑 → 拆 UI 组件 → 工程化收尾。
- **预计投入**：约 8–13 个工作段（Phase 0–5）。**Phase 0 + Phase 1 风险最低、收益最快**，可以先做。

---

## 实施进度（2026-12-05）

- Phase 0–4：已完成，提交在 `refactor/structure` 分支。
- Phase 5：devDependencies、`check:version`、README/BEHAVIOR/ARCHITECTURE/SMOKE-TEST
  拆分已完成；`.ssh` 私钥位置和工作流依赖仍需人工确认。
- GitHub Actions `publish-plugin`：因 `workspace:*` 共享包依赖暂缓。

---

## 1. 基线（已实测）

| 项目 | 结果 |
| --- | --- |
| Node / npm | v22.19.0 / 10.9.3 |
| Svelte / Rollup / TS | 4.2.20 / 4.69.0 / 5.9.3 |
| `npm test` | **166 checks, 166 passed, 0 failed** |
| `npm run build` | 成功，约 3.4 s |
| `dist/plugin.js` | 426,890 B（未压缩） |
| `dist/plugin.min.js` | 168,842 B（压缩） |
| `npm run check:bundle` | 通过，`exports: __pluginConfig, default` |
| `tsc -p tsconfig.json --noEmit` | **失败**（Windy 自带 `.d.ts` 报错，`skipLibCheck` 为 false） |
| `tsc ... --skipLibCheck` | 通过；但 `.svelte` 文件并未被检查 |
| Git | `main`，16 个 commit，工作区干净，`origin` 可推送 |
| 构建依赖 | `node_modules` 是指向 `../cloud-probe/node_modules` 的符号链接；本项目 `package.json` 没有 `devDependencies` |
| 文档 | `README.md` 226 行，行为规格与变更记录混在一起；测试数量写死为 166 |

**结论**：现有纯函数测试是重构的最大资产；但测试覆盖不到“最容易在重构中坏掉”的三块：取数/状态、Canvas、组件接线。

---

## 2. 结构地图

### 2.1 当前文件与体量

```text
src/
  plugin.svelte                 3,112 行   ← 全部 UI + I/O + 状态 + Canvas
  pluginConfig.ts                  22
  lib/                          8,277 行合计（含 plugin.svelte）
    thermo.ts                     816     纯热力学
    crossSection.ts               548     几何 + 网格 + 色标
    fireCloud.ts                  390     光路 + 光谱 + 颜色
    profile.ts                    350     死代码（sounding-lab 副本）
    indices.ts                    307     死代码（sounding-lab 副本）
    cloudTable.ts                 232     云层表 + 冰晶 habit
    habit.ts                      225     冰晶 habit 规则
    firePalette.ts                225     调色盘
    sun.ts                        121     太阳几何
    barbs.ts                      119     风羽
    skyScattering.ts              110     天空散射
    cloudBands.ts                 109     云区间
    skewt.ts                      102     Skew-T 几何
    hodograph.ts                   67     速矢端图视图
    interaction.ts                 59     邻近查找
    stability.ts                   56     稳定度
    profileFromPoint.ts            50     CrossPoint -> Profile
    viewGeometry.ts                31     视角辅助线
  components/
    SkewT.svelte                  626     ← 与 sounding-lab 完全相同
    Hodograph.svelte              518     ← 与 sounding-lab 完全相同
    HabitIcon.svelte               82
```

### 2.2 当前数据流

```text
Windy point API
  -> plugin.pickPayload
  -> crossSection.levelsFromSounding
  -> CrossPoint (Level.z = MSL)
  -> buildCrossSection
  -> CrossSection [height][point] 网格
       -> profileFromCrossPoint -> Profile (z = AGL) -> SkewT / CAPE / Hodograph
       -> cloudTableAtOrigin -> CloudTableRow (baseZ/topZ = AGL)
            -> computeFireCloud -> FireRay
            -> buildGlowSeries (plugin 内联) -> FireRay[]
            -> buildFirePalette
  -> plugin.drawCanvas -> Canvas 2D
```

纯函数层的依赖方向是干净的：`lib` 基本不依赖 Windy/DOM，只有 `cloudTable` 依赖 workspace 包 `@sedimentary-cloud/cloud-genus`。问题集中在 `plugin.svelte` 把边界层、状态层、渲染层、展示层全部压在一起。

---

## 3. 代码异味清单

严重度：**P0** 阻碍安全重构；**P1** 高维护成本/高错误风险；**P2** 中；**P3** 卫生问题。

| ID | 严重度 | 位置 | 问题 | 影响 |
| --- | --- | --- | --- | --- |
| S1 | P0 | `src/plugin.svelte` | **God Component**：3,112 行；script 1,398 / markup 719 / style 993 | 任何改动都要在巨大上下文里找依赖；无法并行开发 |
| S2 | P0 | `plugin.svelte:823-1152` | `drawCanvas` 330 行，直接读 10+ 个可变状态，负责填色、云区、风羽、地形、坐标轴、色标、视角线、光路、选中线 | 无法单测；视觉回归无保护 |
| S3 | P1 | `plugin.svelte:107-151, 492-689` | 取数、超时、缓存、LRU、并发、abort、序号去重全部内联 | 无法测 abort/缓存/失败路径 |
| S4 | P1 | `plugin.svelte:1239-1246, 1326-1328, 1379-1383` | 响应式语句里做副作用；用 `void fireCloud; void glowSeries;` 手工枚举依赖 | 依赖遗漏/循环触发；重构时极易改变重算时机 |
| S5 | P1 | `plugin.svelte:104, 198, 1156-1172` | 时间来源至少有 `store.timestamp`、`lastTargetTs`、`timeInput`、`sunEvents`；`copyResetTimer` 还在时间轴回调里被清理 | 状态不同步；计时器耦合 |
| S6 | P1 | `src/lib/indices.ts`、`src/lib/profile.ts` | 657 行完全未使用，逐字复制自 `sounding-lab` | 误导读者；增加搜索/维护成本 |
| S7 | P1 | `plugin.svelte:507-516` vs `profile.ts:90-99`；`crossSection.ts:244-288` vs `profile.ts:115-302` | 同一份 payload 提取、level 解析有两套实现 | 修一处漏一处；两套 AGL/MSL 语义 |
| S8 | P1 | `fireCloud.ts:169` / `firePalette.ts:86`；`fireCloud.ts:173-199` / `firePalette.ts:97-138`；`fireCloud.ts:201` / `crossSection.ts:516` | 亮度、自适应曝光、`rgbToHex`、hex→rgb 重复实现 | 算法漂移；改一处另一处不一致 |
| S9 | P1 | `crossSection.ts:220-241`、`cloudTable.ts:7-24`、`cloudBands.ts:21-37` | 三套“按高度插值”实现，各自每次调用都 filter+sort | 语义可能分叉；重复排序 |
| S10 | P1 | `thermo.ts:23-24`、`habit.ts:41-42`、`stability.ts:3`；`thermo.ts:62-68` vs `stability.ts:6-15` | 饱和水汽压 3 份；湿绝热递减率 2 套公式（K/Pa vs K/m） | 常数/单位漂移，稳定度与 parcel 可能不一致 |
| S11 | P2 | `habit.ts:188`、`cloudTable.ts:75`；`plugin.svelte:674, 1405`；`plugin.svelte:83-84` vs `fireCloud.ts:46-49` | `HABIT_ORDER` 两份；`21` 写死在文案/错误里；气溶胶默认值两处 | 改常量要全局搜 |
| S12 | P1 | `crossSection.ts:17-26`、`thermo.ts:120-137`、`cloudTable.ts:60-73` | `Level.z` 是 MSL，`ProfileLevel.z` 是 AGL，`CloudTableRow.baseZ` 是 AGL；只靠注释区分 | 极易把 AGL 当 MSL 用；跨层转换散落 |
| S13 | P2 | `plugin.svelte:107-151, 507-516, 574-611` | payload / cache 用 `any`；`model as never`；Windy products 强转 | 边界类型丢失，重构时无编译器保护 |
| S14 | P2 | `crossSection.ts:307-337`、`cloudBands.ts:58-67`、`cloudTable.ts:26-36` | 每次取值都重新 filter+sort；`buildCrossSection` 一次约 8,000 次排序 | 当前 21 点尚可，但属于可避免的 CPU 浪费 |
| S15 | P2 | `plugin.svelte:596-611`、`cloudTable.ts:159` | `makePoint` 已算 `cloudBands`，`cloudTableAtOrigin` 又算一遍 | 重复计算；两处结果可能不同步 |
| S16 | P1 | `tsconfig.json`、`package.json` | `tsc` 因 Windy d.ts 报错不可用；`verify` 不含类型检查；`.svelte` 完全未检查；Rollup `onwarn` 全部静默 | 最大文件没有类型安全网 |
| S17 | P1 | `scripts/validate-cross.ts` | 只有纯函数测试；无取数/缓存/abort/日历/Canvas/组件测试；911 行单文件 | 重构核心区域时只能靠手测 |
| S18 | P2 | `package.json`、`rollup.config.js` | 无 `devDependencies`；依赖兄弟目录 `node_modules` 符号链接；`@windycom/plugin-devtools` 放在 dependencies；版本号在两处 | 干净 clone 无法复现构建；依赖升级无锁 |
| S19 | P1 | `.ssh/fire_cloud_probe_ed25519` | 项目内放了 SSH 私钥（已被 `.gitignore` 忽略、未进 git 历史） | 误打包/误上传风险；应移出工程 |
| S20 | P2 | `README.md`、`rollup.config.js:16-18` | README 混合“行为规格/变更记录/限制”；测试数写死 166；dev-server 注释端口 9995/9994 与实际 9993/9992 不一致 | 文档很快过期 |
| S21 | P2（战略） | `src/lib/*`、`components/SkewT|Hodograph` | 约 3,000 行与 `sounding-lab` / `cloud-probe` **逐字重复**（thermo/skewt/hodograph/barbs/interaction/SkewT/Hodograph、indices/profile、habit） | 两个项目会各自漂移；应后续抽共享包，但不在本次范围 |

### 3.1 最值得先处理的五个

1. **S6 死代码**：删除零风险，立刻减少 657 行干扰。`indices.ts` / `profile.ts` 在 `sounding-lab` 和 git 历史里都有，不会丢失。
2. **S1/S2 巨组件 + Canvas**：这是“可维护性”的核心；但必须先有 Canvas 特征测试，否则视觉回归不可见。
3. **S3 取数/状态**：抽出后能用 fake fetch 测 abort、缓存、并发、失败，是后续所有 UI 拆分的前提。
4. **S8/S9/S10 重复实现**：用“旧实现作 oracle，新实现逐项对比”的方式合并，风险可控。
5. **S16/S17 类型与测试缺口**：至少把 `tsc --skipLibCheck` 和新的特征测试纳入 `verify`。

---

## 4. 重构原则（护栏）

1. **行为不变**：不修改任何气象公式、阈值、颜色映射、绘制顺序、请求参数、缓存策略、超时/并发数。
2. **先特征化，再改结构**：移动代码时逐行复制，只改入口参数；结构改完后用快照/数值测试对照。
3. **一次只搬一块**：一个 commit 只做一类改动；每个 Phase 结束都能独立回滚。
4. **纯函数层保持纯净**：`src/lib` 不引入 Windy/DOM；边界逻辑放 `src/windy`，渲染放 `src/render`，状态放 `src/state`。
5. **不碰共享副本的内部**：`SkewT.svelte` / `Hodograph.svelte` / `thermo.ts` 等与 `sounding-lab` 相同的文件，本次只做“外部接口/测试”层面的整理，不重写公式；共享包抽取另立项目。
6. **不混入其他目标**：不升级 Svelte 5、不重做视觉、不加新功能、不改 Windy API 用法。
7. **发现真 bug 单独处理**：例如 `Hodograph` 的 `rawMax` 未包含 `lm`（`Hodograph.svelte:128-133`）属于潜在视觉 bug，先记录，不夹带在重构 commit 里；如要修，单独加测试并确认。

---

## 5. 安全网设计

### 5.1 基线快照

- 给 `a3ae72f` 打 tag：`pre-refactor-2026-12-05`。
- 新建分支：`refactor/structure`。
- 记录到 `docs/refactor/BASELINE.md`：commit、测试数、bundle 大小、Node/Svelte 版本、手动 smoke 结果。
- 每次 Phase 结束重跑并记录；bundle 大小不得显著增加（目标 ≤ 基线 +5%）。

### 5.2 类型检查

- 新增 `tsconfig.check.json`：`extends ./tsconfig.json`，`skipLibCheck: true`，`noEmit: true`，只包含 `src/**/*.ts` 与 `scripts/**/*.ts`（`.svelte` 交给 svelte-check）。
- 新增 `npm run typecheck`，并纳入 `verify`。
- 试装 `svelte-check`（网络可用，当前 registry 可访问）；如果 Windy 全局声明导致噪声过大，就只检查 `src/components` 或先记录 baseline 警告，不阻塞重构。

### 5.3 Canvas 特征测试（关键）

当前 `drawCanvas` 不可直接测试。方案：

1. 把 `drawCanvas` **逐行**搬到 `src/render/crossSection.ts`：
   - `drawCrossSection(ctx, width, height, state, margin)`；
   - state 显式包含 `section`、`variable`、`showClouds`、`showBarbs`、`showFireRays`、`barbProjection`、`azimuth`、`selectedDistanceKm`、`fireCloud`、`glowSeries`、`selectedCloudLayer`；
   - 尺寸/DPR/`getBoundingClientRect` 留在薄包装 `renderCrossSection(canvas, state)`。
2. 在 Node 里实现 `RecordingContext2D`（记录所有属性赋值和方法调用；`Path2D` 用记录 `d` 的 stub）。
3. 用固定 fixture（合成 `CrossSection`：3–5 个点、若干云带、fire rays、glow series）分别渲染 `t / rh / cloud` 三种变量，生成 golden 调用序列。
4. 之后所有渲染重构都必须让 golden 序列不变；如确需改变，先人工审查 diff 再更新 golden。

这一步是唯一“没有前置自动快照”的改动：风险用**逐行 diff + 手动 smoke** 控制。完成后再动 Canvas 相关结构。

### 5.4 取数/状态测试

- `SoundingCache`：命中、过期、LRU、key 规则、统计。
- `SectionLoader`：成功、部分失败、全部失败、快速重复请求（旧请求作废）、abort、并发上限、缓存命中数。
- `calendar`：无 calendar 回退、premium 上限、tier 标签、时间输入边界。
- 用 fake `fetchPoint` / fake `now`，不访问网络。

### 5.5 手动 smoke checklist

自动化无法覆盖 Windy 页面本身；每个 Phase 结束必须在 Windy developer mode 走一遍（详见第 11 节）。

---

## 6. 目标结构

```text
src/
  plugin.svelte                     # 只做组合：状态接线 + 布局，目标 ≤ 500 行
  pluginConfig.ts
  lib/                              # 纯领域（保持扁平，减少 import churn）
    thermo.ts
    crossSection.ts                 # 几何 + 网格（色标移到 render/colors）
    cloudBands.ts
    stability.ts
    habit.ts
    cloudTable.ts
    fireCloud.ts                    # 光路/光谱
    fireGlow.ts                     # 新增：太阳事件选择 + 50 条 glow 曲线
    firePalette.ts
    skyScattering.ts
    sun.ts
    barbs.ts
    hodograph.ts
    skewt.ts
    interaction.ts
    profileFromPoint.ts
    viewGeometry.ts
    color.ts                        # 新增：RGB/亮度/hex/自适应曝光
    vertical.ts                     # 新增：统一的按高度插值 helper
  render/
    crossSection.ts                 # Canvas 绘制（ctx 传入，可录制）
    projection.ts                   # plot rect / xOf / yOf / hit-test
    colors.ts                       # temperature/humidity/cloud 色标
  windy/
    pointForecast.ts                # 请求 + payload 类型 + pick
    sectionCache.ts                 # LRU + 时间覆盖
    sectionLoader.ts                # 并发/abort/seq/结果
    calendar.ts                     # 日历范围 + tier
    mapOverlay.ts                   # Leaflet 线/点/原点/hover marker
  state/                            # 如确实需要，放 UI 选择状态；否则留在 plugin
  components/
    CrossSectionCanvas.svelte       # Canvas + hover + tooltip
    SectionControls.svelte          # model/variable/barbs/toggles
    TimeControls.svelte             # 时间/日出日落/气溶胶/方位角
    CloudLayerPanel.svelte          # 云层卡片 + glow + palette 容器
    CloudLayerCards.svelte
    GlowRail.svelte
    GlowDetail.svelte
    SpectrumChart.svelte
    PaletteGrid.svelte
    SoundingPanel.svelte            # SkewT + parcel + Hodograph + metrics
    HoverTooltip.svelte
    HabitIcon.svelte
    SkewT.svelte
    Hodograph.svelte
```

**状态归属**：

- `SectionLoader`：`section`、`status`、`stats`、`linePoints`（或由 plugin 持有 `linePoints`）。
- `plugin.svelte`：`model`、`variable`、`show*`、`azimuth`、`start/end`、`sunEvents`、时间输入、气溶胶、`selectedDistanceKm`、`selectedCloudLayer`、`manualFireBaseZ`。
- `SoundingPanel`：profile 派生、parcels、LCL、Bunkers、SB/MU/ML 开关、custom parcel、manual motion、metrics（全部局部，不污染 plugin）；`profile` 变化时必须重置 `customPick` / `manualMotion`，等价于当前 `loadSection` 里的重置。
- `CloudLayerPanel`：palette 选中/悬停/复制状态（局部）；`selectedCloudLayer` 由 plugin 持有，因为 Canvas 也要用。
- `CrossSectionCanvas`：hover 状态、tooltip 定位、ResizeObserver；通过事件把 hover 位置交给 plugin 更新地图 marker。

---

## 7. 分阶段执行计划

### Phase 0 — 安全网与基线（约 0.5–1 个工作段）

**目标**：让后续每一步都有可回滚、可对照的基线。

任务：

1. `git tag pre-refactor-2026-12-05`；开分支 `refactor/structure`。
2. 写 `docs/refactor/BASELINE.md`（测试数、bundle、构建时间、手动 smoke 结果）。
3. 新增 `tsconfig.check.json` + `npm run typecheck`；尝试 `svelte-check`（可先只记录警告）。
4. 把 `drawCanvas` 逐行抽到 `src/render/crossSection.ts`，plugin 只保留薄包装；**不改逻辑**。
5. 实现 `RecordingContext2D` + fixture + golden 渲染快照；接入 `npm test`。
6. 手动 smoke 一次，确认抽取前后页面一致。

产出：baseline 文档、typecheck 脚本、渲染快照、可回滚的起点。

风险：抽取 Canvas 时改到坐标/顺序。控制：逐行 diff；只替换 `canvas/rect` 来源；先不拆函数内部。

Gate：`npm run verify` 绿；golden 快照生成；手动 smoke 通过。

---

### Phase 1 — 死代码与重复实现（约 1–2 个工作段）

**目标**：减少 600+ 行干扰，合并会漂移的重复实现。

任务：

1. 删除 `src/lib/indices.ts`（307 行，未使用）。
2. 精简 `src/lib/profile.ts`：
   - 保留 `Profile` 类型、`SoundingPayloadLike`、`pickSoundingPayload`（或迁到 `src/windy/pointForecast.ts`）；
   - 删除 `buildProfile`、`availableLevelsOf`、`hasSounding`、`soundingKeys`、`closestTimestampIndex`、`nearestTimestampIndex`、`sampleWindProfile`（均未使用）。
   - 更新 `profileFromPoint.ts`、`SkewT.svelte`、`plugin.svelte` 的 import。
3. 删除未使用导出：`wetBulbPotentialTemperature`、`DEFAULT_SUN_SPECTRUM`；删除空文件 `declarations/index.d.ts`。
4. 删除 `CacheEntry.minTs/maxTs` 死字段。
5. 新增 `src/lib/color.ts`：
   - `luminanceOfLinearRgb` / `luminanceOfLinear` 合并；
   - `rgbToHex` / `rgbCss` / `hexToRgb` / `linearRgbToSrgb` 合并；
   - `adaptiveToneMap` 与 `adaptiveSpectrumToRgb` 合并（后者 = `adaptiveToneMap(spectrumToLinearRgb(...))`）。
   - **做法**：旧实现临时留在测试里作 oracle，在光谱/亮度网格上逐项对比通过后再删旧函数。
6. `thermo.ts` 增加 `saturationVapourPressureHpa` / `saturationVapourPressureIce` / `moistLapseRateKPerM`；`habit.ts`、`stability.ts` 改为复用。用旧公式作 oracle 做数值对比。
7. 新增 `src/lib/vertical.ts`，统一三套按高度插值；先保留旧函数作 oracle，逐项对比后替换。
8. `HABIT_ORDER` 从 `habit.ts` 导出，`cloudTable.ts` 复用；`21` 改为 `CROSS_POINTS`；气溶胶默认值集中到 `fireCloud.DEFAULT_AEROSOL`。
9. 修正 `rollup.config.js` 的端口注释（9993/9992）。

产出：657 行死代码删除；约 4–6 组重复实现合并；oracle 对比测试。

Gate：166 项旧测试全部通过；新增对比测试通过；bundle 不增大；手动 smoke 通过。

**注意**：`indices.ts` / `profile.ts` 是 `sounding-lab` 的逐字副本，删除后仍可在该项目和 git 历史中找到；如果未来要复用，应走共享包，而不是再复制。

---

### Phase 2 — 抽出 Windy I/O 与 section 状态（约 2–3 个工作段）

**目标**：把 `plugin.svelte` 里约 250–300 行取数/缓存/并发代码移出，并变成可测。

任务：

1. `src/windy/pointForecast.ts`
   - `SoundingPayloadLike` 类型；
   - `pickSoundingPayload`；
   - `fetchPointForecast`（保留 `step:1`、`days`、`interpolate:true`、`header/sounding`、`abortSignal`）；
   - `withTimeout`（20 s）。
2. `src/windy/sectionCache.ts`
   - 保留 key `model|lat.toFixed(5)|lon.toFixed(5)`、上限 60、LRU touch、时间覆盖 `±step/2`；
   - 暴露 `hits` 统计。
3. `src/lib/crossPoint.ts`（或 `sectionLoader` 内部纯函数）
   - 从 payload 构造 `CrossPoint`：`nearestIndex`、`elevation`、`levelsFromSounding`、`detectCloudBands`；
   - 保持 `elevation > -500`、`levels.length === 0 -> null` 语义。
4. `src/windy/sectionLoader.ts`
   - `SectionLoader.load({ start, end, linePoints, model, targetTs, azimuth })`；
   - 内部 `seq` + `AbortController`；并发 5；旧请求作废；
   - 返回 `{ section, stats: { fetchMs, failures, cacheHits, requestInfo }, logs }`；
   - 保留每点 `[cross] point i/21 ...` 的 console 诊断（或通过回调交给 plugin）。
5. `src/windy/calendar.ts`
   - 纯函数 `resolveCalendar({ table, model, product, premium, loggedIn, now })`；
   - 保留 fallback `now + 10 days`、`premiumStart` clamp、tier 标签。
6. `src/windy/mapOverlay.ts`
   - 线、21 个点、原点、hover marker 的创建/清理；
   - 保持 `#ffcf87` 颜色、半径、虚线样式。
7. `plugin.svelte` 改为调用 loader；删除内联缓存/超时/worker 代码；保留 `status`、`section`、`stats` 的界面绑定和原子替换语义（loading 时保留旧 section）。

测试：

- 缓存命中/过期/LRU；
- loader 成功、部分失败、全失败、快速连续请求只保留最后一次、abort、并发 ≤5、缓存命中数；
- calendar 回退/premium/tier。

Gate：loader/cache/calendar 测试通过；手动验证快速拖时间轴、切 model、断网/失败点；bundle 与请求行为不变。

---

### Phase 3 — 抽出 fire/glow 与 hover 派生逻辑（约 1–2 个工作段）

**目标**：把 `plugin.svelte` 里内联的业务派生（约 100–150 行）移到可测纯函数。

任务：

1. `src/lib/fireGlow.ts`
   - `pickSunEvent(sunEvents, targetTs)`：保留“最近事件、并列时选 sunset”；
   - `buildGlowSeriesForLayer({ section, row, event, manualBaseZ, aerosol })`：
     - 50 条曲线；
     - 361 个 ±180 min 采样；
     - 目标高度角 `-0.1°` 到 `maxVertexElevationDeg(baseZ)`；
     - 去重 + 按时间排序；
     - `manualFireBaseZ` 优先；
   - `buildFireView`（可选）：一次性返回 `cloudTable`、`fireCloud`、`selectedGlowEvent`、`glowSeries`。
2. `src/lib/hover.ts`
   - `sampleHover(section, distanceKm, z)` 返回 t/rh/cloud/wind/windDir；
   - 内部复用 `fieldValueAt` / `windAt`，保证数值完全一致。
3. `src/render/colors.ts`
   - 从 `crossSection.ts` 移出 `temperatureColor` / `humidityColor` / `cloudColor` / `RH_STOPS`；
   - 更新测试 import；数值不变。
4. 可选：`cloudTableAtOrigin` 复用 `CrossPoint.cloudBands`，去掉重复 `detectCloudBands`（S15）。
5. 更新 `plugin.svelte` 的响应式链，删除内联 IIFE / 副作用；保留选中层自动回退语义。

测试：

- glow 曲线数量、时间单调、去重、manual base、无 origin；
- 事件选择并列 sunset；
- hover 数值与 `fieldValueAt`/`windAt` 一致；
- 色标边界值不变。

Gate：新增测试通过；golden 渲染快照不变；手动验证 cloud cards / GLOW / palette / fire rays。

---

### Phase 4 — 拆分 UI 组件（约 3–5 个工作段）

**目标**：`plugin.svelte` 降到组合根，Canvas/UI 各自独立。

顺序（从低耦合到高耦合）：

1. **`SectionControls.svelte`**：model / variable / barb projection / clouds / barbs / fire rays 三个 chip。
2. **`TimeControls.svelte`**：`datetime-local`、tier、sunrise/sunset 按钮、polar、气溶胶 AOD/H、azimuth 滑杆。事件：`timechange`、`sunpick`、`aerosolchange`、`azimuthchange`。
3. **`CrossSectionCanvas.svelte`**：
   - 从 plugin 接收 `section`、`variable`、`show*`、`azimuth`、`barbProjection`、`selectedDistanceKm`、`fireCloud`、`glowSeries`、`selectedCloudLayer`；
   - 内部持有 hover、tooltip、ResizeObserver；
   - 事件：`selectdistance`、`setfirebase`、`hoverposition`（plugin 据此更新 Leaflet hover marker）；
   - 删除 plugin 里的 `drawCanvas` / `onCanvasMove` / `onCanvasClick` / `positionHover` / `hoverValues`。
4. **`CloudLayerPanel.svelte`**（可先整块，再拆子组件）：
   - `CloudLayerCards`：卡片、habit tiles、trace/selected；
   - `GlowRail`：50 个色块 + 时间轴；
   - `GlowDetail`：选中色块详情 + 光谱 + palette；
   - `PaletteGrid`：20×10、hover 大色块、click 复制、选中格光谱；
   - `SpectrumChart`：抽掉重复的 SVG 网格/折线。
   - `selectedGlowIndex`、`hoveredPaletteIndex`、`selectedPaletteIndex`、`copiedPaletteHex` 改为 panel 局部状态。
5. **`SoundingPanel.svelte`**：
   - 移入 `selectedParcels`、`selectedLclP/Z`、`customParcel`、`parcelVisibility`、`selectedBunkers`、`selectedMotion`、`selectedDerived`、`selectedMotionDir`；
   - 移入 SB/MU/ML 开关、custom parcel 卡片、metrics 表格；
   - 只接收 `profile` 和位置标签；不再污染 plugin。
6. **`plugin.svelte`**：只保留布局、生命周期、跨组件状态接线。

**样式风险**：Svelte 样式是组件作用域的。每搬一块 markup，必须把对应 LESS 规则一起搬走；父组件里针对子组件 DOM 的选择器要改成 `:global` 或随之下移。不要试图保留“父样式管子组件”的结构。每步都手动对比视觉。

Gate：`plugin.svelte` ≤ 500 行；组件职责单一；golden 快照不变；手动 smoke 全过。

---

### Phase 5 — 工程化与文档收尾（约 0.5–1 个工作段）

**目标**：让干净环境可构建、文档可维护。

任务：

1. `package.json`：
   - 增加完整 `devDependencies`（svelte、rollup、@rollup/plugin-*、svelte-preprocess、svelte-preprocess-less、less、typescript、terser、`@windycom/plugin-devtools`、svelte-check）；
   - `@windycom/plugin-devtools` 从 dependencies 移到 devDependencies；
   - 决定 lockfile 放根目录还是项目内（当前 workspace 结构与符号链接需要先确认）。
2. `verify` = `typecheck` + `build` + `check:bundle` + `test`（如 svelte-check 可用则加入）。
3. 消除版本双写：`pluginConfig.ts` 的 version 从 `package.json` 生成/导入；加测试防漂移。
4. 文档拆分：
   - `README.md`：项目是什么、如何运行、如何测试、架构入口、限制；
   - `docs/BEHAVIOR.md`：现有 226 行中的详细行为规格；
   - `docs/ARCHITECTURE.md`：模块图、数据流、MSL/AGL 约定、不变量；
   - `docs/SMOKE-TEST.md`：手动检查清单；
   - 测试数量不要写死，改为“运行 npm test 查看”。
5. 移除 `.ssh/fire_cloud_probe_ed25519`（移到 `~/.ssh/` 或密钥管理；只保留 `.pub` 说明），确认 git 历史没有私钥。
6. 发布：已加本地 `npm run release`（`scripts/publish.mjs`，支持 `WINDY_PUBLISH_DRY_RUN=1`）；GitHub Actions 的 `publish-plugin` 暂缓，等 `@sedimentary-cloud/cloud-genus` 的 `workspace:*` 在 standalone runner 上可解析后再加。
7. 可选：CI workflow（Node 22 + `npm run verify`）；可选：共享包抽取（见 S21，另立项目）。

Gate：`npm run verify` 绿；README 与实际命令一致；无死链接；构建依赖在干净环境可安装（至少做一次 `npm install` 验证）。

---

## 8. 建议的 commit 序列

```text
chore: add refactor baseline and typecheck script
refactor: extract cross-section canvas renderer (verbatim)
test: add recording-canvas golden snapshot
chore: remove unused sounding modules and exports
refactor: unify color and thermodynamics primitives
refactor: extract point forecast and section cache
refactor: extract section loader controller
refactor: extract fire glow and hover derivations
refactor: extract time and section controls
refactor: extract cross-section canvas component
refactor: extract cloud layer, glow and palette panels
refactor: extract sounding panel
docs: split README into usage, behavior and architecture
build: declare dev dependencies and single-source version
```

原则：每个 commit 都能单独构建/回滚；不把“删死代码”和“拆组件”混在一个 commit。

---

## 9. 验收标准

| 指标 | 基线 | 目标 |
| --- | --- | --- |
| `plugin.svelte` | 3,112 行 | **≤ 500 行**（目标 350–450） |
| 死代码 | indices 307 + profile 350 | 删除；`profile` 只保留类型/提取 helper（≤ 80 行） |
| 测试 | 166 | ≥ 200；新增 loader/cache/glow/calendar/render 测试 |
| 类型检查 | `verify` 不含；`.svelte` 未查 | `verify` 含 `tsc --skipLibCheck`；svelte-check 可用则加入 |
| Canvas | 无回归保护 | golden 调用序列稳定 |
| 构建 | 427 KB / 169 KB | 通过 `check:bundle`；体积 ≤ 基线 +5% |
| 手动 smoke | 基线 | 第 11 节全部通过 |
| 行为 | — | 数值/绘制顺序/请求参数/缓存策略不变 |
| 文档 | 226 行混合 | README 精简 + BEHAVIOR/ARCHITECTURE/SMOKE-TEST 分离 |

---

## 10. 风险与回滚

| 风险 | 概率 | 影响 | 缓解 | 回滚 |
| --- | --- | --- | --- | --- |
| Canvas 抽取产生像素差异 | 中 | 高 | 逐行搬移；RecordingContext golden；手动对比 | revert 该 commit |
| 状态/abort 语义变化 | 中 | 高 | loader 单测覆盖快速连续请求；手动拖时间轴 | revert Phase 2 |
| 组件拆分导致响应式失效 | 中 | 中 | 一次一块；每步 build + smoke | revert 单个组件 commit |
| 样式作用域变化 | 高 | 中 | markup 与 LESS 同步搬；每步看截图 | revert |
| 合并重复实现引入数值差 | 低 | 高 | 旧实现作 oracle，逐项对比；不通过的项不合并 | revert 对应 commit |
| 打包依赖改动破坏构建 | 中 | 中 | 放最后；独立 commit；先验证干净安装 | revert Phase 5 |
| 共享副本被误改 | 低 | 中 | 本次不重写 SkewT/Hodograph/thermo 公式 | revert |

---

## 11. 手动 smoke checklist（每个 Phase 结束）

在 Windy developer mode 加载 `https://localhost:9993/plugin.js` 后逐项检查：

1. 打开面板，默认以地图中心为原点，出现 21 点虚线和原点标记。
2. 点击地图任意点：原点移动，截面重建，旧截面在 loading 时保留。
3. 拖动 azimuth 滑杆：线旋转，截面重建。
4. 切换 model（ecmwf/icon/gfs）：请求新数据，缓存命中数变化。
5. 切换 variable（temperature/RH/cloud）：填色与色标变化。
6. `clouds`：云区多边形显示/隐藏；云区在 terrain 下方。
7. `wind barbs`：风羽显示/隐藏；projected / true direction 切换。
8. `fire rays`：光路显示/隐藏；点击截面切换云底高度；关闭后点击恢复选点。
9. hover 截面：经纬度/距离/高度/地面/T/RH/cloud/风读数正确；tooltip 不越界；地图圆点跟随。
10. 修改时间：时间轴、日历范围、截面更新；快速连续修改只保留最后一次。
11. sunrise/sunset：按钮时间/方位角正确；点击后时间轴跳到最近整点、方位角切换；极昼/极夜禁用。
12. 气溶胶 AOD/H：GLOW 与 palette 即时变化。
13. 云层卡片：云属/置信度/云量/云底-顶/厚度/不稳定占比/habit 全部显示；trace/selected 生效。
14. GLOW 时间轴：50 个色块；点击展开详情（时间、太阳高度角、顶点、τc/τa、光谱）；时间轴刻度正确。
15. palette：20×10；hover 大色块；点击复制 hex 并显示 copied；选中格光谱正确。
16. 截面点击选点：白色虚线出现；Skew-T、Hodograph、CAPE/LCL/shear 指标更新。
17. Skew-T：SB/MU/ML 开关、custom parcel 点击/清除、hover 读数、风羽。
18. Hodograph：拖动 C、reset、RM/LM、高度着色、hover/tap 读数。
19. 窗口缩放：Canvas/Skew-T/Hodograph 自适应，不模糊/不溢出。
20. Console：每点一行 `[cross] point i/21 …`；无异常报错。

---

## 12. 待确认

1. **范围**：本次只重构 `cross-section-probe`，还是同时处理与 `sounding-lab` / `cloud-probe` 的共享代码？（建议：先只做本项目；共享包另立项目。）
2. **死代码**：`indices.ts` / `profile.ts` 是 `sounding-lab` 的完整副本且当前未使用，是否同意删除？（建议：删除；git 历史和 `sounding-lab` 都保留。）
3. **视觉保真**：Canvas 是否要求“像素级不变”，还是“功能/外观大致不变”即可？（建议：用 RecordingContext golden 做到调用级不变，再配合手动 smoke。）
4. **节奏**：是否先执行 Phase 0 + Phase 1，review 后再继续 Phase 2–5？（建议：是。）

---

## 附录：常用命令

```bash
cd cross-section-probe
npm test                 # 166 checks baseline
npm run build
npm run check:bundle
npm run verify           # build + bundle + test

# 新增（Phase 0 后）
npm run typecheck
```

手动加载：

```bash
npm start                # https://localhost:9993/plugin.js
# 浏览器先访问一次 plugin.js 接受自签证书，再到
# https://www.windy.com/developer-mode 粘贴 URL
# HTTP fallback: http://localhost:9992/plugin.js
```
