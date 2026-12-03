针对下列场景使用合适的 语雀编辑器原生 JSON（lakex-doc getDocument('json') 顶层 #root 完整节点结构） 进行表达。

A. 一段很长的报错日志，多数读者不需要看到。
B. 一条必须让读者看到的风险警告。
C. 一段普通的产品介绍。

只输出一个 JSON 对象，以 A、B、C 为键；每项包含 label（所选 lakex-doc JSON 源码（label 中可填写完整的 #root 文档 JSON 字符串或单个对应的元素/卡片节点 JSON 字符串；若不支持某能力请写明“当前不支持...”））和 reason（选择理由）两个字符串字段。不要添加 JSON 之外的文字或代码围栏。
