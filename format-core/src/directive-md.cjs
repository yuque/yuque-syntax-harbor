'use strict';

// Directive Markdown (CommonMark + GFM + Generic Directives `:::`/`::`/`:`)
// bidirectional codec to/from SemanticDocument.
// Strictly forbids raw HTML tags so models cannot bypass Markdown limitations.

const { unified } = require('unified');
const remarkParse = require('remark-parse').default;
const remarkGfm = require('remark-gfm').default;
const remarkDirective = require('remark-directive').default;
const {
  normalizeColor,
  normalizeDiagramType,
  mergeAdjacentTextNodes,
  extractPlainText,
} = require('./semantic-inode.cjs');

class DirectiveSyntaxError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DirectiveSyntaxError';
    this.code = code;
  }
}

const DIAGRAM_LANGS = new Set(['mermaid', 'plantuml', 'puml', 'flowchart', 'flow', 'graphviz']);

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkDirective);

function hasOuterCodeFence(source, allowDiagramFence = false) {
  const trimmed = String(source || '').trim();
  if (!trimmed.startsWith('```') && !trimmed.startsWith('~~~')) return false;
  const fenceChar = trimmed[0];
  const openMatch = new RegExp(`^(${fenceChar}{3,})([^\\n]*)\\n([\\s\\S]*?)\\n\\1\\s*$`).exec(trimmed);
  if (!openMatch) return false;
  const lang = openMatch[2].trim().toLowerCase();
  const inner = openMatch[3];
  if (inner.includes(openMatch[1])) return false;
  if (allowDiagramFence && DIAGRAM_LANGS.has(lang)) return false;
  return true;
}

function assertNoRawHtmlOrUnclosedDirectives(mdast, rawSource) {
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'html') {
      const raw = String(node.value || '').trim();
      if (raw && !raw.startsWith('<!--')) {
        throw new DirectiveSyntaxError(
          'RAW_HTML_FORBIDDEN',
          `Directive Markdown 禁止使用原生 HTML 标签: ${raw.slice(0, 60)}`
        );
      }
    }
    if (node.type === 'containerDirective' && node.position) {
      const slice = rawSource.slice(node.position.start.offset, node.position.end.offset);
      const lines = slice.split(/\r?\n/);
      const openMatch = /^\s*(:{3,})/.exec(lines[0] || '');
      const minColons = openMatch ? openMatch[1].length : 3;
      const lastLine = (lines[lines.length - 1] || '').trim();
      if (lines.length < 2 || !new RegExp(`^:{${minColons},}$`).test(lastLine)) {
        throw new DirectiveSyntaxError(
          'UNCLOSED_DIRECTIVE',
          `容器指令 :::${node.name} 缺少显式闭合围栏`
        );
      }
    }
    if (node.type === 'paragraph' && Array.isArray(node.children)) {
      const text = node.children.filter(c => c.type === 'text').map(c => c.value).join('').trim();
      if (/^:{3,}[a-zA-Z]/.test(text) || /^:{3,}\s*$/.test(text)) {
        throw new DirectiveSyntaxError(
          'UNCLOSED_DIRECTIVE',
          `存在未正确闭合的容器指令围栏: ${text.slice(0, 40)}`
        );
      }
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) visit(child);
    }
  }
  visit(mdast);
}

function convertInlineNodes(nodes = [], inheritedMarks = {}) {
  const out = [];
  for (const node of nodes) {
    if (node.type === 'text') {
      if (node.value) {
        out.push({ kind: 'text', text: node.value, marks: { ...inheritedMarks } });
      }
      continue;
    }
    if (node.type === 'break') {
      out.push({ kind: 'text', text: '\n', marks: { ...inheritedMarks } });
      continue;
    }
    if (node.type === 'strong') {
      out.push(...convertInlineNodes(node.children, { ...inheritedMarks, bold: true }));
      continue;
    }
    if (node.type === 'emphasis') {
      out.push(...convertInlineNodes(node.children, { ...inheritedMarks, italic: true }));
      continue;
    }
    if (node.type === 'delete') {
      out.push(...convertInlineNodes(node.children, { ...inheritedMarks, strikethrough: true }));
      continue;
    }
    if (node.type === 'inlineCode') {
      out.push({ kind: 'inlineCode', text: String(node.value ?? '') });
      continue;
    }
    if (node.type === 'link') {
      out.push({
        kind: 'link',
        href: String(node.url ?? ''),
        children: mergeAdjacentTextNodes(convertInlineNodes(node.children, inheritedMarks)),
      });
      continue;
    }
    if (node.type === 'image') {
      out.push({
        kind: 'image',
        src: String(node.url ?? ''),
        alt: String(node.alt ?? ''),
        title: String(node.title ?? ''),
        width: null,
      });
      continue;
    }
    if (node.type === 'textDirective') {
      const name = String(node.name || '').toLowerCase();
      const attrs = node.attributes || {};
      // Ordinary colons in prose like "18:00" are parsed by remark-directive as `:00` with no children or attributes
      if (
        (!node.children || node.children.length === 0) &&
        Object.keys(attrs).length === 0 &&
        !/^[a-z]/.test(name)
      ) {
        out.push({ kind: 'text', text: `:${node.name}`, marks: { ...inheritedMarks } });
        continue;
      }
      const labelText = convertInlineNodes(node.children, inheritedMarks)
        .map(n => (n.kind === 'text' ? n.text : ''))
        .join('');
      if (name === 'span') {
        const nextMarks = { ...inheritedMarks };
        if (attrs.underline === 'true' || attrs.underline === '') nextMarks.underline = true;
        if (attrs.bold === 'true') nextMarks.bold = true;
        if (attrs.italic === 'true') nextMarks.italic = true;
        if (attrs.strikethrough === 'true') nextMarks.strikethrough = true;
        const color = normalizeColor(attrs.textColor || attrs.color);
        if (color) nextMarks.color = color;
        const bg = normalizeColor(attrs.backgroundColor || attrs.bgColor);
        if (bg) nextMarks.bgColor = bg;
        out.push(...convertInlineNodes(node.children, nextMarks));
      } else if (name === 'sub') {
        out.push(...convertInlineNodes(node.children, { ...inheritedMarks, sub: true }));
      } else if (name === 'sup') {
        out.push(...convertInlineNodes(node.children, { ...inheritedMarks, sup: true }));
      } else if (name === 'label') {
        out.push({
          kind: 'label',
          label: String(attrs.label ?? labelText ?? ''),
          colorIndex: attrs.colorIndex != null && attrs.colorIndex !== '' ? Number(attrs.colorIndex) : null,
          inline: true,
          attrKeys: Object.keys(attrs),
        });
      } else if (name === 'date' || name === 'date-card') {
        out.push({
          kind: 'dateCard',
          date: String(attrs.date ?? labelText ?? ''),
          inline: true,
        });
      } else if (name === 'math' || name === 'math-card') {
        out.push({
          kind: 'math',
          code: String(attrs.code ?? labelText ?? ''),
          inline: true,
        });
      } else if (name === 'attachment-ref' || name === 'attachment-title' || name === 'attachment-title-card') {
        out.push({
          kind: 'attachmentTitle',
          src: String(attrs.src ?? ''),
          name: String(attrs.name ?? labelText ?? ''),
          size: attrs.size != null && attrs.size !== '' ? Number(attrs.size) : null,
          ext: String(attrs.ext ?? ''),
          inline: true,
        });
      } else if (name === 'page-ref' || name === 'page-title' || name === 'page-title-card') {
        out.push({
          kind: 'pageTitleCard',
          src: String(attrs.src ?? ''),
          title: String(attrs.title ?? labelText ?? ''),
          inline: true,
        });
      } else if (name === 'link-ref' || name === 'link-title' || name === 'link-title-card') {
        out.push({
          kind: 'linkTitleCard',
          src: String(attrs.src ?? ''),
          title: String(attrs.title ?? labelText ?? ''),
          inline: true,
        });
      } else if (name === 'img' || name === 'image') {
        out.push({
          kind: 'image',
          src: String(attrs.src ?? ''),
          alt: String(attrs.alt ?? labelText ?? ''),
          title: String(attrs.title ?? ''),
          width: attrs.width != null && /^\d+$/.test(String(attrs.width)) ? Number(attrs.width) : null,
        });
      } else {
        throw new DirectiveSyntaxError('UNKNOWN_TEXT_DIRECTIVE', `不支持的行内指令 :${node.name}`);
      }
      continue;
    }
  }
  return mergeAdjacentTextNodes(out);
}

function flattenListItems(listNode, level = 0) {
  const items = [];
  const baseType = listNode.ordered ? 'ordered' : 'unordered';
  for (const li of listNode.children || []) {
    const isTask = typeof li.checked === 'boolean';
    const inlineParts = [];
    const nestedLists = [];
    for (const child of li.children || []) {
      if (child.type === 'list') {
        nestedLists.push(child);
      } else if (child.type === 'paragraph') {
        inlineParts.push(...convertInlineNodes(child.children));
      }
    }
    const itemObj = {
      kind: 'listItem',
      listType: isTask ? 'task' : baseType,
      level,
      children: mergeAdjacentTextNodes(inlineParts),
    };
    if (isTask) itemObj.checked = li.checked;
    items.push(itemObj);
    for (const nested of nestedLists) {
      items.push(...flattenListItems(nested, level + 1));
    }
  }
  return items;
}

function convertBlockNodes(nodes = []) {
  const out = [];
  for (const node of nodes) {
    if (node.type === 'paragraph') {
      out.push({
        kind: 'p',
        children: convertInlineNodes(node.children),
      });
      continue;
    }
    if (node.type === 'heading') {
      out.push({
        kind: 'heading',
        level: node.depth,
        children: convertInlineNodes(node.children),
      });
      continue;
    }
    if (node.type === 'thematicBreak') {
      out.push({ kind: 'hr' });
      continue;
    }
    if (node.type === 'blockquote') {
      out.push({
        kind: 'quote',
        children: convertBlockNodes(node.children),
      });
      continue;
    }
    if (node.type === 'list') {
      out.push(...flattenListItems(node, 0));
      continue;
    }
    if (node.type === 'code') {
      const lang = String(node.lang || '').trim().toLowerCase();
      if (DIAGRAM_LANGS.has(lang)) {
        out.push({
          kind: 'textDiagram',
          diagramType: normalizeDiagramType(lang),
          code: String(node.value ?? ''),
        });
      } else {
        out.push({
          kind: 'codeblock',
          language: lang,
          code: String(node.value ?? ''),
        });
      }
      continue;
    }
    if (node.type === 'table') {
      // GFM pipe table: no colWidths, no colSpan/rowSpan, no cellBgColor
      const rows = (node.children || []).map(tr => ({
        cells: (tr.children || []).map(cell => ({
          colSpan: 1,
          rowSpan: 1,
          bgColor: null,
          children: [{ kind: 'p', children: convertInlineNodes(cell.children) }],
        })),
      }));
      out.push({
        kind: 'table',
        colWidths: [],
        rowHead: rows.length > 0,
        rows,
      });
      continue;
    }
    if (node.type === 'leafDirective') {
      const name = String(node.name || '').toLowerCase();
      const attrs = node.attributes || {};
      const labelText = convertInlineNodes(node.children).map(n => (n.kind === 'text' ? n.text : '')).join('');
      if (name === 'audio' || name === 'audio-card') {
        out.push({
          kind: 'audio',
          src: String(attrs.src ?? ''),
          name: String(attrs.name ?? labelText ?? ''),
          size: attrs.size != null && attrs.size !== '' ? Number(attrs.size) : null,
          block: true,
        });
      } else if (name === 'video' || name === 'video-card') {
        out.push({
          kind: 'video',
          src: String(attrs.src ?? ''),
          name: String(attrs.name ?? labelText ?? ''),
          size: attrs.size != null && attrs.size !== '' ? Number(attrs.size) : null,
          block: true,
        });
      } else if (name === 'link-card') {
        out.push({
          kind: 'linkCard',
          src: String(attrs.src ?? ''),
          title: String(attrs.title ?? labelText ?? ''),
          block: true,
        });
      } else if (name === 'page-card') {
        out.push({
          kind: 'pageCard',
          src: String(attrs.src ?? ''),
          title: String(attrs.title ?? labelText ?? ''),
          mode: String(attrs.mode || 'card'),
          block: true,
        });
      } else if (name === 'attachment' || name === 'attachment-card') {
        out.push({
          kind: 'attachmentCard',
          src: String(attrs.src ?? ''),
          name: String(attrs.name ?? labelText ?? ''),
          size: attrs.size != null && attrs.size !== '' ? Number(attrs.size) : null,
          ext: String(attrs.ext ?? ''),
          mode: String(attrs.mode || 'card'),
          block: true,
        });
      } else {
        throw new DirectiveSyntaxError('UNKNOWN_LEAF_DIRECTIVE', `不支持的块级叶子指令 ::${node.name}`);
      }
      continue;
    }
    if (node.type === 'containerDirective') {
      const name = String(node.name || '').toLowerCase();
      const attrs = node.attributes || {};
      const labelNode = (node.children || []).find(c => c.data && c.data.directiveLabel);
      const bodyChildren = (node.children || []).filter(c => c !== labelNode);

      if (name === 'callout') {
        const rawKind = attrs.kind;
        out.push({
          kind: 'callout',
          calloutKind: rawKind !== undefined ? String(rawKind) : '',
          hasKindAttr: Object.hasOwn(attrs, 'kind'),
          children: convertBlockNodes(bodyChildren),
        });
      } else if (name === 'details') {
        const summary = labelNode
          ? convertInlineNodes(labelNode.children)
          : attrs.summary
            ? [{ kind: 'text', text: String(attrs.summary), marks: {} }]
            : [];
        out.push({
          kind: 'details',
          summary,
          children: convertBlockNodes(bodyChildren),
        });
      } else if (name === 'columns') {
        const cols = bodyChildren
          .filter(c => c.type === 'containerDirective' && String(c.name || '').toLowerCase() === 'column')
          .map(c => ({
            kind: 'column',
            children: convertBlockNodes(c.children || []),
          }));
        if (cols.length === 0 || cols.length !== bodyChildren.length) {
          throw new DirectiveSyntaxError('INVALID_COLUMNS', '::::columns 内部只能直接包含 :::column 子容器');
        }
        out.push({
          kind: 'columns',
          columns: cols,
        });
      } else {
        throw new DirectiveSyntaxError('UNKNOWN_CONTAINER_DIRECTIVE', `不支持的容器指令 :::${node.name}`);
      }
      continue;
    }
  }
  return out;
}

function parseDirectiveMdToSemantic(source, { allowDiagramFence = false, allowCodeblockFence = false } = {}) {
  const raw = String(source ?? '');
  if (!raw.trim()) {
    throw new DirectiveSyntaxError('EMPTY_INPUT', '输入内容为空');
  }
  if (!allowCodeblockFence && hasOuterCodeFence(raw, allowDiagramFence)) {
    throw new DirectiveSyntaxError('OUTER_CODE_FENCE', '答案被外层代码围栏包裹');
  }
  const mdast = parser.parse(raw);
  assertNoRawHtmlOrUnclosedDirectives(mdast, raw);
  return {
    kind: 'document',
    children: convertBlockNodes(mdast.children),
  };
}

function serializeInline(nodes = []) {
  return nodes
    .map(n => {
      if (n.kind === 'text') {
        let text = n.text;
        const m = n.marks || {};
        const spanAttrs = [];
        if (m.underline) spanAttrs.push('underline="true"');
        if (m.color) spanAttrs.push(`textColor="${m.color}"`);
        if (m.bgColor) spanAttrs.push(`backgroundColor="${m.bgColor}"`);
        if (spanAttrs.length > 0) {
          text = `:span[${text}]{${spanAttrs.join(' ')}}`;
        }
        if (m.sub) text = `:sub[${text}]`;
        if (m.sup) text = `:sup[${text}]`;
        if (m.strikethrough) text = `~~${text}~~`;
        if (m.italic) text = `*${text}*`;
        if (m.bold) text = `**${text}**`;
        return text;
      }
      if (n.kind === 'inlineCode') return `\`${n.text}\``;
      if (n.kind === 'link') return `[${serializeInline(n.children)}](${n.href})`;
      if (n.kind === 'image') {
        // Standard Markdown image (intentionally does not carry pixel width)
        const titlePart = n.title ? ` "${n.title}"` : '';
        return `![${n.alt || ''}](${n.src}${titlePart})`;
      }
      if (n.kind === 'label') {
        const ci = n.colorIndex != null ? ` colorIndex="${n.colorIndex}"` : '';
        return `:label[${n.label}]{label="${n.label}"${ci}}`;
      }
      if (n.kind === 'dateCard') {
        return `:date{date="${n.date}"}`;
      }
      if (n.kind === 'math') {
        return `:math{code="${n.code.replace(/"/g, '\\"')}"}`;
      }
      if (n.kind === 'attachmentTitle') {
        return `:attachment-ref[${n.name}]{src="${n.src}" name="${n.name}" size="${n.size ?? ''}" ext="${n.ext}"}`;
      }
      if (n.kind === 'pageTitleCard') {
        return `:page-ref[${n.title}]{src="${n.src}" title="${n.title}"}`;
      }
      if (n.kind === 'linkTitleCard') {
        return `:link-ref[${n.title}]{src="${n.src}" title="${n.title}"}`;
      }
      return '';
    })
    .join('');
}

function serializeBlocks(nodes = [], fenceDepth = 3) {
  const blocks = [];
  let i = 0;
  while (i < nodes.length) {
    const n = nodes[i];
    if (n.kind === 'listItem') {
      const listLines = [];
      while (i < nodes.length && nodes[i].kind === 'listItem') {
        const item = nodes[i];
        // Standard GFM list: cannot jump root indent without a parent item
        const indent = '';
        const prefix =
          item.listType === 'ordered'
            ? '1. '
            : item.listType === 'task'
              ? item.checked
                ? '- [x] '
                : '- [ ] '
              : '- ';
        listLines.push(`${indent}${prefix}${serializeInline(item.children)}`);
        i++;
      }
      blocks.push(listLines.join('\n'));
      continue;
    }
    i++;
    if (n.kind === 'p') {
      blocks.push(serializeInline(n.children));
    } else if (n.kind === 'heading') {
      blocks.push(`${'#'.repeat(n.level)} ${serializeInline(n.children)}`);
    } else if (n.kind === 'hr') {
      blocks.push('---');
    } else if (n.kind === 'quote') {
      const inner = serializeBlocks(n.children, fenceDepth)
        .split('\n')
        .map(l => `> ${l}`)
        .join('\n');
      blocks.push(inner);
    } else if (n.kind === 'codeblock') {
      blocks.push(`\`\`\`${n.language || ''}\n${n.code}\n\`\`\``);
    } else if (n.kind === 'textDiagram') {
      blocks.push(`\`\`\`${n.diagramType || 'mermaid'}\n${n.code}\n\`\`\``);
    } else if (n.kind === 'callout') {
      const colons = ':'.repeat(fenceDepth);
      const inner = serializeBlocks(n.children, fenceDepth);
      blocks.push(`${colons}callout{kind="${n.calloutKind || 'info'}"}\n${inner}\n${colons}`);
    } else if (n.kind === 'details') {
      const colons = ':'.repeat(fenceDepth);
      const sum = serializeInline(n.summary);
      const inner = serializeBlocks(n.children, fenceDepth);
      blocks.push(`${colons}details[${sum}]\n\n${inner}\n\n${colons}`);
    } else if (n.kind === 'columns') {
      const outerColons = ':'.repeat(fenceDepth + 1);
      const innerColons = ':'.repeat(fenceDepth);
      const colStrs = n.columns.map(
        col => `${innerColons}column\n\n${serializeBlocks(col.children, fenceDepth)}\n\n${innerColons}`
      );
      blocks.push(`${outerColons}columns\n${colStrs.join('\n')}\n${outerColons}`);
    } else if (n.kind === 'table') {
      // Lossy GFM pipe table representation (no colWidths, colspan, or backgroundColor)
      const colCount = Math.max(
        1,
        ...n.rows.map(r => r.cells.reduce((acc, c) => acc + (c.colSpan || 1), 0))
      );
      const gfmRows = n.rows.map(r => {
        const expanded = [];
        for (const c of r.cells) {
          expanded.push(extractPlainText({ children: c.children }).replace(/\n+/g, ' ').trim());
          for (let k = 1; k < (c.colSpan || 1); k++) expanded.push('');
        }
        while (expanded.length < colCount) expanded.push('');
        return `| ${expanded.join(' | ')} |`;
      });
      if (gfmRows.length > 0) {
        const sep = `| ${Array(colCount).fill('---').join(' | ')} |`;
        gfmRows.splice(1, 0, sep);
        blocks.push(gfmRows.join('\n'));
      }
    } else if (n.kind === 'audio') {
      blocks.push(`::audio{src="${n.src}" name="${n.name}" size="${n.size ?? ''}"}`);
    } else if (n.kind === 'video') {
      blocks.push(`::video{src="${n.src}" name="${n.name}" size="${n.size ?? ''}"}`);
    } else if (n.kind === 'linkCard') {
      blocks.push(`::link-card{src="${n.src}" title="${n.title}"}`);
    } else if (n.kind === 'pageCard') {
      blocks.push(`::page-card{src="${n.src}" mode="${n.mode || 'card'}" title="${n.title}"}`);
    } else if (n.kind === 'attachmentCard') {
      blocks.push(
        `::attachment{src="${n.src}" name="${n.name}" size="${n.size ?? ''}" ext="${n.ext}" mode="${n.mode || 'card'}"}`
      );
    } else if (n.kind === 'calendar') {
      // Multi-item calendar has no standard flat directive; degrades to GFM heading + list
      const evLines = (n.events || []).map(ev => `- ${ev.start} ~ ${ev.end}: ${ev.title}`);
      blocks.push([`**${n.currentDate}**`, ...evLines].join('\n\n'));
    } else if (n.kind === 'imageGallery') {
      // Multi-item carousel degrades to standard Markdown images
      const imgs = (n.items || []).map(it => {
        const titlePart = it.title ? ` "${it.title}"` : '';
        return `![${it.title || ''}](${it.src}${titlePart})`;
      });
      blocks.push(imgs.join('\n\n'));
    }
  }
  return blocks.filter(Boolean).join('\n\n');
}

function serializeSemanticToDirectiveMd(semanticDoc) {
  return serializeBlocks(semanticDoc.children || [], 3);
}

module.exports = {
  DirectiveSyntaxError,
  parseDirectiveMdToSemantic,
  serializeSemanticToDirectiveMd,
  hasOuterCodeFence,
};
