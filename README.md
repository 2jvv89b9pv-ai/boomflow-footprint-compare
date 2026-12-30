# boomflow.footprint-compare — 封装库对比 / Footprint Library Compare

BoomFlow 插件市场 WebUI 独立工作台插件（`boomflow.footprint-compare`），把封装库对比能力带到 BoomFlow：导入旧库与新库两个「封装库快照 JSON」，一键分类新增 / 删除 / 变更 / 一致 / 未提取封装，给出差异原因，并以叠加、差异、并排三种画布模式对比封装几何与引脚差异。

- 插件 ID：`boomflow.footprint-compare`
- 版本：`0.1.0`
- 发布者：`boomflow`（`publisherId: github:369915829`）
- 许可证：MIT
- 宿主：独立运行（Standalone），无需打开 Allegro / Capture
- 权限：无文件系统、无网络、无外部进程权限（仅通过页面内文件选择器读取用户主动选择的 JSON）

## 功能

- **快照导入**：选择旧库快照 JSON 与新库快照 JSON（schema `boomflow.footprint-library-snapshot/v1`），或点击「加载示例数据」体验完整流程。
- **对比分类**：按封装名（`nameKey`）匹配，分为 `新增 / 删除 / 变更 / 一致 / 未提取`，顶部 KPI 实时统计。
- **差异原因**（与 BoomFlow 桌面端对比规则一致）：
  - 引脚新增 / 删除（超过 8 个摘要显示「前 8 个 等 N 个」）
  - 引脚偏移（距离超过容差，显示 Δx / Δy）
  - 引脚旋转（角度差 > 0.2°）、焊盘名变化、TH/SMD 类型变化
  - 外形尺寸变化、外框原点偏移
  - 最大/最小高度、符号类型变化
  - 丝印/装配图形或文字差异（路径 / 形状 / 文字数量或摘要）、焊盘几何差异
  - 差异原因最多显示 20 条，其余汇总为「另有 N 项差异」
- **对比画布**：
  - 模式：叠加 / 差异 / 并排
  - 图层显隐：Etch Top、Etch Bottom、Solder Mask、Paste Mask、Drill、Silkscreen、Assembly、Place Bound、DFA Bound、Keepout、Display / Mechanical、Text
  - 差异高亮：新增（青色）、删除（红色）、移动/旋转/焊盘/类型变化（琥珀色）
  - 一致置灰、引脚号显示、缩放（滚轮/按钮）与拖拽平移、适配窗口
- **容差**：毫米，默认 `0.01`，范围 `0.0001 ~ 1`
- **偏好持久化**：容差、视图模式、图层显隐、高亮开关等保存在 BoomFlow 插件存储（`bf.storage`），跟随宿主 7 套主题与明暗模式。

## 如何获得封装库快照 JSON

插件运行在隔离沙箱中，不直接扫描本地目录，需要先导出封装库快照：

1. 打开 BoomFlow 封装库对比工具（桌面端）。
2. 选择旧库目录与新库目录，完成扫描/索引。
3. 点击工具栏「导出旧库快照」/「导出新库快照」，分别保存 `<库名>.footprint-snapshot.json`。
4. 回到本插件，分别选择旧库快照与新库快照文件即可开始对比。

快照格式（`boomflow.footprint-library-snapshot/v1`）：

```json
{
  "schema": "boomflow.footprint-library-snapshot/v1",
  "exportedAtMs": 1767225600000,
  "toolVersion": "1.0.0",
  "libraryPath": "D:/lib/old",
  "itemCount": 2,
  "detailCount": 2,
  "items": [
    { "item": { "name": "R0402", "nameKey": "r0402", "indexed": true, "...": "..." }, "detail": { "name": "R0402", "bBox": [], "pins": [], "padGeoms": {}, "paths": [], "shapes": [], "texts": [] } }
  ]
}
```

未索引或缺少几何数据的封装 `detail` 为 `null`，插件中归类为「未提取」。

## 限制

- 需要先通过配套导出功能生成快照 JSON，插件本身不解析 `.dra` / `.psm` 二进制文件。
- 详细几何差异在隔离 iframe 内本地计算；QuickJS 受控命令仅做参数校验与摘要级对比。
- 画布为只读对比视图，不提供编辑/保存功能。

## 开发与验证

```pwsh
bfpm check ./ --json
bfpm test ./ --json
bfpm preview ./ --no-screenshot --json
bfpm pack ./ -o dist/boomflow.footprint-compare-0.1.0.bfpkg --json
bfpm inspect dist/boomflow.footprint-compare-0.1.0.bfpkg --json
bfpm publish ./ --dry-run --out dist --publisher-id github:369915829 --json
```
