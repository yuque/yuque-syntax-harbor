# 语雀原生 Lake（`text/lake`）标记参考

## 1. 基本规则

1. Lake 是基于受控 HTML 标签 + `<card>` 自定义元素的持久化标记格式，所有标签必须严格闭合。
2. 块级标签通常携带 `data-lake-id="<id>"` 与 `id="<id>"`。
3. 卡片统一写为 `<card type="inline|block" name="<cardName>" value="data:<encodeURIComponent(JSON.stringify(payload))>"></card>`，其中 `value` 必须以 `data:` 开头，后接合法 JSON 对象的完整 URL 百分号编码（如 `{` 为 `%7B`、`"` 为 `%22`、`:` 为 `%3A`、`,` 为 `%2C`、`}` 为 `%7D`）。

## 2. 文本样式与行内标签

- 普通文本包裹在 `<p>`、标题或 `<li>` 内，可用 `<span>` 承载样式：
  - 加粗：`<strong>文本</strong>`；斜体：`<em>文本</em>`；删除线：`<del>文本</del>`；下划线：`<u>文本</u>`；上下标：`<sup>` / `<sub>`
  - 文字颜色与背景色：`<span style="color: #1677ff; background-color: #fff566"><u>文本</u></span>`（支持外层 `<span style="color: ..."><u><span style="background-color: ...">文本</span></u></span>` 组合）
  - 双色文字渐变：`<span style="color: #1677ff, #ff77ff">文本</span>`
  - 行内代码：`<code>x</code>`
  - 普通超链接：`<a href="https://...">链接文字</a>`

## 3. 块级与复合容器标签

| 结构 | Lake 规范写法 |
| --- | --- |
| 段落 `p` | `<p data-lake-id="p1" id="p1"><span>文本</span></p>`；右对齐加 `style="text-align: right"`，首行缩进加 `style="text-indent: 2em"` |
| 标题 `h1`–`h6` | `<h2 data-lake-id="sec-1" id="sec-1" style="text-align: center"><span>标题</span></h2>`（`id` 即为标题锚点） |
| 列表 | 无序 `<ul list="l1"><li fid="f1"><span>项</span></li></ul>`；有序 `<ol list="l1"><li>...</li></ol>`；无父项独立缩进一级在 `<ul>` 上加 `data-lake-indent="1"` |
| 提示块 `alert` | `<blockquote class="lake-alert lake-alert-warning"><p><span>提示正文</span></p></blockquote>`（后缀支持 `info`、`warning`、`success`、`danger`、`tips`） |
| 折叠块 `collapse` | `<details open="true" class="lake-collapse"><summary class="lake-summary"><span>摘要</span></summary><p><span>第一行<br />第二行</span></p></details>` |
| 分栏 `columns` | `<article class="lake-columns"><article class="lake-column-item" style="width: 50%">...</article><article class="lake-column-item" style="width: 50%">...</article></article>`（仅支持 2–4 栏） |
| 表格 `table` | `<table class="lake-table" rowHead="#f0f0f0;#000000"><colgroup><col width="187"><col width="187"></colgroup><tbody><tr><td colSpan="2" style="background-color: #f5f5f5"><p><span>内容</span></p></td></tr></tbody></table>` |

## 4. `<card>` 卡片名称与解码后 JSON 字段（写入 `value="data:<URL编码>"`）

### 4.1 行内卡片（`type="inline"`，嵌在 `<p>...</p>` 内）
- **图片**：`name="image"`，JSON：`{ "src": "https://...", "alt": "替代文本", "title": "标题", "width": 320, "status": "done" }`（原始尺寸图片不设 `width`）
- **状态标签**：`name="label"`，JSON：`{ "label": "文本", "colorIndex": 1 }`（`0`–`5`）
- **行内日期**：`name="dateCard"`，JSON：`{ "date": 1794240000000 }`（东八区零点毫秒时间戳，或 `"YYYY-MM-DD"`；不支持提醒功能）
- **数学公式**：`name="math"`，JSON：`{ "code": "\\sum_{i=0}^n i^2" }`（注意 JSON 字符串中反斜杠需转义为 `\\` 再做 URL 编码）
- **行内标题附件**：`name="file"`，JSON：`{ "src": "https://...", "name": "a.pdf", "size": 3564106, "ext": "pdf", "mode": "title", "status": "done" }`
- **行内标题外链**：`name="bookmarkInline"`，JSON：`{ "mode": "title", "src": "https://...", "detail": { "title": "标题", "url": "https://..." } }`
- **行内语雀页面引用**：`name="yuqueInline"`，JSON：`{ "mode": "title", "src": "https://www.yuque.com/...", "detail": { "title": "标题", "type": "doc", "url": "https://www.yuque.com/..." } }`

### 4.2 块级卡片（`<card>` 独立位于顶层，不包在 `<p>` 内）
- **代码块**：`type="block" name="codeblock"`，JSON：`{ "mode": "yaml", "code": "name: example" }`
- **文本绘图**：`type="block" name="diagram"`，JSON：`{ "type": "mermaid", "code": "graph TD\n  A --> B" }`（`type` 支持 `mermaid`、`puml`、`flowchart`、`graphviz`）
- **块级附件**：`type="block" name="localdoc"`，JSON：`{ "src": "https://...", "name": "a.pdf", "size": 3564106, "ext": "pdf", "mode": "card" | "embed", "status": "done" }`
- **音频卡片**：`type="inline" name="audio"`（独占顶层，携带 `margin: {"top":true,"bottom":true}` 识别为块卡），JSON：`{ "status": "uploaded", "audioId": "audio_inputs/...", "fileName": "a.wav", "fileSize": 441233, "margin": { "top": true, "bottom": true } }`
- **视频卡片**：`type="block" name="video"`，JSON：`{ "status": "done", "videoId": "vid_123", "name": "demo.mp4", "size": 6912952 }`
- **块级外链卡片**：`type="block" name="bookmarklink"`，JSON：`{ "mode": "card", "src": "https://...", "detail": { "title": "标题", "url": "https://..." } }`
- **日历卡片**：`type="block" name="calendar"`，JSON：`{ "currentDate": 20261101, "colorIndex": 0, "schedules": { "20261110": [{ "id": "ev-1", "start": 20261110, "end": 20261110, "colorIndex": 0, "title": "日程标题" }] } }`
- **块级语雀页面引用**：`type="block" name="yuque"`，JSON：`{ "mode": "card" | "embed", "src": "https://www.yuque.com/...", "detail": { "title": "标题", "type": "doc", "url": "https://www.yuque.com/..." } }`
- **图片集卡片**：`type="block" name="imageGallery"`，JSON：`{ "showType": "carousel" | "carouselWithThumb" | "imageFlow", "imageList": [{ "id": "1", "src": "https://...", "title": "标题", "name": "标题", "link": "可选URL", "status": "done" }] }`
