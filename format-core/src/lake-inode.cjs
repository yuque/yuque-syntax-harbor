'use strict';

// Parses Lake markup into the raw node tree the editor kernel returns from getDocument('json'),
// so that normalizeSemanticINode() and the writing graders work without the kernel.
//
// It covers the elements and cards the benchmark's components produce. It is checked against
// the kernel: every reference answer in tasks/json/ (kernel output) must normalize to the same
// semantic tree as the Lake the Yuque Open API returns for the same YMD (test/lake-inode.test.cjs).

const VOID_TAGS = new Set(['br', 'col', 'img', 'meta', 'hr', 'input', 'link']);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function parseAttrs(raw) {
  const attrs = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  for (const m of String(raw || '').matchAll(re)) {
    attrs[m[1]] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function parseStyle(style) {
  const out = {};
  for (const part of String(style || '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}

// Minimal tolerant HTML tree builder for Lake. Structural validity is checked separately
// (validateLakeMarkup in codecs.cjs); here unmatched closing tags are ignored.
function parseHtml(source) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<!doctype[^>]*>|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>|([^<]+)/gi;
  for (const m of String(source).matchAll(re)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) {
      top.children.push({ tag: '#text', text: decodeEntities(m[5]) });
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    if (m[1] === '/') {
      const idx = stack.map(n => n.tag).lastIndexOf(tag);
      if (idx > 0) stack.length = idx;
      continue;
    }
    const node = { tag, attrs: parseAttrs(m[3]), children: [] };
    top.children.push(node);
    if (!(m[4] === '/' || VOID_TAGS.has(tag) || tag === 'card')) stack.push(node);
  }
  return root;
}

function decodeCardValue(raw) {
  let s = String(raw || '');
  if (s.startsWith('data:')) {
    s = s.slice(5);
    try {
      s = decodeURIComponent(s);
    } catch {
      // keep as is; JSON.parse below decides
    }
  }
  try {
    const v = JSON.parse(s);
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// Lake card names that differ from the kernel's node names.
const CARD_NAME_ALIASES = { yuqueinline: 'yuqueInline', bookmarkinline: 'bookmarkInline', imagegallery: 'imageGallery', datecard: 'dateCard' };

const BLOCK_CONTAINERS = new Set(['#root', 'blockquote', 'details', 'article', 'td', 'th', 'li']);

let idSeq = 0;
const nextId = () => `lake-${++idSeq}`;

function textNode(text, marks) {
  return { type: 'text', id: nextId(), name: '#text', attrs: { ...marks }, data: text };
}

function marksFor(el, inherited) {
  const marks = { ...inherited };
  const tag = el.tag;
  if (tag === 'strong' || tag === 'b') marks.bold = true;
  if (tag === 'em' || tag === 'i') marks.italic = true;
  if (tag === 'u') marks.underline = true;
  if (tag === 'del' || tag === 's' || tag === 'strike') marks.strikethrough = true;
  if (tag === 'sup') marks.sup = true;
  if (tag === 'sub') marks.sub = true;
  const style = parseStyle(el.attrs.style);
  if (style.color) marks.color = style.color;
  if (style['background-color']) marks.bgColor = style['background-color'];
  return marks;
}

function cardNode(el, parentTag) {
  const rawName = el.attrs.name || '';
  const name = CARD_NAME_ALIASES[rawName.toLowerCase()] || rawName;
  // The kernel decides inline vs block by position: a card that is a direct child of a block
  // container is a block card, one inside a paragraph is inline (the Open API's Lake marks some
  // top-level cards, such as audio, as inline).
  const cardType = BLOCK_CONTAINERS.has(parentTag) ? 'block' : 'inline';
  return { type: 'card', id: el.attrs.id || nextId(), name, attrs: { cardType, value: decodeCardValue(el.attrs.value) } };
}

// Inline content of a paragraph-like element: text runs with marks, inline cards, code, links.
function inlineChildren(children, inherited = {}, parentTag = 'p') {
  const out = [];
  for (const ch of children) {
    if (ch.tag === '#text') {
      if (ch.text) out.push(textNode(ch.text, inherited));
      continue;
    }
    if (ch.tag === 'br') {
      out.push(textNode('\n', inherited));
      continue;
    }
    if (ch.tag === 'card') {
      out.push(cardNode(ch, parentTag));
      continue;
    }
    if (ch.tag === 'code') {
      out.push({ type: 'element', id: nextId(), name: 'code', attrs: {}, children: inlineChildren(ch.children, inherited, 'code') });
      continue;
    }
    if (ch.tag === 'a') {
      out.push({ type: 'element', id: nextId(), name: 'link', attrs: { src: ch.attrs.href || '' }, children: inlineChildren(ch.children, inherited, 'a') });
      continue;
    }
    out.push(...inlineChildren(ch.children, marksFor(ch, inherited), parentTag));
  }
  return out;
}

function blockAttrs(el) {
  const attrs = {};
  const style = parseStyle(el.attrs.style);
  if (style['text-align'] && style['text-align'] !== 'left') attrs.alignment = style['text-align'];
  if (style['text-indent'] && parseFloat(style['text-indent']) > 0) attrs.textIndent = true;
  return attrs;
}

function listItems(el, name) {
  const level = Number(el.attrs['data-lake-indent'] || 0);
  const task = /task/.test(el.attrs.class || '');
  return el.children
    .filter(li => li.tag === 'li')
    .map(li => {
      const attrs = { level, ...blockAttrs(li) };
      if (task) attrs.checked = /checked|done/.test(li.attrs.class || '');
      return { type: 'element', id: li.attrs.id || nextId(), name: task ? 'tli' : name, attrs, children: inlineChildren(li.children, {}, 'li') };
    });
}

function tableNode(el) {
  const colWidths = [];
  const rows = [];
  const visit = node => {
    for (const ch of node.children) {
      if (ch.tag === 'colgroup') {
        for (const col of ch.children) if (col.tag === 'col') colWidths.push(Number(col.attrs.width) || 0);
      } else if (ch.tag === 'tbody' || ch.tag === 'thead') {
        visit(ch);
      } else if (ch.tag === 'tr') {
        rows.push({
          type: 'element', id: ch.attrs.id || nextId(), name: 'tr', attrs: {},
          children: ch.children
            .filter(td => td.tag === 'td' || td.tag === 'th')
            .map(td => {
              const attrs = {};
              const cs = td.attrs.colspan ?? td.attrs.colSpan;
              const rs = td.attrs.rowspan ?? td.attrs.rowSpan;
              if (cs) attrs.colSpan = Number(cs);
              if (rs) attrs.rowSpan = Number(rs);
              const bg = parseStyle(td.attrs.style)['background-color'];
              if (bg) attrs.cellBgColor = bg;
              return { type: 'element', id: td.attrs.id || nextId(), name: 'td', attrs, children: blockChildren(td.children, 'td') };
            }),
        });
      }
    }
  };
  visit(el);
  const attrs = { colWidths };
  if (el.attrs['row-head']) attrs.rowHead = el.attrs['row-head'];
  return { type: 'element', id: el.attrs.id || nextId(), name: 'table', attrs, children: rows };
}

// Lowercase attribute names: the tokenizer keeps the source case, Lake uses both colSpan and colspan.
function lowerAttrs(el) {
  if (el.tag === '#text') return el;
  const attrs = {};
  for (const [k, v] of Object.entries(el.attrs)) attrs[k.toLowerCase()] = v;
  return { ...el, attrs, children: el.children.map(lowerAttrs) };
}

function blockChildren(children, parentTag) {
  const out = [];
  let loose = [];
  const flushLoose = () => {
    const inl = inlineChildren(loose, {}, 'p');
    if (inl.some(n => n.type === 'card' || (n.data || '').trim())) out.push({ type: 'element', id: nextId(), name: 'p', attrs: {}, children: inl });
    loose = [];
  };
  for (const el of children) {
    const tag = el.tag;
    const isBlock = tag === 'card' || /^(p|h[1-6]|ul|ol|blockquote|details|article|table|hr|div|section)$/.test(tag);
    if (!isBlock) {
      loose.push(el);
      continue;
    }
    flushLoose();
    if (tag === 'card') {
      out.push(cardNode(el, parentTag));
    } else if (tag === 'p' || /^h[1-6]$/.test(tag)) {
      const node = { type: 'element', id: el.attrs.id || nextId(), name: tag, attrs: blockAttrs(el), children: inlineChildren(el.children, {}, tag) };
      out.push(node);
    } else if (tag === 'ul' || tag === 'ol') {
      out.push(...listItems(el, tag === 'ol' ? 'oli' : 'uli'));
    } else if (tag === 'blockquote') {
      const m = /lake-alert-([\w-]+)/.exec(el.attrs.class || '');
      out.push(
        m
          ? { type: 'element', id: el.attrs.id || nextId(), name: 'alert', attrs: { type: m[1] }, children: blockChildren(el.children, 'blockquote') }
          : { type: 'element', id: el.attrs.id || nextId(), name: 'quote', attrs: {}, children: blockChildren(el.children, 'blockquote') }
      );
    } else if (tag === 'details') {
      const summary = el.children.find(c => c.tag === 'summary');
      const body = el.children.filter(c => c !== summary);
      const kids = [];
      if (summary) kids.push({ type: 'element', id: summary.attrs.id || nextId(), name: 'summary', attrs: {}, children: inlineChildren(summary.children, {}, 'summary') });
      kids.push(...blockChildren(body, 'details'));
      out.push({ type: 'element', id: el.attrs.id || nextId(), name: 'collapse', attrs: {}, children: kids });
    } else if (tag === 'article' && /lake-columns/.test(el.attrs.class || '')) {
      const cols = el.children
        .filter(c => c.tag === 'article')
        .map(c => ({ type: 'element', id: c.attrs.id || nextId(), name: 'column', attrs: {}, children: blockChildren(c.children, 'article') }));
      out.push({ type: 'element', id: el.attrs.id || nextId(), name: 'columns', attrs: {}, children: cols });
    } else if (tag === 'table') {
      out.push(tableNode(el));
    } else if (tag === 'hr') {
      out.push({ type: 'card', id: nextId(), name: 'hr', attrs: { cardType: 'block', value: {} } });
    } else {
      out.push(...blockChildren(el.children, parentTag));
    }
  }
  flushLoose();
  return out;
}

function lakeToINode(lake) {
  const tree = lowerAttrs(parseHtml(String(lake || '').replace(/<meta\b[^>]*>/gi, '')));
  return { type: 'element', id: nextId(), name: '#root', attrs: {}, children: blockChildren(tree.children, '#root') };
}

module.exports = { lakeToINode, parseHtml, decodeCardValue };
