'use strict';

// Unified Harbor verifier entrypoint for yuque-syntax-harbor.
// Usage: node verifier.cjs <answer-file> <spec.json> <reward-dir>

const fs = require('node:fs');
const path = require('node:path');
const { parseCandidate, needsKernel, parserFor, prefetchYmd, KernelUnavailableError } = require('./codecs.cjs');
const { hasOuterCodeFence } = require('./directive-md.cjs');
const { SYNTAX_TASK_GRADERS } = require('./checks-syntax.cjs');
const { SELECTION_TASK_GRADERS, parseSelectionJson, choiceSourcesForSelection } = require('./checks-selection.cjs');
const { judge, judgeConfig, JudgeInfraError } = require('./judge.cjs');

async function evaluateAnswer(answer, spec, context = {}) {
  const { format, task_name: taskName, task_kind: taskKind } = spec;

  // Fail loudly instead of scoring 0 when a written answer cannot be parsed in this environment.
  if (taskKind !== 'semantics' && needsKernel(format)) {
    throw new KernelUnavailableError(
      'Written YMD answers need the lakex-doc editor kernel, or Yuque Open API credentials (YUQUE_TOKEN and YUQUE_GRADING_REPO) to parse them'
    );
  }
  const parser = taskKind === 'semantics' ? undefined : parserFor(format);
  if (format === 'ymd' && taskKind === 'syntax' && !hasOuterCodeFence(answer, taskName === 'text-diagram-syntax')) await prefetchYmd([answer]);
  if (format === 'ymd' && taskKind === 'selection') await prefetchYmd(choiceSourcesForSelection(answer, spec.selection_keys || ['A', 'B', 'C']));

  if (taskKind === 'syntax') {
    const grader = SYNTAX_TASK_GRADERS[taskName];
    if (!grader) throw new Error(`Missing syntax grader for ${taskName}`);
    const allowDiagramFence = taskName === 'text-diagram-syntax';
    let semanticDoc;
    try {
      semanticDoc = parseCandidate(format, answer, { allowDiagramFence });
    } catch (err) {
      // Parse failure yields 0 across all expected dimensions of this task
      const templateChecks = grader({ kind: 'document', children: [] });
      const checks = templateChecks.map(c => ({
        name: c.name,
        type: 'rule',
        passed: false,
        reason: `格式语法解析失败 (${err.code || 'PARSE_ERROR'}): ${err.message}`,
      }));
      return {
        reward: 0,
        parse_passed: false,
        parse_error: `${err.code || 'PARSE_ERROR'}: ${err.message}`,
        format,
        task_name: taskName,
        task_kind: taskKind,
        parser,
        oracle_ceiling: spec.oracle_ceiling ?? 1,
        checks,
      };
    }
    const rawChecks = grader(semanticDoc);
    const checks = rawChecks.map(c => ({ ...c, type: 'rule' }));
    const reward = checks.filter(c => c.passed).length / checks.length;
    return {
      reward,
      parse_passed: true,
      format,
      task_name: taskName,
      task_kind: taskKind,
      parser,
      oracle_ceiling: spec.oracle_ceiling ?? 1,
      checks,
    };
  }

  if (taskKind === 'selection') {
    const grader = SELECTION_TASK_GRADERS[taskName];
    if (!grader) throw new Error(`Missing selection grader for ${taskName}`);
    const parsedJson = parseSelectionJson(answer, spec.selection_keys || ['A', 'B', 'C']);
    const rawChecks = grader(format, answer);
    const checks = rawChecks.map(c => ({ ...c, type: 'rule' }));
    const reward =
      spec.aggregation === 'all-pass'
        ? Number(checks.every(c => c.passed))
        : checks.filter(c => c.passed).length / checks.length;
    return {
      reward,
      parse_passed: Boolean(parsedJson),
      format,
      task_name: taskName,
      task_kind: taskKind,
      parser,
      oracle_ceiling: spec.oracle_ceiling ?? 1,
      checks,
    };
  }

  if (taskKind === 'semantics') {
    const config = context.judgeConfig || judgeConfig();
    const checks = [];
    for (const dim of spec.dimensions || []) {
      const verdict = await judge(
        {
          name: dim.name,
          rubric: dim.rubric,
          instruction: context.instruction,
          reference: dim.reference ? context.reference : undefined,
          answer,
        },
        config
      );
      checks.push({
        name: dim.name,
        type: 'llm',
        passed: verdict.passed,
        reason: verdict.reason,
        judge_model: verdict.model,
        judge_usage: verdict.usage,
      });
    }
    const reward = checks.filter(c => c.passed).length / checks.length;
    return {
      reward,
      parse_passed: Boolean(String(answer || '').trim()),
      format,
      task_name: taskName,
      task_kind: taskKind,
      oracle_ceiling: spec.oracle_ceiling ?? 1,
      checks,
    };
  }

  throw new Error(`Unsupported task_kind: ${taskKind}`);
}

async function main() {
  const [answerPath, specPath = '/tests/spec.json', rewardDir = '/logs/verifier'] = process.argv.slice(2);
  fs.mkdirSync(rewardDir, { recursive: true });
  for (const name of ['reward.json', 'details.json', 'error.json']) {
    fs.rmSync(path.join(rewardDir, name), { force: true });
  }
  const specDir = path.dirname(path.resolve(specPath));
  const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  let answer = '';
  try {
    answer = fs.readFileSync(answerPath, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const readOpt = rel => {
    if (!rel) return undefined;
    try {
      return fs.readFileSync(path.resolve(specDir, rel), 'utf8');
    } catch {
      return undefined;
    }
  };
  const result = await evaluateAnswer(answer, spec, {
    instruction: readOpt(spec.instruction_file),
    reference: readOpt(spec.reference_file),
  });
  fs.writeFileSync(path.join(rewardDir, 'reward.json'), JSON.stringify({ reward: result.reward }) + '\n');
  fs.writeFileSync(path.join(rewardDir, 'details.json'), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) {
  main().catch(error => {
    const rewardDir = process.argv[4] || '/logs/verifier';
    fs.mkdirSync(rewardDir, { recursive: true });
    if (error instanceof JudgeInfraError) {
      fs.writeFileSync(path.join(rewardDir, 'error.json'), JSON.stringify({ error: error.message }, null, 2) + '\n');
      console.error(`judge infrastructure error: ${error.message}`);
      process.exit(76);
    }
    console.error(error.stack || error.message);
    process.exit(1);
  });
}

module.exports = { evaluateAnswer };
