阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 示例中的三种语雀页面引用分别表示什么形态，哪些是行内内容，哪些是块级内容。
2. 目标页面地址、展示标题、块级展示模式（`card` 与 `embed`）各自的作用与差异。
3. 这些结构表达的是页面引用，还是已经内联包含了被引用页面的正文。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "ub0e61888",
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
      "id": "u2c762c9a",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u47ea3753-part-1",
          "name": "#text",
          "attrs": {},
          "data": "相关说明见"
        },
        {
          "type": "card",
          "id": "yfm-generated-yuqueInline-1",
          "name": "inline",
          "attrs": {
            "value": {
              "cardName": "yuqueInline",
              "cardValue": {
                "mode": "title",
                "heightMode": "default",
                "src": "https://www.yuque.com/team/repo/doc-a",
                "url": "https://www.yuque.com/team/repo/doc-a?view=doc_embed",
                "detail": {
                  "title": "操作指南",
                  "type": "doc",
                  "url": "https://www.yuque.com/team/repo/doc-a",
                  "target_type": "Doc"
                }
              }
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        },
        {
          "type": "text",
          "id": "u47ea3753-part-2",
          "name": "#text",
          "attrs": {},
          "data": "。"
        }
      ]
    },
    {
      "type": "element",
      "id": "ud516050c",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-page-card-2",
          "name": "block",
          "attrs": {
            "value": {
              "cardName": "yuque",
              "cardValue": {
                "mode": "card",
                "heightMode": "default",
                "src": "https://www.yuque.com/team/repo/doc-b",
                "url": "https://www.yuque.com/team/repo/doc-b?view=doc_embed",
                "detail": {
                  "title": "设计文档",
                  "type": "doc",
                  "url": "https://www.yuque.com/team/repo/doc-b",
                  "target_type": "Doc"
                }
              },
              "__spacing": "both"
            },
            "cardType": "block"
          },
          "cardType": "block"
        }
      ]
    },
    {
      "type": "element",
      "id": "uc8300dc3",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-page-card-3",
          "name": "block",
          "attrs": {
            "value": {
              "cardName": "yuque",
              "cardValue": {
                "mode": "embed",
                "heightMode": "default",
                "src": "https://www.yuque.com/team/repo/doc-b",
                "url": "https://www.yuque.com/team/repo/doc-b?view=doc_embed",
                "detail": {
                  "title": "设计文档",
                  "type": "doc",
                  "url": "https://www.yuque.com/team/repo/doc-b",
                  "target_type": "Doc"
                }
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
