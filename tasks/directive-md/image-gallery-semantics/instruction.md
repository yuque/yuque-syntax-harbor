阅读下面的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 文档源码，说明：
1. 外层图集组件与内部单个图片项分别表示什么。
2. 展示形态字段（`carouselWithThumb`）与单图地址、标题、跳转链接字段各自的作用。
3. 图集与图片项的包含关系、图片数量，以及第二张图未设置跳转链接表示什么。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```markdown
![封面](https://example.com/1.jpg "封面")

![内页](https://example.com/2.jpg "内页")
```
