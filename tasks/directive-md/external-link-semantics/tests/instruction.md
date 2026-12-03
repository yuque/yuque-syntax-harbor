阅读下面的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 文档源码，说明：
1. 示例中的两种外部链接组件分别表示什么形态，哪个是行内内容，哪个是块级卡片。
2. 目标地址与展示标题字段各自的作用。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```markdown
相关资料见:link-ref[A 文档]{src="https://example.com/a" title="A 文档"}。

::link-card{src="https://example.com/b" title="B 文档"}
```
