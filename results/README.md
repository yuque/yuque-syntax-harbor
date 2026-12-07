# Published results

One directory per model under test, written by `scripts/publish_results.py` (or `run_syntax_suite.py --publish`) from a finished batch in the git-ignored `jobs/` directory. `index.json` lists the models in display order; the first one is the primary model in the README.

```
results/
  index.json
  <model-slug>/
    summary.json      # model, judge, pricing, git commit, timestamps, task file hashes
    audit.json        # one row per trial: score, tokens, latency, audit checks
    comparison.json   # aggregated matrix; the source of every README number
    trials/<format>/<task>/<condition>/
      answer.*        # the model's answer exactly as returned
      details.json    # verifier verdict for every criterion (judge reasons included)
      metrics.json    # token usage and streaming timings
```

`python3 scripts/generate_readme_charts.py` regenerates the SVG charts and the README result tables from these files.
