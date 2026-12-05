# 手动验收清单

自动化覆盖纯函数、加载器、渲染调用快照和类型检查；Windy 页面本身仍需手动验收。
每个 UI/状态相关改动后建议走一遍。

```bash
cd cross-section-probe
npm start   # https://localhost:9993/plugin.js
```

浏览器先访问一次 `plugin.js` 接受自签证书，再到
<https://www.windy.com/developer-mode> 加载。

## 清单

1. 打开面板：默认以地图中心为原点，出现 21 点虚线和原点标记。
2. 点击地图任意点：原点移动，截面重建；loading 时旧截面保留。
3. 拖动 azimuth 滑杆：线旋转，截面重建。
4. 切换 model（ecmwf/icon/gfs）：请求新数据，缓存命中数变化。
5. 切换 variable（temperature/RH/cloud）：填色与色标变化。
6. `clouds`：云区多边形显示/隐藏；云区在 terrain 下方。
7. `wind barbs`：风羽显示/隐藏；projected / true direction 切换。
8. `fire rays`：光路显示/隐藏；点击截面同时切换起点高度和探空选点（无云时也可用）；关闭后只选探空点。
9. hover 截面：经纬度/距离/高度/地面/T/RH/cloud/风读数正确；tooltip 不越界；
   地图圆点跟随。
10. 修改时间：时间轴、日历范围、截面更新；快速连续修改只保留最后一次。
11. sunrise/sunset：按钮时间/方位角正确；点击后时间轴跳到最近整点、
    方位角切换；极昼/极夜禁用。
12. 气溶胶 AOD/H：GLOW 与 palette 即时变化。
13. 云层卡片：云属/置信度/云量/云底-顶/厚度/不稳定占比/habit 全部显示；
    trace/selected 生效。
14. GLOW 时间轴：50 个色块；点击展开详情（时间、太阳高度角、顶点、τc/τa、
    光谱）；时间轴刻度正确。
15. palette：20×10；hover 大色块；点击复制 hex 并显示 copied；选中格光谱正确。
16. 截面点击选点：白色虚线出现；Skew-T、Hodograph、CAPE/LCL/shear 指标更新。
17. Skew-T：SB/MU/ML 开关、custom parcel 点击/清除、hover 读数、风羽。
18. Hodograph：拖动 C、reset、RM/LM、高度着色、hover/tap 读数。
19. 重复点击同一个采样点：custom parcel / manual storm motion 应清空。
20. 窗口缩放：Canvas/Skew-T/Hodograph 自适应，不模糊/不溢出。
21. Console：每点一行 `[cross] point i/21 …`；无异常报错。
