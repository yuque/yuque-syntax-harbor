阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 该组件表示什么，是行内内容还是块级卡片。
2. 视频资源标识、文件名、文件大小三个字段各自的作用，以及大小的单位。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "uca753668",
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
      "id": "u374732f9",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-video-card-1",
          "name": "video",
          "attrs": {
            "value": {
              "status": "done",
              "name": "产品演示.mp4",
              "size": 6912952,
              "taskId": null,
              "taskType": "",
              "url": null,
              "cover": null,
              "videoId": "vid_123",
              "download": false,
              "source": "transfer",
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
