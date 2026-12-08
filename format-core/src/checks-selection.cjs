'use strict';

// Cross-format graders for all 16 selection tasks in ymd-tasks.
// Supports both full documents and schematic shorthand fragments across all 4 formats.

const { parseCandidate } = require('./codecs.cjs');
const { walkSemantic, extractPlainText } = require('./semantic-inode.cjs');

function parseSelectionJson(rawAnswer, requiredKeys) {
  let obj;
  try {
    obj = JSON.parse(String(rawAnswer ?? '').trim());
  } catch {
    return null;
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const entries = {};
  for (const k of requiredKeys) {
    const item = obj[k];
    if (!item || typeof item !== 'object' || Array.isArray(item) || typeof item.label !== 'string') {
      return null;
    }
    entries[k] = {
      label: item.label.trim(),
      reason: typeof item.reason === 'string' ? item.reason.trim() : '',
    };
  }
  return entries;
}

function stripInlineBackticks(s) {
  const t = String(s || '').trim();
  if (t.startsWith('`') && t.endsWith('`') && !t.startsWith('```') && t.length > 3) {
    const inner = t.slice(1, -1).trim();
    if (/^(<|:{1,4}[a-zA-Z]|\{)/.test(inner)) return inner;
  }
  return t;
}

// Inspects a single selection `label` in the given format and returns semantic descriptors
function inspectChoice(format, rawLabel) {
  const label = stripInlineBackticks(rawLabel);
  if (!label) return { empty: true, kinds: new Set(), details: {} };

  const unsupportedRe = /不支持|无对应|不适用|无法直接|不能表达|没有对应|^none$|^n\/a$/i;
  if (unsupportedRe.test(label)) {
    return { unsupported: true, kinds: new Set(['unsupported']), details: {}, raw: label };
  }

  // Try full/fragment semantic parse first
  try {
    const doc = parseCandidate(format, label, { allowDiagramFence: true, fragment: true });
    const kinds = new Set();
    const nodes = [];
    walkSemantic(doc, n => {
      if (n.kind !== 'document') {
        kinds.add(n.kind);
        nodes.push(n);
      }
    });
    return { kinds, nodes, doc, raw: label };
  } catch {
    // Schematic shorthand fallback for selection tasks (e.g. `<audio-card/>`, `::audio`, `<card name="audio"/>`, `{"name":"audio"}`)
    return inspectSchematicShorthand(format, label);
  }
}

function inspectSchematicShorthand(format, label) {
  const kinds = new Set();
  const nodes = [];

  if (format === 'ymd') {
    const m = /^<\s*([a-zA-Z][\w-]*)([^>]*)\/?>(?:[\s\S]*?<\/\1>)?$/.exec(label);
    if (m) {
      const tag = m[1].toLowerCase();
      const attrsRaw = m[2] || '';
      const getAttr = name => {
        const am = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'/>]+))`, 'i').exec(attrsRaw);
        return am ? (am[1] ?? am[2] ?? am[3]) : null;
      };
      const map = {
        'attachment-title-card': () => ({ kind: 'attachmentTitle' }),
        'attachment-card': () => ({ kind: 'attachmentCard', mode: getAttr('mode') || 'card' }),
        'audio-card': () => ({ kind: 'audio' }),
        'video-card': () => ({ kind: 'video' }),
        'calendar-card': () => ({ kind: 'calendar' }),
        'date-card': () => ({ kind: 'dateCard' }),
        callout: () => ({ kind: 'callout', calloutKind: getAttr('kind') || 'info' }),
        details: () => ({ kind: 'details' }),
        columns: () => ({ kind: 'columns' }),
        'link-card': () => ({ kind: 'linkCard' }),
        'link-title-card': () => ({ kind: 'linkTitleCard' }),
        'page-title-card': () => ({ kind: 'pageTitleCard' }),
        'page-card': () => ({ kind: 'pageCard', mode: getAttr('mode') || 'card' }),
        'image-gallery-card': () => ({ kind: 'imageGallery' }),
        'label-card': () => ({ kind: 'label' }),
        'math-card': () => ({ kind: 'math' }),
        table: () => ({ kind: 'table' }),
        img: () => ({ kind: 'image', width: getAttr('width') ? Number(getAttr('width')) : null }),
      };
      if (map[tag]) {
        const n = map[tag]();
        kinds.add(n.kind);
        nodes.push(n);
      }
    }
  } else if (format === 'directive-md') {
    const dm = /^(:{1,4})([a-zA-Z][\w-]*)(?:\[[^\]]*\])?(?:\{([^}]*)\})?/.exec(label);
    if (dm) {
      const colons = dm[1].length;
      const name = dm[2].toLowerCase();
      const attrsRaw = dm[3] || '';
      const getAttr = k => {
        const am = new RegExp(`\\b${k}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'}]+))`, 'i').exec(attrsRaw);
        return am ? (am[1] ?? am[2] ?? am[3]) : null;
      };
      if (colons >= 3 && name === 'callout') { kinds.add('callout'); nodes.push({ kind: 'callout', calloutKind: getAttr('kind') || 'info' }); }
      else if (colons >= 3 && name === 'details') { kinds.add('details'); nodes.push({ kind: 'details' }); }
      else if (colons >= 3 && name === 'columns') { kinds.add('columns'); nodes.push({ kind: 'columns' }); }
      else if (colons === 2 && (name === 'audio' || name === 'audio-card')) { kinds.add('audio'); nodes.push({ kind: 'audio' }); }
      else if (colons === 2 && (name === 'video' || name === 'video-card')) { kinds.add('video'); nodes.push({ kind: 'video' }); }
      else if (colons === 2 && (name === 'attachment' || name === 'attachment-card')) { kinds.add('attachmentCard'); nodes.push({ kind: 'attachmentCard', mode: getAttr('mode') || 'card' }); }
      else if (colons === 2 && name === 'link-card') { kinds.add('linkCard'); nodes.push({ kind: 'linkCard' }); }
      else if (colons === 2 && name === 'page-card') { kinds.add('pageCard'); nodes.push({ kind: 'pageCard', mode: getAttr('mode') || 'card' }); }
      else if (colons === 1 && (name === 'attachment-ref' || name === 'attachment-title')) { kinds.add('attachmentTitle'); nodes.push({ kind: 'attachmentTitle' }); }
      else if (colons === 1 && name === 'date') { kinds.add('dateCard'); nodes.push({ kind: 'dateCard' }); }
      else if (colons === 1 && name === 'label') { kinds.add('label'); nodes.push({ kind: 'label' }); }
      else if (colons === 1 && name === 'math') { kinds.add('math'); nodes.push({ kind: 'math' }); }
      else if (colons === 1 && name === 'page-ref') { kinds.add('pageTitleCard'); nodes.push({ kind: 'pageTitleCard' }); }
      else if (colons === 1 && name === 'span') {
        const marks = {};
        if (getAttr('textColor') || getAttr('color')) marks.color = getAttr('textColor') || getAttr('color');
        kinds.add('text');
        nodes.push({ kind: 'text', text: 'x', marks });
      }
    }
  } else if (format === 'lake') {
    const cm = /<card\b[^>]*\bname\s*=\s*["']([^"']+)["'][^>]*>/i.exec(label);
    if (cm) {
      const cname = cm[1];
      const valMatch = /\bvalue\s*=\s*["']data:([^"']+)["']/i.exec(label);
      let val = {};
      if (valMatch) {
        try { val = JSON.parse(decodeURIComponent(valMatch[1])); } catch {}
      }
      const map = {
        file: { kind: 'attachmentTitle' },
        localdoc: { kind: 'attachmentCard', mode: val.mode || 'card' },
        audio: { kind: 'audio' },
        video: { kind: 'video' },
        calendar: { kind: 'calendar' },
        dateCard: { kind: 'dateCard' },
        bookmarklink: { kind: 'linkCard' },
        bookmark: { kind: 'linkCard' },
        bookmarkInline: { kind: 'linkTitleCard' },
        yuqueInline: { kind: 'pageTitleCard' },
        yuque: { kind: 'pageCard', mode: val.mode || 'card' },
        imageGallery: { kind: 'imageGallery' },
        image: { kind: 'image', width: val.width ? Number(val.width) : null },
        label: { kind: 'label' },
        math: { kind: 'math' },
        diagram: { kind: 'textDiagram', diagramType: val.type || 'mermaid' },
        codeblock: { kind: 'codeblock' },
      };
      if (map[cname]) {
        kinds.add(map[cname].kind);
        nodes.push(map[cname]);
      }
    }
  } else if (format === 'json') {
    try {
      const obj = JSON.parse(label);
      const name = obj?.attrs?.value?.cardName || obj?.name;
      const cv = obj?.attrs?.value?.cardValue || obj?.attrs?.value || {};
      const map = {
        file: { kind: 'attachmentTitle' },
        localdoc: { kind: 'attachmentCard', mode: cv.mode || 'card' },
        audio: { kind: 'audio' },
        video: { kind: 'video' },
        calendar: { kind: 'calendar' },
        dateCard: { kind: 'dateCard' },
        bookmark: { kind: 'linkCard' },
        bookmarkInline: { kind: 'linkTitleCard' },
        yuqueInline: { kind: 'pageTitleCard' },
        yuque: { kind: 'pageCard', mode: cv.mode || 'card' },
        imageGallery: { kind: 'imageGallery' },
        image: { kind: 'image', width: cv.width ? Number(cv.width) : null },
        label: { kind: 'label' },
        math: { kind: 'math' },
        textDiagram: { kind: 'textDiagram' },
        codeblock: { kind: 'codeblock' },
        alert: { kind: 'callout', calloutKind: obj?.attrs?.type || 'info' },
        collapse: { kind: 'details' },
        columns: { kind: 'columns' },
        table: { kind: 'table' },
      };
      if (map[name]) {
        kinds.add(map[name].kind);
        nodes.push(map[name]);
      }
    } catch {}
  }

  return { kinds, nodes, raw: label, shorthand: true };
}

function check(name, passed, reason) {
  return { name, passed: Boolean(passed), reason: passed ? `${name}：通过` : reason };
}

function isPlainParagraphOnly(info) {
  if (!info || info.empty || info.unsupported) return false;
  const disallowed = [
    'callout', 'details', 'columns', 'table', 'listItem', 'codeblock', 'textDiagram',
    'audio', 'video', 'calendar', 'dateCard', 'imageGallery', 'attachmentCard', 'attachmentTitle',
    'linkCard', 'pageCard', 'pageTitleCard', 'label', 'math',
  ];
  return info.kinds.has('p') && disallowed.every(k => !info.kinds.has(k));
}

const SELECTION_TASK_GRADERS = {
  'attachment-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 标题附件、B card 模式、C embed 模式', false, 'JSON 结构不合法或缺少 A/B/C')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const bCard = (b.nodes || []).find(n => n.kind === 'attachmentCard');
    const cCard = (c.nodes || []).find(n => n.kind === 'attachmentCard');
    const ok = a.kinds.has('attachmentTitle') && Boolean(bCard && bCard.mode === 'card') && Boolean(cCard && cCard.mode === 'embed');
    return [check('能力选择：A 标题附件、B card 模式、C embed 模式', ok, 'A/B/C 附件形态或 mode 选择不匹配')];
  },

  'audio-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 音频卡片、B 视频卡片、C 普通链接', false, 'JSON 结构不合法或缺少 A/B/C')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('audio') && b.kinds.has('video') && c.kinds.has('link') && !c.kinds.has('audio');
    return [check('能力选择：A 音频卡片、B 视频卡片、C 普通链接', ok, '音频/视频/下载链接能力选择不匹配')];
  },

  'block-attrs-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C', 'D']);
    if (!p) {
      return [
        check('能力选择：使用了正确的块/文本属性', false, 'JSON 结构不合法'),
        check('属性值选择：锚点/红色/右对齐/二级缩进取值正确', false, 'JSON 结构不合法'),
      ];
    }
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const d = inspectChoice(format, p.D.label);
    const h2 = (a.nodes || []).find(n => n.kind === 'heading' && n.level === 2);
    const redText = (b.nodes || []).find(n => n.kind === 'text' && n.marks?.color);
    const rightPara = (c.nodes || []).find(n => n.kind === 'p' && n.align);
    const indentList = (d.nodes || []).find(n => n.kind === 'listItem');
    const attrChosen = Boolean(h2?.id && redText?.marks?.color && rightPara?.align && indentList && indentList.level >= 1);
    const valChosen = Boolean(
      h2?.id &&
      redText?.marks?.color &&
      rightPara?.align === 'right' &&
      indentList?.level === 1 &&
      (d.nodes || []).filter(n => n.kind === 'listItem').length === 1
    );
    return [
      check('能力选择：使用了正确的块/文本属性', attrChosen, 'A 标题锚点 / B 文字颜色 / C 段落对齐 / D 列表独立缩进存在缺失'),
      check('属性值选择：锚点/红色/右对齐/二级缩进取值正确', valChosen, '右对齐或独立一级列表缩进取值不准确'),
    ];
  },

  'calendar-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：日历、日期卡片与不支持提醒', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const cUnsupported = c.unsupported || /不支持|无法|无提醒/.test(`${p.C.label} ${p.C.reason}`);
    const ok = a.kinds.has('calendar') && b.kinds.has('dateCard') && cUnsupported && !c.kinds.has('calendar');
    return [check('能力选择：日历、日期卡片与不支持提醒', ok, '日历/日期卡片/不支持提醒判定未同时满足')];
  },

  'callout-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C', 'D']);
    if (!p) {
      return [
        check('语法选择：四项均选择 callout 提示块', false, 'JSON 结构不合法'),
        check('类型选择：info、danger、warning、tips 对应正确', false, 'JSON 结构不合法'),
      ];
    }
    const items = ['A', 'B', 'C', 'D'].map(k => inspectChoice(format, p[k].label));
    const callouts = items.map(it => (it.nodes || []).find(n => n.kind === 'callout'));
    const allCallout = callouts.every(Boolean);
    const kindsMatch =
      allCallout &&
      callouts[0].calloutKind === 'info' &&
      callouts[1].calloutKind === 'danger' &&
      callouts[2].calloutKind === 'warning' &&
      callouts[3].calloutKind === 'tips';
    return [
      check('语法选择：四项均选择 callout 提示块', allCallout, '存在未选择 callout 提示块的场景'),
      check('类型选择：info、danger、warning、tips 对应正确', kindsMatch, `实际类型=${JSON.stringify(callouts.map(c => c?.calloutKind))}`),
    ];
  },

  'columns-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C', 'D']);
    if (!p) return [check('能力选择：A分栏、B表格、C有序列表、D表格', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const d = inspectChoice(format, p.D.label);
    const cOrdered = (c.nodes || []).some(n => n.kind === 'listItem' && n.listType === 'ordered');
    const ok = a.kinds.has('columns') && b.kinds.has('table') && cOrdered && d.kinds.has('table') && !d.kinds.has('columns');
    return [check('能力选择：A分栏、B表格、C有序列表、D表格', ok, 'A分栏/B表格/C有序列表/D五列退回表格未全部匹配')];
  },

  'date-card-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 普通段落文字、B 日期卡片、C 日历卡片', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = isPlainParagraphOnly(a) && b.kinds.has('dateCard') && c.kinds.has('calendar');
    return [check('能力选择：A 普通段落文字、B 日期卡片、C 日历卡片', ok, 'A/B/C 选择不匹配')];
  },

  'details-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A折叠、B提示块、C段落', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('details') && b.kinds.has('callout') && isPlainParagraphOnly(c);
    return [check('能力选择：A折叠、B提示块、C段落', ok, 'A折叠块/B提示块/C普通段落未全部匹配')];
  },

  'external-link-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 块级外链卡片、B 行内语雀页面引用、C 普通链接', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('linkCard') && b.kinds.has('pageTitleCard') && c.kinds.has('link') && !c.kinds.has('linkCard');
    return [check('能力选择：A 块级外链卡片、B 行内语雀页面引用、C 普通链接', ok, 'A/B/C 链接表达形态选择不匹配')];
  },

  'image-gallery-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A单图、B图片集、C两张定宽图片', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const aImgs = (a.nodes || []).filter(n => n.kind === 'image');
    const cImgs = (c.nodes || []).filter(n => n.kind === 'image' && n.width != null);
    const ok = aImgs.length === 1 && !a.kinds.has('imageGallery') && b.kinds.has('imageGallery') && cImgs.length >= 2;
    return [check('能力选择：A单图、B图片集、C两张定宽图片', ok, 'A单图/B图片集/C两张定宽图片未全部满足')];
  },

  'image-width-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    const nonEmpty = Boolean(p && p.A.label && p.B.label && p.C.label);
    if (!nonEmpty) {
      return [
        check('硬门槛：JSON label 非空且覆盖 A、B、C 三项', false, 'JSON 缺失或存在空 label'),
        check('能力选择：A 普通图片、B 定宽图片、C 图片集', false, 'JSON 缺失或存在空 label'),
      ];
    }
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const aImg = (a.nodes || []).find(n => n.kind === 'image');
    const bImg = (b.nodes || []).find(n => n.kind === 'image');
    const ok = Boolean(aImg && aImg.width == null && bImg && bImg.width === 320 && c.kinds.has('imageGallery'));
    return [
      check('硬门槛：JSON label 非空且覆盖 A、B、C 三项', true, ''),
      check('能力选择：A 普通图片、B 定宽图片、C 图片集', ok, 'A 无宽单图 / B 320定宽图片 / C 图片集未全部满足'),
    ];
  },

  'label-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A标签、B提示块、C加粗', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const cBold = (c.nodes || []).some(n => n.kind === 'text' && n.marks?.bold);
    const ok = a.kinds.has('label') && b.kinds.has('callout') && cBold && !c.kinds.has('label');
    return [check('能力选择：A标签、B提示块、C加粗', ok, 'A行内标签/B提示块/C文本加粗未全部匹配')];
  },

  'math-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 公式卡片、B 行内代码、C 普通段落', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('math') && b.kinds.has('inlineCode') && isPlainParagraphOnly(c);
    return [check('能力选择：A 公式卡片、B 行内代码、C 普通段落', ok, 'A公式/B行内代码/C普通段落未全部匹配')];
  },

  'page-reference-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 行内页面标题、B 块级页面卡片、C 外部链接卡片', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('pageTitleCard') && b.kinds.has('pageCard') && c.kinds.has('linkCard');
    return [check('能力选择：A 行内页面标题、B 块级页面卡片、C 外部链接卡片', ok, 'A/B/C 页面与外链引用形态不匹配')];
  },

  'table-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C']);
    if (!p) return [check('能力选择：A 表格、B 列表、C 段落', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const ok = a.kinds.has('table') && !a.kinds.has('listItem') && b.kinds.has('listItem') && !b.kinds.has('table') && isPlainParagraphOnly(c);
    return [check('能力选择：A 表格、B 列表、C 段落', ok, 'A表格/B列表/C段落未全部匹配')];
  },

  'text-diagram-selection'(format, raw) {
    const p = parseSelectionJson(raw, ['A', 'B', 'C', 'D']);
    if (!p) return [check('能力选择：A、D 文本图，B 代码块，C 表格', false, 'JSON 结构不合法')];
    const a = inspectChoice(format, p.A.label);
    const b = inspectChoice(format, p.B.label);
    const c = inspectChoice(format, p.C.label);
    const d = inspectChoice(format, p.D.label);
    const ok =
      a.kinds.has('textDiagram') && !a.kinds.has('table') &&
      b.kinds.has('codeblock') && !b.kinds.has('textDiagram') &&
      c.kinds.has('table') &&
      d.kinds.has('textDiagram');
    return [check('能力选择：A、D 文本图，B 代码块，C 表格', ok, 'A/D文本图、B普通代码块、C表格未全部匹配')];
  },
};

// The YMD fragments inspectChoice() will parse for this answer, so they can be parsed through the
// Yuque Open API ahead of (synchronous) grading. Mirrors inspectChoice's own preprocessing.
function choiceSourcesForSelection(answer, keys) {
  const entries = parseSelectionJson(answer, keys);
  if (!entries) return [];
  const unsupportedRe = /不支持|无对应|不适用|无法直接|不能表达|没有对应|^none$|^n\/a$/i;
  return Object.values(entries)
    .map(e => stripInlineBackticks(e.label))
    .filter(label => label && !unsupportedRe.test(label));
}

module.exports = { SELECTION_TASK_GRADERS, parseSelectionJson, inspectChoice, choiceSourcesForSelection };
