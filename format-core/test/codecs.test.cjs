'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { parseCandidate, deriveFormatsFromYmd } = require('../src/codecs.cjs');
const { evaluateAnswer } = require('../src/verifier.cjs');

// Tests that parse YMD / JSON / Lake need the lakex-doc bundle; they are skipped without it.
const KERNEL = (() => {
  try {
    require('../src/codecs.cjs').requireKernel();
    return {};
  } catch {
    return { skip: 'needs the lakex-doc bundle (see README)' };
  }
})();

test('Directive Markdown strictly blocks raw HTML tags to prevent bypassing format limits', () => {
  assert.throws(
    () => parseCandidate('directive-md', '<callout kind="warning">不允许</callout>'),
    err => err.code === 'RAW_HTML_FORBIDDEN'
  );
  assert.throws(
    () => parseCandidate('directive-md', '文字 <span underline="true">样式</span>'),
    err => err.code === 'RAW_HTML_FORBIDDEN'
  );
});

test('Directive Markdown rejects unclosed container directive fences', () => {
  assert.throws(
    () => parseCandidate('directive-md', ':::callout{kind="info"}\n未闭合正文'),
    err => err.code === 'UNCLOSED_DIRECTIVE'
  );
});

test('JSON codec rejects invalid JSON, missing #root, and unknown schema node names', KERNEL, () => {
  assert.throws(
    () => parseCandidate('json', '{"type":"element"'),
    err => err.code === 'JSON_SYNTAX_ERROR'
  );
  assert.throws(
    () => parseCandidate('json', '{"type":"element","name":"p","children":[]}'),
    err => err.code === 'MISSING_ROOT'
  );
  assert.throws(
    () =>
      parseCandidate(
        'json',
        JSON.stringify({
          type: 'element',
          name: '#root',
          children: [{ type: 'element', name: 'hallucinatedNode', children: [] }],
        })
      ),
    err => err.code === 'UNKNOWN_SCHEMA_NODE'
  );
});

test('Lake codec rejects malformed card data URL JSON and unclosed tags', () => {
  assert.throws(
    () => parseCandidate('lake', '<card type="block" name="audio" value="data:%7Bbroken"></card>'),
    err => err.code === 'INVALID_CARD_JSON'
  );
  assert.throws(
    () => parseCandidate('lake', '<blockquote class="lake-alert"><p>未闭合</blockquote>'),
    err => err.code === 'UNBALANCED_TAG'
  );
});

test('Outer code fences are rejected across all formats except diagram fence in text-diagram-syntax', KERNEL, async () => {
  const d = deriveFormatsFromYmd('<callout kind="warning">\n注意：发布会前请冻结代码。\n</callout>');
  for (const fmt of ['ymd', 'directive-md', 'json', 'lake']) {
    const fenced = `\`\`\`${fmt}\n${d[fmt]}\n\`\`\``;
    const res = await evaluateAnswer(fenced, {
      format: fmt,
      task_name: 'callout-syntax',
      task_kind: 'syntax',
      oracle_ceiling: 1,
    });
    assert.equal(res.parse_passed, false);
    assert.equal(res.reward, 0);
  }
});

test('Semantics task grades cleanly via LLM judge HTTP endpoint across formats', async t => {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        model: 'mock-judge',
        choices: [{ message: { content: '{"passed": true, "reason": "准确解释了结构与字段含义"}' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
      })
    );
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());

  const res = await evaluateAnswer(
    'alert 表示提示块，type="danger" 表示危险警告，内部 p 为正文。',
    {
      format: 'json',
      task_name: 'callout-semantics',
      task_kind: 'semantics',
      oracle_ceiling: 1,
      dimensions: [
        { name: '元素语义', type: 'llm', rubric: '说明提示块含义' },
        { name: '属性语义', type: 'llm', rubric: '说明 danger 含义' },
      ],
    },
    {
      instruction: '测试题干',
      reference: '测试参考',
      judgeConfig: {
        apiKey: 'mock-key',
        url: `http://127.0.0.1:${server.address().port}/chat/completions`,
        model: 'mock-judge',
        timeoutMs: 5000,
      },
    }
  );
  assert.equal(res.reward, 1);
  assert.equal(res.checks.length, 2);
});
