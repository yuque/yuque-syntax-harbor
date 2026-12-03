阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 句子中嵌入的数学公式组件表示什么，是行内内容还是块级内容。
2. 公式源码字段存放什么格式的内容，以及它与最终渲染显示的公式是什么关系。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "uaf71be75",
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
      "id": "u18e80f2a",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u10db34f3-part-1",
          "name": "#text",
          "attrs": {},
          "data": "质能方程是"
        },
        {
          "type": "card",
          "id": "yfm-generated-math-1",
          "name": "math",
          "attrs": {
            "value": {
              "code": "E=mc^2"
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        },
        {
          "type": "text",
          "id": "u10db34f3-part-2",
          "name": "#text",
          "attrs": {},
          "data": "。"
        }
      ]
    }
  ]
}
```
