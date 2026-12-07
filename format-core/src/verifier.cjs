'use strict';

// Harbor verifier entrypoint for yuque-syntax-harbor.
// Usage: node verifier.cjs <answer-file> <spec.json> <reward-dir>
//
// Every task is a reading task: the model explains a document snippet given in one of the four
// formats, and an LLM judge marks each rubric criterion pass/fail. No format parser is involved.

const fs = require('node:fs');
const path = require('node:path');
const { judge, judgeConfig, JudgeInfraError } = require('./judge.cjs');

async function evaluateAnswer(answer, spec, context = {}) {
  const { format, task_name: taskName, task_kind: taskKind } = spec;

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

  throw new Error(`Unsupported task_kind: ${taskKind} (this benchmark grades reading tasks only)`);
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
