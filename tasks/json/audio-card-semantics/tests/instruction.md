阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 该元素/节点表示什么文档组件，是行内内容还是块级卡片。
2. 音频资源标识、文件名、文件大小三个核心字段各自的作用，以及大小的单位。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "ud902f16c",
  "name": "#root",
  "attrs": {
    "meta": {
      "viewport": "fixed",
      "typography": "classic",
      "paragraphSpacing": "relax"
    }
  },
  "children": [
    {
      "type": "element",
      "id": "uc4a6681e",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-audio-1",
          "name": "audio",
          "attrs": {
            "value": {
              "status": "uploaded",
              "audioInfo": {
                "id": "audio_inputs/2026/sample.wav",
                "fileName": "sample-audio.wav",
                "fileSize": 441233
              },
              "allowDownloadInViewer": false,
              "errorMessage": null,
              "__spacing": "both"
            },
            "cardType": "block"
          },
          "cardType": "block"
        }
      ]
    }
  ]
}
```
