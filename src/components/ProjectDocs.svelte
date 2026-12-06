<script lang="ts">
    import { tick } from 'svelte';
    import SectionPanel from './SectionPanel.svelte';

    interface TocChild {
        id: string;
        title: string;
    }

    interface TocChapter extends TocChild {
        children: TocChild[];
    }

    const chapters: TocChapter[] = [
        {
            id: 'doc-data',
            title: '数据、时间与采样',
            children: [
                { id: 'doc-data-source', title: '数据源与截面' },
                { id: 'doc-data-time', title: '时间与 valid time' },
                { id: 'doc-data-aerosol', title: 'AOD550 与标高 H' },
                { id: 'doc-data-grid', title: '垂直网格与插值' },
            ],
        },
        {
            id: 'doc-cross',
            title: '大气截面',
            children: [
                { id: 'doc-cross-axes', title: '坐标与场' },
                { id: 'doc-cross-colors', title: '配色与稳定性叠色' },
                { id: 'doc-cross-barbs', title: '风羽与视角辅助线' },
                { id: 'doc-cross-clouds', title: '云区与光路图层' },
            ],
        },
        {
            id: 'doc-cloud-cards',
            title: '云层卡片',
            children: [
                { id: 'doc-cloud-band', title: '云带识别' },
                { id: 'doc-cloud-genus', title: '云属与云量' },
                { id: 'doc-cloud-height', title: '云底、云顶与厚度' },
                { id: 'doc-cloud-unstable', title: '不稳定占比' },
                { id: 'doc-cloud-habits', title: '冰晶形态与百分比' },
            ],
        },
        {
            id: 'doc-optics',
            title: '云光学参数',
            children: [
                { id: 'doc-optics-phase', title: '相态 κ(T)' },
                { id: 'doc-optics-overlap', title: '云重叠 Lh/Lv' },
                { id: 'doc-optics-transfer', title: '两态云透射' },
            ],
        },
        {
            id: 'doc-glow',
            title: '霞光与光谱',
            children: [
                { id: 'doc-glow-event', title: '事件选择与 50 条曲线' },
                { id: 'doc-glow-geometry', title: '抛物线几何' },
                { id: 'doc-glow-extinction', title: '大气、气溶胶与云消光' },
                { id: 'doc-glow-color', title: '光谱到颜色' },
            ],
        },
        {
            id: 'doc-palette',
            title: '火烧云调色盘',
            children: [
                { id: 'doc-palette-axes', title: '20 × 10 坐标' },
                { id: 'doc-palette-mix', title: 'sun/sky 混合与霾' },
                { id: 'doc-palette-sky', title: '天空光谱模型' },
                { id: 'doc-palette-tone', title: '自适应曝光与六位色' },
            ],
        },
        {
            id: 'doc-sounding',
            title: '探空与指标',
            children: [
                { id: 'doc-sounding-profile', title: '探空取样与 Skew-T' },
                { id: 'doc-sounding-parcels', title: 'SB / MU / ML / 自定义气块' },
                { id: 'doc-sounding-cape', title: 'CAPE、CIN 与 LCL' },
                { id: 'doc-sounding-wind', title: '切变、SRH、Bunkers' },
            ],
        },
        {
            id: 'doc-status',
            title: '状态、限制与自定义规则',
            children: [
                { id: 'doc-status-indicators', title: '状态指标' },
                { id: 'doc-status-custom', title: '非标准/自定义口径' },
                { id: 'doc-status-limits', title: '已知限制' },
            ],
        },
    ];

    const openDetails = (id: string): void => {
        const element = document.getElementById(id);
        if (element instanceof HTMLDetailsElement) element.open = true;
    };

    const jumpTo = async (id: string, parentId?: string): Promise<void> => {
        if (parentId) openDetails(parentId);
        openDetails(id);
        await tick();
        document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
</script>

<SectionPanel
    title="说明文档"
    subtitle="全部显示项的计算口径、经验常数与自定义规则"
    variant="content"
    prominent
>
    <nav class="doc-toc" aria-label="说明文档目录">
        <div class="doc-toc-head">
            <span>目录</span>
            <span>默认收起 · 点击展开</span>
        </div>
        <ol>
            {#each chapters as chapter, index}
                <li>
                    <button
                        type="button"
                        class="toc-chapter"
                        on:click={() => jumpTo(chapter.id)}
                    >
                        <span class="toc-index">{String(index + 1).padStart(2, '0')}</span>
                        <span>{chapter.title}</span>
                    </button>
                    <ul>
                        {#each chapter.children as child}
                            <li>
                                <button
                                    type="button"
                                    class="toc-child"
                                    on:click={() => jumpTo(child.id, chapter.id)}
                                >
                                    {child.title}
                                </button>
                            </li>
                        {/each}
                    </ul>
                </li>
            {/each}
        </ol>
    </nav>

    <div class="doc-chapters">
        <details class="doc-chapter" id="doc-data">
            <summary><span class="chapter-index">01</span><span>数据、时间与采样</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-data-source">
                    <summary>数据源与截面</summary>
                    <div class="doc-sub-body">
                        <p>
                            截面由地图原点沿指定方位角（0° = 北，90° = 东）取
                            <b>1000 km</b> 大圆，等距取 <b>21</b> 个点。每个点调用 Windy
                            point forecast，按所选模式读取最近的 1 小时探空；读取
                            <code>t</code>、<code>rh</code>、<code>cloud</code>、
                            <code>wind</code>、<code>windDir</code>、气压层位势高度和
                            <code>header.elevation</code>。
                        </p>
                        <p>
                            这是 <b>21 根单柱探空的水平插值</b>，不是模式网格切片；水平方向没有额外的物理插值。
                            地表海拔以下的格点先置空，最后用灰色地形层遮盖。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-time">
                    <summary>时间与 valid time</summary>
                    <div class="doc-sub-body">
                        <p>
                            选择时间、拖动 Windy 时间轴或点击新地点时，截面方位角会自动设为该地点/时刻的
                            太阳方位角；手动拖动方位角滑杆可临时覆盖，下一次时间或地点变化会重新跟随太阳。
                            日出/日落按钮优先使用事件时刻的太阳方位角。
                        </p>
                        <p>
                            面板时间直接读写 Windy <code>store.timestamp</code>；每个截面点取该时刻最近的
                            1 小时步长，因此 21 个点的 <code>validTs</code> 可能相差一个步长。
                        </p>
                        <ul>
                            <li><b>valid</b>：21 个点中最早的有效时间；</li>
                            <li><b>valid-time spread</b>：最早与最晚有效时间之差；</li>
                            <li>时间轴变化后 300 ms debounce 再重建截面；</li>
                            <li>日出/日落是本地 NOAA 近似，不来自 Windy 天文接口。</li>
                        </ul>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-aerosol">
                    <summary>AOD₅₅₀ 与标高 H</summary>
                    <div class="doc-sub-body">
                        <p>
                            AOD₅₅₀ 默认来自 Open-Meteo Air Quality API 的
                            <code>aerosol_optical_depth</code>：取截面<b>起点</b>、目标时刻最近的
                            <b>UTC 整点</b>。请求失败或没有对应小时时回退到
                            <code>DEFAULT_AEROSOL.aod550 = 0.1</code>。手动修改 AOD 后停止自动覆盖。
                        </p>
                        <div class="formula">
                            H_auto = 3 − 2 · clamp((Γ_dry_mean + 1) / 2, 0, 1)  [km]
                        </div>
                        <p>
                            H 的自动值来自 0 km 探空 0–3 km AGL、每 100 m 的
                            <b>干绝热稳定度</b>平均：稳定（≥ +1 K/km）→ 1 km，中性 → 2 km，
                            不稳定（≤ −1 K/km）→ 3 km，中间线性。它是边界层尺度估计，
                            <b>不是气溶胶廓线反演</b>。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-grid">
                    <summary>垂直网格与插值</summary>
                    <div class="doc-sub-body">
                        <p>
                            垂直轴固定为 <b>0–16 km MSL、250 m 间隔</b>。模式气压层先用
                            <code>gh-&lt;level&gt;</code> 转为几何高度；缺 gh 时用标准大气
                            <code>z = 44330 · (1 − (p / 1013.25)^0.1903)</code>。
                            所有场在几何高度上<b>线性插值</b>；超出该点 native 范围时采用
                            <b>zero hold</b>（保持边界值）。地面以下为缺测。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-cross">
            <summary><span class="chapter-index">02</span><span>大气截面</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-cross-axes">
                    <summary>坐标与场</summary>
                    <div class="doc-sub-body">
                        <p>
                            横轴 0–1000 km，纵轴 0–16 km <b>几何高度 MSL</b>。场单元颜色取四角有效值的平均；
                            少于两个有效角时留空。鼠标悬停用双线性插值，并忽略缺测角。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-colors">
                    <summary>配色与稳定性叠色</summary>
                    <div class="doc-sub-body">
                        <p><b>温度</b>：在 −60 / −40 / −20 / 0 / 15 / 30 °C 六个停点之间做 RGB 线性插值。</p>
                        <p>
                            <b>相对湿度</b>：在 0、20、40、60、70、79.9、80、100、103、105 %
                            十个停点之间插值；超过 105 % 取末值，保留过饱和紫色端。
                        </p>
                        <p>
                            <b>云量</b>：灰度 <code>v = round(30 + 2.2 · cloud)</code>，
                            RGB 为 <code>(v, v+4, v+12)</code>。这不是观测反射率，只是云量显示色。
                        </p>
                        <p>
                            云量场额外叠加稳定性橘色：<code>stable = clamp(Γ_moist − Γ_env, 0, 1)</code>，
                            <code>alpha = 0.55 · (1 − stable) · cloud/100</code>。
                            稳定 ≥ 1 K/km 完全透明，中性/不稳定 ≤ 0 最明显；这是<b>显示层</b>，
                            不改变云带或光路计算。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-barbs">
                    <summary>风羽与视角辅助线</summary>
                    <div class="doc-sub-body">
                        <p>
                            风羽每 <b>2 km 高度</b>、每 <b>2 个水平点</b>绘制一次，采用 CMA 风羽：
                            三角 20 m/s、长羽 4 m/s、短羽 2 m/s。默认“截面内”投影：
                        </p>
                        <div class="formula">along = −speed · cos(dir − azimuth)</div>
                        <p>
                            <code>along ≥ 0</code> 画 270°，否则画 90°；切换“真实方向”则直接画原始风向。
                            风羽在地形层之下，地下部分被遮住。
                        </p>
                        <p>
                            <b>视角辅助线</b>：从起点地面高度出发，角度 0°、0.2°、0.5°、1°、2°、3°、5°。
                            按球形地球、无折射的直线视线计算；0° 线本身也会随距离向上弯曲。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-clouds">
                    <summary>云区与光路图层</summary>
                    <div class="doc-sub-body">
                        <p>
                            云区多边形默认关闭；开启后把每个点的云带区间向左右相邻点中点延伸，
                            画半透明白色块。它只表示“云存在性”，不表示相态、粒子谱或云属。
                        </p>
                        <p>
                            光路默认关闭；开启时只绘制当前选中云层的 50 条霞光曲线，没有云层时使用点击高度生成的手动光路。
                            在地图上重新选点时，会自动关闭光路。
                            光谱序列图的虚线和黑色数值框只在鼠标悬浮时显示，并跟随指针；点击只选色块。
                            关闭“火烧云光路”后，整个“光路详情”section 隐藏。
                            每条线的透明度取自其 sRGB 颜色的 Rec.709 亮度：
                            <code>L = (0.2126R + 0.7152G + 0.0722B) / 255</code>。
                            黑色完全透明；最后一条选中曲线再乘 1 倍亮度，背景曲线乘 0.8。
                            线宽在 1.0 / 1.6px 基础上统一乘 1.2。起点用当前云底颜色画圆点；
                            光路之后会再次绘制地形，确保光线不穿过地下。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-cloud-cards">
            <summary><span class="chapter-index">03</span><span>云层卡片</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-cloud-band">
                    <summary>云带识别</summary>
                    <div class="doc-sub-body">
                        <p>
                            卡片只分析 <b>0 km 起点</b>的那根探空，不是整条截面的云层合并。先以
                            <b>25 m</b> 步长插值云量，找局部峰值；峰值必须 &gt; 1 %。
                            从峰值向两侧扩展，阈值为：
                        </p>
                        <div class="formula">threshold = min(0.5 · peak, 30 %)</div>
                        <p>
                            也就是取“半峰值”和“绝对 30 %”中更低（更宽）的那个。首末样本的峰值/平台也算峰值；
                            重叠区间在 25 m 内合并。最终云量显示的是<b>峰值云量</b>，不是层平均云量。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-genus">
                    <summary>云属与云量</summary>
                    <div class="doc-sub-body">
                        <p>
                            云属由共享包 <code>classifyGenus</code> 根据
                            <code>CB</code>（云底 AGL）、<code>THK</code>（厚度）、
                            <code>CBT</code>（云底温度）、<code>CTT</code>（云顶温度）分类。
                            分类器还会给出置信度，但当前卡片不展示置信度。
                        </p>
                        <p>
                            云量是峰值云量（%），来自上面的云带识别；中文云属名与缩写来自
                            <code>cloudGenusLabel</code>，未知类别会显示“未知”。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-height">
                    <summary>云底、云顶与厚度</summary>
                    <div class="doc-sub-body">
                        <p>
                            云底/云顶是云带边界相对该点地面海拔的 AGL 高度：
                            <code>baseZ = band.lowZ − elevation</code>，
                            <code>topZ = band.highZ − elevation</code>。
                            卡片显示到 <b>0.1 km</b>；厚度显示 <code>topZ − baseZ</code> 的米数。
                        </p>
                        <p>
                            边界由云量阈值决定，因此“云底/云顶”是<b>检测边界</b>，不是凝结高度或雷达回波顶。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-unstable">
                    <summary>不稳定占比</summary>
                    <div class="doc-sub-body">
                        <p>
                            在云带内每 <b>100 m</b> 计算湿稳定度
                            <code>Γ_moist − Γ_env</code>（K/km），统计
                            <code>margin &lt; 0</code> 的样本占比。显示为百分比；无有效样本时显示 “–”。
                        </p>
                        <p>
                            注意：卡片的不稳定占比用<b>湿绝热</b>；气溶胶标高 H 的自动估计用<b>干绝热</b>，
                            两者不是同一个量。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-habits">
                    <summary>冰晶形态与百分比</summary>
                    <div class="doc-sub-body">
                        <p>
                            沿云带每 100 m 取温度（<code>z + 地面海拔</code>），调用
                            <code>habitSet(t, 0)</code>。第二个参数 0 表示<b>假设云内至少冰面饱和</b>；
                            这是 Cloud Probe 的规则，不是模式输出的相态。
                        </p>
                        <p>
                            每段保留所有检测到的大类型；相邻同主类型段合并。卡片再按主类型汇总：
                            高度范围取所有出现段的最小/最大，<b>thickness</b> 是检测到该类各段厚度之和。
                            显示百分比为：
                        </p>
                        <div class="formula">share = habit.thickness / cloud_thickness × 100 %</div>
                        <p>
                            因此这是“<b>检测厚度占比</b>”，不是质量分数、面积分数或粒子数占比；
                            同一高度可能同时被多个类型检测到，所以各行百分比可以重叠，不保证加和为 100 %。
                            括号内是 scheme 子类型；0 至 −38 °C 内检测到的类型会标“混合相”。
                        </p>
                        <p>
                            <b>形态来源。</b> 当前不是单一论文的解析式，也不是数字化相图；
                            <code>habitSet</code> 同时运行五套文献方向的<b>规则近似</b>，再把结果按大类型取并集：
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>方案</th><th>依据</th><th>文献</th></tr></thead>
                            <tbody>
                                <tr>
                                    <td>Nakaya / Hallett–Mason</td>
                                    <td>经典实验室 habit diagram</td>
                                    <td>Nakaya 1954; Hallett &amp; Mason 1958</td>
                                </tr>
                                <tr>
                                    <td>Bailey &amp; Hallett 2009</td>
                                    <td>综合 habit diagram</td>
                                    <td>
                                        <a href="https://doi.org/10.1175/2009JAS2883.1" target="_blank" rel="noreferrer">
                                            JAS 66, 2883–2899
                                        </a>
                                    </td>
                                </tr>
                                <tr>
                                    <td>Orikasa &amp; Murakami 2015</td>
                                    <td>中纬度卷云 HYVIS，数量频率</td>
                                    <td>
                                        <a href="https://doi.org/10.2151/jmsj.2015-004" target="_blank" rel="noreferrer">
                                            J. Meteor. Soc. Japan 93, 143–155
                                        </a>
                                    </td>
                                </tr>
                                <tr>
                                    <td>Um et al. 2015（non-anvil）</td>
                                    <td>三地 CPI habit composite；假设非砧状云</td>
                                    <td>Um et al. 2015</td>
                                </tr>
                                <tr>
                                    <td>TTL cirrus (Woods 2018)</td>
                                    <td>热带对流层顶卷云，数量频率</td>
                                    <td>
                                        <a href="https://doi.org/10.1029/2017JD028068" target="_blank" rel="noreferrer">
                                            JGR Atmos. 123, 6053–6069
                                        </a>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <p>
                            五套方案给出的是一组“可能形态”，不是概率。不同论文的 mass/number 比例不能直接搬到
                            单个格点探空，所以界面不显示文献百分比，只显示我们自己的检测厚度占比。
                            Lawson et al. (2006) 的 40/55/80 % 是质量分数，因此没有作为逐粒子方案；
                            Chen &amp; Lamb (1994)、Zhang (2012) 等 adaptive-habit 工作只作为背景，
                            当前没有实现成闭式解析式。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-optics">
            <summary><span class="chapter-index">04</span><span>云光学参数</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-optics-phase">
                    <summary>相态 κ(T)</summary>
                    <div class="doc-sub-body">
                        <p>
                            表里的 κ 是<b>云内每公里有效消光系数</b>（km⁻¹），按温度控制点做分段线性插值；
                            超出端点时取端点。默认：
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>T °C</th><th>−80</th><th>−60</th><th>−55</th><th>−38</th><th>0</th><th>10</th></tr></thead>
                            <tbody><tr><td>κ km⁻¹</td><td>0.01</td><td>0.1</td><td>0.2</td><td>1.0</td><td>15</td><td>15</td></tr></tbody>
                        </table>
                        <p>
                            低温低 κ 是刻意设置的：让深卷云在 100 % 云量下仍然可见。缺温度时使用
                            <b>−19 °C</b> 的控制点。κ 的可编辑范围是 0–50 km⁻¹，温度范围 −100–20 °C。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-optics-overlap">
                    <summary>云重叠 Lh/Lv</summary>
                    <div class="doc-sub-body">
                        <p>
                            水平/垂直相关长度 Lh、Lv 按局地温度做分段线性插值。默认控制点：
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>T °C</th><th>−80</th><th>−59</th><th>−38</th><th>0</th><th>10</th></tr></thead>
                            <tbody><tr><td>Lh km</td><td>80</td><td>40</td><td>20</td><td>20</td><td>10</td></tr><tr><td>Lv km</td><td>2</td><td>2</td><td>2</td><td>2</td><td>2</td></tr></tbody>
                        </table>
                        <p>
                            这是<b>自定义的指数随机重叠</b>，不是标准云重叠产品。对相邻采样：
                        </p>
                        <div class="formula">α = exp(−(|Δx| / Lh + |Δz| / Lv))<br />
                            p₁₁ = c₀c₁ + α · (min(c₀,c₁) − c₀c₁)</div>
                        <p>Δx、Δz 均以 km 计；代码内部把米制高度差先除以 1000。</p>
                        <p>
                            再由 p₁₁ 反解 clear→cloud 概率 a 和 cloud→clear 概率 b；c 为云量分数（0–1）。
                            α=1 最大重叠，α=0 随机重叠。Lh/Lv 只影响进入云的概率，不直接改 κ。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-optics-transfer">
                    <summary>两态云透射</summary>
                    <div class="doc-sub-body">
                        <p>
                            光路按 <b>1 km</b> 水平步长积分云区；几何折线仍每 10 km 采样。每个相邻样本先算
                            ER/Markov 的 clear/cloud 转移，再用相态透射衰减“已经进入云”的概率：
                        </p>
                        <div class="formula">
                            clear′ = clear · (1 − a) + cloud · b<br />
                            cloud′ = (clear · a + cloud · (1 − b)) · exp(−κ(T) · Δs)<br />
                            T = clear′ + cloud′<br />
                            τ_cloud = −ln T
                        </div>
                        <p>
                            云量场缺失时跳过该段；只有局部视角 ≤ <b>5°</b> 的云参与云消光积分。
                            对 T ≤ 0 的情形 τ_cloud 最大截断到 700。这个 5° 截断和“云量→概率”都是
                            <b>自定义稳健性规则</b>，不是观测事实。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-glow">
            <summary><span class="chapter-index">05</span><span>霞光与光谱</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-glow-event">
                    <summary>事件选择与 50 条曲线</summary>
                    <div class="doc-sub-body">
                        <p>
                            在当天日出/日落地平线事件中选离面板时间更近的一个；完全相等或无有效事件时默认日落。
                            极昼/极夜没有事件时，霞光系列为空。
                        </p>
                        <p>
                            以所选云底为起点生成 <b>50</b> 条曲线：目标太阳高度角从
                            <b>−0.1°</b> 到该云底的地平线顶点角（更负的角度对应更远的顶点）。
                            在事件时刻前后各 3 小时、每 1 分钟采样太阳高度角，排序后反查目标高度角对应的时刻并去重。
                            只保留太阳高度角 ≥ −8° 的曲线。每次生成新的时间序列时，默认选中第一个色块。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-geometry">
                    <summary>抛物线几何</summary>
                    <div class="doc-sub-body">
                        <div class="formula">z(x) = h + tan(e) · x + x² / (2 R_eff)</div>
                        <p>
                            x 为沿截面水平距离，h 为云底 <b>MSL</b>，e 为太阳高度角。
                            等效地球半径不是常数，而是随云底高度变化的拟合：
                        </p>
                        <div class="formula">R_eff(h) = 6371 + 1270 · exp(−h / 14)  [km]</div>
                        <p>
                            其中 h 以 km MSL 计。实验使用干 ISA 标准大气和球对称射线积分，初始仰角从
                            −0.1° 扫到该高度的地平线角，固定初始斜率后只拟合二次项
                            <code>z − h − tan(e)x = x²/(2R_eff)</code>。典型云底 0.2–14 km 的拟合
                            RMSE 约 8.8 km、最大误差约 20 km。实测平均：0.2 km → 7630 km，
                            2 km → 7476 km，4 km → 7326 km，10 km → 6977 km，14 km → 6841 km。
                            实验脚本是 <code>scripts/refraction-fit.mjs</code>。
                        </p>
                        <p>
                            顶点横坐标 <code>x_v = −R_eff(h) · tan(e)</code>。每条曲线独立采样到地形、
                            模式顶或截面右边界；碰到地形时在最后一个地面以上点停止，不把地下段连进曲线。
                            手动点击高度时，以点击高度覆盖云底，但仍从 x=0 出发。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-extinction">
                    <summary>大气、气溶胶与云消光</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            τ_atm(λ) = 0.1 · A · (λ/550)^−4.08<br />
                            τ_a(λ) = AOD₅₅₀ · A_a · (λ/550)^−1.2<br />
                            I(λ) = S₀(λ) · exp(−(τ_atm + τ_a + τ_cloud))
                        </div>
                        <p>
                            A 是 8.5 km 标高大气密度沿路径的积分；A_a 是以局地地形为底的指数气溶胶路径积分，
                            标高 H 来自 UI/自动估计。Rayleigh 垂直光学厚度固定 0.1、波长指数 4.08；
                            气溶胶波长指数固定 1.2。<b>不考虑多次散射</b>。
                        </p>
                        <p>
                            τ_cloud 由上一章的相态/重叠两态模型得到，波长中性。地形遮挡时整条光谱强制为 0，
                            标记 blocked。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-color">
                    <summary>光谱到颜色</summary>
                    <div class="doc-sub-body">
                        <p>
                            光谱 301 个波长：<b>400–700 nm，每 1 nm</b>。太阳参考谱是 Wehrli 1985
                            AM0 实测谱归一化，保留 G band、Hβ、Na D、Hα 等夫琅禾费吸收线；
                            另外加入固定的臭氧 Chappuis 吸收近似：
                            τ<sub>O3</sub>(λ)=0.5·exp(-((λ-600)/65)²/2)，对应地面 0° 太阳、
                            300 DU 臭氧柱的量级；不随太阳高度变化。
                            用 Wyman 多瓣高斯近似 CIE 1931 2° 颜色匹配函数，再经 XYZ→线性 sRGB 矩阵。
                            悬浮“云底光谱”会显示该波长的 I、I/I₀，并按 1 nm 位置标注
                            G band、Hβ、Mg b、Na D、Hα、O₃ Chappuis 或连续谱。
                            调色盘选中色块的光谱同样显示黑体拟合温度、I/I₀ 和光谱身份；
                            黑体拟合范围为 1000–50000 K；命中任一边界时显示“超出拟合范围”。
                        </p>
                        <div class="formula">
                            gain = exposure / referenceLuminance<br />
                            L = 0.2126R + 0.7152G + 0.0722B<br />
                            ratio = √L / L；RGB_out = sRGB(gainedRGB · ratio)
                        </div>
                        <p>
                            霞光色块和调色盘共用这套自适应曝光。云层卡片右侧的 swatch 不是另一套算法：
                            它在当前太阳高度角 −4°、−2°、0°、+2°、+4° 五个方向中取 0° 的主光路，
                            使用该光路的自适应曝光颜色。详情里的“0 km 太阳高度角”就是这个主光路的目标高度角。
                            颜色是<b>定性可视化</b>，不是传感器真实颜色。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-palette">
            <summary><span class="chapter-index">06</span><span>火烧云调色盘</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-palette-axes">
                    <summary>20 × 10 坐标</summary>
                    <div class="doc-sub-body">
                        <p>
                            调色盘固定 <b>20 列 × 10 行</b>，每个色块保持正方形。
                            左列是所选霞光光谱（含云/大气/气溶胶消光），右列是天空光谱；
                            向下 10 行霾/低云灰化逐渐增强。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-mix">
                    <summary>sun/sky 混合与霾</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            f = sigmoid(column / 19)，k = 8，中点 0.3<br />
                            base = (1 − f) · sun + f · sky<br />
                            haze = row / 9
                        </div>
                        <p>
                            sigmoid 是两端较缓、中间较陡的 logistic S 曲线，中点偏向纯阳光端，天空色块更多；不用线性横轴混合。
                            霾层用同亮度的平坦光谱混入，并整体变暗：
                        </p>
                        <div class="formula">
                            grayWeight = 0.78 · haze<br />
                            dim = 1 − 0.55 · haze<br />
                            cityWeight = 0.004 · haze
                        </div>
                        <p>
                            城市灯光谱只作为调色盘兜底，不加到云底直射阳光光谱；黑光谱仍然是黑。
                            这些 0.78 / 0.55 / 0.004 是<b>显示调参</b>，不是物理测量。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-sky">
                    <summary>天空光谱模型</summary>
                    <div class="doc-sub-body">
                        <p>
                            天空不是简单 Rayleigh 残差，而是单独的单次散射柱积分：
                            垂直 0–60 km、每 250 m，Rayleigh 标高 8.5 km、550 nm 光学厚度 0.1，
                            气溶胶标高取 H、单次散射反照率固定 0.93，再乘几何级数近似的多次散射增强。
                        </p>
                        <p>
                            反射到地面前还要经过源到地面的透过率；太阳高度角低于地平线时，天空按
                            <code>exp(elevation / 3)</code> 快速衰减为暮光。最终亮度乘 <b>2.2</b> 的模型增益，
                            调色盘再乘 <b>0.12</b> 的显示 skyGain。
                        </p>
                        <p>
                            为了得到可识别的蓝天色度，调色盘最终采用校准的蓝色形状，而不是物理模型的原始色度；
                            这是<b>有意的显示校准</b>。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-tone">
                    <summary>自适应曝光与六位色</summary>
                    <div class="doc-sub-body">
                        <p>
                            每个色块的最终光谱单独经过自适应曝光；参考亮度取
                            <code>max(太阳参考亮度, 当前 sun 亮度)</code>，曝光增益固定 <b>3.5</b>。
                            线性 RGB 经 gamma 1/2.2、clamp 到 0–255，得到卡片上的 <code>#RRGGBB</code>。
                        </p>
                        <p>
                            hover 显示大色块；点击复制 hex，并在下方展开该格的 400–700 nm 光谱、sun/sky 比例和 haze 比例。
                            调色盘是显示器模型，不是辐射传输求解器。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-sounding">
            <summary><span class="chapter-index">07</span><span>探空与指标</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-sounding-profile">
                    <summary>探空取样与 Skew-T</summary>
                    <div class="doc-sub-body">
                        <p>
                            选距点击位置最近的 21 点之一；高度转为 AGL，低于地形或高于 20 km 的层被忽略。
                            缺 Td 时由 RH 反算露点；风由速度/风向转 u/v。
                        </p>
                        <p>
                            Skew-T 采用 T–ln(p)：p 范围 <b>1050–150 hPa</b>，水平斜率为
                            <b>60.5 °C</b>（整幅高度），“skew”是显示几何，不是物理坐标。
                            背景包括等温线、干绝热线、湿绝热线、混合比线；Tw 是湿球温度（灰虚线），
                            由同一 θe 的饱和气块温度二分求解。
                            选中探空点的每个气压层按与相邻层的中点边界形成背景条带，按
                            <code>cloudColor()</code> 上该层云量色，再按
                            <code>stabilityOverlayColor()</code> 叠加该层不稳定度橙色。
                            云量场位于绘图区最底层，等值线、网格、温度/露点和气块曲线都在它上面；
                            组透明度固定上限 30 %，避免喧宾夺主。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-parcels">
                    <summary>SB / MU / ML / 自定义气块</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>SB</b>：地面层气块；</li>
                            <li><b>MU</b>：最低 3 km AGL 内、现有探空层中 θe 最高的气块（不做密集高度插值）；</li>
                            <li><b>ML</b>：最低 100 hPa 内按气压厚度加权的平均位温和平均混合比，从地面气压抬起；</li>
                            <li><b>自定义</b>：温度取点击处的 T，湿度取该气压的环境 Td；地面到点击处沿干绝热/等混合比线延伸，点击处以上沿湿绝热上升，混合比线终止于 LCL。</li>
                        </ul>
                        <p>
                            SB/MU/ML 曲线用 2 hPa 步长抬升到 100 hPa；自定义气块是“如果这里有一个气块”的敏感性工具，
                            不是观测气块。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-cape">
                    <summary>CAPE、CIN 与 LCL</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            CAPE = ∫<sub>LFC</sub><sup>EL</sup> R_d · (T<sub>v,parcel</sub> − T<sub>v,env</sub>) d ln p
                        </div>
                        <p>
                            用虚温计算浮力，在 ln(p) 上做梯形积分；LFC 是 LCL 以上第一个浮力 &gt; 0.05 K 的层，
                            EL 是之后最后一个浮力仍为正的层。CIN 取 LFC 以下的负贡献绝对值。
                            LCL 用 Bolton 近似；LCL 高度由压力在探空层间线性插值。
                        </p>
                        <p>
                            指标区只展示三层气块都存在时的 SB/MU/ML CAPE/CIN；关闭某个气块曲线也会隐藏对应指标。
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-wind">
                    <summary>切变、SRH、Bunkers</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>0–6 / 0–1 km 切变</b>：两高度风矢量差的速度大小；</li>
                            <li><b>SRH</b>：离散 Davies-Jones 形式，0–1 / 0–3 km，正比于顺时针旋转的矢端迹；</li>
                            <li><b>Bunkers</b>：0–6 km 平均风 ± 7.5 m/s，方向为 0–6 km 切变矢量右旋 90°；</li>
                            <li><b>临界角</b>：地面风暴相对入流矢量与地面–0.5 km 切变矢量的夹角，0–180°。</li>
                        </ul>
                        <p>
                            Hodograph 使用 1/2/5/10/20/25/50/100 m/s 的“漂亮”环距，视图同时包含真实原点和数据范围；
                            可拖动设置手动风暴移动，重置回到 Bunkers RM。SRH 和临界角会随手动移动实时变化。
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-status">
            <summary><span class="chapter-index">08</span><span>状态、限制与自定义规则</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-status-indicators">
                    <summary>状态指标</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>ok/21</b>：成功返回并构建的截面点数；</li>
                            <li><b>failed</b>：失败或缺 sounding 的点数；</li>
                            <li><b>fetch ms</b>：21 点数据获取总耗时；</li>
                            <li><b>cache hits/21</b>：命中本地点缓存的点数；缓存按 model+lat+lon，LRU 上限 60；</li>
                            <li><b>valid</b>：最早有效时间；<b>valid-time spread</b>：最早到最晚有效时间的跨度。</li>
                        </ul>
                    </div>
                </details>

                <details class="doc-sub" id="doc-status-custom">
                    <summary>非标准/自定义口径速查</summary>
                    <div class="doc-sub-body">
                        <table class="doc-table">
                            <thead><tr><th>显示项</th><th>实际口径</th><th>性质</th></tr></thead>
                            <tbody>
                                <tr><td>云层卡片范围</td><td>只取 0 km 起点的一根探空</td><td>自定义</td></tr>
                                <tr><td>云量</td><td>云带峰值云量，不是层平均</td><td>自定义阈值</td></tr>
                                <tr><td>冰晶百分比</td><td>检测厚度 / 云带厚度，可重叠</td><td>自定义</td></tr>
                                <tr><td>云相态 κ(T)</td><td>温度键控有效消光，非实测相态</td><td>经验表</td></tr>
                                <tr><td>云重叠 Lh/Lv</td><td>温度键控相关长度 + ER/Markov</td><td>自定义</td></tr>
                                <tr><td>云消光 5° 截断</td><td>局部视角 &gt;5° 的云不参与</td><td>稳健性规则</td></tr>
                                <tr><td>R_eff(h)</td><td>6371 + 1270 exp(−h/14) km，h 为云底 MSL</td><td>标准大气拟合</td></tr>
                                <tr><td>AOD₅₅₀</td><td>Open-Meteo CAMS 默认，手动可覆盖</td><td>外部模型</td></tr>
                                <tr><td>H 自动</td><td>0–3 km 干稳定度线性映射到 1–3 km</td><td>经验近似</td></tr>
                                <tr><td>天空/调色盘</td><td>单次散射近似 + 校准蓝天色度 + 经验调参</td><td>显示模型</td></tr>
                                <tr><td>CAPE/SRH/Bunkers</td><td>标准或文献公式，离散实现</td><td>近似标准</td></tr>
                            </tbody>
                        </table>
                    </div>
                </details>

                <details class="doc-sub" id="doc-status-limits">
                    <summary>已知限制</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li>水平方向是 21 根单柱探空的插值，不是模式网格；</li>
                            <li>垂直方向是 250 m 几何高度网格，数据仍来自气压层插值；</li>
                            <li>没有多次散射、粒子谱、云滴有效半径或真实辐射传输；</li>
                            <li>云带边界、云属、habit 百分比都依赖阈值/方案，不是观测产品；</li>
                            <li>日出/日落为 NOAA 近似，极区和异常情况可能有误差；</li>
                            <li>AOD 默认来自 CAMS 11 km 场，不是本地实测；H 自动仅为边界层近似；</li>
                            <li>霞光颜色和调色盘是定性可视化，不能当作真实天空颜色或摄影预测。</li>
                        </ul>
                    </div>
                </details>
            </div>
        </details>
    </div>

    <p class="doc-footnote">
        本说明按当前前端实现整理；经验常数和自定义规则会随模型调整而变化。
    </p>
</SectionPanel>

<style lang="less">
    @import '../styles/tokens.less';
    .doc-toc {
        margin: 10px 0 8px;
        padding: 8px 10px;
        border: 1px solid @line-panel;
        border-radius: @r-md;
        background: rgba(255, 255, 255, 0.02);
    }

    .doc-toc-head {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 5px;
        color: rgba(230, 233, 239, 0.65);
        font-size: @fs-body;
        font-weight: 600;

        span:last-child {
            color: rgba(230, 233, 239, 0.35);
            font-size: @fs-xs;
            font-weight: 400;
        }
    }

    .doc-toc ol,
    .doc-toc ul {
        margin: 0;
        padding: 0;
        list-style: none;
    }

    .doc-toc > ol > li {
        margin-top: 3px;
    }

    .doc-toc ul {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 12px;
        margin: 2px 0 4px 25px;
    }

    .toc-chapter,
    .toc-child {
        padding: 1px 0;
        border: 0;
        background: transparent;
        color: rgba(230, 233, 239, 0.68);
        font: inherit;
        font-size: @fs-body;
        text-align: left;
        cursor: pointer;
    }

    .toc-chapter {
        display: inline-flex;
        gap: 6px;
        font-weight: 600;
    }

    .toc-child {
        color: rgba(230, 233, 239, 0.42);
        font-size: @fs-sm;
    }

    .toc-chapter:hover,
    .toc-child:hover {
        color: @accent;
    }

    .toc-index {
        color: @accent;
        opacity: 0.65;
        font-variant-numeric: tabular-nums;
    }

    .doc-chapters {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-top: 8px;
    }

    .doc-chapter {
        border-top: 1px solid @line-divider;

        > summary {
            display: flex;
            align-items: baseline;
            gap: 8px;
            padding: 7px 0;
            color: rgba(230, 233, 239, 0.78);
            font-size: @fs-lg;
            font-weight: 600;
            cursor: pointer;
            list-style: none;
        }

        > summary::-webkit-details-marker {
            display: none;
        }

        > summary::after {
            margin-left: auto;
            color: @accent;
            content: '+';
            font-size: @fs-2xl;
            font-weight: 400;
        }

        &[open] > summary::after {
            content: '−';
        }
    }

    .chapter-index {
        color: @accent;
        opacity: 0.55;
        font-size: @fs-xs;
        font-weight: 500;
        letter-spacing: 0.06em;
    }

    .doc-body {
        padding: 0 0 8px 20px;
    }

    .doc-sub {
        border-top: 1px solid rgba(255, 255, 255, 0.06);

        summary {
            padding: 5px 0;
            color: rgba(230, 233, 239, 0.7);
            font-size: @fs-body;
            font-weight: 600;
            cursor: pointer;
            list-style: none;
        }

        summary::-webkit-details-marker {
            display: none;
        }

        summary::before {
            display: inline-block;
            width: 12px;
            color: @accent-line;
            content: '›';
        }

        &[open] summary::before {
            content: '⌄';
            transform: translateY(-1px);
        }
    }

    .doc-sub-body {
        padding: 1px 0 8px 12px;
        color: rgba(230, 233, 239, 0.65);
        font-size: @fs-body;
        line-height: 1.65;

        p {
            margin: 3px 0 6px;
        }

        b {
            color: rgba(230, 233, 239, 0.82);
            font-weight: 600;
        }

        ul {
            margin: 4px 0 6px;
            padding-left: 16px;
        }

        li {
            margin: 2px 0;
        }

        a {
            color: @accent;
            text-decoration: none;
            border-bottom: 1px solid rgba(255, 207, 135, 0.35);
        }

        a:hover {
            border-bottom-color: rgba(255, 207, 135, 0.8);
        }

        code {
            padding: 0 3px;
            color: @accent;
            font-family: ui-monospace, monospace;
            font-size: @fs-sm;
            background: rgba(255, 255, 255, 0.04);
            border-radius: @r-xxs;
        }
    }

    .formula {
        margin: 5px 0 7px;
        padding: 5px 8px;
        border-left: 2px solid rgba(255, 207, 135, 0.45);
        background: rgba(255, 255, 255, 0.025);
        color: rgba(230, 233, 239, 0.78);
        font-family: ui-monospace, monospace;
        font-size: @fs-sm;
        line-height: 1.7;
    }

    .doc-table {
        width: 100%;
        margin: 5px 0 7px;
        border-collapse: collapse;
        font-size: @fs-sm;

        th,
        td {
            padding: 3px 6px;
            border-bottom: 1px solid @line-divider;
            text-align: left;
            vertical-align: top;
        }

        th {
            color: rgba(230, 233, 239, 0.48);
            font-weight: 500;
        }
    }

    .doc-footnote {
        margin: 8px 0 0;
        color: rgba(230, 233, 239, 0.3);
        font-size: @fs-xs;
    }

    @container (max-width: @bp-dense) {
        .doc-toc ul {
            margin-left: 0;
        }

        .doc-body {
            padding-left: 8px;
        }

        .doc-sub-body {
            padding-left: 6px;
        }

        .doc-table {
            display: block;
            overflow-x: auto;
        }
    }
</style>
