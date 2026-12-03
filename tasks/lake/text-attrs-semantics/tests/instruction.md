阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 包裹“今天 18:00”的行内文本结构/节点在这里表示什么作用。
2. 下划线、文字颜色、背景颜色三个样式字段各自的作用与开启含义。
3. 这些样式属性作用于哪部分文字，前后的其他文字是否受影响。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<p data-lake-id="u89552f97" id="u89552f97"><span data-lake-id="ud43d56b3-html-part-1" id="ud43d56b3-html-part-1">文档将在</span><span style="color: #1677ff"><u><span data-lake-id="u130e37ec" id="u130e37ec" style="background-color: #fff566">今天 18:00</span></u></span><span data-lake-id="ud43d56b3-html-part-2" id="ud43d56b3-html-part-2">恢复编辑。</span></p>
```
