阅读下面的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 文档源码，说明：
1. 示例中的表格、列宽定义、行、单元格分别表示什么。
2. 首行表头标记、列宽 187、跨两列合并（colspan=2）、单元格背景色各自的作用与含义。
3. 列定义、行与单元格之间的包含关系；哪一行是标题行，为什么第二行只有一个单元格却覆盖两列。

只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。

```json
{
  "type": "element",
  "id": "u0e10e54b",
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
      "id": "ube85eaa1",
      "name": "tableHole",
      "attrs": {},
      "children": [
        {
          "type": "element",
          "id": "yfm-table-1-6",
          "name": "table",
          "attrs": {
            "spacing": true,
            "rowHead": "#f0f0f0;#000000",
            "fitWidth": false,
            "colWidths": [
              187,
              187
            ],
            "rowCount": 2,
            "colCount": 2
          },
          "children": [
            {
              "type": "element",
              "id": "yfm-tr-1-1",
              "name": "tr",
              "attrs": {},
              "children": [
                {
                  "type": "element",
                  "id": "yfm-td-1-2",
                  "name": "td",
                  "attrs": {
                    "col": 0
                  },
                  "children": [
                    {
                      "type": "element",
                      "id": "yfm-html-0",
                      "name": "p",
                      "attrs": {},
                      "children": [
                        {
                          "type": "text",
                          "id": "udbb88144",
                          "name": "#text",
                          "attrs": {},
                          "data": "项目"
                        }
                      ]
                    }
                  ]
                },
                {
                  "type": "element",
                  "id": "yfm-td-1-3",
                  "name": "td",
                  "attrs": {
                    "col": 1
                  },
                  "children": [
                    {
                      "type": "element",
                      "id": "u7bc9f108",
                      "name": "p",
                      "attrs": {},
                      "children": [
                        {
                          "type": "text",
                          "id": "uae66fd88",
                          "name": "#text",
                          "attrs": {},
                          "data": "状态"
                        }
                      ]
                    }
                  ]
                }
              ]
            },
            {
              "type": "element",
              "id": "yfm-tr-1-4",
              "name": "tr",
              "attrs": {},
              "children": [
                {
                  "type": "element",
                  "id": "yfm-td-1-5",
                  "name": "td",
                  "attrs": {
                    "cellBgColor": "#f5f5f5",
                    "colSpan": 2,
                    "col": 0
                  },
                  "children": [
                    {
                      "type": "element",
                      "id": "u5040dd33",
                      "name": "p",
                      "attrs": {},
                      "children": [
                        {
                          "type": "text",
                          "id": "uc8940db7",
                          "name": "#text",
                          "attrs": {},
                          "data": "说明"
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
  ]
}
```
