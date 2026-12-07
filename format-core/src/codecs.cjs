'use strict';

// Unified 4-format codec layer (`ymd`, `directive-md`, `json`, `lake`).
//
// Written answers are parsed into the kernel's raw node tree and normalized for grading:
// - with the lakex-doc editor kernel installed, YMD / JSON / Lake go through the kernel;
// - without it, YMD goes through the Yuque Open API (yuque-parser.cjs, prefetched with
//   prefetchYmd() because grading is synchronous), Lake is parsed locally (lake-inode.cjs)
//   and JSON is checked structurally;
// - Directive Markdown is always parsed locally with remark-directive.

const fs = require('node:fs');
const path = require('node:path');

// Raised when an answer needs the editor kernel and the bundle is not installed. It is an
// infrastructure error, never a parse failure: callers must not turn it into a score of 0.
class KernelUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = 'KernelUnavailableError';
  }
}

function loadLakexDoc() {
  const candidates = [
    process.env.LAKEX_DOC_ENTRY,
    path.join(__dirname, '../vendor/lakex-doc/main.js'),
    path.resolve(__dirname, '../../../doc/node/main.js'),
  ].filter(Boolean);
  for (const entry of candidates) {
    if (fs.existsSync(entry)) return require(entry);
  }
  try {
    return require('lakex-doc');
  } catch {
    throw new KernelUnavailableError(
      'lakex-doc headless bundle not found. Set LAKEX_DOC_ENTRY=/path/to/doc/node/main.js or place it under format-core/vendor/lakex-doc/main.js'
    );
  }
}

// Loaded on first use: only parsing YMD / JSON / Lake answers and deriving formats need the
// kernel. Reading (semantics) tasks and every Directive Markdown task grade without it.
let lakexDocModule = null;
function lakexDoc() {
  if (!lakexDocModule) lakexDocModule = loadLakexDoc();
  return lakexDocModule;
}
const { normalizeSemanticINode } = require('./semantic-inode.cjs');
const { lakeToINode } = require('./lake-inode.cjs');
const { yuqueConfig, parseYmdViaYuque } = require('./yuque-parser.cjs');
const {
  parseDirectiveMdToSemantic,
  serializeSemanticToDirectiveMd,
  hasOuterCodeFence,
} = require('./directive-md.cjs');

const FORMATS = ['ymd', 'directive-md', 'json', 'lake'];

class FormatParseError extends Error {
  constructor(format, code, message) {
    super(message);
    this.name = 'FormatParseError';
    this.format = format;
    this.code = code;
  }
}

let kernelState = null;
function kernelAvailable() {
  if (kernelState === null) {
    try {
      lakexDoc();
      kernelState = true;
    } catch (err) {
      if (!(err instanceof KernelUnavailableError)) throw err;
      kernelState = false;
    }
  }
  return kernelState;
}

// How written answers in `format` are parsed here: 'kernel', 'yuque-open-api', 'local', or null
// when they cannot be parsed (YMD with neither the kernel nor Yuque API credentials).
function parserFor(format) {
  if (format === 'directive-md') return 'local';
  if (kernelAvailable()) return 'kernel';
  if (format === 'ymd') return yuqueConfig() ? 'yuque-open-api' : null;
  return 'local';
}

// Formats whose written answers cannot be parsed in this environment.
function needsKernel(format) {
  return parserFor(format) === null;
}

// YMD sources parsed through the Yuque Open API ahead of synchronous grading.
const ymdParsed = new Map();
async function prefetchYmd(sources) {
  if (parserFor('ymd') !== 'yuque-open-api') return;
  for (const src of new Set(sources)) {
    if (src && src.trim() && !ymdParsed.has(src)) ymdParsed.set(src, await parseYmdViaYuque(src));
  }
}

function parseYmdWithoutKernel(source) {
  const res = ymdParsed.get(source);
  if (!res) throw new KernelUnavailableError('YMD answer was not parsed through the Yuque Open API before grading (call prefetchYmd first)');
  if (res.rejected) throw new FormatParseError('ymd', 'YMD_STRICT_REJECT', res.rejected);
  return normalizeSemanticINode(lakeToINode(res.lake));
}

// Structural check of a JSON node tree when the kernel's schema is not available.
function validateJsonNodeTreeLocally(node, isRoot = false) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    throw new FormatParseError('json', 'INVALID_NODE_OBJECT', 'JSON 节点必须是非数组对象');
  }
  if (isRoot && node.name !== '#root') {
    throw new FormatParseError('json', 'MISSING_ROOT', '顶层节点 name 必须为 "#root"');
  }
  if (typeof node.name !== 'string' || !node.name) {
    throw new FormatParseError('json', 'MISSING_NODE_NAME', 'JSON 节点缺少字符串字段 name');
  }
  if (node.type && !['element', 'text', 'card'].includes(node.type)) {
    throw new FormatParseError('json', 'NODE_TYPE_MISMATCH', `节点 "${node.name}" 的 type 无效："${node.type}"`);
  }
  if (node.children !== undefined && !Array.isArray(node.children)) {
    throw new FormatParseError('json', 'INVALID_CHILDREN', `节点 "${node.name}" 的 children 必须是数组`);
  }
  for (const child of node.children || []) validateJsonNodeTreeLocally(child, false);
}

function withCoreKernel(fn) {
  const kernel = lakexDoc().createCoreEditor({
    image: { isCaptureImageURL: () => false },
  });
  try {
    return fn(kernel);
  } finally {
    kernel.destroy();
  }
}

function validateJsonNodeTree(kernel, node, isRoot = false) {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    throw new FormatParseError('json', 'INVALID_NODE_OBJECT', 'JSON 节点必须是非数组对象');
  }
  if (isRoot && node.name !== '#root') {
    throw new FormatParseError('json', 'MISSING_ROOT', '顶层节点 name 必须为 "#root"');
  }
  if (typeof node.name !== 'string' || !node.name) {
    throw new FormatParseError('json', 'MISSING_NODE_NAME', 'JSON 节点缺少字符串字段 name');
  }
  const schema = kernel.getNodeSchema(node.name);
  if (!schema) {
    throw new FormatParseError('json', 'UNKNOWN_SCHEMA_NODE', `编辑器 Schema 不存在节点类型 "${node.name}"`);
  }
  if (node.type && node.type !== schema.type) {
    throw new FormatParseError(
      'json',
      'NODE_TYPE_MISMATCH',
      `节点 "${node.name}" 的 type 应为 "${schema.type}"，实际为 "${node.type}"`
    );
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      validateJsonNodeTree(kernel, child, false);
    }
  }
}

function validateLakeMarkup(raw) {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('<') || !trimmed.endsWith('>')) {
    throw new FormatParseError('lake', 'NOT_LAKE_MARKUP', 'Lake 格式必须以合法 HTML/Lake 标签开头和结尾');
  }
  // Verify every <card ... value="data:..."> contains valid URL-encoded JSON
  const cardPattern = /<card\b([^>]*)>/gi;
  for (const match of trimmed.matchAll(cardPattern)) {
    const attrsRaw = match[1];
    const valMatch = /\bvalue\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrsRaw);
    if (valMatch) {
      const valStr = valMatch[1] ?? valMatch[2] ?? '';
      if (!valStr.startsWith('data:')) {
        throw new FormatParseError('lake', 'INVALID_CARD_DATA_PREFIX', 'Lake <card> 的 value 必须以 "data:" 开头');
      }
      try {
        const decoded = decodeURIComponent(valStr.slice(5));
        const parsed = JSON.parse(decoded);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('not an object');
        }
      } catch (err) {
        throw new FormatParseError('lake', 'INVALID_CARD_JSON', `Lake <card> value URL 编码 JSON 解析失败: ${err.message}`);
      }
    }
  }
  // Basic check for balanced non-void tags
  const voidTags = new Set(['br', 'hr', 'img', 'col', 'input', 'meta', 'link']);
  const stack = [];
  const tagRegex = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*?)(\/?)>/g;
  for (const m of trimmed.matchAll(tagRegex)) {
    if (!m[2]) continue;
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const selfClosing = m[4] === '/' || voidTags.has(tag);
    if (selfClosing && !closing) continue;
    if (!closing) {
      stack.push(tag);
    } else {
      if (stack.length === 0 || stack[stack.length - 1] !== tag) {
        throw new FormatParseError('lake', 'UNBALANCED_TAG', `Lake 标签未正确配对闭合: </${tag}>`);
      }
      stack.pop();
    }
  }
  if (stack.length > 0) {
    throw new FormatParseError('lake', 'UNCLOSED_TAG', `Lake 存在未闭合标签: <${stack[stack.length - 1]}>`);
  }
}

function parseCandidate(format, rawText, { allowDiagramFence = false, fragment = false } = {}) {
  if (!FORMATS.includes(format)) {
    throw new Error(`Unknown format: ${format}`);
  }
  const source = String(rawText ?? '');
  if (!source.trim()) {
    throw new FormatParseError(format, 'EMPTY_ANSWER', '输出为空');
  }
  if (!fragment && hasOuterCodeFence(source, allowDiagramFence)) {
    throw new FormatParseError(format, 'OUTER_CODE_FENCE', '输出被额外代码围栏包裹');
  }

  if (format === 'directive-md') {
    return parseDirectiveMdToSemantic(source, { allowDiagramFence: allowDiagramFence || fragment, allowCodeblockFence: fragment });
  }

  if (format === 'ymd') {
    if (!kernelAvailable()) return parseYmdWithoutKernel(source);
    return withCoreKernel(kernel => {
      try {
        kernel.setDocument('text/ymd', source, { strict: true });
      } catch (err) {
        throw new FormatParseError('ymd', 'YMD_STRICT_REJECT', err.message);
      }
      return normalizeSemanticINode(kernel.getDocument('json'));
    });
  }

  if (format === 'json') {
    let parsed;
    try {
      parsed = JSON.parse(source);
    } catch (err) {
      throw new FormatParseError('json', 'JSON_SYNTAX_ERROR', `JSON 语法错误: ${err.message}`);
    }
    if (!kernelAvailable()) {
      let rootObj = parsed;
      if (fragment && parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.name !== '#root') {
        const isInline = parsed.type === 'text' || parsed.attrs?.cardType === 'inline' || ['code', 'link', 'mark'].includes(parsed.name);
        rootObj = { type: 'element', name: '#root', attrs: {}, children: isInline ? [{ type: 'element', name: 'p', attrs: {}, children: [parsed] }] : [parsed] };
      }
      validateJsonNodeTreeLocally(rootObj, true);
      return normalizeSemanticINode(rootObj);
    }
    return withCoreKernel(kernel => {
      let rootObj = parsed;
      if (fragment && parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.name !== '#root') {
        const schema = kernel.getNodeSchema(parsed.name);
        if (!schema) {
          throw new FormatParseError('json', 'UNKNOWN_SCHEMA_NODE', `未知节点 "${parsed.name}"`);
        }
        const isInline = schema.type === 'text' || parsed.attrs?.cardType === 'inline' || ['code', 'link', 'mark'].includes(parsed.name);
        rootObj = {
          type: 'element',
          name: '#root',
          attrs: {},
          children: isInline ? [{ type: 'element', name: 'p', attrs: {}, children: [parsed] }] : [parsed],
        };
      }
      validateJsonNodeTree(kernel, rootObj, true);
      try {
        kernel.setDocument('json', rootObj);
      } catch (err) {
        throw new FormatParseError('json', 'KERNEL_JSON_REJECT', err.message);
      }
      return normalizeSemanticINode(kernel.getDocument('json'));
    });
  }

  if (format === 'lake') {
    const lakeSource = fragment && !source.trim().startsWith('<') ? `<p>${source}</p>` : source;
    validateLakeMarkup(lakeSource);
    if (!kernelAvailable()) return normalizeSemanticINode(lakeToINode(lakeSource));
    return withCoreKernel(kernel => {
      try {
        kernel.setDocument('text/lake', lakeSource);
      } catch (err) {
        throw new FormatParseError('lake', 'KERNEL_LAKE_REJECT', err.message);
      }
      return normalizeSemanticINode(kernel.getDocument('json'));
    });
  }
}

function deriveFormatsFromYmd(ymdSource) {
  return withCoreKernel(kernel => {
    kernel.setDocument('text/ymd', ymdSource, { strict: true });
    const rawJson = kernel.getDocument('json');
    const lake = kernel.getDocument('text/lake');
    const semantic = normalizeSemanticINode(rawJson);
    const directiveMd = serializeSemanticToDirectiveMd(semantic);
    return {
      ymd: ymdSource.trim(),
      'directive-md': directiveMd.trim(),
      json: JSON.stringify(rawJson, null, 2),
      lake: String(lake || '').trim(),
      semantic,
    };
  });
}

module.exports = {
  KernelUnavailableError,
  needsKernel,
  parserFor,
  kernelAvailable,
  prefetchYmd,
  requireKernel: lakexDoc,
  FORMATS,
  FormatParseError,
  parseCandidate,
  deriveFormatsFromYmd,
  withCoreKernel,
};
