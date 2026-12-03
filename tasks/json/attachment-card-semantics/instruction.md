阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 示例中的三种附件元素分别表示什么展示形态，哪些是行内内容，哪些是块级内容。
2. 资源地址、文件名、文件大小、扩展名等字段各自的作用，以及文件大小的单位。
3. 块级附件中的展示模式字段起什么作用，`card` 和 `embed` 两种取值的展示差异是什么。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u13ced70c",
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
      "id": "u1d1a72a7",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u51ffbacb-part-1",
          "name": "#text",
          "attrs": {},
          "data": "请阅读"
        },
        {
          "type": "card",
          "id": "yfm-generated-file-1",
          "name": "file",
          "attrs": {
            "value": {
              "src": "https://example.com/report.pdf",
              "name": "report.pdf",
              "size": 3564106,
              "ext": "pdf",
              "source": "",
              "status": "done",
              "download": true,
              "mode": "title"
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        },
        {
          "type": "text",
          "id": "u51ffbacb-part-2",
          "name": "#text",
          "attrs": {},
          "data": "。"
        }
      ]
    },
    {
      "type": "element",
      "id": "u4ebfeb53",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-localdoc-2",
          "name": "localdoc",
          "attrs": {
            "value": {
              "src": "https://example.com/report.pdf",
              "name": "report.pdf",
              "size": 3564106,
              "ext": "pdf",
              "source": "",
              "status": "done",
              "download": true,
              "mode": "card",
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
      "id": "uf3af7841",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-localdoc-3",
          "name": "localdoc",
          "attrs": {
            "value": {
              "src": "https://example.com/report.pdf",
              "name": "report.pdf",
              "size": 3564106,
              "ext": "pdf",
              "source": "",
              "status": "done",
              "download": true,
              "mode": "embed",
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
