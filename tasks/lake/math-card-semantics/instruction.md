阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 句子中嵌入的数学公式组件表示什么，是行内内容还是块级内容。
2. 公式源码字段存放什么格式的内容，以及它与最终渲染显示的公式是什么关系。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<p data-lake-id="uad3bf832" id="uad3bf832"><span data-lake-id="u77df8cb9-part-1" id="u77df8cb9-part-1">质能方程是</span><card type="inline" name="math" value="data:%7B%22code%22%3A%22E%3Dmc%5E2%22%2C%22id%22%3A%22yfm-generated-math-1%22%7D"></card><span data-lake-id="u77df8cb9-part-2" id="u77df8cb9-part-2">。</span></p>
```
