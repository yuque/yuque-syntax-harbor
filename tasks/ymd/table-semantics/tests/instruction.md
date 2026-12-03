阅读下面的 Yuque Markdown，说明：
1. `table`、`colgroup`、`col`、`tr`、`td` 分别表示什么。
2. `rowHead`、`width`、`colspan`、`backgroundColor` 的作用，以及示例中各属性的含义。
3. 列定义、行和单元格之间的包含关系；哪一行是标题行，为什么第二行只有一个 `td`。

只解释语法，不需要分析单元格文字内容。

```html
<table rowHead="true">
<colgroup>
<col width="187" />
<col width="187" />
</colgroup>
<tr>
<td>项目</td>
<td>状态</td>
</tr>
<tr>
<td colspan="2" backgroundColor="#f5f5f5">说明</td>
</tr>
</table>
```
