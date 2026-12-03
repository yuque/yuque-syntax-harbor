阅读下面的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 文档源码，说明：
1. 该元素/节点表示什么文档组件，是行内内容还是块级卡片。
2. 音频资源标识、文件名、文件大小三个核心字段各自的作用，以及大小的单位。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```markdown
::audio{src="audio_inputs/2026/sample.wav" name="sample-audio.wav" size="441233"}
```
