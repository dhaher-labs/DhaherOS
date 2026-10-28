#!/usr/bin/env bash
# install_rust.sh — reinstall rustup + stable toolchain after sandbox reset.
# Persisted by Task 19 sub-run 2026-10-29 01:53 (pattern from Task 19-a).
# Safe to re-run: idempotent (rustup skips if present).
set -euo pipefail

export RUSTUP_HOME="${RUSTUP_HOME:-$HOME/.rustup}"
export CARGO_HOME="${CARGO_HOME:-$HOME/.cargo}"

if ! command -v rustup >/dev/null 2>&1; then
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --default-toolchain stable --profile minimal
fi

export PATH="$CARGO_HOME/bin:$PATH"
rustup default stable >/dev/null 2>&1 || true

# clippy needed for repo gates; minimal profile excludes it
rustup component add clippy >/dev/null 2>&1 || true

# Persist PATH for future interactive shells (idempotent append)
if ! grep -qs '.cargo/bin' "$HOME/.bashrc"; then
  printf '\nexport PATH="$HOME/.cargo/bin:$PATH"\n' >> "$HOME/.bashrc"
fi
if ! grep -qs '.cargo/bin' "$HOME/.profile"; then
  printf '\nexport PATH="$HOME/.cargo/bin:$PATH"\n' >> "$HOME/.profile"
fi

rustc --version
cargo --version
cargo clippy --version
echo "install_rust.sh: OK"
