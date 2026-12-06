# Windy 插件审核教训

这份文档记录外部审核案例中被打回的问题、对应的通用规则，以及本项目已经落地的位置。目标是让后续开发在提交审核前先做一轮自检。

## 来源案例

### 1. Expedition Router

审核方指出的问题：

- UI 固定元素遮挡 Windy 原生菜单/搜索；
- 没有清晰的方式关闭插件；
- 计算路线时请求量过大；
- 路线采样没有在插件关闭时取消；
- 修改了 Windy global store，但没有恢复。

修复方式：

- 控件移入 Windy 原生 `rhpane`；
- 增加明确的关闭按钮，调用 Windy 的关闭事件；
- 降低并发、增加空间缓存、长路线使用更粗的采样步长；
- 采样过程使用 `AbortController` 和 job id，在每个异步调用前后检查；
- `onDestroy` 中 abort、清理地图层和本地 socket；
- mount 时快照 product/overlay/timestamp，关闭时恢复。

### 2. ISS Tracker

审核方连续指出的问题：

- `onMount` 里的 `setTimeout` 没有在 `onDestroy` 清理；
- 插件关闭后，未完成的 `fetchISSData` 仍可能返回并创建地图 marker；
- 用户关闭插件后，地图上仍可能留下无法移除的标记；
- 插件截图仍使用模板图。

修复方式：

- 所有定时器保存引用并在销毁时清理；
- fetch 使用取消机制，关闭后不再创建 marker；
- 补充自己的截图和 README 的 Known bugs / future plans。

## 通用规则

### 1. 关闭路径必须明确

每个插件都必须有一个用户能找到的关闭入口。

- 桌面 `rhpane` 依赖 Windy 原生关闭按钮；
- 手机 `fullscreen` 没有足够明显的原生关闭入口时，要在插件 UI 内提供；
- 使用 Windy 官方关闭事件，而不是自己隐藏 DOM：

```ts
bcast.emit('rqstClose', name);
```

- 不要在插件里伪造一个“看起来关掉了”的隐藏状态，Windy 并不会真正卸载插件。

### 2. 不要遮挡 Windy 原生 UI

- 优先使用 `desktopUI: 'rhpane'`；
- 手机使用 Windy 允许的 fullscreen 布局；
- 不要在固定定位层里盖住菜单、搜索框、时间轴或关闭按钮；
- 手机底部留 safe-area；
- z-index 只用于插件自己的图表/蒙版，不要覆盖 Windy 的全局 UI。

### 3. 定时器、RAF、观察器必须成对清理

以下对象一旦创建，就必须在 `onDestroy` 处理：

- `setTimeout` / `setInterval`；
- `requestAnimationFrame`；
- `ResizeObserver` / `MutationObserver` / `IntersectionObserver`；
- `window` / `document` 事件；
- Windy `singleclick`、`map`、`store`、`broadcast` 监听；
- WebSocket、NMEA、音频、剪贴板 Promise 等异步副作用。

推荐模式：

```ts
let timer: ReturnType<typeof setTimeout> | null = null;
let destroyed = false;

onMount(() => {
    timer = setTimeout(() => {
        if (!destroyed) {
            // ...
        }
    }, 500);
});

onDestroy(() => {
    destroyed = true;
    if (timer !== null) clearTimeout(timer);
});
```

即使 Promise 无法 cancel，也要用 `destroyed` / request id 阻止回调写状态或创建地图元素。

### 4. fetch 必须可取消或可失效

至少做到一项，最好两项都做：

1. 传入 `AbortSignal`；
2. 用 request id / run id 拒绝旧响应。

```ts
const controller = new AbortController();
const request = ++requestId;

try {
    const response = await fetch(url, { signal: controller.signal });
    if (request !== requestId) return;
    // ...
} catch {
    if (request !== requestId) return;
} finally {
    if (activeController === controller) activeController = null;
}
```

关闭时：

```ts
onDestroy(() => {
    controller?.abort();
    requestId++;
});
```

### 5. 地图副作用必须在关闭时移除

异步请求回来后才创建 marker / polyline，是 ISS 案例里最典型的泄漏。

- 地图层、marker、polyline 要保存引用；
- 关闭时统一 remove；
- 异步回调创建地图元素前检查 `destroyed`、request id 或 signal；
- 不要在 `onDestroy` 之后继续 `map.addLayer()`。

### 6. Windy store 是共享状态，不是插件私有状态

如果插件修改了 `store`：

- mount 时 snapshot；
- 只恢复插件真正拥有的字段；
- 关闭时恢复；
- 不要覆盖用户在插件打开期间用原生 UI 做的新修改。

本项目的处理：

- 只修改 `timestamp`；
- 记录 `initialTimestamp` 和最后一次插件设置的时间；
- 如果当前时间仍等于插件最后设置的值，关闭时恢复初始值；
- 如果用户期间拖动了 Windy 原生时间轴，则保留用户的新时间；
- 没有修改 product / overlay，因此不恢复它们。

### 7. 请求量要主动控制

- 限制并发，不要一次打出几十个请求；
- 缓存要覆盖重复地点/时间；
- 对长时间轴使用更粗的采样；
- 前端输入变化要 debounce；
- 关闭时取消在途请求；
- 同一 key 的请求不要重复发。

### 8. 异步函数每个 await 后都要重新检查上下文

典型的审查问题不是“没有 abort”，而是 abort 之后仍然继续执行：

```ts
const result = await fetch(...);
// 这里必须重新检查
if (destroyed || request !== requestId) return;
map.addLayer(...);
```

`AbortController` 只负责让 fetch reject，不负责阻止你自己在 catch 之后继续写状态。

### 9. 提交审核前的展示材料

- 不要使用模板截图；
- README 写明 known bugs、限制和后续计划；
- 说明数据来源、API 依赖、网络请求范围；
- 审核者通常会在真实 Windy 环境里快速开关插件，重点看泄漏和 UI 遮挡。

### 10. 版本号与依赖

不要用全局字符串替换整个 `package.json` 来 bump 版本：依赖版本里可能包含相同数字。

使用项目提供的安全脚本：

```bash
npm run bump -- 0.4.31
```

它只修改：

- `package.json.version`
- `src/pluginConfig.ts` 的 `version`

然后运行：

```bash
npm run check:version
npm run verify
```

## 本项目对照表

| 审查项 | 本项目状态 |
|---|---|
| 明确关闭入口 | 已加顶部 `×`，调用 `rqstClose` |
| 不遮挡原生 UI | `desktopUI: 'rhpane'` / `mobileUI: 'fullscreen'`，未覆盖原生菜单 |
| 定时器清理 | timeline、Skew-T 长按、复制反馈、forecast timeout 均有清理 |
| section fetch 取消 | `SectionLoader` 使用 runId + `AbortController`，onDestroy abort |
| AOD fetch 取消 | `AbortController`，新请求 abort 旧请求，关闭时 abort |
| 旧响应防回写 | section runId、AOD request id、reverse geocode request id |
| 地图副作用清理 | 关闭时移除截面线、hover marker、事件监听 |
| store 恢复 | 快照 timestamp，按插件所有权条件恢复 |
| 请求量控制 | section 并发 3；LRU 缓存；时间轴 debounce |
| 异步剪贴板守卫 | `destroyed` 标志，关闭后不再写状态/启动定时器 |
| 截图/README | 已有项目说明；审核前应更新真实截图与限制说明 |

## 提交审核前检查清单

- [ ] 桌面和手机都能明确关闭插件；
- [ ] 没有固定元素遮挡 Windy 菜单、搜索、时间轴；
- [ ] 所有 `setTimeout` / `setInterval` 都有引用和 cleanup；
- [ ] 所有 `fetch` 都有 signal 或 request id；
- [ ] 每个 `await` 后都重新检查 destroyed / request id；
- [ ] 关闭后不会再创建 marker、图层、socket 或定时器；
- [ ] 修改过的 store 字段有 snapshot/restore；
- [ ] 用户原生操作不会被插件关闭逻辑覆盖；
- [ ] 请求有并发上限、缓存和 debounce；
- [ ] README 有真实截图、已知限制和数据来源；
- [ ] 版本 bump 使用安全脚本，不误改依赖范围；
- [ ] `npm run verify` 和 `svelte-check` 通过。
