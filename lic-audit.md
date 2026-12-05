# Licence audit — ansy-nod `main` @ ab9d188f92e5df7aaca7c4887be46fdcc6a9037e (read 2026-11-30 ~23:30 EET)

Method: read-only GitHub reads (get_file_contents at that exact commit, search_code over the repo, PR file lists). No checkout, no install. Not legal advice.

## A. GPL local-speech items asked about

| Path | Present on main? | Blob SHA | What it is | Licence stated | Shipped code or docs? |
|---|---|---|---|---|---|
| `src/providers/local-speech/phonemizer-worker.ts` | **No** (whole `src/providers/local-speech/` folder absent) | — | Spellophone/eSpeak NG phoneme processor | GPL-3.0-or-later (per NOTICE/speech.md) | Removed |
| `engine/` and `engine/licenses/speech*` | **No** (no `engine/` dir in repo; it is a build-output path) | — | Desktop build target for GPL source archives | — | Created only at build time by the hook below |
| `@spelling-creator/spellophone` dependency | **No** (0 hits in `package.json`, `pnpm-lock.yaml`, `desktop/package.json`, `desktop/pnpm-lock.yaml`) | — | npm package of the processor | GPL-3.0-or-later | Not installed |
| `NOTICE` | Yes | 2abea09f7b82d1119601ed4b8acde835a3c8ae14 | Upstream attribution + fork line | Still says the processor is included under GPL-3.0-or-later, then "The GPL-3.0 local-speech folder was removed" | Docs (shipped with builds) — **stale/contradictory paragraph** |
| `desktop/licenses/speech.md` | Yes | f08a10ced30d20ce388e033250a4060752dac4ac | Notice for Spellophone 0.2.1 + eSpeak NG 1.52.0, source archive list, Kokoro/Whisper/SIWIS attributions | GPL-3.0-or-later (for the processor) | Docs; **listed as a Windows build input** in `desktop/scripts/runtime-inputs.mjs` → would ship as a stale notice |
| `desktop/scripts/speech-sources.mjs` | Yes | ada5444276d14a1969cf9e1277a86da27e6f64e5 | Build script: downloads spellophone + espeak-ng source tarballs (pinned SHA-256), copies `GPL-3.0.txt` into `engine/licenses/speech` | Script itself: Apache-2.0 (repo) | Build tooling; **dormant** — only called when spellophone is installed |
| `desktop/scripts/engine-dependencies.mjs` | Yes | 299c91d9b2110122fdb249b3d260ac625c9dc479 | Imports `copySpeechSources`; refuses a package named `phonemizer`; calls the hook only if spellophone is present | Apache-2.0 | Build tooling |
| `desktop/scripts/runtime-inputs.mjs` | Yes | f0516924d9f491dcc4d3d4817184400cd8f9638f | Lists `desktop/licenses/speech.md` as a Windows build input | Apache-2.0 | Build tooling |
| `desktop/test/runtime-assets.test.mjs` | Yes | dac4e389ccfcbf2622368f796b0091686ea46bed | Test of the speech-source hook with synthetic fixtures; also lists speech.md | Apache-2.0 | Test only |
| `.github/scripts/ci-scope.test.mjs` | Yes | eba1d2c071ea533fd519f0f0c6568f4d3bf374b0 | Uses the string `phonemizer-worker.ts` as a CI path-routing fixture | Apache-2.0 | Test only; harmless |
| `src/server/composition.ts` | Yes | ba122dd8263f5de837fc7d05b9faa72c533394b2 | Comment: "The GPL local-speech provider was removed in this fork"; wires local-voice | Apache-2.0 | Code |
| `src/providers/local-voice/index.ts` | Yes | 4069bef6b1adf488a3fb27b6a46c7bd0c1b40aba | Spawns user-installed `whisper.cpp` and `piper` binaries (env `NOD_WHISPER_CPP_BIN`, `NOD_PIPER_BIN`) | Apache-2.0 (file). Piper's phonemizer uses eSpeak NG (GPL-3.0) — external, not shipped; exact piper licence for the user's version **UNKNOWN / to verify** | Code; no GPL code inside |
| Git history | Yes | — | Upstream commits before removal still contain the GPL file | GPL-3.0-or-later | Only matters if the repo is made public |

## B. Other licence-relevant items found

| Path | Blob SHA | Finding |
|---|---|---|
| `LICENSE` | 50ed5f76103baec462ff2791db5c587af1c163f3 | Apache License 2.0 text, appendix "Copyright 2026 n8n GmbH" (204 lines) |
| `public/fonts/Geist-OFL.txt` (+ Geist-Variable, Geist-Italic-Variable, GeistMono-Variable .woff2) | dac9ac2fb6177460421ca7b7d091e78a83ddd68e | SIL OFL 1.1, "Copyright 2024 The Geist Project Authors" |
| `desktop/licenses/postgresql.md` | a9956f2afeb19c175a86de9c01a4195644fb2dda | Bundled PostgreSQL libs; GNU libiconv + gettext **LGPL-2.1+, dynamically linked** (allowed with notice). Note: it tells readers to open an issue at n8n-io/nod for exact sources — wrong contact for a private fork build. |
| `desktop/licenses/agent-desktop.md` | 5b9b688816066b1bfee21e0709824895a564e383 | agent-desktop 1.3.1 (Vercel Labs), Apache-2.0, unmodified binaries |
| `public/logos/SOURCES.md` | 24c8a34884df98901f6639cbb7c603e9a1d00139 | Provider logos remain property of their owners; no permissive artwork licence |
| `public/logos/models/NOTICE.txt` | ca3d650d1954a219488d919f66d5ba45a1aa2b5c | 27 model-provider icons from OpenCode, MIT |
| `public/logos/n8n.svg`, `public/nod-logo.png` | ef0cc6e85db677088ca62a77e271bc4dd554aaa8, e789e36b0682cc5c4598cb27f3ffee28e01b77c5 | Upstream trademarks — not licensed by Apache-2.0 §6 |
| `README.md` | bbfc9d699f5082c0d73d48494e2edabbb51d7357 | Still upstream-branded (nod.n8n.io, n8n-io/nod releases, n8n Discord) |
| `scripts/lead-score.mjs` + lead-score SKILL.md (x2) | b07f1d349818b0e465f4f78e6756e61add118508 | "Sellbird (AGPL-3.0, ideas only — no code copied)" — statement only |
| `.agents/skills/github-scout/SKILL.md` | 4e4ad592d7db2f36228feb5f53356350b705ae1a | States the rule: GPL/AGPL/n8n licences = ideas only |
| `pnpm-lock.yaml` "GPL" search hits | 6cf9f1752c3f28bdc8bfc334a770d4becd9b0ae4 | False positives inside sha512 integrity strings |
| Transitive npm licences | — | **UNKNOWN** (lockfile has no licence field; no full install here) |

## C. THIRD_PARTY files on Muse branches

| Branch / path | Blob SHA | Finding |
|---|---|---|
| `muse/api-anything-app` `src/apps/api-anything/THIRD_PARTY.md` | cd9742e47eba426d214ff9eb891dfe2d959e6595 | api-anything 0.5.0, MIT, full text; installed at run time, not copied. OK. That branch's NOTICE adds a matching line. |
| `muse/instagram-skill` `src/runtime/skills/instagram-content/THIRD_PARTY.md` | 2344543a866226127d75cf1bbb602c84e418ad07 | instagram-agent-skill @ d03c56b, MIT, full text, adopted/not-adopted list. OK. |

## D. Recommended clean-up (not done; needs a separate change)

1. Edit `NOTICE`: delete the Spellophone/eSpeak NG paragraph (the component is no longer part of the work, so Apache §4(d) no longer requires it); keep everything else and the MODIFIED VERSION line.
2. Delete `desktop/licenses/speech.md`, `desktop/scripts/speech-sources.mjs`, the `copySpeechSources` import/call in `engine-dependencies.mjs`, the speech.md entries in `runtime-inputs.mjs` and `runtime-assets.test.mjs`, and the speech-source test — in one commit, then run the desktop tests.
3. Change the postgresql.md source-request contact from n8n-io/nod issues to the owner's own contact before any distribution.
4. Before any public release: own product name + logo, README rebrand, consider history rewrite to drop the GPL file.
