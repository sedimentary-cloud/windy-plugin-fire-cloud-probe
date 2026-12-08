# 冰晶形态分类：文献体系与代码迁移建议

## 0. 结论摘要

> 2026-12-08 状态更新：确定性 `HABIT_SCHEMES` 已收缩为 Nakaya 与 Bailey 两套；Orikasa/Woods 等移入 `HABIT_PRIORS`，Um 2015 已移除。本文最初的“五套”审计背景保留，最新状态见 [ICE-HABIT-AUDIT.md](ICE-HABIT-AUDIT.md)。

当前实现（`src/lib/iceHabit/`）最初是**五套温湿度判据的并集**，不是一套完整的冰晶形态分类体系。它的问题是：

- `plate / column / prism / equant / liquid / uncertain` 不在同一个分类轴上：
  - `plate`、`column` 是形态族；
  - `prism` 被当成“近等轴六角棱柱”，但在低温方案里又代表实心/空心柱；
  - `equant` 同时装下了多晶、准球状、锥晶等不同对象；
  - `liquid` 是相态；
  - `uncertain` 是置信度。
- 五套方案只覆盖部分文献，缺少 Kikuchi et al. (2013)、Magono & Lee (1966)、Kikuchi & Hogan (1979)、Walden et al. (2003)、Libbrecht (2005/2021) 等系统性分类。
- 参考表里的“Plate/Column”只是观测上的粗类，不能直接当作模式诊断类别；表中同时列出了板、扇形、枝晶、针、柱、锥晶、三角晶、异形晶等更细的形态。

建议采用**三个正交轴**，而不是继续扩展一个扁平枚举：

1. **Family / 形态族**：对应 Kikuchi 的 general level（8 类）；
2. **Form / 生长形态**：对应 intermediate level（39 类）中可由温湿度合理诊断的部分；
3. **Modifier / 非生长修饰**：聚合、凇附、破碎、取向等，当前数据无法诊断，只能作为观测/临近标记。

插件 UI 当前只应展示 **Family + 主导 Form + 置信度**，不应把聚合体、霰、冰雹等硬塞进温湿度判据。

---

## 1. 参考表提供了什么

工作簿 `钻石尘预报判据与晶型速查表 V1.3` 的关键信息：

### 03_晶型查表

温度带 × 冰面过饱和度的初始业务查表：

| 温度带 | 低 SS_i | 中 SS_i | 高 SS_i | 主要依据 |
|---|---|---|---|---|
| 0 ~ −3 °C | 厚板 | 薄片、扇形片 | 枝状片、三角板 | Nakaya 1954; Libbrecht 2005 |
| −3 ~ −8 °C | 实心短柱 | 空心柱 | 针晶（近 −5 °C） | Nakaya 1954; Kobayashi 1961 |
| −8 ~ −22 °C | 六角片、厚板 | 扇形片 | 星状枝晶（近 −15 °C） | Libbrecht 2005; Bailey & Hallett 2009 |
| −22 ~ −40 °C | 柱/长柱或厚板（文献分歧）；三角晶/锥晶 | 柱为主；锥晶 | 柱/异形晶 | Libbrecht 2005; Bailey & Hallett 2009; Murray 2015 |
| < −40 °C | 小柱/片/锥晶；Bailey 低温板区 | 柱/片/锥晶 | 柱/异形晶 | Bailey & Hallett 2009; Walden 2003 |
| 钻石尘默认 | 简单近等轴六角棱柱/厚板，数十至数百 µm，不分支 | — | — | Libbrecht 2021; Walden 2003 |
| 人工源 | 三角晶、锥晶、异形晶比例提高 | — | — | Itoo 1957; Murray 2015 |

表中还明确指出：

- T 误差 1 °C 约等于 RH_ice 误差 9–13 %；
- 输出应为“主导 + 共存 + 置信度”，不能单一断言；
- 观测上 Plate/Column 是最稳的粗类，奇半径晕需要锥晶/三角晶等特殊形态。

### 10_参考文献

表内列出的核心文献包括：

- Nakaya 1954; Magono & Lee 1966; Kikuchi & Hogan 1979; Walden et al. 2003;
- Bailey & Hallett 2009; Libbrecht 2005/2021; Murray et al. 2015;
- Kikuchi et al. 2013（全球分类）;
- Lawson et al. 2006; Um et al. 2015; Orikasa & Murakami 2015; Woods et al. 2018;
- WMO International Cloud Atlas、ECMWF/GFS 参数文档、GB/T 与 T/HMSA 标准;
- Itoo 1957、Kumai & O'Brien 1965、Gultepe et al. 2017、Schlenczek et al. 2017 等钻石尘/冰雾文献。

### 12_观测对照

490 例 2024–2026 中国冰晕观测的 `类型` 字段实际只有：

- Plate/Column 组合（179）
- 灯柱（130）
- Plate（67）
- 滑雪场/Plate/Column（39）
- 滑雪场/Plate（18）
- 灯柱/Plate（17）
- Column（13）
- 其余为更少组合，另有 2 例奇半径。

**观测本身也支持“先分 Family，再谈 Form”**；目前的 `Plate/Column` 并不是完整晶型分类。

---

## 2. 主要分类体系

### 2.1 Nakaya (1954)

- 42 类自然雪晶，经典形态图；
- 建立了温度—过饱和度—基本形态的经验关系；
- 对针、柱、板、扇形、枝晶、星状等给出了基础命名。

优点：物理直觉强，适合做生长判据的骨架。  
缺点：不是全球完整分类，缺少极地特殊形态。

### 2.2 Magono & Lee (1966)

- 80 类，广泛使用的“气象分类”；
- 按形态和生长阶段分组，覆盖针、柱、板、星、枝晶、不规则、霰、凇附等；
- 被 Kikuchi 等明确视为上一代体系：主要基于日本观测，缺少极地新类型和固体降水。

### 2.3 Kikuchi et al. (2013)：目前最完整的全球分类

论文信息：Atmospheric Research 132–133, 460–472, doi:10.1016/j.atmosres.2013.06.006。

三级结构：

| 层级 | 数量 | 用途 |
|---|---:|---|
| General / 形态族 | 8 | 第一层观察/诊断标签 |
| Intermediate / 中间类 | 39 | 规则输出与形态映射的主层 |
| Elementary / 基本类 | 121 | 显微观测/详细记录 |

8 个 general group：

| 代码 | 英文 | 中文建议 | 说明 |
|---|---|---|---|
| C | Column crystal group | 柱晶族 | 针、鞘、实心/空心柱、子弹、锥晶、柱簇 |
| P | Plane crystal group | 片晶族 | 板、扇形、星状、枝晶、蕨状、多枝、空间片晶 |
| CP | Column + plane group | 柱-片复合族 | 帽柱、交叉板、五平 twin、矛头、海鸥型 |
| A | Aggregation of snow crystals | 聚合雪晶族 | 柱/片/混合聚合体 |
| R | Rimed snow crystal group | 凇附雪晶族 | 轻/重凇附、霰状雪、霰 |
| G | Germ of ice crystal group | 冰晶胚族 | 微小柱/片/多面体/多晶冰晶，钻石尘常见 |
| I | Irregular snow particle group | 不规则雪粒族 | 冰粒、凇附雪粒、破碎雪粒 |
| H | Other solid precipitation group | 其他固体降水族 | 冻结水滴、雨夹雪、冰丸、冰雹 |

39 个 intermediate 类（代码—名称）：

- C1 针晶型；C2 鞘型；C3 柱型；C4 子弹型。
- P1 板型；P2 扇型；P3 枝晶型；P4 复合片型；P5 分离/多枝晶型；P6 空间组合片晶；P7 辐射状片晶组合；P8 非对称片型。
- CP1 帽柱；CP2 子弹+片；CP3 片+柱；CP4 交叉板；CP5 不规则柱片组合；CP6 骨架型；CP7 五平 twin；CP8 矛头型；CP9 海鸥型。
- A1 柱晶聚合；A2 片晶聚合；A3 柱片混合聚合。
- R1 凇附；R2 重凇附；R3 霰状雪；R4 霰。
- G1 柱状冰晶；G2 片状冰晶；G3 多面体冰晶；G4 多晶冰晶。
- I1 冰粒；I2 凇附雪粒；I3 破碎雪粒。
- H1 冻结水凝物；H2 雨夹雪；H3 冰丸；H4 冰雹。

这套体系是**分类（classification）**，不是**生长判据（growth scheme）**。它不告诉你在给定 T/RH 下必然生成哪一类，但提供了标准名称、层级和边界。

### 2.4 WMO International Cloud Atlas

- 钻石尘（diamond dust）：晴空极小冰晶降水，通常由发展充分的晶体组成，常见板状，直径约 100 µm，温度常低于 −10 °C；
- 雪、米雪、雪丸、冰丸、冰雹等按天气现象/降水类型分类；
- 不提供 121 类显微形态分类。  
  因此 WMO 适合作为**现象定义/观测真值**，不适合作为插件内部形态枚举。

### 2.5 Fierz et al. (2009), International Classification for Seasonal Snow on the Ground

- 面向地面雪层，不是大气冰晶；
- 与云内生长形态、落姿、光象没有直接对应；
- 不应作为本插件分类主依据，只能参考粒径/凇附/聚合术语。

### 2.6 Bailey & Hallett (2009)

- 提供实验室 + AIRS II + 外场确认的**综合 habit diagram**；
- 覆盖 −20 至 −70 °C 的低温和高过饱和区；
- 对板、柱、针、枝晶、鞘、锥晶、多晶、rosette 等给出生长区；
- 当前代码已部分使用，但只把它压缩成扁平 broad 标签，损失了其低温区信息。

### 2.7 Libbrecht (2005, 2021)

- 系统总结温度/过饱和度对板状/柱状生长的影响；
- 给出板、扇形、枝晶、星状、蕨状、针、柱、空心柱、帽柱、三角晶等形态；
- 适合作为**形态命名词典**与生长判据背景，不是观测分类标准。

### 2.8 钻石尘/极地专项

- Kikuchi & Hogan (1979)：南极钻石尘型冰晶，柱状/片状微小晶体；
- Walden et al. (2003)：南极高原冬季冰晶，柱、片、针、聚合/不规则；
- Itoo (1957)：海拉尔特殊晶形（三角晶等）；
- Murray et al. (2015)：大气三角冰晶；
- Kumai & O'Brien (1965)、Gultepe et al. (2017)：冰雾/钻石尘环境与微物理。

这些文献说明：**“钻石尘=某种固定晶型”是错的**；它是现象名，晶型随温度、过饱和度、源和高度变化。

---

## 3. 当前代码的具体问题

### 3.1 扁平枚举混轴

```ts
type HabitBroad = 'plate' | 'column' | 'prism' | 'equant' | 'liquid' | 'uncertain';
```

- `plate`/`column`：形态族；
- `prism`：轴比/棱柱形态；
- `equant`：多晶/准球状/紧凑多晶混合；
- `liquid`：相态；
- `uncertain`：置信度。

这会导致 UI 无法解释“为什么 100% 柱状里既有针又有子弹簇”，也无法把聚合/凇附区分开。

### 3.2 “prism”语义错误

`classic` 方案在 −22 至 −40 °C 返回：

```ts
{ broad: 'prism', sub: wet ? 'hollow prism' : 'solid prism' }
```

这里的 prism 是 **C3 实心/空心柱**，不是“近等轴六棱柱”。当前中文标签“等轴”会把柱状晶体标成等轴，语义错误。

### 3.3 “equant”混合了不同对象

- Bailey 的 `compact polycrystal`：多晶；
- TTL 的 `quasi-spheroid`：准球状（观测形态，不是 Kikuchi 基础类）；
- 代码里的“锥晶/球状/紧凑多晶”把 C4a pyramid、G3 polyhedral、G4 polycrystal 混在一起。

### 3.4 缺少聚合/凇附/破碎轴

当前方案只诊断生长形态，**不应**从 T/RH 推聚合、凇附、霰或冰雹。但 UI 的“冰晶类型”标签没有明确说这些不在诊断范围内，容易被误读。

### 3.5 文献覆盖不足

当前 `HABIT_SCHEMES`：

- Nakaya/Hallett–Mason
- Bailey & Hallett 2009
- Orikasa & Murakami 2015
- ~~Um et al. 2015 (non-anvil)~~（已移除；原文是尺寸/轴比研究，不是 habit 判据）
- TTL cirrus (Woods 2018)

缺少：

- Kikuchi et al. 2013 全球分类（应作为 taxonomy backbone）；
- Magono & Lee 1966（历史基准）；
- Kikuchi & Hogan 1979 / Walden et al. 2003（钻石尘/极地）；
- Libbrecht 2005/2021（形态词典）；
- Murray et al. 2015（三角晶）；
- Lawson et al. 2006（质量分数，不应作为粒子数方案——当前已注明不采用，正确）。

### 3.6 `iceHabitsAt(tC)` 的 si=0 假设

当前 `iceHabitsAt(tC)` 用 `habitSet(tC, 0)`，即假设**冰面饱和**；这对钻石尘是合理近似，但 UI 没有把“假设冰面饱和”显示出来。文档里写了，但卡片标签没有。

---

## 4. 建议的分类模型

### 4.1 三个正交轴

```ts
type HabitFamily =
  | 'column'        // C
  | 'plane'         // P
  | 'column_plane'  // CP
  | 'aggregate'     // A
  | 'rimed'         // R
  | 'germ'          // G
  | 'irregular'     // I
  | 'other_solid';  // H

type HabitForm =
  | 'needle' | 'sheath' | 'solid_column' | 'hollow_column' | 'long_column'
  | 'pyramid' | 'bullet' | 'bullet_rosette'
  | 'plate' | 'thick_plate' | 'skeletal_plate'
  | 'sector' | 'broad_branch' | 'stellar' | 'dendrite' | 'fern'
  | 'composite_plane'
  | 'capped_column' | 'crossed_plate' | 'gohei_twin' | 'spearhead' | 'seagull'
  | 'polyhedral' | 'polycrystal'
  | 'irregular' | 'broken'
  | 'graupel' | 'hail';

type HabitModifier = 'rimed' | 'densely_rimed' | 'aggregated' | 'broken' | 'oriented';
```

- **Family**：用于分组/UI 大标签；
- **Form**：用于具体名称和规则输出；
- **Modifier**：当前数据不能诊断，只作为观测/外部输入。

### 4.2 诊断范围

当前只用 T、RH_ice/RH_water、压力层：

- 可诊断：`Form` 中的生长形态（plate/dendrite/needle/column/bullet/pyramid/polyhedral 等）；
- 不可诊断：aggregate/rimed/graupel/hail/broken/oriented；
- 输出必须带 `confidence` 或 `uncertain`，不能用确定语气。

### 4.3 命名原则

- 采用 Kikuchi 2013 的 general/intermediate 名称作为英文标准；
- 中文名采用直译并保留代码，例如：
  - C1a Needle → 针晶（C1a）
  - C2a Sheath → 鞘晶（C2a）
  - C3a Solid column → 实心柱（C3a）
  - C3b Skeletal column → 空心柱/骨架柱（C3b）
  - C4a Pyramid → 锥晶（C4a）
  - C4d Bullet rosette → 子弹晶簇（C4d）
  - P1a Plate → 板晶（P1a）
  - P2a Sector → 扇形片晶（P2a）
  - P3b Dendrite → 枝晶（P3b）
  - CP1a Capped column → 帽柱（CP1a）
  - G3a 14-face polyhedral → 十四面体冰晶（G3a）
  - G4a Assemblage of hexagonal ice crystals → 六角冰晶集合体（G4a）
- 不再使用“等轴”“锥晶/球状/紧凑多晶”这类混合标签。

### 4.4 当前方案如何映射

| 当前输出 | 建议 Form | Family |
|---|---|---|
| `plate` + `thick plate` | `thick_plate` | plane |
| `plate` + `sectored plate` | `sector` | plane |
| `plate` + `dendrite` | `dendrite` | plane |
| `column` + `needle` | `needle` | column |
| `column` + `hollow column` | `hollow_column` | column |
| `column` + `solid column` | `solid_column` | column |
| `prism` + `hollow prism` | `hollow_column` | column |
| `prism` + `solid prism` | `solid_column` | column |
| `column` + `single bullet` | `bullet` | column |
| `column` + `bullet rosette` | `bullet_rosette` | column |
| `equant` + `compact polycrystal` | `polycrystal` | germ/irregular |
| `equant` + `quasi-spheroid` | `polycrystal`（暂定） | germ |
| `equant` + `pyramid` | `pyramid` | column |
| `liquid` | 相态，不是 Form | — |
| `uncertain` | 置信度，不是 Form | — |

---

## 5. 代码迁移建议

### 已落地（2026-12-08）

阶段 1 和阶段 2 已完成：

- `src/lib/iceHabit/taxonomy.ts`：Kikuchi 8 general + 39 intermediate + 121 计数；
- `KIKUCHI_GENERAL`、`KIKUCHI_INTERMEDIATE`、`KIKUCHI_ELEMENTARY_COUNT`；
- `HabitFamily` / `HabitForm`；
- `resolveHabitShape()` 把现有 scheme 的 `broad + sub` 映射到 canonical family/form；
- `HabitGroup` 新增 `family` / `forms`，旧 `broad/subs/schemes/display` 保留；
- `habitFamilyLabel()` / `habitFormLabel()` 已提供标准中英文标签；
- `prism` 的显示名从“等轴”改为“棱柱”，`equant` 从“锥晶/球状/紧凑多晶”改为“多晶/准球状”。

判据数值和 `habitSet()` 的选择逻辑未改变。

### 阶段 1：只加 taxonomy 数据，不改判据

新增 `src/lib/iceHabit/taxonomy.ts`：

- `KIKUCHI_GENERAL` 8 类；
- `KIKUCHI_INTERMEDIATE` 39 类（代码、英文、中文、family）；
- `FORM_ALIASES` 把当前 `sub` 字符串映射到 `HabitForm`；
- 不改变现有 `habitSet()` 输出，先跑测试确保零行为变化。

### 阶段 2：扩展结果类型

```ts
interface SchemeHabit {
  scheme: string;
  family: HabitFamily;
  form: HabitForm;
  sub: string;
  transition?: boolean;
  confidence?: number;
}
```

- 保留 `broad` 作为 deprecated alias 一段时间，避免 UI 和测试大改；
- `HabitGroup` 按 `family` 分组，`subs` 保留具体 Form。

### 阶段 3：更新 UI

- 大标签：Family（柱晶族/片晶族/柱片复合族/冰晶胚族…）
- 第二行：主导 Form + 共存 Form
- 明确标注“假设冰面饱和 / 未诊断聚合与凇附”
- 对 `liquid` / `uncertain` 不再混入形态色块

### 阶段 4：补文献方案

优先补：

1. **Kikuchi et al. 2013**：仅作为 taxonomy 映射，不作为 T/RH 生成规则；
2. **Libbrecht 2005/2021**：作为 T/SS_i 生长形态骨架；
3. **Kikuchi & Hogan 1979 + Walden et al. 2003**：钻石尘/极地约束；
4. **Murray et al. 2015**：三角晶/锥晶提示；
5. **Magono & Lee 1966**：历史对照与观测名称兼容。

---

## 6. 参考文献

1. Nakaya, U. (1954). *Snow Crystals*. Harvard University Press.
2. Magono, C., & Lee, C. W. (1966). Meteorological classification of natural snow crystals. *J. Fac. Sci., Hokkaido Univ., Ser. VII*, 4, 321–335.
3. Kikuchi, K., Kameda, T., Higuchi, K., & Yamashita, A. (2013). A global classification of snow crystals, ice crystals, and solid precipitation based on observations from middle latitudes to polar regions. *Atmospheric Research*, 132–133, 460–472. doi:10.1016/j.atmosres.2013.06.006
4. Kikuchi, K., & Hogan, A. W. (1979). Properties of diamond dust type ice crystals observed in summer season at Amundsen–Scott South Pole Station, Antarctica. *J. Meteor. Soc. Japan*, 57, 180–190. doi:10.2151/jmsj1965.57.2_180
5. Walden, V. P., Warren, S. G., & Tuttle, E. (2003). Atmospheric ice crystals over the Antarctic Plateau in winter. *J. Appl. Meteor.*, 42, 1391–1405.
6. Bailey, M., & Hallett, J. (2009). A comprehensive habit diagram for atmospheric ice crystals: Confirmation from the laboratory, AIRS II, and other field studies. *J. Atmos. Sci.*, 66, 2888–2899. doi:10.1175/2009JAS2883.1
7. Libbrecht, K. G. (2005). The physics of snow crystals. *Rep. Prog. Phys.*, 68, 855–895. doi:10.1088/0034-4885/68/4/R03
8. Libbrecht, K. G. (2021). *Snow Crystals: A Case Study in Spontaneous Structure Formation*. Princeton University Press.
9. Murray, B. J., et al. (2015). Trigonal ice crystals in Earth's atmosphere. *BAMS*, 96, 1519–1531. doi:10.1175/BAMS-D-13-00128.1
10. Orikasa, N., & Murakami, M. (2015). Ice crystal shapes in midlatitude cirrus clouds from the hydrometeor videosonde (HYVIS) observations. *J. Meteor. Soc. Japan*, 93, 143–155. doi:10.2151/jmsj.2015-004
11. Um, J., et al. (2015). Microphysical characteristics of cirrus clouds from CPI measurements. (见工作簿文献表)
12. Woods, S., et al. (2018). Microphysical properties of tropical tropopause layer cirrus. *J. Geophys. Res. Atmos.*, 123, 6053–6069. doi:10.1029/2017JD028068
13. Lawson, R. P., et al. (2006). Microphysical and optical properties of atmospheric ice crystals at South Pole Station. *J. Appl. Meteor. Climatol.*, 45, 1505–1524.
14. Itoo, H. (1957). "Diamond dust" of an unusual crystal form. *Pap. Meteor. Geophys.*, 8, 215–221.
15. Kumai, M., & O'Brien, H. W. (1965). *A Study of Ice Fog and Ice-Fog Nuclei at Fairbanks, Alaska, Part II*. CRREL Research Report 150.
16. Gultepe, I., et al. (2017). Ice fog: The current state of knowledge and future challenges. *Meteor. Monogr.*, 58, 4.1–4.24. doi:10.1175/AMSMONOGRAPHS-D-17-0002.1
17. WMO (2017). *International Cloud Atlas*: Diamond dust; Snow; Ice pellets; Hail. WMO-No. 306.
18. Fierz, C., et al. (2009). *The International Classification for Seasonal Snow on the Ground*. IHP-VII Technical Documents in Hydrology 83.
19. Vázquez-Martín, S., Kuhn, T., & Eliasson, S. (2020). Shape dependence of falling snow crystals' microphysical properties using an updated shape classification. *Applied Sciences*, 10, 1163. doi:10.3390/app10031163
20. Zhao, L., Liu, J., & He, Y. (2026). The polymorphism of snow crystals: Advances in understanding vapor-phase ice growth dynamics via a tripartite coupling framework. *EGUsphere* preprint. doi:10.5194/egusphere-2026-3704

---

## 7. 一句话建议

**不要把 Kikuchi 的 121 类直接塞进 T/RH 判据。**  
用 Kikuchi 做名称和层级标准；用温湿度方案只诊断“可能的主导 Form”；聚合/凇附/霰/冰雹明确标为“未诊断”。这样既系统，也不过度声称。
