阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 外层图集组件与内部单个图片项分别表示什么。
2. 展示形态字段（`carouselWithThumb`）与单图地址、标题、跳转链接字段各自的作用。
3. 图集与图片项的包含关系、图片数量，以及第二张图未设置跳转链接表示什么。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "ua9d67e41",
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
      "id": "u75968b1a",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-imageGallery-1-1",
          "name": "block",
          "attrs": {
            "value": {
              "cardName": "imageGallery",
              "cardValue": {
                "imageList": [
                  {
                    "id": "yfm-image-gallery-item-1",
                    "src": "https://example.com/1.jpg",
                    "original": {
                      "type": "url",
                      "from": "ui",
                      "ratio": 1,
                      "url": "https://example.com/1.jpg"
                    },
                    "status": "done",
                    "name": "封面",
                    "title": "封面",
                    "link": "https://example.com/post"
                  },
                  {
                    "id": "yfm-image-gallery-item-2",
                    "src": "https://example.com/2.jpg",
                    "original": {
                      "type": "url",
                      "from": "ui",
                      "ratio": 1,
                      "url": "https://example.com/2.jpg"
                    },
                    "status": "done",
                    "name": "内页",
                    "title": "内页"
                  }
                ],
                "editImageList": [
                  {
                    "id": "yfm-image-gallery-item-1",
                    "src": "https://example.com/1.jpg",
                    "original": {
                      "type": "url",
                      "from": "ui",
                      "ratio": 1,
                      "url": "https://example.com/1.jpg"
                    },
                    "status": "done",
                    "name": "封面",
                    "title": "封面",
                    "link": "https://example.com/post"
                  },
                  {
                    "id": "yfm-image-gallery-item-2",
                    "src": "https://example.com/2.jpg",
                    "original": {
                      "type": "url",
                      "from": "ui",
                      "ratio": 1,
                      "url": "https://example.com/2.jpg"
                    },
                    "status": "done",
                    "name": "内页",
                    "title": "内页"
                  }
                ],
                "showType": "carouselWithThumb",
                "editShowType": "carouselWithThumb"
              },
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
