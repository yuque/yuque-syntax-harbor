阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 示例中包含哪几类基础块与列表元素。
2. 标题的锚点标识字段与各元素上的排版样式/层级属性分别起什么作用、取什么值。
3. 这些锚点、对齐、首行缩进和列表缩进分别作用于哪个元素，是否影响其他块。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<h2 data-lake-id="sec-1" id="sec-1" style="text-align: center"><span data-lake-id="u43956ab0" id="u43956ab0">背景</span></h2><p data-lake-id="yfm-p-4-1" id="yfm-p-4-1" style="text-align: right; text-indent: 2em"><span data-lake-id="u456c6386" id="u456c6386">这是正文第一段。</span></p><ul list="ua15f5cfe" data-lake-indent="1"><li fid="u43b8e996" data-lake-id="yfm-uli-7-1" id="yfm-uli-7-1"><span data-lake-id="uf58c628c" id="uf58c628c">独立缩进的列表项</span></li></ul>
```
