# Modified files (ansy-nod fork of n8n-io/nod)

Changes by Ansygroup. Upstream: n8n-io/nod, Apache-2.0, Copyright 2026 n8n GmbH. See LICENSE-NOTES.md.

Status key: **M** = upstream file changed in this fork; **A** = new file added by this fork (not derived from upstream unless noted).

## Not yet listed

- Commits made directly on `main` by the owner's dev agent since the fork point (for example the local-speech removal, NOTICE "MODIFIED VERSION" line, local-voice provider, lead-score / github-scout skills). They were not enumerated here because this list was built without comparing against upstream (no upstream reads). Add them with `git diff --name-status <fork-point> main`.
- PR #17 (`noddev/self-improve`, the dev agent's branch).

## Draft PR branches by Muse (snapshot 2026-11-30, open, not merged)

### PR #12 — `muse/ux-rtl-polish` (head 173a1243)
- M `docs/src/content/docs/how-it-works/sandbox-and-browser.md`
- M `evals/src/judge.ts`
- M `src/ports/computer.ts`
- M `src/providers/agent-browser/devtools.ts`
- M `src/providers/agent-browser/index.ts`
- A `src/providers/agent-browser/live-activity.ts`
- A `src/providers/agent-browser/live-pacing.ts`
- M `src/providers/container-browser/client.ts`
- M `src/providers/container-browser/protocol.ts`
- M `src/providers/container-browser/worker.ts`
- M `src/runtime/skills/agent-memory/SKILL.md`
- M `src/runtime/skills/design-review/SKILL.md`
- M `src/runtime/skills/price-watch/SKILL.md`
- M `src/runtime/skills/prompt-playbook/SKILL.md`
- M `src/runtime/skills/reflect/SKILL.md`
- M `src/runtime/skills/seo-check/SKILL.md`
- M `src/runtime/skills/spec-kit/SKILL.md`
- M `src/server/app.ts`
- A `src/server/browser-live.ts`
- A `src/shared/browser-live.ts`
- A `src/web/components/browser-live.css`
- A `src/web/components/browser-live.tsx`
- M `src/web/components/browser-screen.tsx`
- M `src/web/hooks/use-browser-state.ts`
- M `src/web/main.tsx`
- M `src/web/pages/onboarding/steps/about.tsx`
- A `tests/browser-live.test.ts`
- A `tests/judge-json.test.ts`
- M `tests/price-watch.test.sh`
- A `tests/prompt-guides.test.ts`
- A `tests/skill-frontmatter.test.ts`

### PR #13 — `muse/voice-calls` (head 85269183)
- A `docs/src/content/docs/use/receptionist-demo.md`
- A `src/ports/telephony.ts`
- A `src/providers/telephony/loopback.ts`
- A `src/server/calls.ts`
- M `src/server/composition.ts`
- A `src/server/receptionist-demo.ts`
- A `src/server/receptionist.ts`
- A `src/web/components/receptionist-demo.css`
- A `src/web/components/receptionist-demo.tsx`
- M `src/web/components/voice-settings.tsx`
- A `tests/voice-agent.test.ts`

### PR #14 — `muse/lazy-editor` (head 6105f967)
- M `src/web/app.tsx`
- M `src/web/components/app-boundary.tsx`
- A `src/web/components/feedback-lazy.tsx`
- M `src/web/components/startup.tsx`
- M `src/web/pages/chat.tsx`

### PR #15 — `muse/api-anything-app` (head 60e33fb8)
- M `NOTICE`
- M `docs/src/content/docs/connect/mcp-api-cli.md`
- A `src/apps/api-anything/THIRD_PARTY.md`
- A `src/apps/api-anything/io.n8n.nod/app.json`
- A `src/apps/api-anything/io.n8n.nod/contract.json`
- A `src/apps/api-anything/io.n8n.nod/icon.svg`
- A `src/apps/api-anything/plugin.json`
- A `src/server/cli-argv-policy.ts`
- M `src/server/discovered-connections.ts`
- A `tests/cli-argv-policy.test.ts`

### PR #16 — `muse/a11y` (head 8df5c475)
- M `src/web/components/browser-notifications.tsx`
- M `src/web/components/controls.css`
- M `src/web/components/survey-card.css`
- M `src/web/components/vault-details.css`
- M `src/web/pages/chat.css`
- M `src/web/pages/memory.css`
- M `src/web/pages/onboarding/onboarding.css`
- M `src/web/pages/onboarding/steps/about.css`
- M `src/web/pages/onboarding/steps/brain.css`
- M `src/web/pages/secondary-pages.css`
- M `src/web/pages/tasks.css`

### PR #18 — `muse/dark-contrast` (head e3942dab)
- M `src/web/components/action-card.css`
- M `src/web/theme.css`

### PR #19 — `muse/openmuse-ideas` (head b3c7d71c)
- A `src/apps/parallel-search/io.n8n.nod/app.json`
- A `src/apps/parallel-search/io.n8n.nod/contract.json`
- A `src/apps/parallel-search/io.n8n.nod/icon.svg`
- A `src/apps/parallel-search/mcp.json`
- A `src/apps/parallel-search/plugin.json`

### PR #20 — `muse/arena-ideas` (head d8d9ac59)
- M `Dockerfile.workspace`
- M `docs/src/content/docs/how-it-works/sandbox-and-browser.md`
- M `src/providers/docker/index.ts`
- A `src/providers/docker/workspace-ready.py`
- M `src/server/redaction.ts`
- A `tests/redaction-shapes.test.ts`
- A `tests/workspace-ready.test.ts`

### PR #21 — `muse/instagram-skill` (head 9e7ab20d)
- A `src/runtime/skills/instagram-content/SKILL.md`
- A `src/runtime/skills/instagram-content/THIRD_PARTY.md`
- A `src/runtime/skills/instagram-content/references/audit.md`
- A `src/runtime/skills/instagram-content/references/caption.md`
- A `src/runtime/skills/instagram-content/references/carousel.md`
- A `src/runtime/skills/instagram-content/references/hooks.md`
- A `src/runtime/skills/instagram-content/references/humanizer.md`
- A `src/runtime/skills/instagram-content/references/plan.md`
- A `src/runtime/skills/instagram-content/references/profile.md`
- A `src/runtime/skills/instagram-content/references/reel.md`
- A `src/runtime/skills/instagram-content/references/replies.md`
- A `src/runtime/skills/instagram-content/references/repurpose.md`
- A `src/runtime/skills/instagram-content/references/slop.md`
- A `src/runtime/skills/instagram-content/references/story.md`

### PR #22 — `muse/persona-sim` (head 146803c0)
- A `src/runtime/skills/persona-sim/SKILL.md`
