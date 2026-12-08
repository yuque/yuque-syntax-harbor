# Published results

One directory per model under test, written by `scripts/publish_results.py` (or `run_syntax_suite.py --publish`) from a finished batch in the git-ignored `jobs/` directory. `index.json` lists the models in display order; the first one is the primary model in the README.

```
results/
  index.json
  <model-slug>/
    summary.json      # model, judge, pricing, git commit, timestamps; batches merged in later
    comparison.json   # aggregated matrix; the source of every README number
    scores.jsonl      # one line per trial: score, parse result, audit result, tokens, latency
```

Only conclusions are committed. Answers, judge verdicts and stream logs are run artifacts; they stay in `jobs/` so the repository does not grow with every run. `run_syntax_suite.py --kind ... --publish` adds a batch of some task kinds to a model's results, rebuilding `comparison.json` from `scores.jsonl`.

`python3 scripts/generate_readme_charts.py` regenerates the SVG charts and the README result tables from these files.
