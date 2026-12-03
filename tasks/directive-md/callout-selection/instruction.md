针对下列场景使用合适的 Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签） 进行表达。

A. 一条普通的使用建议。
B. 会导致数据丢失的操作。
C. 发布会前的注意事项。
D. 一个提升效率的小技巧。

只输出一个 JSON 对象，以 A、B、C、D 为键；每项包含 label（所选 Directive Markdown 源码（严禁使用原生 HTML 标签；若该格式语法确实不支持某项专用组件或提醒能力，请在 label 中直接写明“当前格式不支持...”））和 reason（选择理由）两个字符串字段。不要添加 JSON 之外的文字或代码围栏。
