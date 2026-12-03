# lakex-doc 原生文档模型 JSON 参考

## 1. 顶层结构与三类基础节点

整篇文档是一个合法 JSON 对象，顶层必须为 `name: "#root"` 的 `element` 节点：

```json
{
  "type": "element",
  "id": "root-1",
  "name": "#root",
  "attrs": {},
  "children": [ ... ]
}
```

模型中仅有三种 `type`：
1. **元素节点** `type: "element"`：`{ "type": "element", "id": "可选字符串", "name": "<元素名>", "attrs": { ... }, "children": [ ... ] }`
2. **文本叶子** `type: "text"`：`{ "type": "text", "name": "#text", "attrs": { ...文本样式... }, "data": "实际字符串内容" }`（注意文本内容在 `"data"` 字段，不在 `"text"` 字段）
3. **卡片节点** `type: "card"`：`{ "type": "card", "name": "<卡片名>", "attrs": { "cardType": "inline" | "block", "value": { ...卡片数据... } } }`

## 2. 容器槽位（Hole 包装节点）

在 `#root.children` 下，特定块与块级卡片挂在对应的槽位元素中（内核在 `setDocument('json')` 时也支持自动补齐槽位，但读取原生产物时必然出现）：
- `alertHole`：包裹 `alert`（提示块）
- `tableHole`：包裹 `table`（表格）
- `containerHole`：包裹 `collapse`（折叠块）或 `columns`（分栏）
- `hole`：包裹独立成块的 `card`（如 `codeblock`、`textDiagram`、`audio`、`video`、`localdoc`、`bookmark`、`calendar`、`block`）

## 3. 文本样式与行内元素

### 3.1 `#text` 上的 `attrs`（布尔与颜色）
- 基础样式：`bold: true`、`italic: true`、`underline: true`、`strikethrough: true`、`sup: true`、`sub: true`
- 颜色与渐变：`color: "#1677ff"`（双色连续渐变写在同一 `#text` 节点的 `color` 中，以逗号分隔：`color: "#1677ff, #ff77ff"`）
- 背景色：`bgColor: "#fff566"`（注意字段名为 `bgColor`）

### 3.2 行内结构元素（位于 `p` / `h1`–`h6` / 列表项的 `children` 中）
- 行内代码：`{ "type": "element", "name": "code", "attrs": {}, "children": [{ "type": "text", "name": "#text", "attrs": {}, "data": "x" }] }`
- 超链接：`{ "type": "element", "name": "link", "attrs": { "src": "https://...", "external": true }, "children": [{ "type": "text", "name": "#text", "attrs": {}, "data": "链接文字" }] }`

## 4. 段落、标题、列表与复合结构元素

| 元素 `name` | 关键 `id` / `attrs` 字段 | 子节点结构 |
| --- | --- | --- |
| `p` | `attrs.alignment`: `"left"\|"center"\|"right"\|"justify"`；首行缩进：`attrs.textIndent: true` | `#text`、`code`、`link` 或行内 `card` |
| `h1`–`h6` | 标题锚点直接写在节点的 `"id": "sec-1"` 字段上；对齐写在 `attrs.alignment` | 同 `p` |
| `uli` / `oli` / `tli` | 扁平列表项直接挂在父容器下（不套 `ul`/`ol`）：`uli` 无序、`oli` 有序、`tli` 任务列表（`attrs.checked: true\|false`）；层级缩进用整数 `attrs.level`（`0` 为第一级，`1` 为独立缩进一级 / 对应 `2em`） | 同 `p` |
| `quote` | `attrs: {}` | 包含 `p` 等块节点 |
| `alert` | `attrs: { "type": "info" \| "warning" \| "success" \| "danger" \| "tips" }`（置于 `alertHole` 下） | 包含 `p` 等块节点 |
| `collapse` | `attrs: { "open": "true" }`（置于 `containerHole` 下） | 首个子节点为 `{ "type": "element", "name": "summary", "children": [{ "type": "text", "name": "#text", "data": "摘要文字" }] }`，后续子节点为 `p` 等正文块（段落内换行可在 `#text.data` 中用 `\n` 或分多段 `p`） |
| `columns` | 置于 `containerHole` 下，仅支持 2–4 栏 | 子节点为 2–4 个 `{ "type": "element", "name": "column", "attrs": { "width": 0.5 }, "children": [ ...块节点... ] }` |
| `table` | 置于 `tableHole` 下；`attrs: { "colWidths": [187, 187], "rowCount": 2, "colCount": 2, "rowHead": "#f0f0f0;#000000" (开启标题行时) }` | 子节点为 `tr` -> `td`；`td.attrs` 支持 `"colSpan": 2`、`"rowSpan": 2`、`"cellBgColor": "#f5f5f5"`、`"col": 0`；`td.children` 内必须包裹 `p` 等块节点 |

## 5. 卡片节点（`type: "card"`）规范字典

### 5.1 行内卡片（置于 `p` 的 `children` 内，`attrs.cardType: "inline"`）
- **图片 `image`**：`name: "image"`，`value: { "src": "https://...", "alt": "替代文本", "title": "标题", "width": 320 }`（无固定宽度时省略 `width`；注意 `width` 为数值类型）
- **状态标签 `label`**：`name: "label"`，`value: { "label": "文本", "colorIndex": 1 }`（`colorIndex` 为 `0`–`5` 的数值）
- **行内日期 `dateCard`**：`name: "dateCard"`，`value: { "date": "YYYY-MM-DD" }`（或东八区零点毫秒时间戳数值，如 `"2026-11-10"` 对应 `1794240000000`；不支持提醒功能）
- **数学公式 `math`**：`name: "math"`，`value: { "code": "\\sum_{i=0}^n i^2" }`
- **行内标题附件 `file`**：`name: "file"`，`value: { "src": "https://...", "name": "a.pdf", "size": 3564106, "ext": "pdf", "mode": "title", "status": "done" }`（`size` 为字节数值）
- **行内标题外链 `bookmarkInline`**：`name: "bookmarkInline"`，`value: { "mode": "title", "src": "https://...", "detail": { "title": "标题", "url": "https://..." } }`
- **行内语雀页面引用（Fallback 行内卡）**：`name: "inline"`，`value: { "cardName": "yuqueInline", "cardValue": { "mode": "title", "src": "https://www.yuque.com/...", "detail": { "title": "标题", "type": "doc", "url": "https://www.yuque.com/..." } } }`

### 5.2 块级卡片（置于 `#root` 下的 `hole` 内，`attrs.cardType: "block"`）
- **代码块 `codeblock`**：`name: "codeblock"`，`value: { "mode": "yaml", "code": "..." }`
- **文本绘图 `textDiagram`**：`name: "textDiagram"`，`value: { "type": "mermaid" | "puml" | "flowchart" | "graphviz", "code": "graph TD\n..." }`
- **块级附件 `localdoc`**：`name: "localdoc"`，`value: { "src": "https://...", "name": "a.pdf", "size": 3564106, "ext": "pdf", "mode": "card" | "embed", "status": "done" }`
- **音频 `audio`**：`name: "audio"`，`value: { "status": "uploaded", "audioInfo": { "id": "audio_inputs/...", "fileName": "a.wav", "fileSize": 441233 } }`
- **视频 `video`**：`name: "video"`，`value: { "status": "done", "videoId": "vid_123", "name": "demo.mp4", "size": 6912952 }`（`video://vid_123` 中的资源 ID 存入 `videoId`）
- **块级外链卡片 `bookmark`**：`name: "bookmark"`，`value: { "mode": "card", "src": "https://...", "detail": { "title": "标题", "url": "https://..." } }`
- **日历卡片 `calendar`**：`name: "calendar"`，`value: { "currentDate": 20261101, "colorIndex": 0, "schedules": { "20261110": [{ "id": "ev-1", "start": 20261110, "end": 20261110, "colorIndex": 0, "title": "日程名" }] } }`（月份用 `YYYYMM01` 整数，日期用 `YYYYMMDD` 整数）
- **块级语雀页面引用（Fallback 块卡）**：`name: "block"`，`value: { "cardName": "yuque", "cardValue": { "mode": "card" | "embed", "src": "https://www.yuque.com/...", "detail": { "title": "标题", "type": "doc", "url": "https://www.yuque.com/..." } } }`
- **图片集（Fallback 块卡）**：`name: "block"`，`value: { "cardName": "imageGallery", "cardValue": { "showType": "carousel" | "carouselWithThumb" | "imageFlow", "imageList": [{ "id": "img-1", "src": "https://...", "title": "标题", "name": "标题", "link": "可选跳转URL", "status": "done" }] } }`
