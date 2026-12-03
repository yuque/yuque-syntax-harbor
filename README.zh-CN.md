<div align="center">

<a href="https://www.yuque.com/"><img src="https://avatars.githubusercontent.com/u/34602419?s=200&v=4" width="96" alt="语雀 logo"></a>

<h1>Yuque Syntax Harbor</h1>

面向 AI Agent 的[语雀](https://www.yuque.com/)富文本文档格式横向评测集<br>全面评估读写表达能力、Token 消耗与流式响应延迟。

[背景概览](#背景概览) · [评测维度](#评测维度) · [评测结果](#评测结果) · [快速开始](#快速开始) · [English](./README.md)

</div>

## 背景概览

`yuque-syntax-harbor` 基于 **51 道通用富文档任务**（阅读理解 17 题 · 内容生成与选型 34 题），在 **零样本（无语法说明）** 与 **挂载对等语法规范** 双条件下，横向对比大模型对四种文档表示格式的读写水平与推理开销：

- **`YMD`** —— Markdown 默认 + 受控语义标签，面向 AI 的富文档表示层。
- **`Lake`** —— `lakex-doc` 原生 `text/lake` 持久化标记格式。
- **`JSON`** —— `lakex-doc` 原生 `getDocument('json')` 完整 AST 节点树。
- **`Directive Markdown`** —— CommonMark + GFM + 通用冒号指令（禁用原生 HTML，缺失表达力计入还原度损耗）。

## 评测维度

| 维度 | 评估内容 | 方向 |
| :--- | :--- | :---: |
| **富文本读写能力** | **综合得分**（51 题平均得分与零样本基线）· **阅读理解**（17 题文档理解准确率）· **内容生成**（34 题富文本写作与选型准确率） | 越高越优 ↑ |
| **Token 与响应效率** | **单题 Token 消耗**（动态输入 + 输出 Token）· **响应耗时**（首字可见耗时与完整生成总耗时）· **千次动态读写成本** | 越低越优 ↓ |

## 评测结果

基于 `deepseek/deepseek-chat` 完成 408 轮流式评测（`51 题 × 4 格式 × 2 条件`）。

### 1. 富文本读写能力

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/capability-benchmark.zh-CN-dark.svg" />
  <img src="./docs/assets/capability-benchmark.zh-CN.svg" alt="综合得分与富文本读写准确率" width="100%" />
</picture>

| 格式 | 零样本基线 | 有说明总分 ↑ | 阅读理解 (17 题) | 内容生成 (34 题) | 全项通过 | 理论上限 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`YMD`** | **39.9** | 85.1 | **98.0** | 78.7 | 42 / 51 | 100.0 |
| **`Lake`** | 28.4 | **89.2** | 85.3 | **91.2** | **43 / 51** | 100.0 |
| **`JSON`** | 27.1 | 75.2 | 78.4 | 73.5 | 36 / 51 | 100.0 |
| **`Directive MD`** | 30.7 | 65.4 | 75.5 | 60.3 | 31 / 51 | 76.8 |

### 2. Token 与响应效率

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/efficiency-benchmark.zh-CN-dark.svg" />
  <img src="./docs/assets/efficiency-benchmark.zh-CN.svg" alt="单题 Token 消耗与响应耗时" width="100%" />
</picture>

| 格式 | 单题动态 Token (输入 + 输出) ↓ | 首字可见耗时 ↓ | 平均响应总耗时 ↓ | 千次动态成本 ↓ |
| :--- | :---: | :---: | :---: | :---: |
| **`YMD`** | **331** (`175 + 156` · `1.0×`) | **0.60s** | **1.47s** (`1.0×`) | **¥1.60** (`1.0×`) |
| **`Directive MD`** | 405 (`221 + 184` · `1.2×`) | 0.64s | 1.94s (`1.3×`) | ¥1.91 (`1.2×`) |
| **`Lake`** | 687 (`307 + 380` · `2.1×`) | 0.77s | 2.41s (`1.6×`) | ¥3.65 (`2.3×`) |
| **`JSON`** | 820 (`360 + 460` · `2.5×`) | 0.77s | 2.52s (`1.7×`) | ¥4.40 (`2.8×`) |

## 快速开始

```bash
# 运行全量评测（51 题 × 4 格式 × 2 条件）
python3 scripts/run_syntax_suite.py --env-file .env.ymd --backend local --model deepseek/deepseek-chat --workers 16

# 重新生成双语矢量图表 / 启动本地看板（http://127.0.0.1:8091）
python3 scripts/generate_readme_charts.py
python3 scripts/view_syntax.py --port 8091
```
