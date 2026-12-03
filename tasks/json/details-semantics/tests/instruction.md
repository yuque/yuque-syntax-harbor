阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 外层折叠容器与摘要标题部分分别表示什么，折叠和展开时如何显示。
2. 摘要标题与后续展开正文在外层容器中分别是什么关系，正文是否位于摘要内部。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u9ec977a6",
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
      "id": "u01b57e09",
      "name": "containerHole",
      "attrs": {},
      "children": [
        {
          "type": "element",
          "id": "yfm-details-1-1",
          "name": "collapse",
          "attrs": {
            "open": "true"
          },
          "children": [
            {
              "type": "element",
              "id": "yfm-summary-1-2",
              "name": "summary",
              "attrs": {},
              "children": [
                {
                  "type": "text",
                  "id": "uf1448f41",
                  "name": "#text",
                  "attrs": {},
                  "data": "常见问题"
                }
              ]
            },
            {
              "type": "element",
              "id": "u68cd9755",
              "name": "p",
              "attrs": {},
              "children": [
                {
                  "type": "text",
                  "id": "ucd831b92",
                  "name": "#text",
                  "attrs": {},
                  "data": "问：如何重置密码？\n"
                },
                {
                  "type": "text",
                  "id": "u4298df94",
                  "name": "#text",
                  "attrs": {},
                  "data": "答：在设置页点击“重置密码”。"
                }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```
