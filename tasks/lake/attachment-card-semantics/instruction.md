阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 示例中的三种附件元素分别表示什么展示形态，哪些是行内内容，哪些是块级内容。
2. 资源地址、文件名、文件大小、扩展名等字段各自的作用，以及文件大小的单位。
3. 块级附件中的展示模式字段起什么作用，`card` 和 `embed` 两种取值的展示差异是什么。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<p data-lake-id="ua005a209" id="ua005a209"><span data-lake-id="u5f8557ea-part-1" id="u5f8557ea-part-1">请阅读</span><card type="inline" name="file" value="data:%7B%22src%22%3A%22https%3A%2F%2Fexample.com%2Freport.pdf%22%2C%22name%22%3A%22report.pdf%22%2C%22size%22%3A3564106%2C%22ext%22%3A%22pdf%22%2C%22source%22%3A%22%22%2C%22status%22%3A%22done%22%2C%22download%22%3Atrue%2C%22mode%22%3A%22title%22%2C%22id%22%3A%22yfm-generated-file-1%22%7D"></card><span data-lake-id="u5f8557ea-part-2" id="u5f8557ea-part-2">。</span></p><card type="block" name="localdoc" value="data:%7B%22src%22%3A%22https%3A%2F%2Fexample.com%2Freport.pdf%22%2C%22name%22%3A%22report.pdf%22%2C%22size%22%3A3564106%2C%22ext%22%3A%22pdf%22%2C%22source%22%3A%22%22%2C%22status%22%3A%22done%22%2C%22download%22%3Atrue%2C%22mode%22%3A%22card%22%2C%22__spacing%22%3A%22both%22%2C%22id%22%3A%22yfm-generated-localdoc-2%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card><card type="block" name="localdoc" value="data:%7B%22src%22%3A%22https%3A%2F%2Fexample.com%2Freport.pdf%22%2C%22name%22%3A%22report.pdf%22%2C%22size%22%3A3564106%2C%22ext%22%3A%22pdf%22%2C%22source%22%3A%22%22%2C%22status%22%3A%22done%22%2C%22download%22%3Atrue%2C%22mode%22%3A%22embed%22%2C%22__spacing%22%3A%22both%22%2C%22id%22%3A%22yfm-generated-localdoc-3%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card>
```
