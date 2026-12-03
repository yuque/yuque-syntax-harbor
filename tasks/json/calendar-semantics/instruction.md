阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 外层容器与内部日程项分别表示什么。
2. 展示月份、主题配色索引、事件开始/结束日期、事件标题等字段各自的作用。
3. 日历容器与日程事件的包含关系，以及各属性分别归属于哪一层。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u84480785",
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
      "id": "u638fbdfd",
      "name": "hole",
      "attrs": {},
      "children": [
        {
          "type": "card",
          "id": "yfm-calendar-1-1",
          "name": "calendar",
          "attrs": {
            "value": {
              "currentDate": 20261101,
              "colorIndex": 0,
              "schedules": {
                "20261110": [
                  {
                    "id": "yfm-calendar-event-1",
                    "start": 20261110,
                    "end": 20261112,
                    "colorIndex": 0,
                    "title": "评审"
                  }
                ]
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
