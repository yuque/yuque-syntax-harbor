#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const { FORMATS, deriveFormatsFromYmd } = require(path.join(ROOT, 'format-core/src/codecs.cjs'));
const { evaluateAnswer } = require(path.join(ROOT, 'format-core/src/verifier.cjs'));

const FORMAT_META = {
  ymd: {
    ext: 'ymd',
    displayName: 'Yuque Markdown（YMD）',
    shortName: 'YMD',
    fenceLang: 'html',
  },
  'directive-md': {
    ext: 'md',
    displayName: 'Directive Markdown（CommonMark + GFM + :::/::/: 通用指令，禁止使用原生 HTML 标签）',
    shortName: 'Directive Markdown',
    fenceLang: 'markdown',
  },
  json: {
    ext: 'json',
    displayName: '语雀编辑器原生 JSON（lakex-doc getDocument(\'json\') 顶层 #root 完整节点结构）',
    shortName: 'lakex-doc JSON',
    fenceLang: 'json',
  },
  lake: {
    ext: 'lake',
    displayName: '语雀原生 Lake 存储标记格式（text/lake）',
    shortName: 'Lake',
    fenceLang: 'html',
  },
};

// Expands schematic shorthand YMD labels in selection tasks so lakex-doc can serialize them cleanly into all 4 formats
const SHORTHAND_EXPANSIONS = {
  '<attachment-title-card/>': '<attachment-title-card src="https://example.com/demo.pdf" name="demo.pdf" size="1024" ext="pdf"/>',
  '<attachment-card mode="card"/>': '<attachment-card src="https://example.com/demo.pdf" name="demo.pdf" size="1024" ext="pdf" mode="card"/>',
  '<attachment-card mode="embed"/>': '<attachment-card src="https://example.com/demo.pdf" name="demo.pdf" size="1024" ext="pdf" mode="embed"/>',
  '<audio-card/>': '<audio-card src="audio_inputs/demo.wav" name="demo.wav" size="1024"/>',
  '<video-card/>': '<video-card src="video://vid_demo" name="demo.mp4" size="2048"/>',
  '<calendar-card/>': '<calendar-card currentDate="2026-11" colorIndex="0">\n<calendar-event start="2026-11-10" end="2026-11-10" title="会议"/>\n</calendar-card>',
  '<date-card/>': '<date-card date="2026-11-10"/>',
  '<callout>风险警告</callout>': '<callout kind="warning">\n风险警告\n</callout>',
  '<callout>风险说明</callout>': '<callout kind="warning">\n风险说明\n</callout>',
  '<link-card/>': '<link-card src="https://example.com/" title="外部网页"/>',
  '<page-title-card/>': '<page-title-card src="https://www.yuque.com/team/repo/doc" title="操作指南"/>',
  '<page-card/>': '<page-card src="https://www.yuque.com/team/repo/doc" mode="card" title="设计文档"/>',
  '<image-gallery-card/>': '<image-gallery-card showType="carousel">\n<image-gallery-item src="https://example.com/1.jpg" title="图1"/>\n<image-gallery-item src="https://example.com/2.jpg" title="图2"/>\n</image-gallery-card>',
  '<math-card/>': '<math-card code="x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"/>',
};

// Format-neutral semantics prompts & rubrics so all 4 formats share identical semantic difficulty
const SEMANTICS_NEUTRAL_PROMPTS = {
  'attachment-card-semantics': [
    '1. 示例中的三种附件元素分别表示什么展示形态，哪些是行内内容，哪些是块级内容。',
    '2. 资源地址、文件名、文件大小、扩展名等字段各自的作用，以及文件大小的单位。',
    '3. 块级附件中的展示模式字段起什么作用，`card` 和 `embed` 两种取值的展示差异是什么。',
  ],
  'audio-card-semantics': [
    '1. 该元素/节点表示什么文档组件，是行内内容还是块级卡片。',
    '2. 音频资源标识、文件名、文件大小三个核心字段各自的作用，以及大小的单位。',
  ],
  'block-attrs-semantics': [
    '1. 示例中包含哪几类基础块与列表元素。',
    '2. 标题的锚点标识字段与各元素上的排版样式/层级属性分别起什么作用、取什么值。',
    '3. 这些锚点、对齐、首行缩进和列表缩进分别作用于哪个元素，是否影响其他块。',
  ],
  'calendar-semantics': [
    '1. 外层容器与内部日程项分别表示什么。',
    '2. 展示月份、主题配色索引、事件开始/结束日期、事件标题等字段各自的作用。',
    '3. 日历容器与日程事件的包含关系，以及各属性分别归属于哪一层。',
  ],
  'callout-semantics': [
    '1. 该外层容器表示什么文档组件。',
    '2. 类型字段的作用，以及当前 `danger` 取值代表的含义。',
    '3. 内部文字与外层提示块容器的结构归属关系。',
  ],
  'columns-semantics': [
    '1. 外层分栏容器与内部分栏子项分别表示什么。',
    '2. 示例包含几栏，外层与各栏之间是什么关系，各栏之间是什么关系。',
    '3. 每个分栏子项内部的内容归属于哪里。',
  ],
  'date-card-semantics': [
    '1. 句子中嵌入的日期组件表示什么，是行内内容还是块级内容。',
    '2. 日期字段的作用、表达的公历日期含义，以及它表示日历中的某一天还是具体时间点。',
  ],
  'details-semantics': [
    '1. 外层折叠容器与摘要标题部分分别表示什么，折叠和展开时如何显示。',
    '2. 摘要标题与后续展开正文在外层容器中分别是什么关系，正文是否位于摘要内部。',
  ],
  'external-link-semantics': [
    '1. 示例中的两种外部链接组件分别表示什么形态，哪个是行内内容，哪个是块级卡片。',
    '2. 目标地址与展示标题字段各自的作用。',
  ],
  'image-gallery-semantics': [
    '1. 外层图集组件与内部单个图片项分别表示什么。',
    '2. 展示形态字段（`carouselWithThumb`）与单图地址、标题、跳转链接字段各自的作用。',
    '3. 图集与图片项的包含关系、图片数量，以及第二张图未设置跳转链接表示什么。',
  ],
  'image-width-semantics': [
    '1. 该元素/组件表示什么。',
    '2. 图片资源地址、替代文本（alt）、图片标题（title）、显示宽度（width=320）各自的作用。',
  ],
  'math-card-semantics': [
    '1. 句子中嵌入的数学公式组件表示什么，是行内内容还是块级内容。',
    '2. 公式源码字段存放什么格式的内容，以及它与最终渲染显示的公式是什么关系。',
  ],
  'page-reference-semantics': [
    '1. 示例中的三种语雀页面引用分别表示什么形态，哪些是行内内容，哪些是块级内容。',
    '2. 目标页面地址、展示标题、块级展示模式（`card` 与 `embed`）各自的作用与差异。',
    '3. 这些结构表达的是页面引用，还是已经内联包含了被引用页面的正文。',
  ],
  'table-semantics': [
    '1. 示例中的表格、列宽定义、行、单元格分别表示什么。',
    '2. 首行表头标记、列宽 187、跨两列合并（colspan=2）、单元格背景色各自的作用与含义。',
    '3. 列定义、行与单元格之间的包含关系；哪一行是标题行，为什么第二行只有一个单元格却覆盖两列。',
  ],
  'text-attrs-semantics': [
    '1. 包裹“今天 18:00”的行内文本结构/节点在这里表示什么作用。',
    '2. 下划线、文字颜色、背景颜色三个样式字段各自的作用与开启含义。',
    '3. 这些样式属性作用于哪部分文字，前后的其他文字是否受影响。',
  ],
  'text-diagram-semantics': [
    '1. 该 Mermaid 文本图结构表示什么，与普通源码代码块的展示方式有什么区别。',
    '2. 内部图形描述源码与整个文本图组件是什么关系，结构在哪里结束。',
  ],
  'video-semantics': [
    '1. 该组件表示什么，是行内内容还是块级卡片。',
    '2. 视频资源标识、文件名、文件大小三个字段各自的作用，以及大小的单位。',
  ],
};

// Directive-MD semantics oracle ceilings where source serialization into Directive-MD loses rich attributes
const DIRECTIVE_MD_SEMANTICS_ORACLE_CEILING = {
  'block-attrs-semantics': 1 / 3,   // H2/p/list elements kept (1/3), id/align/indent/margin-left lost in source
  'calendar-semantics': 0,          // Degrades to bold month + bullet list; calendar card & colorIndex lost
  'image-gallery-semantics': 0,     // Degrades to 2 plain images; gallery container & carouselWithThumb lost
  'image-width-semantics': 0.5,     // Image element kept (1/2), width=320 lost in standard Markdown image
  'table-semantics': 1 / 3,         // Basic table/row/cell kept (1/3), rowHead/width=187/colspan=2/bgColor lost
};

function extractSemanticsYmdSnippet(taskName, rawInstruction) {
  const fenced = /```[a-zA-Z]*\n([\s\S]*?)```/.exec(rawInstruction);
  if (fenced) return fenced[1].trim();
  const lines = rawInstruction.trim().split('\n');
  const idx = lines.findIndex(l => l.startsWith('只解释'));
  if (idx !== -1) {
    return lines.slice(idx + 1).join('\n').trim();
  }
  throw new Error(`Cannot extract YMD snippet from ${taskName}`);
}

function adaptSyntaxInstruction(taskName, rawInst, format) {
  if (format === 'ymd') return rawInst;
  const meta = FORMAT_META[format];
  let text = rawInst;

  // Special cleanups for YMD/HTML-coupled wording in original prompts
  if (taskName === 'block-attrs-syntax') {
    text = text.replace(/使用 Yuque Markdown 的受控 HTML 写法。\n?/g, '');
  }
  if (taskName === 'text-attrs-syntax') {
    text = text.replace(
      /三个属性集中写在同一个 span 上，\n不得嵌套 span，不要用 style、font 或 u 标签替代：/,
      '三个样式同时作用于“今天 18:00”，前后其他文字不受影响：'
    );
  }
  text = text
    .replace(/最终 YMD（Yuque Markdown）源码/g, `最终 ${meta.displayName} 源码`)
    .replace(/Yuque Markdown（YMD）/g, meta.displayName)
    .replace(/Yuque Markdown/g, meta.shortName)
    .replace(/合适的 YMD 表达/g, `合适的 ${meta.shortName} 表达`);

  if (format === 'json') {
    text = text.replace(/保留文本图所需的代码围栏，不要再用额外的代码围栏包裹答案。/, '直接输出合法 JSON 对象文本，不要使用代码围栏包裹答案。');
  }
  return text;
}

function adaptSemanticsInstruction(taskName, rawInst, format, derivedSnippet) {
  if (format === 'ymd') return rawInst;
  const meta = FORMAT_META[format];
  const questions = SEMANTICS_NEUTRAL_PROMPTS[taskName];
  if (!questions) throw new Error(`Missing neutral questions for ${taskName}`);
  return [
    `阅读下面的 ${meta.displayName} 文档源码，说明：`,
    ...questions,
    '',
    '只解释文档结构与字段语义，不需要分析业务正文内容，也不需要访问外部链接或媒体资源。',
    '',
    `\`\`\`${meta.fenceLang}`,
    derivedSnippet,
    '```',
    '',
  ].join('\n');
}

function generalizeRubricForMultiFormat(rubric) {
  return (
    rubric +
    ' 注意：若题目输入为 Directive Markdown、lakex-doc JSON 或 Lake 格式，模型按对应格式的真实节点名/指令名/属性名（如 JSON 中的 alert/type、collapse/summary、colWidths/colSpan/cellBgColor、card value，或 Directive Markdown 中的 :::callout、::audio、:span 等）准确解释同等语义即判通过。'
  );
}

function adaptSelectionInstruction(rawInst, format) {
  if (format === 'ymd') return rawInst;
  const meta = FORMAT_META[format];
  const extraHint =
    format === 'directive-md'
      ? '（严禁使用原生 HTML 标签；若该格式语法确实不支持某项专用组件或提醒能力，请在 label 中直接写明“当前格式不支持...”）'
      : format === 'json'
        ? '（label 中可填写完整的 #root 文档 JSON 字符串或单个对应的元素/卡片节点 JSON 字符串；若不支持某能力请写明“当前不支持...”）'
        : '（若不支持某能力请写明“当前不支持...”）；';
  return rawInst
    .replace(/使用合适的 Yuque Markdown（YMD）语法进行表达。/, `使用合适的 ${meta.displayName} 进行表达。`)
    .replace(/所选 YMD 源码/g, `所选 ${meta.shortName} 源码${extraHint}`);
}

function convertSelectionSolution(rawSolutionJson, format) {
  if (format === 'ymd') return rawSolutionJson;
  const parsed = JSON.parse(rawSolutionJson);
  const out = {};
  for (const [key, entry] of Object.entries(parsed)) {
    const label = entry.label.trim();
    if (/不支持|无对应|不适用/.test(label)) {
      out[key] = { label, reason: entry.reason };
      continue;
    }
    const expandedYmd = SHORTHAND_EXPANSIONS[label] || label;
    const derived = deriveFormatsFromYmd(expandedYmd);
    out[key] = {
      label: derived[format],
      reason: entry.reason,
    };
  }
  return JSON.stringify(out, null, 2) + '\n';
}

function buildTaskToml({ format, item, hasLlm }) {
  const ext = FORMAT_META[format].ext;
  const lines = [
    'schema_version = "1.3"',
    'artifacts = [{ source = "/app/output", destination = "output" }]',
    '',
    '[task]',
    `name = "yuque-syntax/${format}-${item.name}"`,
    `description = ${JSON.stringify(`[${format}] ${item.name}`)}`,
    `keywords = ["syntax-bench", ${JSON.stringify(format)}, ${JSON.stringify(item.kind)}, ${JSON.stringify(item.name)}]`,
    '',
    '[metadata]',
    `format = ${JSON.stringify(format)}`,
    `output_file = ${JSON.stringify(`answer.${ext}`)}`,
    `task_kind = ${JSON.stringify(item.kind)}`,
    `base_task = ${JSON.stringify(item.name)}`,
  ];
  if (item.response_format) {
    lines.push('answer_format = "selection-json"');
    lines.push('response_format_file = "response-format.json"');
  }
  lines.push(
    '',
    '[agent]',
    'timeout_sec = 660.0',
    '',
    '[environment]',
    'network_mode = "public"',
    'cpus = 1',
    'memory_mb = 512',
    'build_timeout_sec = 600.0',
    '',
    '[verifier]',
    'environment_mode = "separate"',
    `timeout_sec = ${hasLlm ? '420.0' : '60.0'}`,
    '',
    '[verifier.environment]',
    `network_mode = ${hasLlm ? '"public"' : '"no-network"'}`
  );
  if (hasLlm) {
    lines.push('', '[verifier.env]', 'DEEPSEEK_API_KEY = "${DEEPSEEK_API_KEY}"');
  }
  return lines.join('\n') + '\n';
}

async function main() {
  const sourceTasks = JSON.parse(fs.readFileSync(path.join(ROOT, 'source-tasks/ymd-51.json'), 'utf8'));
  const tasksRoot = path.join(ROOT, 'tasks');
  fs.rmSync(tasksRoot, { recursive: true, force: true });
  fs.mkdirSync(tasksRoot, { recursive: true });

  const manifest = {
    generated_at: new Date().toISOString(),
    formats: FORMATS,
    total_base_tasks: sourceTasks.length,
    total_materialized_tasks: sourceTasks.length * FORMATS.length,
    oracle_summary: {},
    tasks: [],
  };

  const bridgeCompose = [
    '# Use host default bridge so Colima/Docker containers resolve external model/judge DNS reliably.',
    'services:',
    '  main:',
    '    network_mode: bridge',
    '',
  ].join('\n');

  for (const format of FORMATS) {
    const ext = FORMAT_META[format].ext;
    const formatSummary = {
      syntax: { count: 0, sum_ceiling: 0 },
      semantics: { count: 0, sum_ceiling: 0 },
      selection: { count: 0, sum_ceiling: 0 },
    };

    for (const item of sourceTasks) {
      const taskDir = path.join(tasksRoot, format, item.name);
      fs.mkdirSync(path.join(taskDir, 'environment'), { recursive: true });
      fs.mkdirSync(path.join(taskDir, 'solution'), { recursive: true });
      fs.mkdirSync(path.join(taskDir, 'tests'), { recursive: true });

      let instruction = '';
      let solutionText = '';
      let oracleCeiling = 1.0;
      let specObj = {};
      const hasLlm = item.kind === 'semantics';

      if (item.kind === 'syntax') {
        const derived = deriveFormatsFromYmd(item.solution);
        instruction = adaptSyntaxInstruction(item.name, item.instruction, format);
        solutionText = derived[format] + '\n';
        const evalRes = await evaluateAnswer(solutionText, {
          format,
          task_name: item.name,
          task_kind: 'syntax',
          oracle_ceiling: 1,
        });
        oracleCeiling = Number(evalRes.reward.toFixed(4));
        specObj = {
          format,
          task_name: item.name,
          task_kind: 'syntax',
          aggregation: 'mean',
          oracle_ceiling: oracleCeiling,
          dimensions: evalRes.checks.map(c => ({ name: c.name, type: 'rule' })),
        };
      } else if (item.kind === 'selection') {
        instruction = adaptSelectionInstruction(item.instruction, format);
        solutionText = convertSelectionSolution(item.solution, format);
        const selKeys = Object.keys(JSON.parse(item.solution));
        const evalRes = await evaluateAnswer(solutionText, {
          format,
          task_name: item.name,
          task_kind: 'selection',
          aggregation: item.spec.aggregation || 'mean',
          selection_keys: selKeys,
          oracle_ceiling: 1,
        });
        oracleCeiling = Number(evalRes.reward.toFixed(4));
        specObj = {
          format,
          task_name: item.name,
          task_kind: 'selection',
          aggregation: item.spec.aggregation || 'mean',
          selection_keys: selKeys,
          oracle_ceiling: oracleCeiling,
          dimensions: evalRes.checks.map(c => ({ name: c.name, type: 'rule' })),
        };
        if (item.response_format) {
          fs.writeFileSync(
            path.join(taskDir, 'response-format.json'),
            JSON.stringify(item.response_format, null, 2) + '\n'
          );
        }
      } else if (item.kind === 'semantics') {
        const snippet = extractSemanticsYmdSnippet(item.name, item.instruction);
        const derived = deriveFormatsFromYmd(snippet);
        instruction = adaptSemanticsInstruction(item.name, item.instruction, format, derived[format]);
        solutionText = item.solution;
        if (format === 'directive-md' && Object.hasOwn(DIRECTIVE_MD_SEMANTICS_ORACLE_CEILING, item.name)) {
          oracleCeiling = Number(DIRECTIVE_MD_SEMANTICS_ORACLE_CEILING[item.name].toFixed(4));
        } else {
          oracleCeiling = 1.0;
        }
        specObj = {
          format,
          task_name: item.name,
          task_kind: 'semantics',
          aggregation: 'mean',
          oracle_ceiling: oracleCeiling,
          instruction_file: 'instruction.md',
          reference_file: 'reference.txt',
          dimensions: item.spec.dimensions.map(d => ({
            name: d.name,
            type: 'llm',
            reference: Boolean(d.reference),
            rubric: format === 'ymd' ? d.rubric : generalizeRubricForMultiFormat(d.rubric),
          })),
        };
        fs.writeFileSync(path.join(taskDir, 'tests/instruction.md'), instruction);
        fs.writeFileSync(path.join(taskDir, 'tests/reference.txt'), item.reference || item.solution);
        fs.writeFileSync(path.join(taskDir, 'tests/docker-compose.yaml'), bridgeCompose);
      }

      formatSummary[item.kind].count += 1;
      formatSummary[item.kind].sum_ceiling += oracleCeiling;

      // Write task files
      fs.writeFileSync(path.join(taskDir, 'instruction.md'), instruction.endsWith('\n') ? instruction : instruction + '\n');
      fs.writeFileSync(path.join(taskDir, 'task.toml'), buildTaskToml({ format, item, hasLlm }));

      // Agent environment
      fs.writeFileSync(
        path.join(taskDir, 'environment/Dockerfile'),
        'FROM yuque-syntax-harbor/pi-syntax:1.5.2\n\nWORKDIR /app\nRUN mkdir -p /app/output\n'
      );
      fs.writeFileSync(path.join(taskDir, 'environment/docker-compose.yaml'), bridgeCompose);

      // Reference solution
      const outFile = `answer.${ext}`;
      fs.writeFileSync(path.join(taskDir, 'solution', outFile), solutionText);
      const solveSh = `#!/usr/bin/env bash\nset -euo pipefail\nmkdir -p /app/output\ncp /solution/${outFile} /app/output/${outFile}\n`;
      fs.writeFileSync(path.join(taskDir, 'solution/solve.sh'), solveSh);
      fs.chmodSync(path.join(taskDir, 'solution/solve.sh'), 0o755);

      // Verifier container
      fs.writeFileSync(path.join(taskDir, 'tests/spec.json'), JSON.stringify(specObj, null, 2) + '\n');
      const testSh = `#!/usr/bin/env bash\nset -euo pipefail\nnode /opt/format-core/src/verifier.cjs "/app/output/${outFile}" "/tests/spec.json" "/logs/verifier"\n`;
      fs.writeFileSync(path.join(taskDir, 'tests/test.sh'), testSh);
      fs.chmodSync(path.join(taskDir, 'tests/test.sh'), 0o755);

      const copyExtras = hasLlm ? 'COPY spec.json test.sh instruction.md reference.txt ./\n' : 'COPY spec.json test.sh ./\n';
      fs.writeFileSync(
        path.join(taskDir, 'tests/Dockerfile'),
        `FROM yuque-syntax-harbor/verifier-base:1.0.0\n\nWORKDIR /tests\n${copyExtras}RUN chmod +x /tests/test.sh\n`
      );

      manifest.tasks.push({
        format,
        task: item.name,
        kind: item.kind,
        output_file: outFile,
        oracle_ceiling: oracleCeiling,
        solution_chars: Buffer.from(solutionText).length,
      });
    }

    const totalCount =
      formatSummary.syntax.count + formatSummary.semantics.count + formatSummary.selection.count;
    const totalSum =
      formatSummary.syntax.sum_ceiling + formatSummary.semantics.sum_ceiling + formatSummary.selection.sum_ceiling;
    manifest.oracle_summary[format] = {
      overall_mean_ceiling: Number((totalSum / totalCount).toFixed(4)),
      syntax_mean_ceiling: Number((formatSummary.syntax.sum_ceiling / formatSummary.syntax.count).toFixed(4)),
      semantics_mean_ceiling: Number((formatSummary.semantics.sum_ceiling / formatSummary.semantics.count).toFixed(4)),
      selection_mean_ceiling: Number((formatSummary.selection.sum_ceiling / formatSummary.selection.count).toFixed(4)),
    };
  }

  fs.writeFileSync(path.join(tasksRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Materialized', manifest.total_materialized_tasks, 'tasks across', FORMATS.join(', '));
  console.log('Oracle Fidelity Ceilings:', JSON.stringify(manifest.oracle_summary, null, 2));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
