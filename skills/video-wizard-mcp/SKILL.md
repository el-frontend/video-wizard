---
name: video-wizard-mcp
description: Use Video Wizard's local MCP from Codex or Claude Code for a linked Studio request. Use to inspect editor context, plan Shorts ranges, or stage a storyboard or reusable component proposal for review.
---

# Use Video Wizard MCP

If the tool is already connected, start with `studio_get_request_context`. Confirm the request kind, project, base revision, engine, and selected element against the user's task. If there is no active request, follow the pairing, dispatch, and client setup in `docs/companion.md`. The MCP uses the same checkout and private companion directory as the dispatched request. Configure the request UUID through `--request-id`.

## Match the tool to the task

- Use `studio_read_project` to find current scene, layer, and asset references. If relevant project data changed since the pinned revision, start a fresh request before staging a change that depends on it.
- For a **Shorts** request, use `studio_read_source_ranges` to read the source metadata and available captions. Return suggested intervals as integer `{startMs, endMs}` pairs within the measured source duration. Use the same source and save that array as `ranges.json` when handing the cuts to the clipping CLI.
- For a **Storyboard** request, use `studio_stage_storyboard` with project commands for the agreed scenes, script, or edits. Check command shapes in `packages/video-project/src/commands.ts` when needed.
- For a **Component** request, use `studio_stage_component` with a renderer-specific manifest, source files, and placement commands. Check `packages/video-project/src/component-contract.ts` for examples. Use `previous` with the existing library ID and version when proposing a revision.

Stage proposals for the creator to inspect in **Revisar propuestas**. Report the proposal identifier and any diagnostics. Applying a proposal, publishing a library version, rendering, and importing media are separate Studio or CLI actions. Switch the request UUID and reconnect when moving to another request. If a request has expired, been revoked, or finished, dispatch a new one before resuming.
