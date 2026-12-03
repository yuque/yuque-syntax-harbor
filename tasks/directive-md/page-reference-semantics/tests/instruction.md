阅读下面的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 文档源码，说明：
1. 示例中的三种语雀页面引用分别表示什么形态，哪些是行内内容，哪些是块级内容。
2. 目标页面地址、展示标题、块级展示模式（`card` 与 `embed`）各自的作用与差异。
3. 这些结构表达的是页面引用，还是已经内联包含了被引用页面的正文。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```markdown
相关说明见:page-ref[操作指南]{src="https://www.yuque.com/team/repo/doc-a" title="操作指南"}。

::page-card{src="https://www.yuque.com/team/repo/doc-b" mode="card" title="设计文档"}

::page-card{src="https://www.yuque.com/team/repo/doc-b" mode="embed" title="设计文档"}
```
