#!/usr/bin/env python3
"""Generate Artificial Analysis-style light/dark SVG benchmark cards (EN + zh-CN)."""

from __future__ import annotations

import argparse
from html import escape
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

CAP_ORDER = ["ymd", "lake", "json", "directive-md"]

FMT_STYLE = {
    "ymd": {"label": "YMD", "light": "#2b9e44", "dark": "#3fb950"},
    "lake": {"label": "Lake", "light": "#0866ff", "dark": "#388bfd"},
    "json": {"label": "JSON", "light": "#18181b", "dark": "#e6edf3"},
    "directive-md": {"label": "Directive MD", "light": "#f97316", "dark": "#fb923c"},
}

THEMES = {
    "light": {
        "card": "#ffffff",
        "border": "#e4e4e7",
        "ink": "#09090b",
        "sub": "#71717a",
        "grid": "#d4d4d8",
        "dot_fill": "#ffffff",
        "dot_stroke": "#18181b",
        "dot_stroke_json": "#a1a1aa",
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
        "dot_fill": "#0d1117",
        "dot_stroke": "#f0f6fc",
        "dot_stroke_json": "#0d1117",
        "legend_muted": "#8b949e",
        "legend_solid": "#e6edf3",
        "bar_ink_on_json": "#0d1117",
        "read_ink": "#f0f6fc",
    },
}

SERIF_EN = 'Georgia, "Times New Roman", serif'
TITLE_ZH = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
SANS = '-apple-system, BlinkMacSystemFont, "Inter", "Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'

I18N = {
    "en": {
        "title_font": SERIF_EN,
        "title_size": "24",
        "title_weight": "400",
        "cap_svg_title": "Overall Score and Reading vs. Writing Capability",
        "c1_title": "Overall Score",
        "c1_sub": "Benchmark score across 51 tasks · Higher is better",
        "c1_leg": "Zero-shot baseline",
        "c2_title": "Reading vs. Writing",
        "c2_sub": "Accuracy by task direction (%) · Higher is better",
        "c2_leg_r": "Reading (17 tasks)",
        "c2_leg_w": "Writing (34 tasks)",
        "c2_leg_w_x": 148,
        "eff_svg_title": "Tokens per Task and Response Time Efficiency",
        "c3_title": "Tokens per Task",
        "c3_sub": "Dynamic input + output tokens · Lower is better",
        "c3_leg_in": "Input tokens",
        "c3_leg_out": "Output tokens",
        "c3_leg_out_x": 108,
        "c4_title": "Response Time",
        "c4_sub": "Mean latency per task (seconds) · Lower is better",
        "c4_leg_first": "First visible content",
        "c4_leg_full": "Full completion",
        "c4_leg_full_x": 150,
    },
    "zh-CN": {
        "title_font": TITLE_ZH,
        "title_size": "22",
        "title_weight": "600",
        "cap_svg_title": "综合得分与富文本读写准确率",
        "c1_title": "综合得分",
        "c1_sub": "51 道富文本任务平均得分 · 越高越优",
        "c1_leg": "零样本基线",
        "c2_title": "阅读与写作",
        "c2_sub": "按任务方向统计准确率 (%) · 越高越优",
        "c2_leg_r": "阅读理解 (17 题)",
        "c2_leg_w": "内容生成 (34 题)",
        "c2_leg_w_x": 134,
        "eff_svg_title": "单题 Token 消耗与响应耗时",
        "c3_title": "单题 Token 消耗",
        "c3_sub": "动态输入 + 输出 Token · 越低越优",
        "c3_leg_in": "输入 Token",
        "c3_leg_out": "输出 Token",
        "c3_leg_out_x": 106,
        "c4_title": "响应耗时",
        "c4_sub": "单题平均流式延迟（秒）· 越低越优",
        "c4_leg_first": "首字可见",
        "c4_leg_full": "完整生成",
        "c4_leg_full_x": 92,
    },
}


def card_shell(
    t: dict,
    s: dict,
    x: float,
    y: float,
    w: float,
    h: float,
    sq_color: str,
    title: str,
    subtitle: str,
    legend_svg: str,
) -> str:
    return (
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="18" fill="{t["card"]}" stroke="{t["border"]}" stroke-width="1.2"/>'
        f'<rect x="{x + 30}" y="{y + 28}" width="16" height="16" rx="2" fill="{sq_color}"/>'
        f'<text x="{x + 56}" y="{y + 43}" font-family=\'{s["title_font"]}\' font-size="{s["title_size"]}" font-weight="{s["title_weight"]}" fill="{t["ink"]}">{escape(title)}</text>'
        f'<text x="{x + 30}" y="{y + 68}" font-size="12.5" fill="{t["sub"]}">{escape(subtitle)}</text>'
        f'<g transform="translate({x + 30}, {y + 88})" font-size="12" fill="{t["sub"]}">{legend_svg}</g>'
    )


def build_capability_svg(cmp_data: dict, theme_name: str, lang: str) -> str:
    t = THEMES[theme_name]
    s = I18N[lang]
    W, H = 820, 362
    cw, ch = 398, 354
    top_y, bot_y = 122.0, 308.0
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
            f'<text x="{cx:.1f}" y="{bot_y + 24:.0f}" text-anchor="middle" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'</g>'
        )

    legend1 = (
        f'<circle cx="5" cy="-4" r="4" fill="{t["dot_fill"]}" stroke="{t["legend_muted"]}" stroke-width="1.6"/>'
        f'<text x="15" y="0">{escape(s["c1_leg"])}</text>'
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
            f'<text x="{cx:.1f}" y="{bot_y + 24:.0f}" text-anchor="middle" font-size="12.5" font-weight="500" fill="{t["ink"]}">{escape(st["label"])}</text>'
            f'</g>'
        )

    wx = s["c2_leg_w_x"]
    legend2 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.40"/>'
        f'<text x="18" y="0">{escape(s["c2_leg_r"])}</text>'
        f'<rect x="{wx}" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/>'
        f'<text x="{wx + 18}" y="0">{escape(s["c2_leg_w"])}</text>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family='{SANS}'>
  <title>{escape(s["cap_svg_title"])}</title>
  {card_shell(t, s, c1x, c1y, cw, ch, "#8b5cf6", s["c1_title"], s["c1_sub"], legend1)}
  {grids1}
  {"".join(bars1)}

  {card_shell(t, s, c2x, c2y, cw, ch, "#22c55e", s["c2_title"], s["c2_sub"], legend2)}
  {grids2}
  {"".join(bars2)}
</svg>
'''


def build_efficiency_svg(cmp_data: dict, theme_name: str, lang: str) -> str:
    t = THEMES[theme_name]
    s = I18N[lang]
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

    ox = s["c3_leg_out_x"]
    legend3 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.35"/>'
        f'<text x="18" y="0">{escape(s["c3_leg_in"])}</text>'
        f'<rect x="{ox}" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/>'
        f'<text x="{ox + 18}" y="0">{escape(s["c3_leg_out"])}</text>'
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
    tx2 = lambda sec: xl2 + (sec / max_sec) * w_max2

    ticks2 = "".join(
        f'<line x1="{tx2(sec):.1f}" y1="{c2y + 122}" x2="{tx2(sec):.1f}" y2="{c2y + 308}" stroke="{t["grid"]}" stroke-dasharray="3.5 3.5"/>'
        f'<text x="{tx2(sec):.1f}" y="{c2y + 328}" text-anchor="middle" font-size="12" fill="{t["sub"]}">{sec:.1f}s</text>'
        for sec in (0.0, 1.0, 2.0, 3.0)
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

    fx = s["c4_leg_full_x"]
    legend4 = (
        f'<rect x="0" y="-9" width="12" height="10" rx="2" fill="{t["legend_solid"]}"/>'
        f'<text x="18" y="0">{escape(s["c4_leg_first"])}</text>'
        f'<rect x="{fx}" y="-9" width="12" height="10" rx="2" fill="{t["legend_muted"]}" fill-opacity="0.35"/>'
        f'<text x="{fx + 18}" y="0">{escape(s["c4_leg_full"])}</text>'
    )

    return f'''<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family='{SANS}'>
  <title>{escape(s["eff_svg_title"])}</title>
  {card_shell(t, s, c1x, c1y, cw, ch, "#0ea5e9", s["c3_title"], s["c3_sub"], legend3)}
  {ticks1}
  {"".join(bars3)}

  {card_shell(t, s, c2x, c2y, cw, ch, "#eab308", s["c4_title"], s["c4_sub"], legend4)}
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

    args.out_dir.mkdir(parents=True, exist_ok=True)
    for lang in ("en", "zh-CN"):
        lang_tag = "" if lang == "en" else f".{lang}"
        for theme in ("light", "dark"):
            theme_tag = "" if theme == "light" else "-dark"
            cap_name = f"capability-benchmark{lang_tag}{theme_tag}.svg"
            eff_name = f"efficiency-benchmark{lang_tag}{theme_tag}.svg"
            (args.out_dir / cap_name).write_text(
                build_capability_svg(cmp_data, theme, lang), encoding="utf-8"
            )
            (args.out_dir / eff_name).write_text(
                build_efficiency_svg(cmp_data, theme, lang), encoding="utf-8"
            )
            print(f"Wrote {cap_name} and {eff_name}")


if __name__ == "__main__":
    main()
