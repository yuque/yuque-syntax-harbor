阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 示例中的两种外部链接组件分别表示什么形态，哪个是行内内容，哪个是块级卡片。
2. 目标地址与展示标题字段各自的作用。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u02af6e0e",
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
      "id": "u63a60156",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u73e2c1d8-part-1",
          "name": "#text",
          "attrs": {},
          "data": "相关资料见"
        },
        {
          "type": "card",
          "id": "yfm-generated-bookmarkInline-1",
          "name": "bookmarkInline",
          "attrs": {
            "value": {
              "mode": "title",
              "src": "https://example.com/a",
              "text": "https://example.com/a",
              "detail": {
                "title": "A 文档",
                "url": "https://example.com/a"
              }
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        },
        {
          "type": "text",
          "id": "u73e2c1d8-part-2",
          "name": "#text",
          "attrs": {},
          "data": "。"
        }
      ]
    },
    {
      "type": "element",
      "id": "u0669dd94",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-bookmark-2",
          "name": "bookmark",
          "attrs": {
            "value": {
              "mode": "card",
              "src": "https://example.com/b",
              "text": "https://example.com/b",
              "detail": {
                "title": "B 文档",
                "url": "https://example.com/b"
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
