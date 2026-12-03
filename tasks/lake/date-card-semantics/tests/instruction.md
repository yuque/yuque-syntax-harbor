阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 句子中嵌入的日期组件表示什么，是行内内容还是块级内容。
2. 日期字段的作用、表达的公历日期含义，以及它表示日历中的某一天还是具体时间点。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<p data-lake-id="u7df50637" id="u7df50637"><span data-lake-id="ucfe476c5-part-1" id="ucfe476c5-part-1">评测集将在</span><card type="inline" name="dateCard" value="data:%7B%22date%22%3A1794240000000%2C%22id%22%3A%22yfm-generated-date-card-1%22%7D"></card><span data-lake-id="ucfe476c5-part-2" id="ucfe476c5-part-2">当天发布。</span></p>
```
