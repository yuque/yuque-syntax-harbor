阅读下面的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 文档源码，说明：
1. 示例中的三种附件元素分别表示什么展示形态，哪些是行内内容，哪些是块级内容。
2. 资源地址、文件名、文件大小、扩展名等字段各自的作用，以及文件大小的单位。
3. 块级附件中的展示模式字段起什么作用，`card` 和 `embed` 两种取值的展示差异是什么。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```markdown
请阅读:attachment-ref[report.pdf]{src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf"}。

::attachment{src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf" mode="card"}

::attachment{src="https://example.com/report.pdf" name="report.pdf" size="3564106" ext="pdf" mode="embed"}
```
