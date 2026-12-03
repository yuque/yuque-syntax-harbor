阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 该 Mermaid 文本图结构表示什么，与普通源码代码块的展示方式有什么区别。
2. 内部图形描述源码与整个文本图组件是什么关系，结构在哪里结束。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u0cdfad24",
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
      "id": "u9a500ebd",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "text",
          "id": "u2828da82",
          "name": "#text",
          "attrs": {},
          "data": "graph LR\n  A[草稿] --> B[评审] --> C[发布]"
        }
      ]
    }
  ]
}
```
