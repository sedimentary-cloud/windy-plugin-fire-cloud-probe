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
            title: 'Data, time, and sampling',
            children: [
                { id: 'doc-data-source', title: 'Data source and cross-section' },
                { id: 'doc-data-time', title: 'Time and valid time' },
                { id: 'doc-data-aerosol', title: 'AOD₅₅₀ and scale height H' },
                { id: 'doc-data-grid', title: 'Vertical grid and interpolation' },
            ],
        },
        {
            id: 'doc-cross',
            title: 'Atmospheric cross-section',
            children: [
                { id: 'doc-cross-axes', title: 'Axes and fields' },
                { id: 'doc-cross-colors', title: 'Colors and stability overlay' },
                { id: 'doc-cross-barbs', title: 'Barbs and view-angle guides' },
                { id: 'doc-cross-clouds', title: 'Cloud regions and ray layers' },
            ],
        },
        {
            id: 'doc-cloud-cards',
            title: 'Cloud layer cards',
            children: [
                { id: 'doc-cloud-band', title: 'Cloud band detection' },
                { id: 'doc-cloud-genus', title: 'Cloud genus and cover' },
                { id: 'doc-cloud-height', title: 'Cloud base, cloud top, and thickness' },
                { id: 'doc-cloud-unstable', title: 'Unstable fraction' },
                { id: 'doc-cloud-habits', title: 'Ice habits and percentages' },
            ],
        },
        {
            id: 'doc-optics',
            title: 'Cloud optical parameters',
            children: [
                { id: 'doc-optics-phase', title: 'Phase κ(T)' },
                { id: 'doc-optics-overlap', title: 'Cloud overlap Lh/Lv' },
                { id: 'doc-optics-transfer', title: 'Two-state cloud transmittance' },
            ],
        },
        {
            id: 'doc-glow',
            title: 'Glow and spectrum',
            children: [
                { id: 'doc-glow-event', title: 'Event selection and the 50 curves' },
                { id: 'doc-glow-geometry', title: 'Parabolic geometry' },
                { id: 'doc-glow-extinction', title: 'Atmospheric, aerosol, and cloud extinction' },
                { id: 'doc-glow-color', title: 'From spectrum to color' },
            ],
        },
        {
            id: 'doc-palette',
            title: 'Fire-cloud palette',
            children: [
                { id: 'doc-palette-axes', title: '20 × 10 coordinates' },
                { id: 'doc-palette-mix', title: 'sun/sky mixing and haze' },
                { id: 'doc-palette-sky', title: 'Sky spectrum model' },
                { id: 'doc-palette-tone', title: 'Adaptive exposure and six-digit colors' },
            ],
        },
        {
            id: 'doc-sounding',
            title: 'Soundings and indices',
            children: [
                { id: 'doc-sounding-profile', title: 'Sounding sampling and Skew-T' },
                { id: 'doc-sounding-parcels', title: 'SB / MU / ML / custom parcels' },
                { id: 'doc-sounding-cape', title: 'CAPE, CIN, and LCL' },
                { id: 'doc-sounding-wind', title: 'Shear, SRH, Bunkers' },
            ],
        },
        {
            id: 'doc-status',
            title: 'Status, limits, and custom rules',
            children: [
                { id: 'doc-status-indicators', title: 'Status indicators' },
                { id: 'doc-status-custom', title: 'Non-standard / custom definitions' },
                { id: 'doc-status-limits', title: 'Known limitations' },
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
    title="Documentation"
    subtitle="Calculation basis, empirical constants, and custom rules for every displayed item"
    variant="content"
    prominent
>
    <nav class="doc-toc" aria-label="Documentation contents">
        <div class="doc-toc-head">
            <span>Contents</span>
            <span>Collapsed by default · click to expand</span>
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
            <summary><span class="chapter-index">01</span><span>Data, time, and sampling</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-data-source">
                    <summary>Data source and cross-section</summary>
                    <div class="doc-sub-body">
                        <p>
                            The cross-section is a <b>1000 km</b> great circle from the map origin along the
                            specified azimuth (0° = north, 90° = east), sampled at <b>21</b> equally spaced
                            points. Each point calls the Windy point forecast and reads the nearest 1-hour
                            sounding for the selected model; it retrieves <code>t</code>, <code>rh</code>,
                            <code>cloud</code>, <code>wind</code>, <code>windDir</code>, geopotential height
                            on pressure levels, and <code>header.elevation</code>.
                        </p>
                        <p>
                            This is a horizontal interpolation of <b>21 single-column soundings</b>, not a
                            slice through the model grid; there is no additional physical interpolation in
                            the horizontal. Grid points below the surface elevation are left empty and
                            finally covered by the gray terrain layer.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-time">
                    <summary>Time and valid time</summary>
                    <div class="doc-sub-body">
                        <p>
                            When a time is selected, the Windy time slider is dragged, or a new location is
                            clicked, the cross-section azimuth is automatically set to the solar azimuth for
                            that location and time; dragging the azimuth slider overrides this temporarily,
                            and the next time or location change follows the sun again. The sunrise/sunset
                            buttons prefer the solar azimuth at the event time.
                        </p>
                        <p>
                            The panel time reads and writes Windy <code>store.timestamp</code> directly; each
                            cross-section point takes the nearest 1-hour step to that time, so the
                            <code>validTs</code> of the 21 points may differ by one step.
                        </p>
                        <ul>
                            <li><b>valid</b>: earliest valid time among the 21 points;</li>
                            <li><b>valid-time spread</b>: difference between the earliest and latest valid time;</li>
                            <li>the cross-section is rebuilt after a 300 ms debounce once the timeline changes;</li>
                            <li>sunrise/sunset are local NOAA approximations, not taken from Windy's astronomy API.</li>
                        </ul>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-aerosol">
                    <summary>AOD₅₅₀ and scale height H</summary>
                    <div class="doc-sub-body">
                        <p>
                            AOD₅₅₀ comes by default from <code>aerosol_optical_depth</code> in the Open-Meteo
                            Air Quality API, taken at the cross-section <b>start point</b> and the nearest
                            <b>UTC full hour</b> to the target time. If the request fails or no matching hour
                            exists, it falls back to <code>DEFAULT_AEROSOL.aod550 = 0.1</code>. Once AOD is
                            edited manually, automatic overwriting stops.
                        </p>
                        <div class="formula">
                            H_auto = 3 − 2 · clamp((Γ_dry_mean + 1) / 2, 0, 1)  [km]
                        </div>
                        <p>
                            The automatic H comes from the <b>dry adiabatic stability</b> averaged every 100 m
                            between 0–3 km AGL in the 0 km sounding: stable (≥ +1 K/km) → 1 km, neutral →
                            2 km, unstable (≤ −1 K/km) → 3 km, linear in between. It is a boundary-layer scale
                            estimate, <b>not an aerosol profile retrieval</b>.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-data-grid">
                    <summary>Vertical grid and interpolation</summary>
                    <div class="doc-sub-body">
                        <p>
                            The vertical axis is fixed at <b>0–16 km MSL in 250 m steps</b>. Model pressure
                            levels are first converted to geometric height with
                            <code>gh-&lt;level&gt;</code>; when gh is missing, the standard atmosphere is used:
                            <code>z = 44330 · (1 − (p / 1013.25)^0.1903)</code>.
                            All fields are <b>linearly interpolated</b> in geometric height; outside the native
                            range of a point, <b>zero hold</b> applies (the boundary value is kept). Below
                            ground the data are missing.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-cross">
            <summary><span class="chapter-index">02</span><span>Atmospheric cross-section</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-cross-axes">
                    <summary>Axes and fields</summary>
                    <div class="doc-sub-body">
                        <p>
                            The horizontal axis is 0–1000 km and the vertical axis is 0–16 km
                            <b>geometric height MSL</b>. A field cell takes the mean of its valid corner
                            values; it is left empty with fewer than two valid corners. Hover readouts use
                            bilinear interpolation and ignore missing corners.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-colors">
                    <summary>Colors and stability overlay</summary>
                    <div class="doc-sub-body">
                        <p><b>Temperature</b>: linear RGB interpolation between the six stops at −60 / −40 / −20 / 0 / 15 / 30 °C.</p>
                        <p>
                            <b>Relative humidity</b>: interpolation between ten stops at 0, 20, 40, 60, 70,
                            79.9, 80, 100, 103, 105 %; above 105 % the last value is used, preserving the
                            supersaturation purple end.
                        </p>
                        <p>
                            <b>Cloud cover</b>: gray level <code>v = round(30 + 2.2 · cloud)</code>,
                            RGB is <code>(v, v+4, v+12)</code>. This is not an observed reflectance, only the
                            display color for cloud cover.
                        </p>
                        <p>
                            The cloud-cover field is additionally overlaid with stability orange:
                            <code>stable = clamp(Γ_moist − Γ_env, 0, 1)</code>,
                            <code>alpha = 0.55 · (1 − stable) · cloud/100</code>.
                            At stable ≥ 1 K/km it is fully transparent, and most visible at neutral/unstable
                            ≤ 0; this is a <b>display layer</b> and does not change the cloud-band or ray
                            computations.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-barbs">
                    <summary>Barbs and view-angle guides</summary>
                    <div class="doc-sub-body">
                        <p>
                            Wind barbs are drawn every <b>2 km of height</b> and every <b>2 horizontal
                            points</b>, using CMA barbs: triangle 20 m/s, long barb 4 m/s, short barb 2 m/s.
                            The default “In section” projection is:
                        </p>
                        <div class="formula">along = −speed · cos(dir − azimuth)</div>
                        <p>
                            <code>along ≥ 0</code> draws 270°, otherwise 90°; switching to “True direction”
                            draws the raw wind direction directly. Barbs sit below the terrain layer, so the
                            below-ground part is hidden.
                        </p>
                        <p>
                            <b>View-angle guide lines</b>: starting from the ground elevation at the start
                            point, at angles 0°, 0.2°, 0.5°, 1°, 2°, 3°, 5°. They are computed as straight
                            lines of sight on a spherical Earth without refraction; even the 0° line curves
                            upward with distance.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cross-clouds">
                    <summary>Cloud regions and ray layers</summary>
                    <div class="doc-sub-body">
                        <p>
                            Cloud-region polygons are off by default; when enabled, each point's cloud-band
                            interval is extended to the midpoints with its left and right neighbors and drawn
                            as a translucent white block. It indicates only “cloud presence”, not phase,
                            particle spectrum, or cloud genus.
                        </p>
                        <p>
                            Rays are off by default; when enabled, only the 50 glow curves of the currently
                            selected cloud layer are drawn, and with no cloud layer the manual ray generated
                            from the clicked height is used. Choosing a new point on the map automatically
                            turns rays off. The dashed line and black value box in the spectral series chart
                            appear on mouse hover or touch tap; they follow the pointer on mouse and stay pinned after a tap. Clicking still only selects a swatch.
                            Turning off “Fire-cloud rays” hides the entire “Ray details” section.
                            Each line's opacity comes from the Rec.709 luminance of its sRGB color:
                            <code>L = (0.2126R + 0.7152G + 0.0722B) / 255</code>.
                            Black is fully transparent; the last selected curve is multiplied by 1× luminance
                            and background curves by 0.8. Line widths of 1.0 / 1.6px are uniformly multiplied
                            by 1.2. The start point is a dot in the current cloud-base color; terrain is drawn
                            again after the rays so they do not pass underground.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-cloud-cards">
            <summary><span class="chapter-index">03</span><span>Cloud layer cards</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-cloud-band">
                    <summary>Cloud band detection</summary>
                    <div class="doc-sub-body">
                        <p>
                            The card analyzes only the sounding at the <b>0 km start point</b>, not a merge of
                            cloud layers along the whole cross-section. Cloud cover is first interpolated in
                            <b>25 m</b> steps to find local peaks; a peak must be &gt; 1 %.
                            The band grows from the peak to both sides with the threshold:
                        </p>
                        <div class="formula">threshold = min(0.5 · peak, 30 %)</div>
                        <p>
                            That is, the lower (wider) of “half the peak” and “absolute 30 %”. Peaks/plateaus
                            at the first and last samples also count as peaks; overlapping intervals merge
                            within 25 m. The band only defines the layer bounds; the card cloud amount is a
                            vertical two-state Markov + phase-extinction integral:
                            <code>T = pClear + pCloudTransmitted</code>,
                            <code>cloud amount = 1 − T</code>. Horizontal separation is fixed at 0, so
                            only <code>Lv</code> and <code>κ(T)</code> control it.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-genus">
                    <summary>Cloud genus and cover</summary>
                    <div class="doc-sub-body">
                        <p>
                            The cloud genus is classified by the shared <code>classifyGenus</code> package from
                            <code>CB</code> (cloud base AGL), <code>THK</code> (thickness),
                            <code>CBT</code> (cloud-base temperature), and <code>CTT</code> (cloud-top
                            temperature). The classifier also returns a confidence, but the card does not
                            display it.
                        </p>
                        <p>
                            Cloud cover is the whole-layer <code>1 − vertical transmittance</code> (%), not a
                            peak; the genus label and abbreviation come from <code>cloudGenusLabel</code>, and unknown
                            categories show “Unknown”.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-height">
                    <summary>Cloud base, cloud top, and thickness</summary>
                    <div class="doc-sub-body">
                        <p>
                            Cloud base/top are the AGL heights of the band edges relative to that point's
                            surface elevation: <code>baseZ = band.lowZ − elevation</code>,
                            <code>topZ = band.highZ − elevation</code>.
                            The card shows <b>0.1 km</b> resolution; thickness is shown as the meter value of
                            <code>topZ − baseZ</code>.
                        </p>
                        <p>
                            The edges are determined by the cloud-cover threshold, so “cloud base/top” are
                            <b>detection bounds</b>, not the condensation level or the radar echo top.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-unstable">
                    <summary>Unstable fraction</summary>
                    <div class="doc-sub-body">
                        <p>
                            Every <b>100 m</b> within the cloud band the moist stability
                            <code>Γ_moist − Γ_env</code> (K/km) is computed and the fraction of samples with
                            <code>margin &lt; 0</code> is counted. It is shown as a percentage; with no valid
                            samples it shows “–”.
                        </p>
                        <p>
                            Note: the card's unstable fraction uses the <b>moist adiabat</b>; the automatic
                            estimate of aerosol scale height H uses the <b>dry adiabat</b> — these are not the
                            same quantity.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-cloud-habits">
                    <summary>Ice habits and percentages</summary>
                    <div class="doc-sub-body">
                        <p>
                            Temperature is sampled every 100 m along the cloud band
                            (<code>z + surface elevation</code>) and <code>habitSet(t, 0)</code> is called. The
                            second argument 0 means <b>the cloud is assumed at least ice-saturated</b>; this is
                            a Cloud Probe rule, not the model's phase output.
                        </p>
                        <p>
                            Each segment keeps all detected major types; adjacent segments of the same primary
                            type are merged. The card then aggregates by primary type: the height range is the
                            min/max over all segments where it appears, and <b>thickness</b> is the sum of the
                            thicknesses of the segments detecting that type. The displayed percentage is:
                        </p>
                        <div class="formula">share = habit.thickness / cloud_thickness × 100 %</div>
                        <p>
                            This is therefore a “<b>detected-thickness share</b>”, not a mass, area, or
                            particle-number fraction; the same height can be detected by several types at once,
                            so the row percentages may overlap and need not sum to 100 %. The parentheses hold
                            the scheme subtype; types detected between 0 and −38 °C are marked “Mixed phase”.
                        </p>
                        <p>
                            <b>Where the habits come from.</b> This is not a single paper's analytic formula,
                            nor a digitized habit diagram; <code>assessHabits</code> runs five literature-based
                            <b>rule approximations</b> at once and unions the results by major type:
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>Scheme</th><th>Basis</th><th>Reference</th></tr></thead>
                            <tbody>
                                <tr>
                                    <td>Nakaya / Hallett–Mason</td>
                                    <td>Classic laboratory habit diagram</td>
                                    <td>Nakaya 1954; Hallett &amp; Mason 1958</td>
                                </tr>
                                <tr>
                                    <td>Bailey &amp; Hallett 2009</td>
                                    <td>Composite habit diagram</td>
                                    <td>
                                        <a href="https://doi.org/10.1175/2009JAS2883.1" target="_blank" rel="noreferrer">
                                            JAS 66, 2883–2899
                                        </a>
                                    </td>
                                </tr>
                                <tr>
                                    <td>Orikasa &amp; Murakami 2015</td>
                                    <td>Midlatitude cirrus HYVIS, number frequency</td>
                                    <td>
                                        <a href="https://doi.org/10.2151/jmsj.2015-004" target="_blank" rel="noreferrer">
                                            J. Meteor. Soc. Japan 93, 143–155
                                        </a>
                                    </td>
                                </tr>
                                <tr>
                                    <td>Um et al. 2015 (non-anvil)</td>
                                    <td>Three-site CPI habit composite; assumes non-anvil cloud</td>
                                    <td>Um et al. 2015</td>
                                </tr>
                                <tr>
                                    <td>TTL cirrus (Woods 2018)</td>
                                    <td>Tropical tropopause cirrus, number frequency</td>
                                    <td>
                                        <a href="https://doi.org/10.1029/2017JD028068" target="_blank" rel="noreferrer">
                                            JGR Atmos. 123, 6053–6069
                                        </a>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                        <p>
                            The five schemes give a set of “possible habits”, not probabilities. Mass/number
                            ratios from different papers cannot be transferred directly to a single grid-point
                            sounding, so the interface shows no literature percentages, only our own
                            detected-thickness share. The 40/55/80 % of Lawson et al. (2006) are mass fractions
                            and were therefore not used as a per-particle scheme; adaptive-habit work such as
                            Chen &amp; Lamb (1994) and Zhang (2012) is background only and is not currently
                            implemented as a closed-form expression.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-optics">
            <summary><span class="chapter-index">04</span><span>Cloud optical parameters</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-optics-phase">
                    <summary>Phase κ(T)</summary>
                    <div class="doc-sub-body">
                        <p>
                            The κ in the table is the <b>effective in-cloud extinction coefficient per
                            kilometer</b> (km⁻¹), piecewise-linearly interpolated between temperature control
                            points; beyond the end points the end value is used. Defaults:
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>T °C</th><th>−80</th><th>−60</th><th>−55</th><th>−38</th><th>0</th><th>10</th></tr></thead>
                            <tbody><tr><td>κ km⁻¹</td><td>0.01</td><td>0.1</td><td>0.2</td><td>1.0</td><td>15</td><td>15</td></tr></tbody>
                        </table>
                        <p>
                            Low κ at low temperature is deliberate: it keeps deep cirrus visible even at
                            100 % cloud cover. When temperature is missing, the <b>−19 °C</b> control point is
                            used. κ is editable over 0–50 km⁻¹ and temperature over −100–20 °C.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-optics-overlap">
                    <summary>Cloud overlap Lh/Lv</summary>
                    <div class="doc-sub-body">
                        <p>
                            The horizontal/vertical correlation lengths Lh and Lv are piecewise-linearly
                            interpolated in local temperature. Default control points:
                        </p>
                        <table class="doc-table">
                            <thead><tr><th>T °C</th><th>−80</th><th>−59</th><th>−38</th><th>0</th><th>10</th></tr></thead>
                            <tbody><tr><td>Lh km</td><td>80</td><td>40</td><td>20</td><td>20</td><td>10</td></tr><tr><td>Lv km</td><td>2</td><td>2</td><td>2</td><td>2</td><td>2</td></tr></tbody>
                        </table>
                        <p>
                            This is a <b>custom exponential random overlap</b>, not a standard cloud-overlap
                            product. For adjacent samples:
                        </p>
                        <div class="formula">α = exp(−(|Δx| / Lh + |Δz| / Lv))<br />
                            p₁₁ = c₀c₁ + α · (min(c₀,c₁) − c₀c₁)</div>
                        <p>Δx and Δz are both in km; internally the code divides the height difference in meters by 1000 first.</p>
                        <p>
                            The clear→cloud probability a and the cloud→clear probability b are then solved
                            back from p₁₁; c is the cloud-cover fraction (0–1). α=1 is maximum overlap, α=0
                            random overlap. Lh/Lv affect only the probability of entering cloud and do not
                            change κ directly.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-optics-transfer">
                    <summary>Two-state cloud transmittance</summary>
                    <div class="doc-sub-body">
                        <p>
                            The ray integrates the cloud region in <b>1 km</b> horizontal steps; the geometric
                            polyline is still sampled every 10 km. For each adjacent sample the ER/Markov
                            clear/cloud transition is computed first, then the phase transmittance attenuates
                            the probability of “already being in cloud”:
                        </p>
                        <div class="formula">
                            clear′ = clear · (1 − a) + cloud · b<br />
                            cloud′ = (clear · a + cloud · (1 − b)) · exp(−κ(T) · Δs)<br />
                            T = clear′ + cloud′<br />
                            τ_cloud = −ln T
                        </div>
                        <p>
                            Segments with a missing cloud-cover field are skipped; only clouds at a local view
                            angle ≤ <b>5°</b> take part in the cloud-extinction integral. For T ≤ 0, τ_cloud is
                            truncated to a maximum of 700. Both the 5° cutoff and “cover → probability” are
                            <b>custom robustness rules</b>, not observational facts.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-glow">
            <summary><span class="chapter-index">05</span><span>Glow and spectrum</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-glow-event">
                    <summary>Event selection and the 50 curves</summary>
                    <div class="doc-sub-body">
                        <p>
                            Of the day's sunrise/sunset horizon events, the one closer to the panel time is
                            chosen; on a tie or with no valid event the default is sunset. With no event during
                            polar day/night, the glow series is empty.
                        </p>
                        <p>
                            <b>50</b> curves are generated from the selected cloud base: the target solar
                            elevation runs from <b>−0.1°</b> to the horizon vertex angle of that cloud base
                            (more negative angles correspond to farther vertices). Solar elevation is sampled
                            every minute over ±3 hours around the event time, then sorted and searched
                            inversely for the times matching each target elevation, with duplicates removed.
                            Only curves with solar elevation ≥ −8° are kept. Each time a new time series is
                            generated, the first swatch is selected by default.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-geometry">
                    <summary>Parabolic geometry</summary>
                    <div class="doc-sub-body">
                        <div class="formula">z(x) = h + tan(e) · x + x² / (2 R_eff)</div>
                        <p>
                            x is the horizontal distance along the cross-section, h is the cloud base
                            <b>MSL</b>, and e is the solar elevation. The effective Earth radius is not a
                            constant but a fit that varies with cloud-base height:
                        </p>
                        <div class="formula">R_eff(h) = 6371 + 1270 · exp(−h / 14)  [km]</div>
                        <p>
                            where h is in km MSL. The experiment uses a dry ISA standard atmosphere and
                            spherically symmetric ray integration, sweeping the initial elevation from −0.1° to
                            the horizon angle at that height, and after fixing the initial slope fits only the
                            quadratic term <code>z − h − tan(e)x = x²/(2R_eff)</code>. For typical cloud bases
                            of 0.2–14 km the fit has an RMSE of about 8.8 km and a maximum error of about
                            20 km. Measured means: 0.2 km → 7630 km, 2 km → 7476 km, 4 km → 7326 km,
                            10 km → 6977 km, 14 km → 6841 km. The experiment script is
                            <code>scripts/refraction-fit.mjs</code>.
                        </p>
                        <p>
                            The vertex abscissa is <code>x_v = −R_eff(h) · tan(e)</code>. Each curve is sampled
                            independently until terrain, the model top, or the right edge of the cross-section;
                            on hitting terrain it stops at the last above-ground point and does not connect the
                            below-ground segment into the curve. When a height is clicked manually, the clicked
                            height overrides the cloud base, but the curve still starts at x=0.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-extinction">
                    <summary>Atmospheric, aerosol, and cloud extinction</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            τ_atm(λ) = 0.1 · A · (λ/550)^−4.08<br />
                            τ_a(λ) = AOD₅₅₀ · A_a · (λ/550)^−1.2<br />
                            I(λ) = S₀(λ) · exp(−(τ_atm + τ_a + τ_cloud))
                        </div>
                        <p>
                            A is the integral of atmospheric density with an 8.5 km scale height along the
                            path; A_a is the exponential aerosol path integral based at the local terrain, with
                            scale height H from the UI or the automatic estimate. The Rayleigh vertical optical
                            depth is fixed at 0.1 with a wavelength exponent of 4.08; the aerosol wavelength
                            exponent is fixed at 1.2. <b>Multiple scattering is not considered</b>.
                        </p>
                        <p>
                            τ_cloud comes from the phase/overlap two-state model of the previous chapter and is
                            wavelength-neutral. When terrain blocks the ray, the entire spectrum is forced to 0
                            and marked blocked.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-glow-color">
                    <summary>From spectrum to color</summary>
                    <div class="doc-sub-body">
                        <p>
                            The spectrum has 301 wavelengths: <b>400–700 nm at 1 nm steps</b>. The solar
                            reference spectrum is the normalized Wehrli 1985 AM0 measured spectrum, retaining
                            Fraunhofer absorption lines such as the G band, Hβ, Na D, and Hα; a fixed ozone
                            Chappuis absorption approximation is added:
                            τ<sub>O3</sub>(λ)=0.5·exp(-((λ-600)/65)²/2), of the order of a 300 DU ozone column
                            with the sun at 0° elevation, and it does not vary with solar elevation.
                            The CIE 1931 2° color-matching functions are approximated with Wyman multi-lobe
                            Gaussians and then passed through the XYZ→linear sRGB matrix.
                            Hovering or tapping “Cloud-base spectrum” shows I and I/I₀ at that wavelength and labels the
                            position at 1 nm resolution as G band, Hβ, Mg b, Na D, Hα, O₃ Chappuis, or a
                            continuum. The spectrum of the selected palette swatch likewise shows the blackbody
                            fit temperature, I/I₀, and spectral identity; the blackbody fit ranges from
                            1000–50000 K, and hitting either boundary displays “Outside fit range”.
                        </p>
                        <div class="formula">
                            gain = exposure / referenceLuminance<br />
                            L = 0.2126R + 0.7152G + 0.0722B<br />
                            ratio = √L / L; RGB_out = sRGB(gainedRGB · ratio)
                        </div>
                        <p>
                            The glow swatches and the palette share this adaptive exposure. The swatch at the
                            right of the cloud-layer card is not a different algorithm: among the five
                            directions at solar elevations −4°, −2°, 0°, +2°, +4° it takes the 0° main ray and
                            uses that ray's adaptively exposed color. The “0 km solar elevation” in the details
                            is the target elevation of that main ray. Colors are a <b>qualitative
                            visualization</b>, not the true sensor colors.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-palette">
            <summary><span class="chapter-index">06</span><span>Fire-cloud palette</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-palette-axes">
                    <summary>20 × 10 coordinates</summary>
                    <div class="doc-sub-body">
                        <p>
                            The palette is fixed at <b>20 columns × 10 rows</b>, with each swatch kept square.
                            The left column is the selected glow spectrum (including cloud/atmospheric/aerosol
                            extinction) and the right column is the sky spectrum; going down the 10 rows,
                            haze/low-cloud graying increases.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-mix">
                    <summary>sun/sky mixing and haze</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            f = sigmoid(column / 19), k = 8, midpoint 0.3<br />
                            base = (1 − f) · sun + f · sky<br />
                            haze = row / 9
                        </div>
                        <p>
                            The sigmoid is a logistic S-curve, gentle at both ends and steeper in the middle,
                            with its midpoint biased toward the pure-sunlight end so there are more sky swatches;
                            no linear horizontal-axis mixing is used. The haze layer is mixed in as a flat
                            spectrum of equal luminance, and the whole is dimmed:
                        </p>
                        <div class="formula">
                            grayWeight = 0.78 · haze<br />
                            dim = 1 − 0.55 · haze<br />
                            cityWeight = 0.004 · haze
                        </div>
                        <p>
                            The city-light spectrum is only a palette fallback and is not added to the
                            cloud-base direct-sunlight spectrum; a black spectrum stays black. The values
                            0.78 / 0.55 / 0.004 are <b>display tuning</b>, not physical measurements.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-sky">
                    <summary>Sky spectrum model</summary>
                    <div class="doc-sub-body">
                        <p>
                            The sky is not a simple Rayleigh residual but a separate single-scattering column
                            integral: vertically 0–60 km in 250 m steps, Rayleigh scale height 8.5 km with a
                            550 nm optical depth of 0.1, aerosol scale height H, single-scattering albedo fixed
                            at 0.93, and then multiplied by a multiple-scattering enhancement from a
                            geometric-series approximation.
                        </p>
                        <p>
                            Before reaching the ground, the light also passes through the source-to-ground
                            transmittance; when the solar elevation is below the horizon, the sky decays
                            rapidly into twilight as <code>exp(elevation / 3)</code>. The final luminance is
                            multiplied by a model gain of <b>2.2</b>, and the palette multiplies again by a
                            display skyGain of <b>0.12</b>.
                        </p>
                        <p>
                            To obtain a recognizable blue-sky chromaticity, the palette finally uses a
                            calibrated blue shape rather than the physical model's raw chromaticity; this is a
                            <b>deliberate display calibration</b>.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-palette-tone">
                    <summary>Adaptive exposure and six-digit colors</summary>
                    <div class="doc-sub-body">
                        <p>
                            Each swatch's final spectrum passes through adaptive exposure separately; the
                            reference luminance is <code>max(solar reference luminance, current sun luminance)</code>,
                            with the exposure gain fixed at <b>3.5</b>. Linear RGB then goes through gamma 1/2.2
                            and is clamped to 0–255 to produce the <code>#RRGGBB</code> shown on the swatch.
                        </p>
                        <p>
                            Hover shows a floating swatch that follows the pointer; clicking copies the hex and expands, below, that cell's
                            400–700 nm spectrum, sun/sky ratio, and haze ratio. The palette is a display model,
                            not a radiative-transfer solver.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-sounding">
            <summary><span class="chapter-index">07</span><span>Soundings and indices</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-sounding-profile">
                    <summary>Sounding sampling and Skew-T</summary>
                    <div class="doc-sub-body">
                        <p>
                            The point nearest the click among the 21 is selected; heights are converted to AGL,
                            and levels below terrain or above 20 km are ignored. When Td is missing, the dew
                            point is back-calculated from RH; wind is converted from speed/direction to u/v.
                        </p>
                        <p>
                            The Skew-T uses T–ln(p): p spans <b>1050–150 hPa</b> with a horizontal skew of
                            <b>60.5 °C</b> across the full plot height; the “skew” is display geometry, not a
                            physical coordinate. The background includes isotherms, dry adiabats, moist
                            adiabats, and mixing-ratio lines; Tw is the wet-bulb temperature (gray dashed),
                            found by bisection on the temperature of a saturated parcel with the same θe.
                            Each pressure level of the selected sounding point forms a background strip bounded
                            by the midpoints with its neighbors, colored with <code>cloudColor()</code> for that
                            level's cloud cover, then overlaid with that level's instability orange via
                            <code>stabilityOverlayColor()</code>.
                            The cloud-cover field sits at the bottom of the plot; contours, grid,
                            temperature/dew-point and parcel curves are all above it, with the group opacity
                            capped at 30 % so it does not dominate.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-parcels">
                    <summary>SB / MU / ML / custom parcels</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>SB</b>: surface-layer parcel;</li>
                            <li><b>MU</b>: the parcel with the highest θe among existing sounding levels within the lowest 3 km AGL (no dense height interpolation);</li>
                            <li><b>ML</b>: mean potential temperature and mean mixing ratio over the lowest 100 hPa weighted by pressure thickness, lifted from the surface pressure;</li>
                            <li><b>Custom</b>: temperature is T at the click, humidity is the environmental Td at that pressure; from the ground to the click it extends along the dry adiabat/constant mixing-ratio line, above the click it rises along the moist adiabat, and the mixing-ratio line ends at the LCL.</li>
                        </ul>
                        <p>
                            The SB/MU/ML curves are lifted to 100 hPa in 2 hPa steps; the custom parcel is a
                            “what if there were a parcel here” sensitivity tool, not an observed parcel.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-cape">
                    <summary>CAPE, CIN, and LCL</summary>
                    <div class="doc-sub-body">
                        <div class="formula">
                            CAPE = ∫<sub>LFC</sub><sup>EL</sup> R_d · (T<sub>v,parcel</sub> − T<sub>v,env</sub>) d ln p
                        </div>
                        <p>
                            Buoyancy is computed from virtual temperature and integrated trapezoidally over
                            ln(p); the LFC is the first level above the LCL with buoyancy &gt; 0.05 K, and the
                            EL is the last level after that where buoyancy is still positive. CIN is the
                            absolute value of the negative contribution below the LFC. The LCL uses the Bolton
                            approximation; the LCL height is obtained by linear interpolation of pressure
                            between sounding levels.
                        </p>
                        <p>
                            The indices area shows SB/MU/ML CAPE/CIN only when all three parcels exist; turning
                            off a parcel curve also hides its indices.
                        </p>
                    </div>
                </details>

                <details class="doc-sub" id="doc-sounding-wind">
                    <summary>Shear, SRH, Bunkers</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>0–6 / 0–1 km shear</b>: the magnitude of the vector difference between the winds at the two heights;</li>
                            <li><b>SRH</b>: discrete Davies-Jones form, 0–1 / 0–3 km, proportional to the clockwise-turning hodograph area;</li>
                            <li><b>Bunkers</b>: 0–6 km mean wind ± 7.5 m/s, direction obtained by rotating the 0–6 km shear vector 90° to the right;</li>
                            <li><b>Critical angle</b>: the angle between the surface storm-relative inflow vector and the surface–0.5 km shear vector, 0–180°.</li>
                        </ul>
                        <p>
                            The hodograph uses “nice” ring spacings of 1/2/5/10/20/25/50/100 m/s, and the view
                            contains both the true origin and the data range; drag to set a manual storm motion,
                            and reset returns to the Bunkers RM. SRH and the critical angle update live with the
                            manual motion.
                        </p>
                    </div>
                </details>
            </div>
        </details>

        <details class="doc-chapter" id="doc-status">
            <summary><span class="chapter-index">08</span><span>Status, limits, and custom rules</span></summary>
            <div class="doc-body">
                <details class="doc-sub" id="doc-status-indicators">
                    <summary>Status indicators</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li><b>ok/21</b>: number of cross-section points successfully fetched and built;</li>
                            <li><b>failed</b>: number of points that failed or lack a sounding;</li>
                            <li><b>fetch ms</b>: total fetch time for the 21 points;</li>
                            <li><b>cache hits/21</b>: number of points hitting the local cache; the cache is keyed by model+lat+lon with an LRU limit of 60;</li>
                            <li><b>valid</b>: earliest valid time; <b>valid-time spread</b>: span from the earliest to the latest valid time.</li>
                        </ul>
                    </div>
                </details>

                <details class="doc-sub" id="doc-status-custom">
                    <summary>Non-standard / custom definitions at a glance</summary>
                    <div class="doc-sub-body">
                        <table class="doc-table">
                            <thead><tr><th>Item</th><th>Actual definition</th><th>Type</th></tr></thead>
                            <tbody>
                                <tr><td>Cloud-layer card range</td><td>single sounding at the 0 km start point only</td><td>Custom</td></tr>
                                <tr><td>Cloud cover</td><td>1 − vertical transmittance (includes Lv and κ(T))</td><td>Custom model</td></tr>
                                <tr><td>Ice-crystal percentage</td><td>detected thickness / band thickness, may overlap</td><td>Custom</td></tr>
                                <tr><td>Cloud phase κ(T)</td><td>temperature-keyed effective extinction, not measured phase</td><td>Empirical table</td></tr>
                                <tr><td>Cloud overlap Lh/Lv</td><td>temperature-keyed correlation lengths + ER/Markov</td><td>Custom</td></tr>
                                <tr><td>Cloud extinction 5° cutoff</td><td>clouds above a 5° local view angle do not contribute</td><td>Robustness rule</td></tr>
                                <tr><td>R_eff(h)</td><td>6371 + 1270 exp(−h/14) km, h = cloud base MSL</td><td>Standard-atmosphere fit</td></tr>
                                <tr><td>AOD₅₅₀</td><td>Open-Meteo CAMS by default, manual override</td><td>External model</td></tr>
                                <tr><td>Auto H</td><td>0–3 km dry stability mapped linearly to 1–3 km</td><td>Empirical approximation</td></tr>
                                <tr><td>Sky / palette</td><td>single-scattering approximation + calibrated blue-sky chromaticity + empirical tuning</td><td>Display model</td></tr>
                                <tr><td>CAPE/SRH/Bunkers</td><td>standard or literature formulas, discrete implementation</td><td>Approximately standard</td></tr>
                            </tbody>
                        </table>
                    </div>
                </details>

                <details class="doc-sub" id="doc-status-limits">
                    <summary>Known limitations</summary>
                    <div class="doc-sub-body">
                        <ul>
                            <li>Horizontally it is an interpolation of 21 single-column soundings, not the model grid;</li>
                            <li>Vertically it is a 250 m geometric-height grid, but the data still come from pressure-level interpolation;</li>
                            <li>no multiple scattering, particle spectrum, cloud-droplet effective radius, or true radiative transfer;</li>
                            <li>cloud-band edges, cloud genus, and habit percentages all depend on thresholds/schemes and are not observational products;</li>
                            <li>sunrise/sunset are NOAA approximations and may be off in polar regions and anomalous cases;</li>
                            <li>AOD comes by default from the CAMS 11 km field, not a local measurement; auto H is only a boundary-layer approximation;</li>
                            <li>glow colors and the palette are qualitative visualizations and must not be taken as the true sky color or a photography forecast.</li>
                        </ul>
                    </div>
                </details>
            </div>
        </details>
    </div>

    <p class="doc-footnote">
        This documentation reflects the current front-end implementation; empirical constants and custom
        rules change as the model is adjusted.
    </p>
</SectionPanel>

<style lang="less">
    @import './projectDocs.less';
</style>
