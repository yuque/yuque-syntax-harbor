# Directive Markdown 语法参考

> 基于 CommonMark + GitHub Flavored Markdown (GFM) + Generic Directives（`remark-directive`）规范。**严禁在文档中混写原生 HTML 标签（如 `<table>`、`<span>`、`<details>`、`<img>`、`<p>` 等）**。

## 1. 基础 GFM 语法

| 能力 | 规范写法 | 边界说明 |
| --- | --- | --- |
| 段落 | 普通文本段落，段间空一行 | 不支持块级对齐或首行缩进样式属性 |
| 标题 | `# H1` 至 `###### H6` | 不支持标题锚点 `id` 或居中对齐属性 |
| 基础文本样式 | `**加粗**`、`*斜体*`、`~~删除线~~`、`` `行内代码` `` | — |
| 链接与图片 | `[文本](https://...)`、`![alt](https://... "title")` | 标准 Markdown 图片不支持固定像素宽度 `width`（如需带宽度请评估是否可用 `:img` 或说明限制） |
| 列表 | `- 无序`、`1. 有序`、`- [ ] 任务` / `- [x] 已完成` | 不支持无父项的独立跳级列表缩进 |
| 引用与分割线 | `> 引用`、`---` | — |
| 表格 | GFM 管道表格 `\| 列1 \| 列2 \|` | **不支持**列宽定义（`colWidths`）、跨行跨列合并（`colspan`/`rowspan`）或单元格背景色 |
| 代码块 | 三个反引号围栏 ```` ```lang ```` | — |
| 文本绘图 | 三个反引号围栏，语言为 `mermaid`、`plantuml`（或 `puml`）、`flowchart`、`graphviz` | 作为文本图组件解析渲染，区别于普通源码块 |

## 2. 行内文本指令（`:name[text]{attrs}`）

格式为单冒号 `:指令名[行内文本]{键="值" ...}`，属性使用空格分隔、双引号包裹。

| 能力 | 规范写法示例 | 字段与约束 |
| --- | --- | --- |
| 扩展文本样式 | `:span[重点文字]{underline="true" textColor="#1677ff" backgroundColor="#fff566"}` | 支持 `underline="true"`、`textColor`（单色或逗号分隔双色渐变如 `"#1677ff, #ff77ff"`）、`backgroundColor`；多个属性集中在同一个 `:span` 上 |
| 上标 / 下标 | `:sup[2]`、`:sub[2]` | — |
| 状态标签 | `:label[状态词]{label="状态词" colorIndex="2"}` | `colorIndex` 为 `"0"` 到 `"5"` 的整数字符串 |
| 行内日期卡片 | `:date{date="YYYY-MM-DD"}` | 仅表达公历日历日期，不支持具体时间点或闹钟提醒 |
| 行内数学公式 | `:math{code="a^2 + b^2 = c^2"}` | `code` 存放原始 LaTeX 公式源码 |
| 行内附件标题 | `:attachment-ref[文件名]{src="https://..." name="doc.pdf" size="1024" ext="pdf"}` | 嵌在段落文字中，`size` 单位为字节整数 |
| 行内页面引用 | `:page-ref[页面标题]{src="https://www.yuque.com/..." title="页面标题"}` | 仅表达语雀页面行内引用，不含目标正文 |
| 行内外部链接 | `:link-ref[网页标题]{src="https://..." title="网页标题"}` | 行内标题形态外链 |

## 3. 块级叶子指令（`::name{attrs}`）

独占一行，以双冒号 `::` 开头，无闭合围栏。

| 能力 | 规范写法示例 | 字段与约束 |
| --- | --- | --- |
| 音频卡片 | `::audio{src="audio_inputs/..." name="demo.wav" size="102400"}` | 独立成块；`src` 为资源标识，`name` 为文件名，`size` 为字节大小 |
| 视频卡片 | `::video{src="video://..." name="demo.mp4" size="204800"}` | 独立成块；`src` 使用 `video://` 资源标识 |
| 块级附件卡片 | `::attachment{src="https://..." name="doc.pdf" size="1024" ext="pdf" mode="card"}` | `mode` 支持 `"card"`（卡片展示）或 `"embed"`（内嵌预览） |
| 块级外部链接 | `::link-card{src="https://..." title="网页标题"}` | 独立成块展示外部网页卡片 |
| 块级页面引用 | `::page-card{src="https://www.yuque.com/..." mode="card" title="文档标题"}` | `mode` 支持 `"card"` 或 `"embed"`，仅引用页面不内联正文 |

## 4. 块级容器指令（`:::name[label]{attrs}` ... `:::`）

以至少三个冒号开头并以同数量冒号独占一行闭合；**发生容器嵌套时，外层冒号数量必须多于内层**（如外层 `::::columns` 包裹内层 `:::column`）。

| 能力 | 规范写法示例 | 字段与约束 |
| --- | --- | --- |
| 提示块 `callout` | `:::callout{kind="warning"}`\n`正文内容`\n`:::` | `kind` 取值为 `"info"`、`"success"`、`"warning"`、`"danger"`、`"tips"` 之一 |
| 折叠块 `details` | `:::details[折叠摘要标题]`\n\n`展开后的正文`\n\n`:::` | 方括号 `[...]` 内为折叠摘要（对应 summary），下方为折叠正文 |
| 分栏 `columns` | `::::columns`\n`:::column`\n`左栏内容`\n`:::`\n`:::column`\n`右栏内容`\n`:::`\n`::::` | 外层 `::::columns` 直接包含 2 至 4 个 `:::column`；超过 4 列应改用表格 |

## 5. 不具备专用指令的复杂复合卡片说明

通用 Directive Markdown 不为多子项专有卡片定义复杂嵌套子指令：
- **月历排期卡片（calendar）** 与 **多图轮播图集（imageGallery）**：无原生容器指令；在写任务中可降级为普通列表或普通 Markdown 图片组保留基础文本/图片信息（在选型任务中若场景要求整月日历/轮播图集或提醒能力，请如实说明当前格式不支持该专用组件或提醒功能）。
