阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 该组件表示什么，是行内内容还是块级卡片。
2. 视频资源标识、文件名、文件大小三个字段各自的作用，以及大小的单位。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<card type="block" name="video" value="data:%7B%22status%22%3A%22done%22%2C%22name%22%3A%22%E4%BA%A7%E5%93%81%E6%BC%94%E7%A4%BA.mp4%22%2C%22size%22%3A6912952%2C%22taskId%22%3Anull%2C%22taskType%22%3A%22%22%2C%22url%22%3Anull%2C%22cover%22%3Anull%2C%22videoId%22%3A%22vid_123%22%2C%22download%22%3Afalse%2C%22source%22%3A%22transfer%22%2C%22__spacing%22%3A%22both%22%2C%22id%22%3A%22yfm-generated-video-card-1%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card>
```
