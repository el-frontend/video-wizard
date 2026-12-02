---
name: video-wizard-cli
description: Run or configure Video Wizard's clipping CLI. Use for browser-authorized login, rendering source paths or URLs, watching a media folder, handing off agent-selected ranges, and resuming exports.
---

# Use the Video Wizard CLI

Run from the Video Wizard checkout root. Read `docs/clip-cli.md` for installation, origin, and service requirements. The web app, database, worker, and renderer must be available. Transcription also uses the processing engine.

1. Resolve the source, output directory, optional defaults file, and requested clip boundaries. Use `clip` for a single file or URL and `watch` for a local directory.
2. Use an existing CLI session for the configured Studio origin. If Studio requests authentication, run `pnpm clip login` with the same `--config` if supplied. Show the user the printed URL and comparison code promptly so they can approve from their browser session.
3. The CLI sends a source reference. A local path must be readable by Studio under `STUDIO_CLI_IMPORT_DIR/<account-id>/`, at the same canonical path as the CLI. Use a YouTube URL or a final HTTPS URL from an origin configured in `STUDIO_CLI_VIDEO_ORIGINS`.
4. Pass `--ranges` for explicit cuts. The file is a JSON array of `{startMs, endMs}` pairs using integer milliseconds from the source timeline. Verify that agent-selected intervals refer to the same source and stay within its duration. With no ranges the CLI uses consecutive fixed-length clips from the beginning.
5. Follow the requested run to completion and report the output paths. For a watcher, report the running process, input and output paths, and how to stop it. Finished clips also have editable projects in Studio.

Commands once the source paths are set:

```sh
pnpm clip clip --input "$SOURCE" --output "$OUTPUT" --ranges ./ranges.json
pnpm clip watch --input "$INCOMING" --output "$OUTPUT" --config ./defaults.json
```

For a recoverable failure, retry the same source, output directory, and clip settings so the CLI can reuse tracked projects and jobs. For a lost Shorts creation response, reconcile in Studio before resetting state or resubmitting; the first request may already have created projects. If a watcher exits with HTTP 401, renew the session and restart it with the same configuration.
