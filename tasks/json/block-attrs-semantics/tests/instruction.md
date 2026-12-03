阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 示例中包含哪几类基础块与列表元素。
2. 标题的锚点标识字段与各元素上的排版样式/层级属性分别起什么作用、取什么值。
3. 这些锚点、对齐、首行缩进和列表缩进分别作用于哪个元素，是否影响其他块。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "ud4d95706",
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
      "id": "sec-1",
      "name": "h2",
      "attrs": {
        "alignment": "center"
      },
      "children": [
        {
          "type": "text",
          "id": "u08e8e9ca",
          "name": "#text",
          "attrs": {},
          "data": "背景"
        }
      ]
    },
    {
      "type": "element",
      "id": "yfm-p-4-1",
      "name": "p",
      "attrs": {
        "alignment": "right",
        "textIndent": true
      },
      "children": [
        {
          "type": "text",
          "id": "ud7c177a7",
          "name": "#text",
          "attrs": {},
          "data": "这是正文第一段。"
        }
      ]
    },
    {
      "type": "element",
      "id": "yfm-uli-7-1",
      "name": "uli",
      "attrs": {
        "list": "u8deac080",
        "level": 1,
        "indexStyle": {},
        "fid": "u1c214daf",
        "indexType": 0,
        "parentIndex": [
          null
        ],
        "index": 0
      },
      "children": [
        {
          "type": "text",
          "id": "u63de9c31",
          "name": "#text",
          "attrs": {},
          "data": "独立缩进的列表项"
        }
      ]
    }
  ]
}
```
