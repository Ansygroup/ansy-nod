---
title: Project memory
description: How Mute keeps facts, decisions, open tasks, reflections and ideas for each project in its own database.
sidebar:
  order: 9
---

This page explains how Mute remembers work per project, so it can pick up where it stopped after a restart.

The short version: every entry belongs to one owner and one project. Entries are rows in Mute's Postgres database, so they survive restarts and need no extra service.

## Entries

| Kind         | Use                                           | Status                                                |
| ------------ | --------------------------------------------- | ----------------------------------------------------- |
| `fact`       | Something true about the project              | none                                                  |
| `decision`   | A choice that was made, with its reason       | none                                                  |
| `task`       | Work to do                                    | `open`, `in_progress`, `blocked`, `done` or `dropped` |
| `reflection` | What worked and what failed in an earlier run | none                                                  |
| `idea`       | A proposed next improvement                   | `open`, `in_progress`, `blocked`, `done` or `dropped` |

- A project key is 1 to 63 lowercase letters, digits or hyphens and starts with a letter or digit, such as `shop-site`.
- A title is 1 to 200 characters. A body is up to 20,000 characters.
- Each entry has a whole-number priority (0 by default). Lists show the highest priority first, then the oldest entry.
- A blocked task or idea says why in `blockedBy`: `approval`, `money` or `secret` (only the owner can unblock these) or `failed`.
- An entry can name where it came from in `source`, such as a task ID, and point at another entry with `refId`. A reflection points at the task it looks back on.

## Storage

Mute creates the `project_memory` table the first time the project memory is used. The change is additive: it never alters or drops other tables. Every read and write is scoped to the owner, and one project's entries never appear in another project's list.

The project memory is in `src/server/project-memory.ts`. Nothing reads it at startup yet. Resuming work from it is connected in its own change.
