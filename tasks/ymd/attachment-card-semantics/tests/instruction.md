阅读下面的 Yuque Markdown，说明：
1. `attachment-title-card` 与 `attachment-card` 分别表示什么，哪些是行内内容，哪些是块级内容。
2. `src`、`name`、`size`、`ext` 各自的作用，以及 `size` 的单位。
3. `mode` 的作用，以及 `card` 和 `embed` 两个取值的展示差异。

只解释语法，不需要复述具体地址、文件名或大小数值，也不需要访问附件。

请阅读<attachment-title-card src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf"/>。

<attachment-card src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf" mode="card"/>

<attachment-card src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf" mode="embed"/>
