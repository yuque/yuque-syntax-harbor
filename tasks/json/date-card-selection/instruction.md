针对下列场景使用合适的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 进行表达。

A. 正文中一句“计划 12 月 1 日上线”。
B. 需要突出显示并统一格式的单个日期。
C. 需要展示整月安排的排期表。

只输出一个 JSON 对象，以 A、B、C 为键；每项包含 label（所选 lakex-doc JSON 源码（label 中可填写完整的 #root 文档 JSON 字符串或单个对应的元素/卡片节点 JSON 字符串；若不支持某能力请写明“当前不支持...”））和 reason（选择理由）两个字符串字段。不要添加 JSON 之外的文字或代码围栏。
