阅读下面的 语雀原生 Lake 存储标记格式（text/lake） 文档源码，说明：
1. 该元素/节点表示什么文档组件，是行内内容还是块级卡片。
2. 音频资源标识、文件名、文件大小三个核心字段各自的作用，以及大小的单位。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```html
<card type="inline" name="audio" value="data:%7B%22status%22%3A%22uploaded%22%2C%22audioId%22%3A%22audio_inputs%2F2026%2Fsample.wav%22%2C%22fileName%22%3A%22sample-audio.wav%22%2C%22fileSize%22%3A441233%2C%22message%22%3Anull%2C%22download%22%3Afalse%2C%22id%22%3A%22yfm-generated-audio-1%22%2C%22margin%22%3A%7B%22top%22%3Atrue%2C%22bottom%22%3Atrue%7D%7D"></card>
```
