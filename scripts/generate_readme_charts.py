#!/usr/bin/env python3
"""Generate Artificial Analysis-style light/dark SVG benchmark cards for README.md."""

from __future__ import annotations

import argparse
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CAP_ORDER = ["ymd", "lake", "json", "directive-md"]

FMT_STYLE = {
    "ymd": {"label": "YMD", "light": "#2b9e44", "dark": "#3fb950", "glyph": "&lt;/&gt;"},
    "lake": {"label": "Lake", "light": "#0866ff", "dark": "#388bfd", "glyph": "&#9672;"},
    "json": {"label": "JSON", "light": "#18181b", "dark": "#e6edf3", "glyph": "{}"},
    "directive-md": {"label": "Directive MD", "light": "#f97316", "dark": "#fb923c", "glyph": ":::"},
}

THEMES = {
    "light": {
        "card": "#ffffff",
        "border": "#e4e4e7",
        "ink": "#09090b",
        "sub": "#71717a",
        "grid": "#d4d4d8",
        "badge_bg": "#f4f4f5",
        "badge_ink": "#3f3f46",
        "dot_fill": "#ffffff",
        "dot_stroke": "#18181b",
        "dot_stroke_json": "#a1a1aa",
        "checker_a": "#fb923c",
        "checker_b": "#ea580c",
        "legend_ck_a": "#cbd5e1",
        "legend_ck_b": "#94a3b8",
        "legend_muted": "#52525b",
        "legend_solid": "#18181b",
        "bar_ink_on_json": "#ffffff",
        "read_ink": "#18181b",
    },
    "dark": {
        "card": "#0d1117",
        "border": "#30363d",
        "ink": "#f0f6fc",
        "sub": "#8b949e",
        "grid": "#30363d",
        "badge_bg": "#21262d",
        "badge_ink": "#c9d1d9",
        "dot_fill": "#0d1117",
        "dot_stroke": "#f0f6fc",
        "dot_stroke_json": "#0d1117",
        "checker_a": "#fb923c",
        "checker_b": "#c2410c",
        "legend_ck_a": "#484f58",
        "legend_ck_b": "#6e7681",
        "legend_muted": "#8b949e",
        "legend_solid": "#e6edf3",
        "bar_ink_on_json": "#0d1117",
        "read_ink": "#f0f6fc",
    },
}

SERIF = 'Georgia, "Times New Roman", serif'
SANS = '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", "PingFang SC", sans-serif'


def card_shell(t: dict, x: float, y: float, w: float, h: float, sq_color: str, title: str, subtitle: str, legend_svg: str) -> str:
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{t["card"]}" stroke="{t["border"]}" stroke-width="1.2"/>'
        f'<rect x="{x + 30}" y="{y + 28}" width="16" height="16" rx="2" fill="{sq_color}"/>'
        f'<text x="{x + 56}" y="{y + 43}" font-family=\'{SERIF}\' font-size="24" fill="{t["ink"]}">{escape(title)}</text>'
        f'<text x="{x + 30}" y="{y + 68}" font-size="12.5" fill="{t["sub"]}">{escape(subtitle)}</text>'
        f'<g transform="translate({x + 30}, {y + 88})" font-size="12" fill="{t["sub"]}">{legend_svg}</g>'
    )


def build_capability_svg(cmp_data: dict, manifest: dict, theme_name: str) -> str:
    t = THEMES[theme_name]
    W, H = 820, 362
    cw, ch = 398, 354
    top_y, bot_y = 122.0, 298.0
    plot_h = bot_y - top_y
    y_val = lambda v: bot_y - (v / 100.0) * plot_h
    matrix = cmp_data["matrix"]

    # Card 1: Overall Score (YMD first)
    c1x, c1y = 2, 4
    grids1 = "".join(
        f'<line x1="{c1x + 30}" y1="{y_val(g):.1f}" x2="{c1x + cw - 30}" y2="{y_val(g):.1f}" stroke="{t["grid"]}" stroke-dasharray="3.5 3.5"/>'
        for g in (0, 25, 50, 75, 100)
    )

    slot_w = (cw - 60.0) / len(CAP_ORDER)
    bars1 = []
    for i, fmt in enumerate(CAP_ORDER):
        st = FMT_STYLE[fmt]
        col = st[theme_name]
        s1 = round((matrix[fmt]["with_syntax"]["mean_score"] or 0) * 100)
        s0 = round((matrix[fmt]["without_syntax"]["mean_score"] or 0) * 100)
        cx = c1x + 30 + slot_w * (i + 0.5)
        bw = 44.0
        by = y_val(s1)
        bh = bot_y - by
        num_fill = t["bar_ink_on_json"] if fmt == "json" else "#ffffff"
        dot_stroke = t["dot_stroke_json"] if fmt == "json" else t["dot_stroke"]

        bars1.append(
            f'<g>'
            f'<rect x="{cx - bw/2:.1f}" y="{by:.1f}" width="{bw:.0f}" height="{bh:.1f}" rx="6" fill="{col}"/>'
            f'<text x="{cx:.1f}" y="{by + 23:.1f}" text-anchor="middle" font-size="14" font-weight="600" fill="{num_fill}">{s1}</text>'
            f'<circle cx="{cx:.1f}" cy="{y_val(s0):.1f}" r="5" fill="{t["dot_fill"]}" stroke="{dot_stroke}" stroke-width="1.8"/>'
            f'<rect x="{cx - 12:.1f}" y="{bot_y + 10:.0f}" width="24" height="18" rx="4" fill="{t["badge_bg"]}"/>'
            f'<text x="{cx:.1f}" y="{bot_y + 22.5:.1f}" text-anchor="middle" font-size="10" font-weight="700" fill="{t["badge_ink"]}">{st["glyph"]}</text>'
            f'<text x="{cx:.1f}" y="{bot_y + 44:.0f}" text-anchor="middle" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'</g>'
        )

    legend1 = (
        f'<circle cx="5" cy="-4" r="4" fill="{t["dot_fill"]}" stroke="{t["legend_muted"]}" stroke-width="1.6"/>'
        f'<text x="15" y="0">Zero-shot baseline</text>'
    )

    # Card 2: Reading vs. Writing (17 reading tasks vs 34 generation tasks, YMD first)
    c2x, c2y = 420, 4
    grids2 = "".join(
        f'<line x1="{c2x + 30}" y1="{y_val(g):.1f}" x2="{c2x + cw - 30}" y2="{y_val(g):.1f}" stroke="{t["grid"]}" stroke-dasharray="3.5 3.5"/>'
        for g in (0, 25, 50, 75, 100)
    )

    bars2 = []
    for i, fmt in enumerate(CAP_ORDER):
        st = FMT_STYLE[fmt]
        col = st[theme_name]
        bk = matrix[fmt]["with_syntax"]["by_kind"]
        n_sem = bk["semantics"]["count"]
        n_syn = bk["syntax"]["count"]
        n_sel = bk["selection"]["count"]
        read_sc = round((bk["semantics"]["mean_score"] or 0) * 100)
        write_sc = round(
            (((bk["syntax"]["mean_score"] or 0) * n_syn + (bk["selection"]["mean_score"] or 0) * n_sel) / (n_syn + n_sel)) * 100
        )

        cx = c2x + 30 + slot_w * (i + 0.5)
        bw = 24.0
        ry, rh = y_val(read_sc), bot_y - y_val(read_sc)
        wy, wh = y_val(write_sc), bot_y - y_val(write_sc)
        w_num_fill = t["bar_ink_on_json"] if fmt == "json" else "#ffffff"

        bars2.append(
            f'<g>'
            f'<rect x="{cx - bw - 2:.1f}" y="{ry:.1f}" width="{bw:.0f}" height="{rh:.1f}" rx="5" fill="{col}" fill-opacity="0.34"/>'
            f'<text x="{cx - bw/2 - 2:.1f}" y="{ry + 19:.1f}" text-anchor="middle" font-size="11.5" font-weight="700" fill="{t["read_ink"]}">{read_sc}</text>'
            f'<rect x="{cx + 2:.1f}" y="{wy:.1f}" width="{bw:.0f}" height="{wh:.1f}" rx="5" fill="{col}"/>'
            f'<text x="{cx + bw/2 + 2:.1f}" y="{wy + 19:.1f}" text-anchor="middle" font-size="11.5" font-weight="700" fill="{w_num_fill}">{write_sc}</text>'
            f'<rect x="{cx - 12:.1f}" y="{bot_y + 10:.0f}" width="24" height="18" rx="4" fill="{t["badge_bg"]}"/>'
            f'<text x="{cx:.1f}" y="{bot_y + 22.5:.1f}" text-anchor="middle" font-size="10" font-weight="700" fill="{t["badge_ink"]}">{st["glyph"]}</text>'
            f'<text x="{cx:.1f}" y="{bot_y + 44:.0f}" text-anchor="middle" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'</g>'
        )

    legend2 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.40"/><text x="18" y="0">Reading (17 tasks)</text>'
        f'<rect x="148" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/><text x="166" y="0">Writing (34 tasks)</text>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family='{SANS}'>
  <title>Overall Score and Reading vs. Writing Capability</title>
  {card_shell(t, c1x, c1y, cw, ch, "#8b5cf6", "Overall Score", "Benchmark score across 51 tasks · Higher is better", legend1)}
  {grids1}
  {"".join(bars1)}

  {card_shell(t, c2x, c2y, cw, ch, "#22c55e", "Reading vs. Writing", "Accuracy by task direction (%) · Higher is better", legend2)}
  {grids2}
  {"".join(bars2)}
</svg>
'''


def build_efficiency_svg(cmp_data: dict, theme_name: str) -> str:
    t = THEMES[theme_name]
    W, H = 820, 362
    cw, ch = 398, 354
    matrix = cmp_data["matrix"]

    # Sort efficiency rows with YMD strictly first, followed by ascending cost/tokens
    eff_order = ["ymd"] + sorted(
        [f for f in CAP_ORDER if f != "ymd"],
        key=lambda f: (matrix[f]["with_syntax"]["mean_dynamic_input_tokens"] or 0) + (matrix[f]["with_syntax"]["mean_output_tokens"] or 0),
    )

    ymd_m = matrix["ymd"]["with_syntax"]
    ymd_tot_tok = (ymd_m["mean_dynamic_input_tokens"] or 0) + (ymd_m["mean_output_tokens"] or 0)
    ymd_e2e_s = (ymd_m["mean_elapsed_ms"] or 1) / 1000.0

    # Card 3: Tokens per Task (Left-aligned Horizontal Stacked Bar)
    c1x, c1y = 2, 4
    xl1, xr1 = c1x + 112.0, c1x + cw - 78.0
    w_max1 = xr1 - xl1
    max_tok = 900.0
    tx1 = lambda v: xl1 + (v / max_tok) * w_max1

    ticks1 = "".join(
        f'<line x1="{tx1(tk):.1f}" y1="{c1y + 122}" x2="{tx1(tk):.1f}" y2="{c1y + 308}" stroke="{t["grid"]}" stroke-dasharray="3.5 3.5"/>'
        f'<text x="{tx1(tk):.1f}" y="{c1y + 328}" text-anchor="middle" font-size="12" fill="{t["sub"]}">{tk}</text>'
        for tk in (0, 300, 600, 900)
    )

    bars3 = []
    for i, fmt in enumerate(eff_order):
        st = FMT_STYLE[fmt]
        col = st[theme_name]
        m = matrix[fmt]["with_syntax"]
        inp = round(m["mean_dynamic_input_tokens"] or 0)
        out = round(m["mean_output_tokens"] or 0)
        tot = inp + out
        mult = tot / ymd_tot_tok if ymd_tot_tok else 1.0
        ry = c1y + 136 + i * 44
        w_in = (inp / max_tok) * w_max1
        w_out = (out / max_tok) * w_max1
        w_tot = w_in + w_out
        cid = f"clip-tok-{i}"

        bars3.append(
            f'<g>'
            f'<defs><clipPath id="{cid}"><rect x="{xl1:.1f}" y="{ry}" width="{w_tot:.1f}" height="26" rx="5"/></clipPath></defs>'
            f'<text x="{xl1 - 12:.1f}" y="{ry + 17}" text-anchor="end" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'<g clip-path="url(#{cid})">'
            f'<rect x="{xl1:.1f}" y="{ry}" width="{w_in:.1f}" height="26" fill="{col}" fill-opacity="0.32"/>'
            f'<rect x="{xl1 + w_in:.1f}" y="{ry}" width="{w_out:.1f}" height="26" fill="{col}"/>'
            f'</g>'
            f'<text x="{xl1 + w_tot + 8:.1f}" y="{ry + 17.5}" font-size="12.5" font-weight="600" fill="{t["ink"]}">{tot} <tspan fill="{t["sub"]}" font-weight="400">({mult:.1f}&#215;)</tspan></text>'
            f'</g>'
        )

    legend3 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.35"/><text x="18" y="0">Input tokens</text>'
        f'<rect x="108" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/><text x="126" y="0">Output tokens</text>'
    )

    # Card 4: Response Time (YMD first, 2-Stage First Visible Content -> Full Completion)
    lat_order = ["ymd"] + sorted(
        [f for f in CAP_ORDER if f != "ymd"],
        key=lambda f: matrix[f]["with_syntax"]["mean_elapsed_ms"] or 0,
    )
    c2x, c2y = 420, 4
    xl2, xr2 = c2x + 112.0, c2x + cw - 82.0
    w_max2 = xr2 - xl2
    max_sec = 3.0
    tx2 = lambda s: xl2 + (s / max_sec) * w_max2

    ticks2 = "".join(
        f'<line x1="{tx2(s):.1f}" y1="{c2y + 122}" x2="{tx2(s):.1f}" y2="{c2y + 308}" stroke="{t["grid"]}" stroke-dasharray="3.5 3.5"/>'
        f'<text x="{tx2(s):.1f}" y="{c2y + 328}" text-anchor="middle" font-size="12" fill="{t["sub"]}">{s:.1f}s</text>'
        for s in (0.0, 1.0, 2.0, 3.0)
    )

    bars4 = []
    for i, fmt in enumerate(lat_order):
        st = FMT_STYLE[fmt]
        col = st[theme_name]
        m = matrix[fmt]["with_syntax"]
        ttfr_s = (m["mean_ttfr_ms"] or 0) / 1000.0
        e2e_s = (m["mean_elapsed_ms"] or 0) / 1000.0
        mult = e2e_s / ymd_e2e_s if ymd_e2e_s else 1.0
        ry = c2y + 136 + i * 44
        w_first = (ttfr_s / max_sec) * w_max2
        w_tot = (e2e_s / max_sec) * w_max2
        cid = f"clip-lat-{i}"

        bars4.append(
            f'<g>'
            f'<defs><clipPath id="{cid}"><rect x="{xl2:.1f}" y="{ry}" width="{w_tot:.1f}" height="26" rx="5"/></clipPath></defs>'
            f'<text x="{xl2 - 12:.1f}" y="{ry + 17}" text-anchor="end" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'<g clip-path="url(#{cid})">'
            f'<rect x="{xl2:.1f}" y="{ry}" width="{w_tot:.1f}" height="26" fill="{col}" fill-opacity="0.28"/>'
            f'<rect x="{xl2:.1f}" y="{ry}" width="{w_first:.1f}" height="26" fill="{col}"/>'
            f'</g>'
            f'<text x="{xl2 + w_tot + 8:.1f}" y="{ry + 17.5}" font-size="12.5" font-weight="600" fill="{t["ink"]}">{e2e_s:.2f}s <tspan fill="{t["sub"]}" font-weight="400">({mult:.1f}&#215;)</tspan></text>'
            f'</g>'
        )

    legend4 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/><text x="18" y="0">First visible content</text>'
        f'<rect x="150" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.35"/><text x="168" y="0">Full completion</text>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family='{SANS}'>
  <title>Tokens per Task and Response Time Efficiency</title>
  {card_shell(t, c1x, c1y, cw, ch, "#0ea5e9", "Tokens per Task", "Dynamic input + output tokens · Lower is better", legend3)}
  {ticks1}
  {"".join(bars3)}

  {card_shell(t, c2x, c2y, cw, ch, "#eab308", "Response Time", "Mean latency per task (seconds) · Lower is better", legend4)}
  {ticks2}
  {"".join(bars4)}
</svg>
'''


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--batch",
        default="deepseek-v3-4formats-ttft-20261202-batch",
        help="Batch directory name under jobs/",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=ROOT / "docs/assets",
        help="Output directory for SVG files",
    )
    args = parser.parse_args()

    batch_dir = ROOT / "jobs" / args.batch
    cmp_data = json.loads((batch_dir / "comparison.json").read_text(encoding="utf-8"))
    manifest = json.loads((ROOT / "tasks/manifest.json").read_text(encoding="utf-8"))

    args.out_dir.mkdir(parents=True, exist_ok=True)
    for theme in ("light", "dark"):
        suffix = "" if theme == "light" else "-dark"
        (args.out_dir / f"capability-benchmark{suffix}.svg").write_text(
            build_capability_svg(cmp_data, manifest, theme), encoding="utf-8"
        )
        (args.out_dir / f"efficiency-benchmark{suffix}.svg").write_text(
            build_efficiency_svg(cmp_data, theme), encoding="utf-8"
        )
        print(f"Wrote capability-benchmark{suffix}.svg and efficiency-benchmark{suffix}.svg")


if __name__ == "__main__":
    main()
