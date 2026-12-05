# Free-tier provider measurements

Method and results for the free-LLM router (step 5 of the free-tier plan).
Every number below is either **measured** (with date, tool and sample size) or
**documented** (from the provider's own pages, unverified). Nothing here is a
commitment; free tiers change without notice.

## Method

`scripts/free-tier-probe.mjs` sends N identical tiny chat completions to each
provider and records HTTP status, latency, error type and rate-limit headers.
Keys come from environment variables only and are never printed or logged.
Quotas are never probed to exhaustion on purpose; exhaustion numbers come from
observed 429 responses and provider documentation.

## Measured 2026-12-05 (10 probes per provider, from a shared-IP host)

| Provider | Model | Keyless | Success | 429s | Latency p50 / p95 | Notes |
|---|---|---|---|---|---|---|
| opencode-zen | mimo-v2.6-flash-free | yes | 0/10 | 10/10 | n/a | `FreeUsageLimitError` on every call, `retry-after: 85210` (~23.7 h). Shared-IP quota fully exhausted: keyless opencode-zen is unusable from shared egress. |
| pollinations | openai-fast (anonymous tier) | yes | 10/10 | 0/10 | 211 ms / 637 ms | No rate-limit headers returned. Anonymous tier exposes exactly one model (`GET /models`). |

## Documented (unverified)

- pollinations anonymous tier: rate-limited per IP (documented as roughly one
  request every few seconds); anonymous tier serves one chat model.
- groq, cerebras, Google Gemini, OpenRouter `:free`: all require a free API
  key; per-key daily/minute quotas are published by each provider. Not
  measured here (no keys in this environment).
- Ollama local fallback: latency depends on the user's hardware and model
  size; must be measured on target hardware, not assumed.

## Conclusions for the router

1. No single keyless provider is reliable alone: opencode-zen failed 100% from
   a shared IP while pollinations succeeded 100% in the same window. Failover
   across providers is mandatory.
2. Shared-IP quotas make any keyless provider's availability
   install-dependent; the router must treat 429 + `retry-after` as a normal
   state and move on.
3. Keyed free tiers (groq, cerebras, gemini, openrouter) are the next
   measurement target once keys exist in the environment; the probe script
   already covers them.
