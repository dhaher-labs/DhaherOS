# Work Record — Task 2 dhos-build run-33 provider-contracts

Owner mandate: extend DhaherOS control plane with `openai-compatible` + `anthropic-messages`
provider contracts per V2DhaherOS_Plan §10 / §13 Tahap 6 (P23 direct request).

## Scope
- ZERO external egress — only 127.0.0.1/localhost endpoints allowed.
- Local mock servers for OpenAI-compatible (`/v1/chat/completions`, `/v1/models`) and
  Anthropic-native Messages (`/v1/messages`) protocols.
- Both contracts follow existing pattern: protocol whitelist, origin pinning (credential
  only to hop-1), explicit fail on unsupported fields (AT-29), synthetic test payload only
  (AT-31).

## Plan
1. Extend `src/providers.ts` PROTOCOL_CONTRACTS with two new entries.
2. Add `src/mock_openai.ts` (:4521) + `src/mock_anthropic.ts` (:4522) local mocks.
3. Append `## Provider remote contracts (AT-PR)` section to `verify_at.sh` (AT-PR-01..06).
4. Run `bash verify_at.sh` → ALL 46 tests must PASS / 0 FAIL.
5. Commit locally (no push).

## Files touched
- `src/providers.ts` — extended PROTOCOL_CONTRACTS + testProvider response validation.
- `src/mock_openai.ts` — NEW local mock (port 4521).
- `src/mock_anthropic.ts` — NEW local mock (port 4522).
- `verify_at.sh` — appended AT-PR-01..06 section before final summary.

## Constraints honored
- All test endpoints = 127.0.0.1/localhost only.
- No real secrets, no real egress.
- No git push/fetch/clone.
- No edits outside /home/z/my-project/dhaheros/**.
- Existing 40 ATs preserved.
- Appended section at end of verify_at.sh (unique prefix AT-PR).

## Results
(filled after run)
