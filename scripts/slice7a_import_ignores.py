#!/usr/bin/env python3
"""mypy slice 7a: inline [import-not-found] ignores for 17 optional external deps.

Methodology (inherited from slice 6):
- ONLY touch lines mypy verbatim flags (first occurrence per module per file)
- Every site verified inside try/except ImportError with graceful fallback
- Type-comment only, zero runtime change
- Defensive: assert expected content at target line before editing
"""
import sys

REPO = "/home/z/blackhornet"

# (relpath, lineno, expected substring, already-ignored ok)
TARGETS = [
    ("src/tools/market_data_tool.py", 95, "import yfinance as yf"),
    ("src/tools/macro_sentiment_tool.py", 24, "import yfinance as yf"),
    ("src/memory/vector.py", 39, "import chromadb"),
    ("src/memory/vector.py", 40, "from chromadb.config import Settings"),
    ("src/memory/vector.py", 61, "from sentence_transformers import SentenceTransformer"),
    ("src/config/logging_config.py", 18, "import structlog"),
    ("src/core/memory_manager.py", 290, "from qdrant_client import QdrantClient"),
    ("src/core/memory_manager.py", 302, "from qdrant_client.models import PointStruct"),
    ("src/core/memory_manager.py", 344, "import chromadb"),
    ("src/core/llm_provider.py", 211, "import tiktoken"),
    ("src/core/llm_provider.py", 357, "import litellm"),
    ("src/core/channel.py", 163, "from telegram.ext import ApplicationBuilder"),
    ("src/core/channel.py", 363, "import discord"),
    ("src/core/channel.py", 442, "from slack_bolt.async_app import AsyncApp"),
    ("src/core/channel.py", 443, "from slack_bolt.adapter.socket_mode.async_handler import AsyncSocketModeHandler"),
    ("src/agent_tools/voice_tool.py", 283, "import whisper"),
    ("src/colony/intelligence.py", 256, "from duckduckgo_search import DDGS"),
]

TAG = "# type: ignore[import-not-found]"
changed = 0
for rel, lineno, expected in TARGETS:
    path = f"{REPO}/{rel}"
    with open(path) as fh:
        lines = fh.readlines()
    idx = lineno - 1
    line = lines[idx].rstrip("\n")
    if expected not in line:
        print(f"MISMATCH {rel}:{lineno}: {line!r} (expected substring: {expected!r})")
        sys.exit(1)
    if "type: ignore" in line:
        print(f"SKIP    {rel}:{lineno} (already ignored)")
        continue
    lines[idx] = line + "  " + TAG + "\n"
    with open(path, "w") as fh:
        fh.writelines(lines)
    changed += 1
    print(f"EDIT    {rel}:{lineno} OK")
print(f"\n{changed}/{len(TARGETS)} lines edited")
