阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 该外层容器表示什么文档组件。
2. 类型字段的作用，以及当前 `danger` 取值代表的含义。
3. 内部文字与外层提示块容器的结构归属关系。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u7b62eebe",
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
      "id": "u6b86ce08",
      "name": "alertHole",
      "attrs": {},
      "children": [
        {
          "type": "element",
          "id": "yfm-callout-1-1",
          "name": "alert",
          "attrs": {
            "type": "danger"
          },
          "children": [
            {
              "type": "element",
              "id": "uefb820ce",
              "name": "p",
              "attrs": {},
              "children": [
                {
                  "type": "text",
                  "id": "u66f9c48a",
                  "name": "#text",
                  "attrs": {},
                  "data": "此操作不可撤销，请先备份数据。"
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
