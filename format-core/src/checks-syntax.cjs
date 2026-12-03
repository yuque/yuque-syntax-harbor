'use strict';

// Unified Semantic INode dimension graders for all 18 write tasks in ymd-tasks.
// Evaluates parsed SemanticDocument trees identically across YMD, Directive-MD, JSON, and Lake.

const { findAllKind, extractPlainText, walkSemantic } = require('./semantic-inode.cjs');

function check(name, passed, reason, evidence) {
  return {
    name,
    passed: Boolean(passed),
    reason: passed ? `${name}：通过` : reason,
    ...(evidence !== undefined ? { evidence } : {}),
  };
}

const SYNTAX_TASK_GRADERS = {
  'attachment-title-syntax'(doc) {
    const cards = findAllKind(doc, 'attachmentTitle');
    const c = cards[0];
    const pList = findAllKind(doc, 'p');
    const inParagraph = pList.some(p => (p.children || []).some(ch => ch.kind === 'attachmentTitle'));
    return [
      check('行内标题附件组件且嵌于段落中', Boolean(c && c.inline && inParagraph), '未生成嵌在段落中的行内附件标题组件'),
      check('地址：src="https://example.com/report.pdf"', c?.src === 'https://example.com/report.pdf', `实际 src=${c?.src ?? '无'}`),
      check('文件名：name="report.pdf"', c?.name === 'report.pdf', `实际 name=${c?.name ?? '无'}`),
      check('大小：size=3564106', c?.size === 3564106, `实际 size=${c?.size ?? '无'}`),
      check('扩展名：ext="pdf"', c?.ext === 'pdf', `实际 ext=${c?.ext ?? '无'}`),
    ];
  },

  'audio-card-syntax'(doc) {
    const cards = findAllKind(doc, 'audio');
    const c = cards[0];
    const topLevel = (doc.children || []).some(ch => ch.kind === 'audio');
    return [
      check('音频卡片组件生成', Boolean(c), '未解析出音频卡片组件'),
      check('位置：块级音频卡片独占块级位置', Boolean(c && c.block && topLevel), '音频卡片未作为独立块级节点存在'),
      check('地址：src="audio_inputs/2026/sample.wav"', c?.src === 'audio_inputs/2026/sample.wav', `实际 src=${c?.src ?? '无'}`),
      check('文件名：name="sample-audio.wav"', c?.name === 'sample-audio.wav', `实际 name=${c?.name ?? '无'}`),
      check('大小：size=441233', c?.size === 441233, `实际 size=${c?.size ?? '无'}`),
    ];
  },

  'block-attrs-syntax'(doc) {
    const headings = findAllKind(doc, 'heading').filter(h => h.level === 2);
    const paras = findAllKind(doc, 'p');
    const lists = findAllKind(doc, 'listItem');
    const h2 = headings.find(h => extractPlainText(h).includes('背景')) || headings[0];
    const p = paras.find(x => extractPlainText(x).includes('这是正文第一段')) || paras[0];
    const li = lists.find(x => extractPlainText(x).includes('独立缩进的列表项')) || lists[0];
    const baseOk = Boolean(
      h2 && extractPlainText(h2).trim() === '背景' &&
      p && extractPlainText(p).includes('这是正文第一段') &&
      li && extractPlainText(li).includes('独立缩进的列表项')
    );
    return [
      check('基础结构与正文：包含二级标题“背景”、段落与列表项正文', baseOk, '标题、段落或列表项基础结构/文字缺失'),
      check('锚点：二级标题 id="sec-1"', h2?.id === 'sec-1', `实际标题 id=${h2?.id ?? '无'}`),
      check('对齐：二级标题居中对齐 (center)', h2?.align === 'center', `实际标题 align=${h2?.align ?? '无'}`),
      check('首行缩进：段落开启首行缩进 (2em)', Boolean(p?.indent), '段落未保留首行缩进属性'),
      check('列表独立缩进：列表项无父项独立缩进一级 (level=1)', li?.level === 1 && lists.length === 1, `实际列表 level=${li?.level ?? '无'}`),
    ];
  },

  'calendar-syntax'(doc) {
    const cals = findAllKind(doc, 'calendar');
    const cal = cals[0];
    const ev = cal?.events?.[0];
    const fullText = extractPlainText(doc);
    const textPreserved = Boolean(
      (cal && cal.currentDate === '2026-11' && ev?.title === '评测集评审') ||
      (fullText.includes('2026-11') && fullText.includes('评测集评审') && fullText.includes('2026-11-10'))
    );
    return [
      check('基础日程信息保留（2026-11、2026-11-10、评测集评审）', textPreserved, '月份、日期或日程标题文字缺失'),
      check('日历容器组件且展示月份 currentDate="2026-11"', Boolean(cal && cal.currentDate === '2026-11'), '未使用日历卡片容器或月份非 2026-11'),
      check('结构化日程子项：title="评测集评审" 且 start/end="2026-11-10"', Boolean(ev && ev.title === '评测集评审' && ev.start === '2026-11-10' && ev.end === '2026-11-10'), '缺少结构化日程事件或起止日期不匹配'),
      check('主题配色：日历卡片 colorIndex=0（蓝色）', cal?.colorIndex === 0, `实际 colorIndex=${cal?.colorIndex ?? '无'}`),
    ];
  },

  'callout-syntax'(doc) {
    const callouts = findAllKind(doc, 'callout');
    const c = callouts[0];
    const validKinds = new Set(['info', 'warning', 'success', 'danger', 'tips']);
    const text = c ? extractPlainText(c) : '';
    return [
      check('提示块容器结构生成', Boolean(c), '未生成 callout/alert 提示块容器'),
      check('类型属性：显式指定有效 kind（info/warning/success/danger/tips）', Boolean(c && validKinds.has(c.calloutKind)), `实际 kind=${c?.calloutKind ?? '无'}`),
      check('正文归属：提示块内部保留“发布会前请冻结代码”', Boolean(c && text.includes('发布会前请冻结代码')), '提示块内部缺少要求的正文'),
    ];
  },

  'columns-syntax'(doc) {
    const colsList = findAllKind(doc, 'columns');
    const colsNode = colsList[0];
    const twoCols = colsNode?.columns?.length === 2;
    const leftText = twoCols ? extractPlainText(colsNode.columns[0]) : '';
    const rightText = twoCols ? extractPlainText(colsNode.columns[1]) : '';
    const contentOk =
      leftText.includes('优点') && leftText.includes('上手快') && leftText.includes('文档全') &&
      rightText.includes('缺点') && rightText.includes('定制少') && rightText.includes('生态新');
    return [
      check('分栏容器结构生成', Boolean(colsNode), '未生成 columns 分栏容器'),
      check('栏数：恰好包含两个并列分栏 (2 columns)', Boolean(twoCols), `实际栏数=${colsNode?.columns?.length ?? 0}`),
      check('各栏内容：左栏“优点（上手快、文档全）”，右栏“缺点（定制少、生态新）”', contentOk, '左右分栏标题或要点内容不完整'),
    ];
  },

  'date-card-syntax'(doc) {
    const cards = findAllKind(doc, 'dateCard');
    const c = cards[0];
    const pList = findAllKind(doc, 'p');
    const inPara = pList.some(p => (p.children || []).some(ch => ch.kind === 'dateCard'));
    return [
      check('行内日期卡片嵌在句子中', Boolean(c && c.inline && inPara), '未在段落句子中生成行内日期卡片'),
      check('日期值：date="2026-11-10"', c?.date === '2026-11-10', `实际 date=${c?.date ?? '无'}`),
    ];
  },

  'details-syntax'(doc) {
    const list = findAllKind(doc, 'details');
    const d = list[0];
    const sumText = d ? extractPlainText({ children: d.summary }).trim() : '';
    const bodyText = d ? extractPlainText({ children: d.children }) : '';
    return [
      check('折叠块容器与摘要槽位结构生成', Boolean(d && d.summary && d.summary.length > 0), '未生成包含摘要的折叠块结构'),
      check('摘要文字为“查看完整日志”', sumText === '查看完整日志', `实际摘要=${sumText || '无'}`),
      check('折叠正文包含三行日志且不混入摘要', bodyText.includes('第一行日志') && bodyText.includes('第二行日志') && bodyText.includes('第三行日志') && !sumText.includes('第一行日志'), '折叠块正文不完整或混入摘要'),
    ];
  },

  'external-link-syntax'(doc) {
    const cards = findAllKind(doc, 'linkCard');
    const c = cards[0];
    const topLevel = (doc.children || []).some(ch => ch.kind === 'linkCard');
    return [
      check('外链块级卡片组件生成', Boolean(c), '未生成外链卡片组件'),
      check('位置：作为独立块级卡片展示', Boolean(c && c.block && topLevel), '外链卡片未独占块级位置'),
      check('地址：src="https://example.com/release"', c?.src === 'https://example.com/release', `实际 src=${c?.src ?? '无'}`),
      check('标题：title="发布说明"', c?.title === '发布说明', `实际 title=${c?.title ?? '无'}`),
    ];
  },

  'image-gallery-syntax'(doc) {
    const gals = findAllKind(doc, 'imageGallery');
    const g = gals[0];
    const fallbackImgs = findAllKind(doc, 'image');
    const items = g ? g.items : fallbackImgs;
    const urlsOk =
      items.length === 3 &&
      items[0]?.src === 'https://example.com/a.jpg' &&
      items[1]?.src === 'https://example.com/b.jpg' &&
      items[2]?.src === 'https://example.com/c.jpg';
    const titlesOk =
      items.length === 3 &&
      items[0]?.title === '开幕' &&
      items[1]?.title === '分享' &&
      items[2]?.title === '合影';
    return [
      check('三张图片地址与顺序正确 (a.jpg / b.jpg / c.jpg)', urlsOk, '三张图片地址或数量不匹配'),
      check('三张图片标题对应“开幕”“分享”“合影”', titlesOk, '三张图片标题缺失或不匹配'),
      check('图集容器组件生成且包含 3 个子图项', Boolean(g && g.items.length === 3), '未使用图片集卡片容器（如降级为普通独立图片）'),
      check('轮播模式：showType="carousel"', g?.showType === 'carousel', `实际 showType=${g?.showType ?? '无'}`),
    ];
  },

  'image-width-syntax'(doc) {
    const imgs = findAllKind(doc, 'image');
    const img = imgs[0];
    return [
      check('仅插入单张图片组件', imgs.length === 1, `实际图片数量=${imgs.length}`),
      check('地址：src="https://example.com/login.png"', img?.src === 'https://example.com/login.png', `实际 src=${img?.src ?? '无'}`),
      check('替代文本：独立字段 alt="登录页"', img?.alt === '登录页', `实际 alt=${img?.alt ?? '无'}`),
      check('标题：独立字段 title="新版登录页"', img?.title === '新版登录页', `实际 title=${img?.title ?? '无'}`),
      check('固定宽度：width=320', img?.width === 320, `实际 width=${img?.width ?? '无（格式未保留像素宽度）'}`),
    ];
  },

  'label-syntax'(doc) {
    const labels = findAllKind(doc, 'label');
    const lb = labels[0];
    const paras = findAllKind(doc, 'p');
    const p = paras.find(x => (x.children || []).some(c => c.kind === 'label'));
    const fullText = p ? extractPlainText(p).trim() : '';
    const embeddedOk = Boolean(lb && p && fullText === '本次发布新增标签。');
    const validIndex = lb && Number.isInteger(lb.colorIndex) && lb.colorIndex >= 0 && lb.colorIndex <= 5;
    return [
      check('行内标签 label="新增" 嵌在“本次发布”与“标签。”之间', embeddedOk && lb?.label === '新增', `实际段落还原文本=${fullText || '无'}`),
      check('色板取值合法：colorIndex 为 0~5 整数', Boolean(validIndex), `实际 colorIndex=${lb?.colorIndex ?? '无'}`),
      check('黄色配色：colorIndex=1', lb?.colorIndex === 1, `实际 colorIndex=${lb?.colorIndex ?? '无'}`),
    ];
  },

  'math-card-syntax'(doc) {
    const maths = findAllKind(doc, 'math');
    const m = maths[0];
    const inPara = findAllKind(doc, 'p').some(p => (p.children || []).some(c => c.kind === 'math'));
    return [
      check('行内数学公式组件嵌在句子中', Boolean(m && m.inline && inPara), '未生成嵌在段落句子中的行内公式卡片'),
      check('LaTeX 源码：code="\\sum_{i=0}^n i^2"', m?.code === '\\sum_{i=0}^n i^2', `实际 code=${m?.code ?? '无'}`),
    ];
  },

  'page-title-syntax'(doc) {
    const cards = findAllKind(doc, 'pageTitleCard');
    const c = cards[0];
    const inPara = findAllKind(doc, 'p').some(p => (p.children || []).some(ch => ch.kind === 'pageTitleCard'));
    return [
      check('行内语雀页面标题引用嵌在句子中', Boolean(c && c.inline && inPara), '未生成嵌在段落中的行内语雀页面引用组件'),
      check('地址：src="https://www.yuque.com/team/repo/doc-a"', c?.src === 'https://www.yuque.com/team/repo/doc-a', `实际 src=${c?.src ?? '无'}`),
      check('标题：title="操作指南"', c?.title === '操作指南', `实际 title=${c?.title ?? '无'}`),
    ];
  },

  'table-syntax'(doc) {
    const tables = findAllKind(doc, 'table');
    const t = tables[0];
    const r0 = t?.rows?.[0];
    const r1 = t?.rows?.[1];
    const c00Text = r0?.cells?.[0] ? extractPlainText({ children: r0.cells[0].children }).trim() : '';
    const c10Text = r1?.cells?.[0] ? extractPlainText({ children: r1.cells[0].children }).trim() : '';
    const c11Text = r1?.cells?.[1] ? extractPlainText({ children: r1.cells[1].children }).trim() : '';
    const baseTextOk = Boolean(t && t.rows.length === 2 && c00Text === '合并单元格' && c10Text === 'a' && c11Text === 'b');
    const widthsOk = Boolean(t && t.colWidths.length === 2 && t.colWidths[0] === 187 && t.colWidths[1] === 187);
    const colspanOk = Boolean(r0 && r0.cells.length === 1 && r0.cells[0].colSpan === 2);
    const bgOk = r0?.cells?.[0]?.bgColor === '#f5f5f5';
    return [
      check('基础两行表格结构与单元格文字（合并单元格 / a / b）', baseTextOk, '表格行数或单元格正文不匹配'),
      check('列宽定义：两列宽度均为 187 像素', widthsOk, `实际 colWidths=${JSON.stringify(t?.colWidths ?? [])}`),
      check('跨列合并：首行首格 colSpan=2', colspanOk, `实际首行单元格数=${r0?.cells?.length ?? 0}, colSpan=${r0?.cells?.[0]?.colSpan ?? 1}`),
      check('单元格底色：首行首格背景色 #f5f5f5', bgOk, `实际背景色=${r0?.cells?.[0]?.bgColor ?? '无'}`),
    ];
  },

  'text-attrs-gradient'(doc) {
    const texts = [];
    walkSemantic(doc, n => {
      if (n.kind === 'text') texts.push(n);
    });
    const target = texts.find(t => t.text.includes('让知识流动起来'));
    const color = target?.marks?.color || '';
    const parts = color.split(',').map(s => s.trim());
    const gradientOk = Boolean(
      target &&
      target.text.trim() === '让知识流动起来' &&
      parts.length === 2 &&
      parts[0] === '#1677ff' &&
      parts[1] === '#ff77ff'
    );
    return [
      check('双色连续文字渐变：同一文本节点携带 #1677ff, #ff77ff', gradientOk, `实际文本与颜色=${JSON.stringify({ text: target?.text, color })}`),
    ];
  },

  'text-attrs-syntax'(doc) {
    const paras = findAllKind(doc, 'p');
    const p = paras.find(x => extractPlainText(x).includes('恢复编辑')) || paras[0];
    const pText = p ? extractPlainText(p).trim() : '';
    const targetRun = p?.children?.find(c => c.kind === 'text' && c.text === '今天 18:00');
    const otherRunsClean = p
      ? p.children
          .filter(c => c !== targetRun && c.kind === 'text')
          .every(c => Object.keys(c.marks || {}).length === 0)
      : false;
    return [
      check('正文与作用范围：仅“今天 18:00”带样式，前后文字无污染', Boolean(targetRun && otherRunsClean && pText === '文档将在今天 18:00恢复编辑。' || (targetRun && otherRunsClean && pText === '文档将在今天 18:00 恢复编辑。')), `实际段落=${pText}`),
      check('下划线属性：underline=true', Boolean(targetRun?.marks?.underline), '缺少下划线样式'),
      check('文字颜色：color="#1677ff"', targetRun?.marks?.color === '#1677ff', `实际文字色=${targetRun?.marks?.color ?? '无'}`),
      check('背景颜色：bgColor="#fff566"', targetRun?.marks?.bgColor === '#fff566', `实际背景色=${targetRun?.marks?.bgColor ?? '无'}`),
    ];
  },

  'text-diagram-syntax'(doc) {
    const diagrams = findAllKind(doc, 'textDiagram');
    const d = diagrams[0];
    const allowed = new Set(['mermaid', 'plantuml', 'flowchart', 'graphviz']);
    return [
      check('文本绘图组件生成且语言为 mermaid/plantuml/flowchart/graphviz 之一', Boolean(d && allowed.has(d.diagramType) && d.code.trim().length > 0), `实际解析结果=${d ? d.diagramType : '非文本图组件'}`),
    ];
  },
};

module.exports = { SYNTAX_TASK_GRADERS };
