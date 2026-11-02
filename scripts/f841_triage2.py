#!/usr/bin/env python3
"""F841 triage bagian-2 (Task 19 wake-up 17:04): hapus 29 binding lokal mati.
Side-effect-aware: 'del' = baris murni dihapus; 'strip' = buang 'NAME = ' prefix,
panggilan dipertahankan; 'except' = buang 'as exc'; 'with' = buang 'as response:'.
Setiap baris di-assert substring sebelum edit — mismatch = SKIP + laporan."""
import re, sys
from pathlib import Path

REPO = Path("/home/z/blackhornet")
CASES = [  # (file, line1based, action, expected_substring)
    ("src/agent_tools/voice_tool.py", 364, "del", 'language = tool_call.arguments.get'),
    ("src/agents/browser.py", 122, "del", 'wait_for = task.payload.get'),
    ("src/agents/researcher.py", 189, "del", 'max_results = task.payload.get'),
    ("src/agents/voice.py", 205, "del", 'audio_data = task.payload.get'),
    ("src/auto_discovery/fallback.py", 83, "strip:route", 'route = self._router.route'),
    ("src/auto_discovery/fallback.py", 121, "strip:route", 'route = self._router.route'),
    ("src/colony/graph_sync.py", 74, "del", 'src = source_label'),
    ("src/colony/graph_sync.py", 75, "del", 'tgt = target_label'),
    ("src/colony/mesh_bus.py", 110, "strip:loop", 'loop = asyncio.get_event_loop()'),
    ("src/colony/orchestrator.py", 149, "del", 'mesh_config = self._mesh_bus._config'),
    ("src/colony/queen.py", 341, "strip:status", 'status = await self._orchestrator.full_status()'),
    ("src/core/circuit_breaker.py", 242, "except", 'except Exception as exc:'),
    ("src/integration/graph_tracker.py", 31, "strip:node", 'node = self._graph.find_or_create'),
    ("src/memory/cli.py", 79, "strip:p_forget", 'p_forget = sub.add_parser'),
    ("src/memory/condensers.py", 161, "del", 'max_age_hours: float = kwargs.get'),
    ("src/memory/condensers.py", 293, "del", 'similarity_threshold: float = kwargs.get'),
    ("src/memory/forgetting.py", 190, "del", 'created_at = getattr(entry'),
    ("src/memory/paging.py", 460, "strip:page", 'page = self._pages.pop(oldest_id)'),
    ("src/memory_bridge.py", 285, "del", 'BOT_NAME = args.bot'),
    ("src/memory_bridge.py", 287, "del", 'SYNC_INTERVAL = args.interval'),
    ("src/swarm_protocol.py", 241, "del", 'last_seen = data.get'),
    ("src/tools/backtest_engine.py", 138, "del", 'commission = actual_entry'),
    ("src/tools/decision_engine.py", 208, "del", 'atr_pct = float'),
    ("src/tools/journal_tool.py", 101, "del", 'current_streak = 0'),
    ("src/tools/pressure_engine.py", 153, "del", 'indicators = analysis.get'),
    ("src/tools/technical_analysis_tool.py", 286, "del", 'latest_close = data[-1]'),
    ("src/ui/tui_renderer.py", 141, "del", 'cache = eco_data.get'),
    ("src/upgrade_loop.py", 97, "strip:bridge", 'bridge = ColonyBridge()'),
    ("src/watchdog.py", 75, "with", 'as response:'),
]

by_file = {}
for f, l, a, s in CASES:
    by_file.setdefault(f, []).append((l, a, s))

done, skipped = 0, []
for f, items in by_file.items():
    p = REPO / f
    lines = p.read_text().splitlines(keepends=True)
    for l, a, s in sorted(items, reverse=True):  # descending: nomor baris stabil
        idx = l - 1
        if idx >= len(lines) or s not in lines[idx]:
            skipped.append((f, l, "ASSERT-FAIL", lines[idx].strip() if idx < len(lines) else "EOF"))
            continue
        if a == "del":
            del lines[idx]
        elif a.startswith("strip:"):
            name = a.split(":", 1)[1]
            new = re.sub(rf"^(\s*){re.escape(name)}\s*=\s*", r"\1", lines[idx], count=1)
            lines[idx] = new
        elif a == "except":
            lines[idx] = lines[idx].replace(" as exc:", ":", 1)
        elif a == "with":
            lines[idx] = lines[idx].replace(" as response:", ":", 1)
        done += 1
    p.write_text("".join(lines))

print(f"OK: {done}/{len(CASES)} diedit")
for s in skipped:
    print("SKIP:", s)
sys.exit(1 if skipped else 0)
