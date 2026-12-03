阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 外层分栏容器与内部分栏子项分别表示什么。
2. 示例包含几栏，外层与各栏之间是什么关系，各栏之间是什么关系。
3. 每个分栏子项内部的内容归属于哪里。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<article data-lake-id="yfm-columns-1-1" id="yfm-columns-1-1" class="lake-columns"><article data-lake-id="yfm-column-1-2" id="yfm-column-1-2" class="lake-column-item" style="width: 33.333333%"><p data-lake-id="u7fd2e701" id="u7fd2e701"><strong><span data-lake-id="udf49ecbb" id="udf49ecbb">方案 A</span></strong></p><p data-lake-id="u7c59822b" id="u7c59822b"><span data-lake-id="ud7231272" id="ud7231272">成本低</span></p></article><article data-lake-id="yfm-column-1-3" id="yfm-column-1-3" class="lake-column-item" style="width: 33.333333%"><p data-lake-id="ub241b867" id="ub241b867"><strong><span data-lake-id="u8e905a42" id="u8e905a42">方案 B</span></strong></p><p data-lake-id="ud8523813" id="ud8523813"><span data-lake-id="uc47f60a9" id="uc47f60a9">扩展性好</span></p></article><article data-lake-id="yfm-column-1-4" id="yfm-column-1-4" class="lake-column-item" style="width: 33.333333%"><p data-lake-id="uaa10c2be" id="uaa10c2be"><strong><span data-lake-id="ud2546343" id="ud2546343">方案 C</span></strong></p><p data-lake-id="u90ae6bc0" id="u90ae6bc0"><span data-lake-id="ub2bc7819" id="ub2bc7819">上线快</span></p></article></article>
```
