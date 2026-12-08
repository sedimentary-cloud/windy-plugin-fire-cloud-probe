# 火烧云探针

Windy 插件：沿一条 1000 km 射线取 21 个点探空，拼成 distance × geometric-height
截面，并在同一面板里提供云层、Skew-T / Hodograph、火烧云光路与云底光谱。

```text
固定时刻 + 1000 km 线 + 21 个点探空 → 截面网格 → Canvas
```

这是研究/原型工具，不是模式原生网格截面；目的是验证 Windy 点 API 的请求量、
耗时、缺测和渲染是否可行。

## 运行

```bash
cd cross-section-probe
npm start         # https://localhost:9993/plugin.js
```

浏览器先访问一次 <https://localhost:9993/plugin.js> 接受自签名证书，然后到
<https://www.windy.com/developer-mode> 粘贴该 URL 加载。

HTTP fallback：<http://localhost:9992/plugin.js>。

### 依赖说明

`@sedimentary-cloud/cloud-genus` 已发布到 GitHub Packages，版本 `^1.0.0`。
干净安装需要 GitHub token（`read:packages`）：

```bash
export NODE_AUTH_TOKEN=<github-token>
npm install
```

仓库里的 `.npmrc` 已把 `@sedimentary-cloud` 指向 GitHub Packages。当前开发环境的
`node_modules -> ../cloud-probe/node_modules` 符号链接仍然可用，但不再是唯一来源。

## 测试

```bash
npm test          # 纯函数/几何/Canvas 调用快照
npm run typecheck
npm run check:version
npm run check:svelte   # 需要先安装 devDependencies
npm run verify    # typecheck + version + build + bundle + test
```

详细行为规格见 [docs/BEHAVIOR.md](docs/BEHAVIOR.md)，
云消光当前实现见 [docs/CLOUD-EXTINCTION.md](docs/CLOUD-EXTINCTION.md)，
数学设计讨论见 [docs/CLOUD-OVERLAP-DESIGN.md](docs/CLOUD-OVERLAP-DESIGN.md)，
模块结构见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，
手动验收清单见 [docs/SMOKE-TEST.md](docs/SMOKE-TEST.md)。

## 发布

```bash
WINDY_API_KEY=... npm run release
# 只构建、打 tar 包并检查元数据，不上传：
WINDY_PUBLISH_DRY_RUN=1 npm run release
```

API key 在 <https://api.windy.com/keys> 创建。`WINDY_PLUGIN_REPO`
默认从 `git remote get-url origin` 推断，也可显式指定 `owner/repo`；
`WINDY_PLUGIN_OWNER` 默认取 repo 的 owner。

## 界面语言

顶部语言下拉支持中文 / English；默认跟随浏览器语言，选择会保存在
`localStorage`，也可用 `?lang=zh` / `?lang=en` 强制。说明文档支持中文 / English，并跟随语言切换。

## 当前限制

- 水平方向是 21 个单柱探空的插值，不是模式网格；
- 垂直方向是 0–16 km、250 m 间隔的均匀几何高度；
- 云区只表示“有云/无云”，没有云属、相态、粒子谱；
- 缺测点不插值，目标时间取每个点最近的 1 小时步长；
- Windy Calendar 是内部 API，失败时退回当前时间 + 10 天的软范围；
- 日出/日落用 NOAA 近似，日期按浏览器本地日期。

完整限制、指标和光谱模型见 [docs/BEHAVIOR.md](docs/BEHAVIOR.md)。

插件审核中常见的生命周期、请求取消、地图副作用和 store 恢复问题，
以及本项目对照清单，见 [docs/REVIEW-LESSONS.md](docs/REVIEW-LESSONS.md)。

冰晶形态分类的文献体系、当前代码问题与迁移建议，
见 [docs/ICE-HABIT-TAXONOMY.md](docs/ICE-HABIT-TAXONOMY.md)。

五套 habit 判据的原文忠实度审计见
[docs/ICE-HABIT-AUDIT.md](docs/ICE-HABIT-AUDIT.md)。

## License

MIT © 2026 SedimentaryCloud. See [LICENSE](LICENSE).

Bundled Wehrli 1985 solar reference data retains its original scientific
attribution; see [src/lib/solarSpectrum.ts](src/lib/solarSpectrum.ts).

## 重构记录

结构重构的计划、阶段和验收标准在
[docs/REFACTORING-PLAN.md](docs/REFACTORING-PLAN.md)，
基线快照在 [docs/refactor/BASELINE.md](docs/refactor/BASELINE.md)。
