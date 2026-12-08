# 冰晶 habit 判据：原文忠实度审计

状态：2026-12-08  
范围：`src/lib/iceHabit/schemes.ts` 的五套判据与原文/原实验的对应关系。  
政策：旧 `HabitBroad` 只作兼容层，不再作为分类学依据；分类名称以 Kikuchi et al. (2013) 的 Family/Form 为准。

## 1. 结论

五套 scheme **不能视为同等可信的判据**：

| 方案 | 原文性质 | 当前实现 | 忠实度 |
|---|---|---|---|
| Nakaya / Hallett–Mason | 经典生长相图 | 温度 + Si 阈值 | **近似** |
| Bailey & Hallett 2009 | 综合 habit diagram | 温度 + Si 阈值 | **近似** |
| Orikasa & Murakami 2015 | HYVIS 外场观测 | 压缩成宽温度段 | **派生，未逐条核实** |
| Um et al. 2015 | 尺寸/轴比观测 | 温度—形态决策树 | **不忠实：原文不是 habit 判据** |
| Woods 2018 TTL | 外场 habit 频率 | 只保留 quasi-spheroid 端 | **部分，范围明显窄于原文** |

因此当前 `HABIT_SCHEMES` 的“五票等权并集”在科学上不成立。需要区分：

- **growth scheme**：从温湿度直接诊断可能形态；
- **observational prior**：某区域/温度下的频率先验，不应逐点硬判；
- **dimensions study**：尺寸/轴比关系，不应被写成 habit 决策树。

---

## 2. 逐项审计

### 2.1 Nakaya 1954 / Hallett–Mason 1958

当前实现：

- `T >= 0` → liquid；
- `Si < -0.001` → uncertain；
- 用 `Si >= Si_water(T)` 判“湿/干”；
- 温度分段给出 plate / column / prism / sector / dendrite。

原文性质：

- Nakaya 的形态图是**温度—过饱和度—形态**的经验关系；
- Hallett–Mason 是实验生长研究，不是单一公式；
- 相图边界随实验条件、气溶胶/杂质、生长时间和尺度变化。

审计结论：

- 方向一致，但阈值是**手工编码的近似**；
- “classic” 名称可以保留，但 UI/文档不应暗示这是原文的精确边界；
- `prism` 在 −22～−40 °C 的用法已由 taxonomy 映射到 column forms，旧 broad 名称不再用于新 UI。

### 2.2 Bailey & Hallett 2009

原文：

- Bailey, M., & Hallett, J. (2009). A comprehensive habit diagram for atmospheric ice crystals. *JAS*, 66, 2888–2899.
- doi:10.1175/2009JAS2883.1

原文图覆盖约 −20 至 −70 °C，包含 plate、column、needle、sector、dendrite、hollow/solid prism、rosette、polycrystal 等生长区；它是**habit diagram**，不是离散决策树。

当前实现：

- 用 `Si > 0.25/0.15/0.1` 等阈值；
- 温度段映射到 plate/column/equant；
- 低温段给出 compact polycrystal / short column / bullet rosette。

审计结论：

- **近似**，阈值不是论文表格逐项抄录；
- 需要从图中数字化边界或明确标注“approximate”；
- 当前 `equant` 把 compact polycrystal 与 quasi-spheroid 混合，已由 taxonomy 拆成 polycrystal / quasi_spheroid。

### 2.3 Orikasa & Murakami 2015

原文：

- Orikasa, N., & Murakami, M. (2015). Ice crystal shapes in midlatitude cirrus clouds derived from hydrometeor videosonde (HYVIS) observations. *JMSJ*, 93, 143–155.
- doi:10.2151/jmsj.2015-004

原文性质：

- HYVIS 外场观测，报告不同温度/云区的冰晶形态频率；
- 不是“给定 T/Si 必然生成某形态”的确定性判据。

当前实现：

- `T > -20` → plate；
- `-60 < T <= -20` → column / single bullet；
- `T <= -60` → column/bullet rosette。

审计结论：

- **派生**：把观测频率压缩成温度分段，缺少原始百分比和云区条件；
- 没有引用原文的具体 frequency table；
- 应改为 observational prior，或补充原文频率/温度区间后再作为规则。

### 2.4 Um et al. 2015

原文：

- Um, J., et al. (2015). Dimensions and aspect ratios of natural ice crystals. *ACP*, 15, 3933–3950.
- doi:10.5194/acp-15-3933-2015

原文摘要明确：

- 使用 CPI 图像测量 **pristine columns、plates、bullet rosette components** 的 projected maximum dimension、length、width、aspect ratio；
- 区分 horizontally oriented columns 和 other orientations；
- 研究尺寸/轴比随温度、地理位置的变化；
- **不是**按温度给出“plate/column/non-anvil” habit 决策树。

当前实现：

```ts
if (tC > -20) return plate;
if (tC > -55) return column (ubiquitous);
return column (non-anvil; plates minor);
```

审计结论：

- **不忠实**：这段温度分段不能从 Um et al. (2015) 的原文支持；
- `non-anvil` 是当前代码自行加的假设，不是该文的 habit 判据；
- 建议从默认 `HABIT_SCHEMES` 移除，或改名为 `legacy heuristic` 并禁止参与 UI 主导形态；
- 若保留，只能用于尺寸/轴比先验，不能作为 habit 分类。

### 2.5 Woods et al. 2018 TTL cirrus

原文：

- Woods, S., et al. (2018). Microphysical properties of tropical tropopause layer cirrus. *JGR Atmos.*, 123, 6053–6069.
- doi:10.1029/2017JD028068

原文结果：

- 观测到 quasi-spheroids、columns、plates、rosettes、budding rosettes、small/large irregulars、polycrystals；
- quasi-spheroid 百分比随温度降低而增加（暖端约 20% → 冷端约 75%）；
- faceted habits（columns/plates/rosettes/budding rosettes）在暖端比例更高；
- 暖端 faceted 组合中 rosettes + budding rosettes 占主导；
- 不是“T < −40 全部 quasi-spheroid”。

当前实现：

- `T > -40` → 不输出；
- `-60 < T <= -40` → equant quasi-spheroid mixed；
- `T <= -60` → equant quasi-spheroid。

审计结论：

- **部分/范围错误**：只保留了 quasi-spheroid 端，丢掉了 columns/plates/rosettes/budding rosettes；
- 把观测频率趋势写成了硬温度阈值；
- 应改为 “TTL prior”，输出 quasi-spheroid + faceted 候选，而不是单一 equant；
- 不能把 Woods 2018 当作全球/中纬度钻石尘判据。

---

## 3. 当前并集的问题

`assessHabits()` 把五套结果按 broad 分组、等权并集。问题是：

1. **证据类型不同**：生长相图、外场频率、尺寸研究被同权投票；
2. **空间/温度适用范围不同**：TTL 热带卷云 vs 中纬度/极地钻石尘；
3. **原文忠实度不同**：Um 不是 habit 判据；Woods 只覆盖一部分形态；
4. **无法表达“主导/次要/不确定”**：并集会让一个派生规则和 Bailey 图同等权重；
5. **旧 broad 标签**（plate/column/prism/equant）已证明混轴，不能继续作为分类学输出。

阶段 3 已把 UI 改为 Kikuchi Family · 主导 Form，但判据层仍需要拆分权重/来源。

---

## 4. 建议的修正路线

### 立即可做（不改变数值判据）

- `HabitScheme` 增加 `source`、`sourceKind`、`fidelity`、`note`（已落地）；
- 在 UI/文档显示“approximate / derived / unverified”，让用户知道证据强度；
- 将 Um 标为 `unverified`，并准备从默认并集移除；
- 将 Woods 标为 `field-observation / derived`，不再声称是完整 habit 判据。

### 下一步（需要改判据）

1. **保留 two growth schemes 作为核心**：
   - Nakaya/Libbrecht 温度—过饱和骨架；
   - Bailey & Hallett 2009 低温图。
2. **加 Kikuchi & Hogan 1979、Walden et al. 2003、Murray et al. 2015**：
   - 极地/钻石尘约束；
   - 三角晶/锥晶提示。
3. **把 Orikasa、Woods 改为 prior**：
   - 输出“候选形态 + 频率权重”，而不是单点形态；
   - 明确区域/温度适用域。
4. **移除 Um 的 habit 判据地位**：
   - 若需要轴比，做成独立的 dimensions/aspect-ratio 模块；
   - 不再参与 `assessHabits()` 的形态投票。
5. **加入权重/置信度**：
   - growth diagram 权重高于 observational prior；
   - 观测研究只调整置信度，不直接决定主导 Form。

### 需要补的原文

- Orikasa & Murakami (2015) 的 figure/table 级 habit 频率；
- Bailey & Hallett (2009) 图上的精确边界数字化；
- Kikuchi & Hogan (1979)、Walden et al. (2003) 的极地晶型频率；
- Murray et al. (2015) 的三角晶/锥晶判据；
- 本表 490 例观测只支持 Plate/Column 粗类，不能用于 121 类校准。

---

## 5. 代码状态（2026-12-08 更新）

已实施：

- `HABIT_SCHEMES` 仅保留 Nakaya/Hallett–Mason 与 Bailey & Hallett 两套确定性方案；
- Um 2015 已从默认并集移除，不再参与形态投票；
- Orikasa/Woods 已从确定性方案移除，转入 `HABIT_PRIORS`；
- 新增 Kikuchi & Hogan 1979、Walden et al. 2003、Murray et al. 2015 观测先验；
- `HabitSet.priors` 与确定性 `groups` 分离，先验不决定主导 Form。

原先记录（保留作审计背景）：

- `HabitScheme` provenance 元数据：
  - `source`
  - `sourceKind: 'growth-diagram' | 'field-observation' | 'dimensions-study' | 'heuristic'`
  - `fidelity: 'direct' | 'approximate' | 'derived' | 'unverified'`
  - `note`
- `Um et al. 2015` 已从默认 `HABIT_SCHEMES` 移除；审计阶段曾标记为：
  - `sourceKind: 'dimensions-study'`
  - `fidelity: 'unverified'`
  - note 明确“原文不是 T-based habit decision tree”
- `Woods 2018` 已标记为：
  - `sourceKind: 'field-observation'`
  - `fidelity: 'derived'`
  - note 明确当前只保留 quasi-spheroid 端

尚未实现（需确认）：

- 是否将 Um 从 `HABIT_SCHEMES` 默认并集移除；
- 是否把 Orikasa/Woods 改为权重 prior；
- 是否按原文数字化 Bailey 边界。

---

## 6. 参考文献

- Nakaya, U. (1954). *Snow Crystals*. Harvard University Press.
- Hallett, J., & Mason, B. J. (1958). The influence of temperature and supersaturation on the habit of ice crystals grown from the vapour. *Proc. R. Soc. A*, 247, 440–453.
- Bailey, M., & Hallett, J. (2009). A comprehensive habit diagram for atmospheric ice crystals. *J. Atmos. Sci.*, 66, 2888–2899. doi:10.1175/2009JAS2883.1
- Orikasa, N., & Murakami, M. (2015). Ice crystal shapes in midlatitude cirrus clouds derived from hydrometeor videosonde (HYVIS) observations. *J. Meteor. Soc. Japan*, 93, 143–155. doi:10.2151/jmsj.2015-004
- Um, J., et al. (2015). Dimensions and aspect ratios of natural ice crystals. *Atmos. Chem. Phys.*, 15, 3933–3950. doi:10.5194/acp-15-3933-2015
- Woods, S., et al. (2018). Microphysical properties of tropical tropopause layer cirrus. *J. Geophys. Res. Atmos.*, 123, 6053–6069. doi:10.1029/2017JD028068
- Kikuchi, K., et al. (2013). A global classification of snow crystals, ice crystals, and solid precipitation. *Atmospheric Research*, 132–133, 460–472. doi:10.1016/j.atmosres.2013.06.006

---

## 7. 一句话结论

**最初的五套方案不是同等忠实的分类规则。**  
现已整改为：两套确定性生长方案 + 独立的观测先验；Um 2015 不再参与 habit 投票，Woods/Orikasa 不再决定主导 Form。后续仍应保持“来源类型 + 权重 + 适用范围”的分离。
