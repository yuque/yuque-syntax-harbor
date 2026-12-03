阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 示例中的两种外部链接组件分别表示什么形态，哪个是行内内容，哪个是块级卡片。
2. 目标地址与展示标题字段各自的作用。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<p data-lake-id="ub1823e97" id="ub1823e97"><span data-lake-id="u7ed38944-part-1" id="u7ed38944-part-1">相关资料见</span><card type="inline" name="bookmarkInline" value="data:%7B%22mode%22%3A%22title%22%2C%22src%22%3A%22https%3A%2F%2Fexample.com%2Fa%22%2C%22text%22%3A%22https%3A%2F%2Fexample.com%2Fa%22%2C%22detail%22%3A%7B%22title%22%3A%22A%20%E6%96%87%E6%A1%A3%22%2C%22url%22%3A%22https%3A%2F%2Fexample.com%2Fa%22%7D%2C%22id%22%3A%22yfm-generated-bookmarkInline-1%22%7D"></card><span data-lake-id="u7ed38944-part-2" id="u7ed38944-part-2">。</span></p><card type="block" name="bookmarklink" value="data:%7B%22mode%22%3A%22card%22%2C%22src%22%3A%22https%3A%2F%2Fexample.com%2Fb%22%2C%22text%22%3A%22https%3A%2F%2Fexample.com%2Fb%22%2C%22detail%22%3A%7B%22title%22%3A%22B%20%E6%96%87%E6%A1%A3%22%2C%22url%22%3A%22https%3A%2F%2Fexample.com%2Fb%22%7D%2C%22__spacing%22%3A%22both%22%2C%22id%22%3A%22yfm-generated-bookmark-2%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card>
```
