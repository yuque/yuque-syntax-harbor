import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Agent } from '@earendil-works/pi-agent-core';
import { createModels, createProvider, envApiKeyAuth } from '@earendil-works/pi-ai';
import { openAICompletionsApi } from '@earendil-works/pi-ai/api/openai-completions.lazy';

export const FORMAT_EXTENSIONS = {
  ymd: 'ymd',
  'directive-md': 'md',
  json: 'json',
  lake: 'lake',
};

// How "reasoning off" is expressed on the wire. Unset keeps pi-ai's default for the endpoint
// (OpenAI-style `reasoning_effort: "none"`); `omit` sends no reasoning field at all, for
// models that have no reasoning mode and reject the parameter.
export const THINKING_FORMATS = ['deepseek', 'zai', 'qwen', 'openrouter', 'omit'];

const PROVIDERS = {
  openai: { keyEnv: 'OPENAI_API_KEY', label: 'OpenAI' },
  deepseek: { keyEnv: 'DEEPSEEK_API_KEY', label: 'DeepSeek' },
};

function hasJsonAstRenderable(src) {
  let depth = 0;
  let inStr = false;
  let esc = false;
  const stack = new Map();
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (ch === '"') { inStr = false; continue; }
      continue;
    }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '{') {
      depth++;
      stack.set(depth, { start: i });
    } else if (ch === '}') {
      const info = stack.get(depth);
      stack.delete(depth);
      depth--;
      if (info && depth >= 1) {
        const slice = src.slice(info.start, i + 1);
        if (/"type"\s*:\s*"card"/.test(slice) || /"name"\s*:\s*"(?:hr|img|image)"/.test(slice)) {
          return true;
        }
      }
    }
  }
  return Boolean(src.match(/\{(?:[^{}]|\{[^{}]*\})*"type"\s*:\s*"text"(?:[^{}]|\{[^{}]*\})*"data"\s*:\s*"(?:[^"\\]|\\.)/));
}

function stripIncompleteMarkdownPrefix(s) {
  if (/^`{1,3}[a-zA-Z0-9_-]*$/.test(s)) return '';
  const fenceOpen = s.match(/^```([a-zA-Z0-9_-]*)\n([\s\S]*)$/);
  if (fenceOpen) {
    const lang = fenceOpen[1].toLowerCase();
    if (['mermaid', 'plantuml', 'dot', 'graphviz', 'flowchart'].includes(lang)) {
      return /\n```(?:\s|$)/.test(fenceOpen[2]) ? '__DIAGRAM_READY__' : '';
    }
    return fenceOpen[2].replace(/\n`{1,3}\s*$/, '');
  }
  let out = s.replace(/!(?:\[[^\]]*(?:\]\([^)]*)?)?$/, '');
  out = out.replace(/(?:^|\n)[ \t]*(?:#{1,6}[ \t]*|>[ \t]*|[-*+][ \t]*(?:\[[ xX]?\]?[ \t]*)?|\d+\.[ \t]*|\|[ \t:-]*|[*_~`]+)$/, '');
  return out;
}

export function hasRenderableContent(buffer, format, hasResponseSchema = false) {
  if (!buffer) return false;
  if (hasResponseSchema) {
    const re = /"label"\s*:\s*"((?:[^"\\]|\\.)*)/g;
    let m;
    while ((m = re.exec(buffer)) !== null) {
      const unescaped = m[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
      if (hasRenderableContent(unescaped, format, false)) return true;
    }
    return false;
  }

  const trimmed = buffer.trimStart();
  if (!trimmed) return false;

  if (format === 'json') {
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[') && !trimmed.startsWith('`')) return true;
    if (/^`{1,3}[a-zA-Z]*$/.test(trimmed)) return false;
    const clean = trimmed.replace(/^```(?:json)?\s*\n/i, '');
    if (!clean.startsWith('{') && !clean.startsWith('[')) return false;
    return hasJsonAstRenderable(clean);
  }

  if (format === 'lake') {
    if (!trimmed.startsWith('<') && !trimmed.startsWith('`')) return true;
    if (/^`{1,3}[a-zA-Z]*$/.test(trimmed)) return false;
    const clean = trimmed.replace(/^```(?:html|xml|lake)?\s*\n/i, '');
    if (/<card\b[^>]*\bvalue=(?:"[^"]+"|'[^']+')[^>]*>/i.test(clean)) return true;
    const withoutCards = clean.replace(/<card\b[\s\S]*?(?:<\/card>|$)/gi, '');
    const withoutIncomplete = withoutCards.replace(/<[^>]*$/, '');
    const textOnly = withoutIncomplete.replace(/<[^>]+>/g, '');
    return /\S/.test(textOnly);
  }

  if (format === 'ymd') {
    if (/<(?:attachment-title-card|audio-card|calendar-event|date-card|image-gallery-item|img|label-card|link-card|math-card|page-title-card|video|hr)\b[^>]*>/i.test(trimmed)) return true;
    if (/(?:^|\n)---(?=\n|$)/.test(trimmed) || /!\[[^\]]*\]\([^)]+\)/.test(trimmed)) return true;
    const md = stripIncompleteMarkdownPrefix(trimmed);
    if (md === '__DIAGRAM_READY__') return true;
    if (!md) return false;
    const withoutIncomplete = md.replace(/<[^>]*$/, '');
    const withoutTags = withoutIncomplete.replace(/<[^>]+>/g, '');
    const withoutMdPrefix = withoutTags.replace(/(?:^|\n)\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)/g, '\n').replace(/[*_~`]+/g, '');
    return /\S/.test(withoutMdPrefix);
  }

  if (format === 'directive-md') {
    if (/(?:^|[^:]):{1,2}[a-zA-Z][a-zA-Z0-9_-]*(?:\[[^\]]*\])?\{[^}]+\}/.test(trimmed)) return true;
    if (/(?:^|\n):{3,}details\[[^\]]+\]/.test(trimmed)) return true;
    if (/(?:^|\n)---(?=\n|$)/.test(trimmed) || /!\[[^\]]*\]\([^)]+\)/.test(trimmed)) return true;
    const md = stripIncompleteMarkdownPrefix(trimmed);
    if (md === '__DIAGRAM_READY__') return true;
    if (!md) return false;
    let s = md.replace(/(?:^|[^:]):{1,4}[a-zA-Z0-9_-]*(?:\[[^\]]*)?(?:\{[^}]*)?$/, '');
    s = s.replace(/(?:^|\n):{1,4}[^\n]*$/, '');
    s = s.replace(/(?:^|\n):{3,}[a-zA-Z0-9_-]*(?:\{[^\n]*\})?[ \t]*(?=\n|$)/g, '\n');
    s = s.replace(/(?:^|\n):{3,}[ \t]*(?=\n|$)/g, '\n');
    s = s.replace(/(?:^|\n)\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+|\|\s*)/g, '\n').replace(/[*_~`]+/g, '');
    return /\S/.test(s);
  }

  return /\S/.test(trimmed);
}

async function loadBasePrompt(format = 'ymd') {
  if (!Object.hasOwn(FORMAT_EXTENSIONS, format)) {
    throw new Error(`Unsupported format: ${format}`);
  }
  return (await readFile(new URL(`./prompts/${format}.txt`, import.meta.url), 'utf8')).trimEnd();
}

async function systemPrompt(input) {
  const basePrompt = await loadBasePrompt(input.format || 'ymd');
  if (!input.skill) return basePrompt;
  const { name, path: root, files } = input.skill;
  const parts = [];
  for (const file of files) {
    const target = path.resolve(root, file.path);
    if (!target.startsWith(path.resolve(root) + path.sep)) throw new Error('Invalid skill file path');
    const content = await readFile(target);
    if (createHash('sha256').update(content).digest('hex') !== file.sha256) {
      throw new Error(`Mounted skill changed: ${file.path}`);
    }
    parts.push(`### ${file.path}\n\n${content.toString('utf8')}`);
  }
  return `${basePrompt}\n\n<skill name="${name}">\n${parts.join('\n\n')}\n</skill>`;
}

export function resolveOutputFilename(input) {
  const format = input.format || 'ymd';
  if (!Object.hasOwn(FORMAT_EXTENSIONS, format)) {
    throw new Error(`Unsupported format: ${format}`);
  }
  const filename = input.outputFile || `answer.${FORMAT_EXTENSIONS[format]}`;
  if (path.basename(filename) !== filename || filename.includes('..')) {
    throw new Error(`Invalid outputFile: ${filename}`);
  }
  return filename;
}

export async function run(input, outputDir, logsDir) {
  const format = input.format || 'ymd';
  const outputFile = resolveOutputFilename(input);
  const match = /^([a-z0-9-]+)\/(.+)$/i.exec(input.model || '');
  const provider = match && PROVIDERS[match[1].toLowerCase()];
  if (!provider) {
    throw new Error(`Model must use <provider>/<model-id> with provider in: ${Object.keys(PROVIDERS).join(', ')}`);
  }
  const apiKey = process.env[provider.keyEnv];
  if (!apiKey) throw new Error(`Missing ${provider.keyEnv}`);
  const url = new URL(input.baseUrl);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('baseUrl must be an HTTP(S) base URL without credentials or query parameters');
  }
  const modelId = match[2];
  const thinkingFormat = input.thinkingFormat || null;
  if (thinkingFormat && !THINKING_FORMATS.includes(thinkingFormat)) {
    throw new Error(`thinkingFormat must be one of: ${THINKING_FORMATS.join(', ')}`);
  }
  const prompt = await systemPrompt(input);
  const redact = value => String(value).replaceAll(apiKey, '[REDACTED]');
  const save = (name, value) => writeFile(path.join(logsDir, name), redact(JSON.stringify(value, null, 2)) + '\n');
  await mkdir(outputDir, { recursive: true });
  await mkdir(logsDir, { recursive: true });
  await rm(path.join(outputDir, outputFile), { force: true });
  const models = createModels();
  const modelDefinition = {
    id: modelId, name: modelId, provider: match[1].toLowerCase(), api: 'openai-completions',
    baseUrl: input.baseUrl, reasoning: thinkingFormat !== 'omit', input: ['text'],
    thinkingLevelMap: { off: 'none' },
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 0, maxTokens: input.maxTokens,
    compat: {
      supportsStore: false, supportsDeveloperRole: false,
      supportsReasoningEffort: true, maxTokensField: 'max_tokens',
      ...(thinkingFormat && thinkingFormat !== 'omit' ? { thinkingFormat } : {}),
    },
  };
  models.setProvider(createProvider({
    id: modelDefinition.provider, name: provider.label, models: [modelDefinition],
    auth: { apiKey: envApiKeyAuth(`${provider.label} API key`, [provider.keyEnv]) },
    api: openAICompletionsApi(),
  }));

  let calls = 0;
  let reqStartPerf = performance.now();
  let ttftMs = null;
  let ttfrMs = null;
  let firstRenderableChars = null;
  let streamedBuffer = '';
  const hasSchema = Boolean(input.responseFormat);

  const agent = new Agent({
    initialState: {
      model: models.getModel(modelDefinition.provider, modelId), systemPrompt: prompt,
      tools: [], messages: [], thinkingLevel: 'off',
    },
    streamFn: (model, context, options) => {
      if (++calls > 1) throw new Error('A single-generation trial cannot make a second model request');
      return models.streamSimple(model, context, {
        ...options, apiKey, temperature: input.temperature, maxTokens: input.maxTokens,
        timeoutMs: input.timeoutMs, maxRetries: 0, transport: 'sse', cacheRetention: 'none',
        onPayload: async payload => {
          const request = input.responseFormat ? { ...payload, response_format: input.responseFormat } : payload;
          await save('request-payload.json', request);
          reqStartPerf = performance.now();
          return request;
        },
      });
    },
    finishTurn: () => ({ action: 'end' }),
  });

  agent.subscribe(event => {
    if (event.type !== 'message_update') return;
    const sub = event.assistantMessageEvent;
    if (sub.type === 'text_delta' && sub.delta) {
      const nowMs = Math.round(performance.now() - reqStartPerf);
      if (ttftMs === null) ttftMs = nowMs;
      streamedBuffer += sub.delta;
      if (ttfrMs === null && hasRenderableContent(streamedBuffer, format, hasSchema)) {
        ttfrMs = nowMs;
        firstRenderableChars = streamedBuffer.length;
      }
    }
  });

  const timer = setTimeout(() => agent.abort(), input.timeoutMs);
  await save('request.json', {
    ...input, format, outputFile, thinkingFormat, systemPrompt: prompt, tools: [],
    piVersion: '1.5.2', maxRetries: 0, thinkingLevel: 'off',
  });
  try {
    await agent.prompt(input.instruction);
    const elapsedMs = Math.round(performance.now() - reqStartPerf);
    const response = agent.state.messages.findLast(message => message.role === 'assistant');
    if (response) await save('response.json', response);
    if (!response || ['error', 'aborted'].includes(response.stopReason)) {
      throw new Error(response?.errorMessage || agent.state.errorMessage || 'No completed model response');
    }
    // Save the text exactly as returned: no trim, fence removal, or repair.
    const answer = response.content.filter(block => block.type === 'text').map(block => block.text).join('');
    await writeFile(path.join(outputDir, outputFile), answer);
    if (ttftMs === null && answer.length > 0) ttftMs = elapsedMs;
    if (ttfrMs === null && answer.length > 0) {
      ttfrMs = elapsedMs;
      firstRenderableChars = answer.length;
    }
    const outTok = response.usage?.output || 0;
    const decodeMs = ttftMs !== null ? Math.max(0, elapsedMs - ttftMs) : elapsedMs;
    const tpotMs = outTok > 1 ? Number((decodeMs / (outTok - 1)).toFixed(2)) : 0;
    const metrics = {
      format,
      outputFile,
      llmCalls: calls,
      stopReason: response.stopReason,
      usage: response.usage,
      ttftMs,
      ttfrMs,
      renderLagMs: (ttftMs !== null && ttfrMs !== null) ? Math.max(0, ttfrMs - ttftMs) : 0,
      firstRenderableChars,
      decodeMs,
      tpotMs,
      elapsedMs,
      piVersion: '1.5.2',
      toolCalls: response.content.filter(block => block.type === 'toolCall').length,
    };
    await save('metrics.json', metrics);
    return metrics;
  } catch (error) {
    const message = redact(error.message);
    await save('error.json', { error: message, llmCalls: calls });
    throw new Error(message);
  } finally {
    clearTimeout(timer);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv[2] === '--version') {
    const pkg = JSON.parse(await readFile(new URL('./node_modules/@earendil-works/pi-agent-core/package.json', import.meta.url)));
    console.log(pkg.version);
  } else {
    try {
      const input = JSON.parse(await readFile(process.argv[2], 'utf8'));
      await run(input, process.argv[3] || '/app/output', process.argv[4] || '/logs/agent');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
