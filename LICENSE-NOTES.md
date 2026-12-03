# Licence notes for ansy-nod

Date: 2026-11-30. Plain-English summary written for the owner (Ansygroup). **This is not legal advice.** If you plan to sell, ship or publicly host a build, have a lawyer read the actual licence texts.

## What this repository is

- `Ansygroup/ansy-nod` is the owner's own **private** project. It is a modified copy of **n8n-io/nod**. It is not a contribution to n8n, and no changes from it are sent upstream.
- The upstream code is licensed under the **Apache License, Version 2.0**. The full text is in [`LICENSE`](LICENSE) ("Copyright 2026 n8n GmbH"), and the upstream attribution file is [`NOTICE`](NOTICE).
- Changes made in this fork are the owner's own work. He may license them however he wants. The upstream parts stay under Apache-2.0.

## What Apache-2.0 allows

- Use the code for any purpose, including commercial use.
- Change it and build your own product on it.
- Keep it private. Nothing in Apache-2.0 makes you publish your changes.
- Copy and distribute it, changed or unchanged, as source or as built apps, under the conditions below.
- Add your own licence terms to your own changes, as long as the upstream parts stay under Apache-2.0.
- Use the patent licence the contributors grant (Section 3). That grant ends if you sue anyone claiming the code infringes a patent.

## What Apache-2.0 requires when you distribute

These rules apply when you give the code or a built app to someone else. Running it privately triggers none of them, but it is easier to keep them up all the time.

1. **Keep `LICENSE`.** Include a copy of the Apache-2.0 text with every copy you give out.
2. **Keep `NOTICE`.** Pass on the attribution notices in `NOTICE` that still apply, in a NOTICE file, in the docs, or in an about screen. You may add your own lines (this fork already adds a "MODIFIED VERSION" line). Do not remove notices that still apply.
3. **Keep the copyright, patent, trademark and attribution notices** in the source files you got.
4. **Mark changed files.** Section 4(b) requires every file you changed to carry a prominent notice that you changed it. See "How changed files are marked" below.

## What Apache-2.0 does NOT give you

- **No trademark rights (Section 6).** The licence does not let you use the names **n8n** or **Nod**, their logos, or the n8n brand, except to describe where the code came from (for example "based on n8n-io/nod"). A public product needs its own name and logo. Today the fork still has upstream branding: `public/nod-logo.png`, `public/logos/n8n.svg`, and README links to nod.n8n.io, n8n-io/nod releases and the n8n Discord. That is fine for private use. Replace it before any public release.
- **No rights to third-party logos.** The provider logos in `public/logos/` (Gmail, Slack, WhatsApp, Notion and others) belong to their owners. `public/logos/SOURCES.md` itself says "no separate permissive artwork license was supplied". They stay under each owner's brand terms. The model-provider icons in `public/logos/models/` come from OpenCode under MIT (see `public/logos/models/NOTICE.txt`). The MIT licence covers the files, not the brands they show.
- **No warranty and no liability (Sections 7–8).** The code comes "as is".
- **No rights over other licences.** Bundled third-party parts keep their own licences, for example the PostgreSQL notes in `desktop/licenses/postgresql.md` and agent-desktop in `desktop/licenses/agent-desktop.md`. The root Apache-2.0 licence does not replace them.

## Fonts

- **Geist** (Geist, Geist Italic, Geist Mono) is in `public/fonts/` and licensed under the **SIL Open Font License 1.1**. The licence text is in `public/fonts/Geist-OFL.txt` ("Copyright 2024 The Geist Project Authors").
- OFL lets you use, bundle and ship the font, including commercially. Keep the OFL text with it. Do not sell the font file on its own. A modified version must not use the reserved font name.

## GPL leftovers (audit of `main` at commit ab9d188, 2026-11-30)

The full table with blob SHAs is in [`LICENSE-AUDIT-2026-11-30.md`](LICENSE-AUDIT-2026-11-30.md). In short:

- **Removed:** the GPL-3.0-or-later phoneme processor `src/providers/local-speech/phonemizer-worker.ts` (Spellophone + eSpeak NG) is no longer on `main`, and neither is the rest of `src/providers/local-speech/`. No `engine/` folder exists in the repository. `@spelling-creator/spellophone` does not appear in `package.json`, `pnpm-lock.yaml` or `desktop/pnpm-lock.yaml`. `src/server/composition.ts` says the GPL provider was removed and that local voice now uses whisper.cpp and piper, which the user installs separately.
- **Still there (text and build hooks only, no GPL code):**
  - `NOTICE` still says Spellophone/eSpeak NG and `phonemizer-worker.ts` are included under GPL-3.0-or-later, then adds "The GPL-3.0 local-speech folder was removed". The two statements contradict each other.
  - `desktop/licenses/speech.md` still describes the GPL processor and its source archives. `desktop/scripts/runtime-inputs.mjs` lists it as a Windows build input, so desktop builds would ship this stale notice.
  - `desktop/scripts/speech-sources.mjs` would download the Spellophone and eSpeak NG source archives and copy `GPL-3.0.txt` into `engine/licenses/speech`. `desktop/scripts/engine-dependencies.mjs` only calls it if the Spellophone package is installed, and it is not. The hook is dormant.
  - `desktop/test/runtime-assets.test.mjs` tests that hook with synthetic data.
  - `.github/scripts/ci-scope.test.mjs` uses the file name `phonemizer-worker.ts` as a test string. That is harmless.
  - The old GPL file is still in **git history**, from the upstream commits before the removal.
- **Indirect point to watch:** `src/providers/local-voice/index.ts` runs a `piper` binary that the user installs. Piper's phonemizer depends on eSpeak NG (GPL-3.0). Nod does not ship that binary, so nothing changes today. If a future build bundled piper or eSpeak NG, the GPL would apply to that bundle. That is unverified for the exact piper version a user installs, so check it at that point.
- **Not GPL code:**
  - `scripts/lead-score.mjs` and the lead-score skills only say "Sellbird (AGPL-3.0, ideas only — no code copied)".
  - `.agents/skills/github-scout/SKILL.md` states the rule "GPL/AGPL = ideas only".
  - `desktop/licenses/postgresql.md` lists LGPL-2.1 libiconv/gettext, dynamically linked in the PostgreSQL binaries. LGPL allows that when the notice is kept.
  - The remaining search hits for "GPL" in `pnpm-lock.yaml` are random letters inside integrity hashes.

**What this means:**
- Keeping the repository private and running it yourself does not trigger any GPL obligation.
- If the owner ever distributes a build, the GPL code is already gone, so there is nothing more to comply with for it.
- He should still clean up the stale text: fix the `NOTICE` paragraph, and delete `desktop/licenses/speech.md` and the speech-source hook together with their test and build-input entries. Otherwise the shipped notice claims a GPL part that is not there.
- History rewriting is not needed for a private repository. Consider it only before making the repository public.

Not checked: the licence of every transitive npm dependency. The lockfile does not record licences, and there was no full install here, so that is **UNKNOWN**. A licence scanner run on a full install would settle it.

## How changed files are marked

- **The record of changes is the git history** of this repository: every changed or added file, with its commit and pull request. `git log --follow <file>` shows who changed a file and when.
- **The `NOTICE` line** "MODIFIED VERSION: modified fork of n8n-io/nod … Changes by Ansygroup" stays and states that this is a modified version.
- **New files written for the fork** (not derived from upstream) need no notice.
- The separate `MODIFIED-FILES.md` list was removed on 2026-12-03: it had not been updated since 2026-11-30 while more than 40 pull requests merged, so it no longer matched the code. Git history replaces it.

Section 4(b) asks for a prominent notice *in* each changed file. This fork does not add per-file header comments (the repository keeps code free of comments), so the `NOTICE` line plus the git history are the notice. That is a weaker form than per-file notices; add per-file notices before giving out copies if a stricter reading is wanted.

## Third-party notices on fork branches (checked)

- `src/apps/api-anything/THIRD_PARTY.md` (branch `muse/api-anything-app`): api-anything 0.5.0, MIT, full text included. It is installed at run time and not copied into the repository. Correct.
- `src/runtime/skills/instagram-content/THIRD_PARTY.md` (branch `muse/instagram-skill`): adapted from instagram-agent-skill (commit d03c56b), MIT, full text included, with adopted and not-adopted parts listed. Correct.
- Other branches only take *ideas* from MiroFish, Skainet Bridge, OpenMuse/CopilotKit and hermes-agent, with no code copied. They need no licence file.
