import type { FreeProvider } from './router.ts';

// The free-tier provider chain, lightest-friction first.
// Quota numbers are documented estimates (labeled in docs/free-tier-measurements.md);
// The router learns the real ceilings from observed 429 responses at runtime.
// Keys are read from the named environment variables only.
export const freeTierChain: readonly FreeProvider[] = [
  {
    name: 'opencode-zen',
    baseUrl: 'https://opencode.ai/zen/v1',
    model: 'mimo-v2.6-flash-free',
    // Keyless, shared-IP quota; measured 2026-12-05: exhausted from shared egress.
  },
  {
    name: 'pollinations',
    baseUrl: 'https://text.pollinations.ai/openai',
    model: 'openai-fast',
    // Documented anonymous-tier estimate, unverified.
    requestsPerMinute: 20,
    // Keyless, anonymous tier; measured 2026-12-05: 10/10 OK, p50 211 ms.
  },
  {
    name: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    model: 'llama-3.1-8b-instant',
    keyEnv: 'GROQ_API_KEY',
    requestsPerMinute: 30,
    // Documented for some models; varies by model.
    requestsPerDay: 1_000,
  },
  {
    name: 'cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    model: 'llama3.1-8b',
    keyEnv: 'CEREBRAS_API_KEY',
  },
  {
    name: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.0-flash',
    keyEnv: 'GEMINI_API_KEY',
  },
  {
    name: 'openrouter-free',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'meta-llama/llama-3.3-8b-instruct:free',
    keyEnv: 'OPENROUTER_API_KEY',
    requestsPerMinute: 20,
    // Documented for free models without a top-up.
    requestsPerDay: 50,
  },
  {
    name: 'ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: process.env.FREE_TIER_OLLAMA_MODEL || 'qwen3:0.6b',
    local: true,
    // Always-on last fallback: no quota, the user's hardware is the limit.
  },
];
