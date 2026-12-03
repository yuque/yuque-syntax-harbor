阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 该元素/组件表示什么。
2. 图片资源地址、替代文本（alt）、图片标题（title）、显示宽度（width=320）各自的作用。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u29e776cd",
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
      "id": "u09699ab1",
      "name": "p",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-generated-image-1",
          "name": "image",
          "attrs": {
            "value": {
              "src": "https://example.com/login.png",
              "original": {
                "type": "binary",
                "ratio": 1
              },
              "width": 320,
              "status": "done",
              "style": "none",
              "linkExternal": false,
              "crop": [
                0,
                0,
                1,
                1
              ],
              "showTitle": false,
              "title": "新版登录页",
              "rotation": 0,
              "alt": "登录页"
            },
            "cardType": "inline"
          },
          "cardType": "inline"
        }
      ]
    }
  ]
}
```
