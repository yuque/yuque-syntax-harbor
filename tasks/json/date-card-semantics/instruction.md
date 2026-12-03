阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 句子中嵌入的日期组件表示什么，是行内内容还是块级内容。
2. 日期字段的作用、表达的公历日期含义，以及它表示日历中的某一天还是具体时间点。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u4023dcc0",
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
      "id": "u66d1fb7e",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u7f8f0018-part-1",
          "name": "#text",
          "attrs": {},
          "data": "评测集将在"
        },
        {
          "type": "card",
          "id": "yfm-generated-date-card-1",
          "name": "dateCard",
          "attrs": {
            "value": {
              "date": 1794240000000
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        },
        {
          "type": "text",
          "id": "u7f8f0018-part-2",
          "name": "#text",
          "attrs": {},
          "data": "当天发布。"
        }
      ]
    }
  ]
}
```
