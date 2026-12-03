阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 外层分栏容器与内部分栏子项分别表示什么。
2. 示例包含几栏，外层与各栏之间是什么关系，各栏之间是什么关系。
3. 每个分栏子项内部的内容归属于哪里。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u9901745b",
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
      "id": "u18616f53",
      "name": "containerHole",
      "attrs": {},
      "children": [
        {
          "type": "element",
          "id": "yfm-columns-1-1",
          "name": "columns",
          "attrs": {},
          "children": [
            {
              "type": "element",
              "id": "yfm-column-1-2",
              "name": "column",
              "attrs": {
                "width": 0.33333333000000004
              },
              "children": [
                {
                  "type": "element",
                  "id": "u68064386",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u58b24375",
                      "name": "#text",
                      "attrs": {
                        "bold": true
                      },
                      "data": "方案 A"
                    }
                  ]
                },
                {
                  "type": "element",
                  "id": "u17eb5ac6",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u9158b50c",
                      "name": "#text",
                      "attrs": {},
                      "data": "成本低"
                    }
                  ]
                }
              ]
            },
            {
              "type": "element",
              "id": "yfm-column-1-3",
              "name": "column",
              "attrs": {
                "width": 0.33333333000000004
              },
              "children": [
                {
                  "type": "element",
                  "id": "u2d580eeb",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u424b0209",
                      "name": "#text",
                      "attrs": {
                        "bold": true
                      },
                      "data": "方案 B"
                    }
                  ]
                },
                {
                  "type": "element",
                  "id": "u9f9a0da0",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u09097f04",
                      "name": "#text",
                      "attrs": {},
                      "data": "扩展性好"
                    }
                  ]
                }
              ]
            },
            {
              "type": "element",
              "id": "yfm-column-1-4",
              "name": "column",
              "attrs": {
                "width": 0.33333333000000004
              },
              "children": [
                {
                  "type": "element",
                  "id": "u2b0ed192",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u34df33be",
                      "name": "#text",
                      "attrs": {
                        "bold": true
                      },
                      "data": "方案 C"
                    }
                  ]
                },
                {
                  "type": "element",
                  "id": "u715127a2",
                  "name": "p",
                  "attrs": {},
                  "children": [
                    {
                      "type": "text",
                      "id": "u8a802554",
                      "name": "#text",
                      "attrs": {},
                      "data": "上线快"
                    }
                  ]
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
