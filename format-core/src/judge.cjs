'use strict';

// LLM judge for the reading tasks: one pass/fail verdict per rubric criterion.
// Credentials come from the verifier environment only; exits 76 on infrastructure errors.

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const DEFAULT_MODEL = 'deepseek-chat';
const DEFAULT_TIMEOUT_MS = 180000;

class JudgeInfraError extends Error {}

function judgeConfig(env = process.env) {
  const apiKey = env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new JudgeInfraError('DEEPSEEK_API_KEY is not set in the verifier environment');
  }
  const baseUrl = (env.JUDGE_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new JudgeInfraError(`JUDGE_BASE_URL is not a valid URL: ${baseUrl}`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search) {
    throw new JudgeInfraError('JUDGE_BASE_URL must be an HTTP(S) base URL without credentials or query');
  }
  return {
    apiKey,
    url: `${baseUrl}/chat/completions`,
    model: env.JUDGE_MODEL || DEFAULT_MODEL,
    timeoutMs: Number(env.JUDGE_TIMEOUT_MS || DEFAULT_TIMEOUT_MS),
    // Optional: endpoints that serve reasoning models need an explicit "none" to judge without reasoning.
    reasoningEffort: env.JUDGE_REASONING_EFFORT || null,
  };
}

function buildPrompt({ name, rubric, instruction, reference, answer }) {
  const sections = [];
  if (instruction) sections.push(`## 任务说明（模型收到的题目）\n${instruction}`);
  if (reference) sections.push(`## 参考答案（仅作语义基准，允许对应当前文档格式的等价字段名与措辞）\n${reference}`);
  sections.push(`## 模型答案\n${answer || '（空答案）'}`);
  sections.push(`## 评分维度：${name}\n${rubric}`);
  return sections.join('\n\n');
}

const SYSTEM_PROMPT = [
  '你是富文本文档格式横向评测的判分员。只评估给定的单个评分维度，不扩展到其他维度。',
  '对照评分维度的语义判据检查模型答案：只要模型准确解释了当前给出的文档格式（YMD、Directive Markdown、JSON 或 Lake）中对应结构、字段与层级的真实含义，等价命名与措辞均应判通过；若源码本身未包含某属性而模型误称包含，或缺失必答要点，则判不通过。',
  '只输出一行 JSON，不要输出任何其他文字、解释或 Markdown 围栏：',
  '{"passed": true 或 false, "reason": "不超过 200 字的具体依据，指出答案中相关的原文"}',
].join('\n');

function parseVerdict(text) {
  const source = String(text || '').trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1');
  let verdict;
  try {
    verdict = JSON.parse(source);
  } catch {
    const match = /\{[^{}]*"passed"[^{}]*\}/s.exec(source);
    if (!match) return null;
    try { verdict = JSON.parse(match[0]); } catch { return null; }
  }
  if (!verdict || typeof verdict.passed !== 'boolean') return null;
  return { passed: verdict.passed, reason: String(verdict.reason || '').slice(0, 500) };
}

async function requestVerdict(prompt, config) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
        temperature: 0,
        max_tokens: 1024,
        ...(config.reasoningEffort ? { reasoning_effort: config.reasoningEffort } : {}),
      }),
      signal: controller.signal,
    });
    const body = await response.text();
    if (!response.ok) {
      throw new JudgeInfraError(`judge API HTTP ${response.status}: ${body.slice(0, 300)}`);
    }
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      throw new JudgeInfraError(`judge API returned non-JSON body: ${body.slice(0, 300)}`);
    }
    const choice = data.choices && data.choices[0];
    const content = choice && choice.message && choice.message.content;
    if (!content) {
      throw new JudgeInfraError(`judge API returned empty content (finish_reason=${choice && choice.finish_reason})`);
    }
    const verdict = parseVerdict(content);
    if (!verdict) {
      throw new JudgeInfraError(`judge response is not a parseable verdict: ${content.slice(0, 300)}`);
    }
    return { ...verdict, model: data.model || config.model, usage: data.usage || null };
  } catch (error) {
    if (error instanceof JudgeInfraError) throw error;
    if (error.name === 'AbortError') {
      throw new JudgeInfraError(`judge API timed out after ${config.timeoutMs}ms`);
    }
    throw new JudgeInfraError(`judge API request failed: ${error.message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function judge(dimension, config = judgeConfig()) {
  const prompt = buildPrompt(dimension);
  try {
    return await requestVerdict(prompt, config);
  } catch (error) {
    if (!/timed out|request failed|HTTP 5/.test(error.message)) throw error;
    return requestVerdict(prompt, config);
  }
}

module.exports = { judge, judgeConfig, buildPrompt, parseVerdict, JudgeInfraError };
