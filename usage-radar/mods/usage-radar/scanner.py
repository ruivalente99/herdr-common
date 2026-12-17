#!/usr/bin/env python3
"""Zero-dependency local session usage & cost scanner for Usage Radar (Herdr mod).

Scans local CLI session transcripts modified within the requested day window:
  - Claude Code: ~/.claude/projects/**/*.jsonl
  - Codex:       ~/.codex/sessions/**/*.jsonl
  - Pi:          ~/.pi/agent/sessions/**/*.jsonl
  - Gemini CLI:  ~/.gemini/tmp/**/chats/*.json

Outputs a single JSON summary to stdout.
"""
import argparse
from datetime import datetime, timedelta, timezone
import json
import os
from pathlib import Path
import sys
import time

# USD per 1M tokens: (input, output, cache_write, cache_read)
PRICING_RULES = [
    ("claude-opus", (15.0, 75.0, 18.75, 1.50)),
    ("opus", (15.0, 75.0, 18.75, 1.50)),
    ("claude-sonnet", (3.0, 15.0, 3.75, 0.30)),
    ("sonnet", (3.0, 15.0, 3.75, 0.30)),
    ("claude-haiku", (0.80, 4.0, 1.00, 0.08)),
    ("haiku", (0.80, 4.0, 1.00, 0.08)),
    ("gpt-5", (2.50, 10.0, 2.50, 0.25)),
    ("o3", (2.00, 8.0, 2.00, 0.50)),
    ("o4-mini", (1.10, 4.40, 1.10, 0.275)),
    ("codex", (2.00, 8.0, 2.00, 0.50)),
    ("gpt-4.1", (2.00, 8.0, 2.00, 0.50)),
    ("gpt-4o", (2.50, 10.0, 2.50, 1.25)),
    ("gemini-2.5-pro", (1.25, 10.0, 1.25, 0.31)),
    ("gemini-3", (1.25, 10.0, 1.25, 0.31)),
    ("gemini-2.5-flash", (0.30, 2.50, 0.30, 0.075)),
    ("gemini", (0.50, 3.00, 0.50, 0.12)),
    ("deepseek", (0.55, 2.19, 0.55, 0.14)),
]
DEFAULT_PRICING = (3.0, 15.0, 3.75, 0.30)


def model_rates(model_name):
    low = (model_name or "").strip().lower()
    for needle, rates in PRICING_RULES:
        if needle in low:
            return rates
    return DEFAULT_PRICING


def compute_cost_usd(model_name, inp, out, cache_write, cache_read):
    r_in, r_out, r_cw, r_cr = model_rates(model_name)
    return (
        inp * r_in
        + out * r_out
        + cache_write * r_cw
        + cache_read * r_cr
    ) / 1_000_000.0


def parse_iso_ts(raw):
    if not raw:
        return None
    if isinstance(raw, (int, float)):
        return float(raw) / 1000.0 if raw > 1e12 else float(raw)
    text = str(raw).strip()
    if not text:
        return None
    if text.endswith("Z"):
        text = text[:-1] + "+00:00"
    try:
        return datetime.fromisoformat(text).timestamp()
    except Exception:
        return None


def project_label_from_cwd(cwd, fallback_file):
    if cwd:
        p = Path(str(cwd))
        name = p.name.strip()
        if name and not name.startswith("scratch-"):
            return name[:24]
        if name.startswith("scratch-"):
            return "Claude Scratch"
    stem = Path(fallback_file).parent.name
    if "scratch" in stem.lower():
        return "Claude Scratch"
    parts = [seg for seg in stem.split("-") if seg]
    return (parts[-1] if parts else "Workspace")[:24]


def new_bucket():
    return {
        "costUsd": 0.0,
        "inputTokens": 0,
        "outputTokens": 0,
        "cacheWriteTokens": 0,
        "cacheReadTokens": 0,
        "thinkingTokens": 0,
        "totalTokens": 0,
        "turns": 0,
    }


def add_to_bucket(bucket, rec):
    bucket["costUsd"] += rec["cost"]
    bucket["inputTokens"] += rec["inp"]
    bucket["outputTokens"] += rec["out"]
    bucket["cacheWriteTokens"] += rec["cw"]
    bucket["cacheReadTokens"] += rec["cr"]
    bucket["thinkingTokens"] += rec["think"]
    bucket["totalTokens"] += rec["inp"] + rec["out"] + rec["cw"] + rec["cr"]
    bucket["turns"] += 1


def scan_claude(home, cutoff_ts, records):
    root = home / ".claude" / "projects"
    if not root.exists():
        return 0
    files_scanned = 0
    for dirpath, _dirnames, filenames in os.walk(root):
        for fname in filenames:
            if not fname.endswith(".jsonl"):
                continue
            fpath = Path(dirpath) / fname
            try:
                if fpath.stat().st_mtime < cutoff_ts:
                    continue
            except OSError:
                continue
            files_scanned += 1
            seen_turns = {}
            anon_idx = 0
            try:
                with fpath.open("r", encoding="utf-8", errors="ignore") as fh:
                    for line in fh:
                        if '"usage"' not in line:
                            continue
                        try:
                            obj = json.loads(line)
                        except Exception:
                            continue
                        msg = obj.get("message")
                        if not isinstance(msg, dict):
                            continue
                        usage = msg.get("usage")
                        if not isinstance(usage, dict):
                            continue
                        ts = parse_iso_ts(obj.get("timestamp"))
                        if ts is None or ts < cutoff_ts:
                            continue
                        model = str(msg.get("model") or "claude-unknown")
                        if model == "<synthetic>":
                            continue
                        inp = int(usage.get("input_tokens") or 0)
                        out = int(usage.get("output_tokens") or 0)
                        cw = int(usage.get("cache_creation_input_tokens") or 0)
                        cr = int(usage.get("cache_read_input_tokens") or 0)
                        out_det = usage.get("output_tokens_details")
                        think = int(out_det.get("thinking_tokens") or 0) if isinstance(out_det, dict) else 0
                        if inp + out + cw + cr == 0:
                            continue
                        turn_id = obj.get("requestId") or msg.get("id")
                        if not turn_id:
                            anon_idx += 1
                            turn_id = f"anon-{anon_idx}"
                        total = inp + out + cw + cr
                        prev = seen_turns.get(turn_id)
                        if prev is None or total >= prev["total"]:
                            seen_turns[turn_id] = {
                                "ts": ts,
                                "provider": "Claude",
                                "model": model,
                                "project": project_label_from_cwd(obj.get("cwd"), fpath),
                                "inp": inp,
                                "out": out,
                                "cw": cw,
                                "cr": cr,
                                "think": think,
                                "total": total,
                                "cost": compute_cost_usd(model, inp, out, cw, cr),
                            }
            except OSError:
                continue
            records.extend(seen_turns.values())
    return files_scanned


def scan_codex(home, cutoff_ts, records):
    root = home / ".codex" / "sessions"
    if not root.exists():
        return 0
    files_scanned = 0
    for dirpath, _dirnames, filenames in os.walk(root):
        for fname in filenames:
            if not fname.endswith(".jsonl"):
                continue
            fpath = Path(dirpath) / fname
            try:
                if fpath.stat().st_mtime < cutoff_ts:
                    continue
            except OSError:
                continue
            files_scanned += 1
            last_model = "gpt-5-codex"
            last_cwd = None
            prev_totals = None
            try:
                with fpath.open("r", encoding="utf-8", errors="ignore") as fh:
                    for line in fh:
                        if "token" not in line and "model" not in line and "cwd" not in line:
                            continue
                        try:
                            obj = json.loads(line)
                        except Exception:
                            continue
                        payload = obj.get("payload") if isinstance(obj.get("payload"), dict) else obj
                        if isinstance(payload.get("cwd"), str):
                            last_cwd = payload["cwd"]
                        if isinstance(payload.get("model"), str):
                            last_model = payload["model"]
                        info = payload.get("info") if isinstance(payload.get("info"), dict) else {}
                        usage = (
                            info.get("last_token_usage")
                            or payload.get("usage")
                            or info.get("total_token_usage")
                        )
                        if not isinstance(usage, dict):
                            continue
                        ts = parse_iso_ts(obj.get("timestamp")) or fpath.stat().st_mtime
                        if ts < cutoff_ts:
                            continue
                        inp = int(usage.get("input_tokens") or 0)
                        out = int(usage.get("output_tokens") or 0)
                        cr = int(usage.get("cached_input_tokens") or usage.get("cache_read_input_tokens") or 0)
                        think = int(usage.get("reasoning_output_tokens") or 0)
                        if info.get("last_token_usage") is None and info.get("total_token_usage") is usage:
                            if prev_totals is not None:
                                inp = max(0, inp - prev_totals[0])
                                out = max(0, out - prev_totals[1])
                                cr = max(0, cr - prev_totals[2])
                            prev_totals = (
                                int(usage.get("input_tokens") or 0),
                                int(usage.get("output_tokens") or 0),
                                int(usage.get("cached_input_tokens") or 0),
                            )
                        non_cached_in = max(0, inp - cr)
                        if non_cached_in + out + cr == 0:
                            continue
                        records.append({
                            "ts": ts,
                            "provider": "Codex",
                            "model": last_model,
                            "project": project_label_from_cwd(last_cwd, fpath),
                            "inp": non_cached_in,
                            "out": out,
                            "cw": 0,
                            "cr": cr,
                            "think": think,
                            "cost": compute_cost_usd(last_model, non_cached_in, out, 0, cr),
                        })
            except OSError:
                continue
    return files_scanned


def scan_pi(home, cutoff_ts, records):
    root = home / ".pi" / "agent" / "sessions"
    if not root.exists():
        return 0
    files_scanned = 0
    for dirpath, _dirnames, filenames in os.walk(root):
        for fname in filenames:
            if not fname.endswith(".jsonl"):
                continue
            fpath = Path(dirpath) / fname
            try:
                if fpath.stat().st_mtime < cutoff_ts:
                    continue
            except OSError:
                continue
            files_scanned += 1
            cwd = None
            try:
                with fpath.open("r", encoding="utf-8", errors="ignore") as fh:
                    for line in fh:
                        try:
                            obj = json.loads(line)
                        except Exception:
                            continue
                        if isinstance(obj.get("cwd"), str):
                            cwd = obj["cwd"]
                        msg = obj.get("message") if isinstance(obj.get("message"), dict) else obj
                        usage = msg.get("usage")
                        if not isinstance(usage, dict):
                            continue
                        ts = parse_iso_ts(obj.get("timestamp") or msg.get("timestamp")) or fpath.stat().st_mtime
                        if ts < cutoff_ts:
                            continue
                        model = str(msg.get("model") or "pi-agent")
                        inp = int(usage.get("input") or usage.get("input_tokens") or 0)
                        out = int(usage.get("output") or usage.get("output_tokens") or 0)
                        cw = int(usage.get("cacheWrite") or usage.get("cache_creation_input_tokens") or 0)
                        cr = int(usage.get("cacheRead") or usage.get("cache_read_input_tokens") or 0)
                        if inp + out + cw + cr == 0:
                            continue
                        explicit_cost = None
                        cost_obj = usage.get("cost")
                        if isinstance(cost_obj, dict) and isinstance(cost_obj.get("total"), (int, float)):
                            explicit_cost = float(cost_obj["total"])
                        elif isinstance(cost_obj, (int, float)):
                            explicit_cost = float(cost_obj)
                        cost = explicit_cost if explicit_cost is not None else compute_cost_usd(model, inp, out, cw, cr)
                        records.append({
                            "ts": ts,
                            "provider": "Pi",
                            "model": model,
                            "project": project_label_from_cwd(cwd, fpath),
                            "inp": inp,
                            "out": out,
                            "cw": cw,
                            "cr": cr,
                            "think": 0,
                            "cost": cost,
                        })
            except OSError:
                continue
    return files_scanned


def scan_gemini(home, cutoff_ts, records):
    root = home / ".gemini" / "tmp"
    if not root.exists():
        return 0
    files_scanned = 0
    for dirpath, _dirnames, filenames in os.walk(root):
        if Path(dirpath).name != "chats":
            continue
        for fname in filenames:
            if not fname.endswith(".json"):
                continue
            fpath = Path(dirpath) / fname
            try:
                if fpath.stat().st_mtime < cutoff_ts:
                    continue
            except OSError:
                continue
            files_scanned += 1
            try:
                data = json.loads(fpath.read_text(encoding="utf-8", errors="ignore"))
            except Exception:
                continue
            msgs = data.get("messages") if isinstance(data, dict) else None
            if not isinstance(msgs, list):
                continue
            for m in msgs:
                if not isinstance(m, dict):
                    continue
                toks = m.get("tokens")
                if not isinstance(toks, dict):
                    continue
                ts = parse_iso_ts(m.get("timestamp")) or fpath.stat().st_mtime
                if ts < cutoff_ts:
                    continue
                model = str(m.get("model") or "gemini-2.5-pro")
                inp = int(toks.get("input") or 0)
                out = int(toks.get("output") or 0)
                cr = int(toks.get("cached") or 0)
                think = int(toks.get("thoughts") or 0)
                if inp + out + cr == 0:
                    continue
                records.append({
                    "ts": ts,
                    "provider": "Gemini",
                    "model": model,
                    "project": project_label_from_cwd(data.get("cwd"), fpath),
                    "inp": max(0, inp - cr),
                    "out": out + think,
                    "cw": 0,
                    "cr": cr,
                    "think": think,
                    "cost": compute_cost_usd(model, max(0, inp - cr), out + think, 0, cr),
                })
    return files_scanned


def aggregate(records, now_ts, days, window_hours, files_scanned):
    local_tz = datetime.now().astimezone().tzinfo
    now_dt = datetime.fromtimestamp(now_ts, tz=local_tz)
    today_start = now_dt.replace(hour=0, minute=0, second=0, microsecond=0).timestamp()
    window_start = now_ts - window_hours * 3600
    d7_start = (now_dt.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=6)).timestamp()
    d30_start = (now_dt.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=days - 1)).timestamp()

    periods = {
        "today": new_bucket(),
        "window5h": new_bucket(),
        "last7d": new_bucket(),
        "last30d": new_bucket(),
    }

    # Prepare 7 daily slots (oldest -> today)
    daily_keys = []
    daily_map = {}
    for offset in range(6, -1, -1):
        d = (now_dt - timedelta(days=offset)).date()
        iso = d.isoformat()
        daily_keys.append(iso)
        daily_map[iso] = {
            "date": iso,
            "label": d.strftime("%a"),
            "costUsd": 0.0,
            "totalTokens": 0,
            "turns": 0,
        }

    # Breakdowns per period
    def make_breakdowns():
        return {"byProvider": {}, "byModel": {}, "byProject": {}}

    breakdowns = {k: make_breakdowns() for k in periods}

    def bump(bd, rec):
        for group, key in (
            ("byProvider", rec["provider"]),
            ("byModel", rec["model"]),
            ("byProject", rec["project"]),
        ):
            table = bd[group]
            if key not in table:
                table[key] = new_bucket()
            add_to_bucket(table[key], rec)

    window_timestamps = []
    for rec in records:
        ts = rec["ts"]
        if ts >= d30_start:
            add_to_bucket(periods["last30d"], rec)
            bump(breakdowns["last30d"], rec)
        if ts >= d7_start:
            add_to_bucket(periods["last7d"], rec)
            bump(breakdowns["last7d"], rec)
            iso = datetime.fromtimestamp(ts, tz=local_tz).date().isoformat()
            if iso in daily_map:
                daily_map[iso]["costUsd"] += rec["cost"]
                daily_map[iso]["totalTokens"] += rec["inp"] + rec["out"] + rec["cw"] + rec["cr"]
                daily_map[iso]["turns"] += 1
        if ts >= today_start:
            add_to_bucket(periods["today"], rec)
            bump(breakdowns["today"], rec)
        if ts >= window_start:
            add_to_bucket(periods["window5h"], rec)
            bump(breakdowns["window5h"], rec)
            window_timestamps.append(ts)

    def sorted_list(table, limit=6):
        items = []
        for name, b in table.items():
            items.append({
                "name": name,
                "costUsd": round(b["costUsd"], 4),
                "totalTokens": b["totalTokens"],
                "inputTokens": b["inputTokens"],
                "outputTokens": b["outputTokens"],
                "cacheReadTokens": b["cacheReadTokens"],
                "cacheWriteTokens": b["cacheWriteTokens"],
                "thinkingTokens": b["thinkingTokens"],
                "turns": b["turns"],
            })
        items.sort(key=lambda it: (-it["costUsd"], -it["totalTokens"], it["name"]))
        return items[:limit]

    # Burn rate ($/hr) over active 5h window (minimum 15m span to avoid spikes)
    burn_rate = 0.0
    if window_timestamps:
        span_hours = max(0.25, (now_ts - min(window_timestamps)) / 3600.0)
        burn_rate = periods["window5h"]["costUsd"] / span_hours

    for p in periods.values():
        p["costUsd"] = round(p["costUsd"], 4)

    daily = []
    for iso in daily_keys:
        entry = daily_map[iso]
        entry["costUsd"] = round(entry["costUsd"], 4)
        daily.append(entry)

    out_breakdowns = {}
    for pname, bd in breakdowns.items():
        out_breakdowns[pname] = {
            "byProvider": sorted_list(bd["byProvider"], 6),
            "byModel": sorted_list(bd["byModel"], 6),
            "byProject": sorted_list(bd["byProject"], 6),
        }

    return {
        "ok": True,
        "scannedAt": int(now_ts * 1000),
        "filesScanned": files_scanned,
        "turnsScanned": len(records),
        "windowHours": window_hours,
        "burnRatePerHour": round(burn_rate, 4),
        "periods": periods,
        "daily": daily,
        "breakdowns": out_breakdowns,
    }


def main():
    parser = argparse.ArgumentParser(description="Scan local AI agent CLI usage logs")
    parser.add_argument("--home", default=str(Path.home()), help="Home directory")
    parser.add_argument("--days", type=int, default=30, help="Days of history to scan")
    parser.add_argument("--window-hours", type=float, default=5.0, help="Rolling rate-limit window in hours")
    args = parser.parse_args()

    home = Path(args.home).expanduser()
    now_ts = time.time()
    cutoff_ts = now_ts - max(1, args.days) * 86400

    records = []
    files_scanned = 0
    files_scanned += scan_claude(home, cutoff_ts, records)
    files_scanned += scan_codex(home, cutoff_ts, records)
    files_scanned += scan_pi(home, cutoff_ts, records)
    files_scanned += scan_gemini(home, cutoff_ts, records)

    summary = aggregate(records, now_ts, max(7, args.days), max(1.0, args.window_hours), files_scanned)
    json.dump(summary, sys.stdout, separators=(",", ":"))


if __name__ == "__main__":
    main()
