'use strict';

// Normalizes lakex-doc getDocument('json') raw INode trees into a clean,
// format-independent SemanticDocument tree for cross-format fidelity grading.

const HOLE_NAMES = new Set([
  'hole',
  'alertHole',
  'tableHole',
  'containerHole',
  'rootCardHole',
]);

function normalizeColor(value) {
  if (!value || typeof value !== 'string') return null;
  return value
    .split(',')
    .map(part => part.trim().toLowerCase())
    .filter(Boolean)
    .join(', ');
}

function normalizeDiagramType(raw) {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'puml' || value === 'plantuml') return 'plantuml';
  if (value === 'flow' || value === 'flowchart') return 'flowchart';
  return value;
}

function formatYyyymm(numOrStr) {
  const s = String(numOrStr || '').trim();
  if (/^\d{4}-\d{2}$/.test(s)) return s;
  if (/^\d{6,8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}`;
  return s;
}

function formatYyyymmdd(numOrStr) {
  const s = String(numOrStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  return s;
}

function timestampToDateString(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const ms = Number(value);
  if (!Number.isFinite(ms)) return String(value ?? '');
  // lakex-doc dateCard stores midnight in UTC+8 (e.g. 1794240000000 -> 2026-11-10)
  const shifted = new Date(ms + 8 * 3600 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function extractTextMarks(attrs = {}) {
  const marks = {};
  if (attrs.bold) marks.bold = true;
  if (attrs.italic) marks.italic = true;
  if (attrs.underline) marks.underline = true;
  if (attrs.strikethrough) marks.strikethrough = true;
  if (attrs.sup) marks.sup = true;
  if (attrs.sub) marks.sub = true;
  const color = normalizeColor(attrs.color || attrs.textColor);
  if (color) marks.color = color;
  const bgColor = normalizeColor(attrs.bgColor || attrs.backgroundColor);
  if (bgColor) marks.bgColor = bgColor;
  return marks;
}

function marksEqual(a = {}, b = {}) {
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length) return false;
  return ka.every((k, i) => k === kb[i] && a[k] === b[k]);
}

function mergeAdjacentTextNodes(nodes) {
  const out = [];
  for (const node of nodes) {
    const prev = out[out.length - 1];
    if (node.kind === 'text' && prev && prev.kind === 'text' && marksEqual(prev.marks, node.marks)) {
      prev.text += node.text;
    } else {
      out.push(node);
    }
  }
  return out;
}

function normalizeCard(node) {
  const attrs = node.attrs || {};
  const val = attrs.value || {};
  const cardType = attrs.cardType || node.cardType || 'block';
  const name = node.name;

  if (name === 'hr') {
    return { kind: 'hr' };
  }
  if (name === 'codeblock') {
    return {
      kind: 'codeblock',
      language: String(val.mode || val.language || '').toLowerCase(),
      code: String(val.code ?? ''),
    };
  }
  if (name === 'textDiagram' || name === 'diagram') {
    return {
      kind: 'textDiagram',
      diagramType: normalizeDiagramType(val.type),
      code: String(val.code ?? ''),
    };
  }
  if (name === 'image') {
    return {
      kind: 'image',
      src: String(val.src ?? ''),
      alt: String(val.alt ?? ''),
      title: String(val.title ?? ''),
      width: val.width != null && val.width !== '' ? Number(val.width) : null,
    };
  }
  if (name === 'file') {
    return {
      kind: 'attachmentTitle',
      src: String(val.src ?? ''),
      name: String(val.name ?? ''),
      size: val.size != null ? Number(val.size) : null,
      ext: String(val.ext ?? ''),
      inline: cardType === 'inline',
    };
  }
  if (name === 'localdoc') {
    return {
      kind: 'attachmentCard',
      src: String(val.src ?? ''),
      name: String(val.name ?? ''),
      size: val.size != null ? Number(val.size) : null,
      ext: String(val.ext ?? ''),
      mode: String(val.mode || 'card'),
      block: cardType === 'block',
    };
  }
  if (name === 'audio') {
    const info = val.audioInfo || {};
    return {
      kind: 'audio',
      src: String(info.id ?? val.audioId ?? val.src ?? ''),
      name: String(info.fileName ?? val.fileName ?? val.name ?? ''),
      size: (info.fileSize ?? val.fileSize ?? val.size) != null ? Number(info.fileSize ?? val.fileSize ?? val.size) : null,
      block: cardType === 'block',
    };
  }
  if (name === 'video') {
    const rawVid = val.videoId ?? val.src ?? '';
    const src = rawVid && !String(rawVid).includes('://') ? `video://${rawVid}` : String(rawVid);
    return {
      kind: 'video',
      src,
      name: String(val.name ?? ''),
      size: val.size != null ? Number(val.size) : null,
      block: cardType === 'block',
    };
  }
  if (name === 'calendar') {
    const events = [];
    const schedules = val.schedules || {};
    for (const dayKey of Object.keys(schedules).sort()) {
      for (const ev of schedules[dayKey] || []) {
        events.push({
          start: formatYyyymmdd(ev.start),
          end: formatYyyymmdd(ev.end),
          title: String(ev.title ?? ''),
          colorIndex: ev.colorIndex != null ? Number(ev.colorIndex) : null,
        });
      }
    }
    return {
      kind: 'calendar',
      currentDate: formatYyyymm(val.currentDate),
      colorIndex: val.colorIndex != null ? Number(val.colorIndex) : null,
      events,
    };
  }
  if (name === 'dateCard') {
    return {
      kind: 'dateCard',
      date: timestampToDateString(val.date),
      inline: cardType === 'inline',
    };
  }
  if (name === 'label') {
    return {
      kind: 'label',
      label: String(val.label ?? ''),
      colorIndex: val.colorIndex != null ? Number(val.colorIndex) : null,
      inline: cardType === 'inline',
    };
  }
  if (name === 'math') {
    return {
      kind: 'math',
      code: String(val.code ?? ''),
      inline: cardType === 'inline',
    };
  }
  if (name === 'bookmarkInline') {
    return {
      kind: 'linkTitleCard',
      src: String(val.src ?? val.detail?.url ?? ''),
      title: String(val.detail?.title ?? val.title ?? ''),
      inline: true,
    };
  }
  if (name === 'bookmark' || name === 'bookmarklink') {
    return {
      kind: 'linkCard',
      src: String(val.src ?? val.detail?.url ?? ''),
      title: String(val.detail?.title ?? val.title ?? ''),
      block: cardType === 'block',
    };
  }

  // Fallback card wrapper (`inline` or `block` with `val.cardName` & `val.cardValue`)
  // Unwrap nested fallback envelopes produced when setDocument('json') roundtrips a fallback card
  let fallbackName = val.cardName || name;
  let cv = val.cardValue || val;
  while ((fallbackName === 'inline' || fallbackName === 'block') && cv && typeof cv === 'object' && cv.cardName) {
    fallbackName = cv.cardName;
    cv = cv.cardValue || cv;
  }
  if (fallbackName === 'yuqueInline') {
    return {
      kind: 'pageTitleCard',
      src: String(cv.src ?? cv.detail?.url ?? ''),
      title: String(cv.detail?.title ?? cv.title ?? ''),
      inline: true,
    };
  }
  if (fallbackName === 'yuque') {
    return {
      kind: 'pageCard',
      src: String(cv.src ?? cv.detail?.url ?? ''),
      title: String(cv.detail?.title ?? cv.title ?? ''),
      mode: String(cv.mode || 'card'),
      block: true,
    };
  }
  if (fallbackName === 'imageGallery') {
    const rawItems = cv.imageList || cv.items || [];
    return {
      kind: 'imageGallery',
      showType: String(cv.showType || 'carousel'),
      items: rawItems.map(it => ({
        src: String(it.src ?? it.original?.url ?? ''),
        title: String(it.title ?? it.name ?? ''),
        link: it.link ? String(it.link) : null,
      })),
    };
  }

  return {
    kind: 'unknownCard',
    cardName: fallbackName,
    cardType,
    value: cv,
  };
}

function normalizeNodeList(rawNodes = []) {
  const result = [];
  for (const node of rawNodes) {
    if (!node || typeof node !== 'object') continue;
    if (HOLE_NAMES.has(node.name)) {
      result.push(...normalizeNodeList(node.children || []));
      continue;
    }
    if (node.type === 'text' || node.name === '#text') {
      const text = String(node.data ?? '');
      if (text.length > 0) {
        result.push({
          kind: 'text',
          text,
          marks: extractTextMarks(node.attrs || {}),
        });
      }
      continue;
    }
    if (node.type === 'card') {
      result.push(normalizeCard(node));
      continue;
    }

    const attrs = node.attrs || {};
    const name = node.name;
    if (/^h[1-6]$/.test(name)) {
      const h = {
        kind: 'heading',
        level: Number(name.slice(1)),
        children: mergeAdjacentTextNodes(normalizeNodeList(node.children || [])),
      };
      if (node.id && !/^u[0-9a-f]{8}/.test(node.id) && !/^yfm-h[1-6]-/.test(node.id)) {
        h.id = String(node.id);
      } else if (attrs.id) {
        h.id = String(attrs.id);
      }
      if (attrs.alignment) h.align = String(attrs.alignment);
      if (attrs.textIndent || attrs.indent) h.indent = true;
      result.push(h);
      continue;
    }
    if (name === 'p') {
      const p = {
        kind: 'p',
        children: mergeAdjacentTextNodes(normalizeNodeList(node.children || [])),
      };
      if (attrs.alignment) p.align = String(attrs.alignment);
      if (attrs.textIndent || attrs.indent) p.indent = true;
      result.push(p);
      continue;
    }
    if (name === 'uli' || name === 'oli' || name === 'tli') {
      const item = {
        kind: 'listItem',
        listType: name === 'oli' ? 'ordered' : name === 'tli' ? 'task' : 'unordered',
        level: Number(attrs.level ?? 0),
        children: mergeAdjacentTextNodes(normalizeNodeList(node.children || [])),
      };
      if (attrs.alignment) item.align = String(attrs.alignment);
      if (name === 'tli') item.checked = Boolean(attrs.checked);
      result.push(item);
      continue;
    }
    if (name === 'quote') {
      result.push({
        kind: 'quote',
        children: normalizeNodeList(node.children || []),
      });
      continue;
    }
    if (name === 'alert') {
      result.push({
        kind: 'callout',
        calloutKind: String(attrs.type || 'info'),
        children: normalizeNodeList(node.children || []),
      });
      continue;
    }
    if (name === 'collapse') {
      const rawChildren = node.children || [];
      const summaryNode = rawChildren.find(c => c.name === 'summary');
      const bodyNodes = rawChildren.filter(c => c !== summaryNode);
      result.push({
        kind: 'details',
        summary: summaryNode ? mergeAdjacentTextNodes(normalizeNodeList(summaryNode.children || [])) : [],
        children: normalizeNodeList(bodyNodes),
      });
      continue;
    }
    if (name === 'columns') {
      const cols = (node.children || [])
        .filter(c => c.name === 'column')
        .map(c => ({
          kind: 'column',
          children: normalizeNodeList(c.children || []),
        }));
      result.push({
        kind: 'columns',
        columns: cols,
      });
      continue;
    }
    if (name === 'table') {
      const rows = (node.children || [])
        .filter(r => r.name === 'tr')
        .map(r => ({
          cells: (r.children || [])
            .filter(td => td.name === 'td')
            .map(td => ({
              colSpan: Number(td.attrs?.colSpan ?? td.attrs?.colspan ?? 1),
              rowSpan: Number(td.attrs?.rowSpan ?? td.attrs?.rowspan ?? 1),
              bgColor: normalizeColor(td.attrs?.cellBgColor ?? td.attrs?.backgroundColor),
              children: normalizeNodeList(td.children || []),
            })),
        }));
      result.push({
        kind: 'table',
        colWidths: Array.isArray(attrs.colWidths) ? attrs.colWidths.map(Number) : [],
        rowHead: Boolean(attrs.rowHead),
        rows,
      });
      continue;
    }
    if (name === 'code') {
      result.push({
        kind: 'inlineCode',
        text: extractPlainText({ children: normalizeNodeList(node.children || []) }),
      });
      continue;
    }
    if (name === 'link') {
      result.push({
        kind: 'link',
        href: String(attrs.src ?? attrs.href ?? ''),
        children: mergeAdjacentTextNodes(normalizeNodeList(node.children || [])),
      });
      continue;
    }

    result.push({
      kind: 'element',
      name,
      attrs,
      children: normalizeNodeList(node.children || []),
    });
  }
  return result;
}

function normalizeSemanticINode(rawRoot) {
  if (!rawRoot || typeof rawRoot !== 'object') {
    return { kind: 'document', children: [] };
  }
  const children = rawRoot.name === '#root' ? rawRoot.children || [] : [rawRoot];
  return {
    kind: 'document',
    children: normalizeNodeList(children),
  };
}

function walkSemantic(node, visitor, parent = null) {
  if (!node || typeof node !== 'object') return;
  visitor(node, parent);
  if (Array.isArray(node.summary)) {
    for (const s of node.summary) walkSemantic(s, visitor, node);
  }
  if (Array.isArray(node.children)) {
    for (const c of node.children) walkSemantic(c, visitor, node);
  }
  if (Array.isArray(node.columns)) {
    for (const col of node.columns) walkSemantic(col, visitor, node);
  }
  if (Array.isArray(node.rows)) {
    for (const row of node.rows) {
      for (const cell of row.cells || []) {
        for (const c of cell.children || []) walkSemantic(c, visitor, cell);
      }
    }
  }
}

function findAllKind(doc, kind) {
  const matches = [];
  walkSemantic(doc, node => {
    if (node.kind === kind) matches.push(node);
  });
  return matches;
}

function extractPlainText(node) {
  const chunks = [];
  walkSemantic(node, item => {
    if (item.kind === 'text') chunks.push(item.text);
    else if (item.kind === 'inlineCode') chunks.push(item.text);
    else if (item.kind === 'label') chunks.push(item.label);
  });
  return chunks.join('');
}

module.exports = {
  normalizeSemanticINode,
  normalizeColor,
  normalizeDiagramType,
  walkSemantic,
  findAllKind,
  extractPlainText,
  marksEqual,
  mergeAdjacentTextNodes,
};
