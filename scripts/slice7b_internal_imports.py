#!/usr/bin/env python3
"""mypy slice 7b: [import-not-found] ignores for 15 internal/dynamic imports.

Two categories:
- A (4): module EXISTS at src/*.py but bare imports rely on runtime sys.path
  hack (src/ has __init__.py -> mypy maps them as src.*); guarded try except
  immortal_daemon:34 which is a deliberate script-entry sys.path.insert site.
- B (11): module genuinely absent (cross-project hermes-ecosystem integration),
  all guarded try/except ImportError.
- agents/__init__.py x6 already carry `# type: ignore[no-redef]` -> EXTEND the
  bracket list (one ignore comment per line, multiple codes comma-separated).

Methodology: only flagged lines, verify expected content first, abort on
mismatch. Type-comment only, zero runtime change.
"""
import sys

REPO = "/home/z/blackhornet"
TAG = "# type: ignore[import-not-found]"

# (relpath, lineno, expected substring, mode)  mode: append | extend
TARGETS = [
    # Category A: module exists, bare import + sys.path hack
    ("src/upgrade_loop.py", 46, "from colony_bridge import ColonyBridge", "append"),
    ("src/immortal_daemon.py", 34, "from swarm_protocol import SwarmProtocol", "append"),
    ("src/immortal_daemon.py", 343, "from upgrade_loop import BHUpgradeLoop", "append"),
    ("src/hermes_quant.py", 268, "from memory_bridge import MemoryBridge", "append"),
    # Category B: module absent, guarded cross-project integration
    ("src/plugins/memory/blackhornet_memory/__init__.py", 26,
     "from agent.memory_provider import MemoryProvider", "append"),
    ("src/plugins/memory/blackhornet_memory/__init__.py", 110,
     "from hermes_constants import get_hermes_home", "append"),
    ("src/core/llm_provider.py", 27,
     "from connectors.llm_gateway import LLMGateway", "append"),
    ("src/core/llm_provider.py", 38,
     "from src.core.legacy.llm_client import LLMClient", "append"),
    ("src/core/llm_provider.py", 49,
     "from quant_nanggroe.engine.llm_router import LLMRouter", "append"),
    # agents/__init__.py: extend existing [no-redef] ignores
    ("src/agents/__init__.py", 35,
     "from src.agents.executor.executor import SandboxConfig", "extend"),
    ("src/agents/__init__.py", 41,
     "from src.agents.coder.coder import CodeArtifact", "extend"),
    ("src/agents/__init__.py", 46,
     "from src.agents.browser.browser import BrowserPage", "extend"),
    ("src/agents/__init__.py", 51,
     "from src.agents.voice.voice import VoiceSession", "extend"),
    ("src/agents/__init__.py", 56,
     "from src.agents.researcher.researcher import ResearchDocument", "extend"),
    ("src/agents/__init__.py", 62,
     "from src.agents.colony.colony import ColonyMetrics", "extend"),
]

changed = appended = extended = 0
for rel, lineno, expected, mode in TARGETS:
    path = f"{REPO}/{rel}"
    with open(path) as fh:
        lines = fh.readlines()
    idx = lineno - 1
    line = lines[idx].rstrip("\n")
    if expected not in line:
        print(f"MISMATCH {rel}:{lineno}: {line!r}")
        sys.exit(1)
    if mode == "extend":
        if "import-not-found" in line:
            print(f"SKIP    {rel}:{lineno} (already extended)")
            continue
        if "# type: ignore[no-redef]" not in line:
            print(f"NO_EXTEND_BASE {rel}:{lineno}: {line!r}")
            sys.exit(1)
        lines[idx] = line.replace(
            "# type: ignore[no-redef]",
            "# type: ignore[no-redef, import-not-found]") + "\n"
        extended += 1
        print(f"EXTEND  {rel}:{lineno} OK")
    else:
        if "type: ignore" in line:
            print(f"SKIP    {rel}:{lineno} (already ignored)")
            continue
        lines[idx] = line + "  " + TAG + "\n"
        appended += 1
        print(f"APPEND  {rel}:{lineno} OK")
    with open(path, "w") as fh:
        fh.writelines(lines)
    changed += 1
print(f"\n{changed}/{len(TARGETS)} lines edited ({appended} appended, {extended} extended)")
