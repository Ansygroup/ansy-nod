---
title: Capped lanes
description: How Mute limits browsers, live calls and model requests that run at the same time, using rows in its own database.
sidebar:
  order: 8
---

This page explains how Mute keeps parallel work inside fixed limits, such as one live phone call at a time.

The short version: each limited resource is a lane with a fixed number of slots. A turn takes a slot before it starts that kind of work and gives it back when it ends. The slots are rows in Mute's Postgres database, so no extra service is needed.

## The lanes

| Lane        | Default | Setting                      |
| ----------- | ------- | ---------------------------- |
| `browser`   | 2       | `NOD_LANE_BROWSER_SLOTS`     |
| `live_call` | 1       | `NOD_LANE_LIVE_CALLS`        |
| `model`     | 4       | `NOD_LANE_MODEL_CONCURRENCY` |

Each setting must be a positive whole number. Mute refuses to start a lane with any other value.

## How a slot is taken and returned

```mermaid
flowchart LR
  turn[Turn]:::accent -- take a free slot --> slots[(lane_slots rows)]
  slots -- slot or none --> turn
  turn -- give it back --> slots
  slots -- NOTIFY --> waiting[Waiting turns]:::muted
  waiting -- try again --> slots
```

- Mute creates the `lane_slots` table and one row per slot when the lanes first start.
- A turn takes the lowest free slot with `SELECT … FOR UPDATE SKIP LOCKED`, so two turns never get the same slot and neither waits on the other's lock.
- A taken slot is a lease with an expiry time. Mute renews the lease while the work runs.
- When the work ends, fails or is stopped, Mute frees the slot and sends a Postgres `NOTIFY`. Turns waiting for that lane wake up and try again.
- If the Mute process stops without freeing a slot, the lease runs out (60 seconds by default) and the slot becomes free again. Waiting turns also check again every 2 seconds, so they notice an expired lease without a `NOTIFY`.
- A turn that is stopped while it waits stops waiting and takes no slot.

## What uses the lanes

The lanes are in `src/server/lanes.ts`. The browser, live call and model paths don't take slots yet. Each will be connected in its own change.
