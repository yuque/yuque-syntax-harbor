'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluateAnswer } = require('../src/verifier.cjs');

const ROOT = path.resolve(__dirname, '../..');
// Tests that parse YMD / JSON / Lake need the lakex-doc bundle; they are skipped without it.
const KERNEL = (() => {
  try {
    require('../src/codecs.cjs').requireKernel();
    return {};
  } catch {
    return { skip: 'needs the lakex-doc bundle (see README)' };
  }
})();

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks/manifest.json'), 'utf8'));

test('Manifest contains all 51 × 4 = 204 materialized tasks and exact lossless ceilings for ymd/json/lake', () => {
  assert.equal(manifest.total_base_tasks, 51);
  assert.equal(manifest.total_materialized_tasks, 204);
  assert.equal(manifest.tasks.length, 204);

  for (const losslessFmt of ['ymd', 'json', 'lake']) {
    assert.equal(manifest.oracle_summary[losslessFmt].overall_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].syntax_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].semantics_mean_ceiling, 1);
    assert.equal(manifest.oracle_summary[losslessFmt].selection_mean_ceiling, 1);
  }
  assert.ok(manifest.oracle_summary['directive-md'].syntax_mean_ceiling > 0.8);
  assert.ok(manifest.oracle_summary['directive-md'].syntax_mean_ceiling < 0.9);
});

test('All 136 deterministic rule tasks (72 syntax + 64 selection) match exact Oracle scores with parse_passed=true', KERNEL, async () => {
  const ruleTasks = manifest.tasks.filter(t => t.kind === 'syntax' || t.kind === 'selection');
  assert.equal(ruleTasks.length, 136);

  for (const entry of ruleTasks) {
    const taskDir = path.join(ROOT, 'tasks', entry.format, entry.task);
    const spec = JSON.parse(fs.readFileSync(path.join(taskDir, 'tests/spec.json'), 'utf8'));
    const solution = fs.readFileSync(path.join(taskDir, 'solution', entry.output_file), 'utf8');
    const result = await evaluateAnswer(solution, spec);

    assert.equal(
      result.parse_passed,
      true,
      `Expected parse_passed=true for ${entry.format}/${entry.task}, got error=${result.parse_error}`
    );
    assert.equal(
      Number(result.reward.toFixed(4)),
      entry.oracle_ceiling,
      `Oracle score mismatch on ${entry.format}/${entry.task}: got ${result.reward}, expected ${entry.oracle_ceiling}`
    );
  }
});

test('Directive Markdown rule tasks grade without the editor kernel and match their Oracle ceilings', async () => {
  const entries = manifest.tasks.filter(t => t.format === 'directive-md' && t.kind !== 'semantics');
  assert.equal(entries.length, 34);
  for (const entry of entries) {
    const taskDir = path.join(ROOT, 'tasks', entry.format, entry.task);
    const spec = JSON.parse(fs.readFileSync(path.join(taskDir, 'tests/spec.json'), 'utf8'));
    const solution = fs.readFileSync(path.join(taskDir, 'solution', entry.output_file), 'utf8');
    const result = await evaluateAnswer(solution, spec);
    assert.ok(Math.abs(result.reward - entry.oracle_ceiling) < 1e-3, `${entry.task}: ${result.reward} != ${entry.oracle_ceiling}`);
  }
});

test('A written YMD / JSON / Lake answer without the kernel is an infrastructure error, never a score of 0', { skip: KERNEL.skip ? false : 'kernel is installed' }, async () => {
  for (const format of ['ymd', 'json', 'lake']) {
    const spec = JSON.parse(fs.readFileSync(path.join(ROOT, 'tasks', format, 'callout-syntax/tests/spec.json'), 'utf8'));
    await assert.rejects(evaluateAnswer('anything', spec), { name: 'KernelUnavailableError' });
  }
});
