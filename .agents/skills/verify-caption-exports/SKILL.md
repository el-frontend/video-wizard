---
name: verify-caption-exports
description: Verify a Video Wizard change to SRT, WebVTT, or caption timing across the legacy Subtitle Generator and Studio Designer.
---

# Verify caption exports

1. Identify the issue or PR, the affected entry point, and the commit being verified. Record the expected caption text and start and end times before running checks.
2. Trace the time unit through the caller. The legacy generator stores milliseconds and passes seconds to `features/video/lib/subtitle-export.ts` through `legacy-timing.ts`. Studio uses integer milliseconds in `features/studio-designer/lib/caption-files.ts`. Both paths are under `apps/web`.
3. From the repository root, run `pnpm --filter web test legacy-timing.test.ts subtitle-export.test.ts caption-files.test.ts`. Report missing suites explicitly. The baseline checks need neither provider keys nor a database.
4. Inspect an export containing non-ASCII text, two cues, and fractional seconds across a minute boundary. For WebVTT literal-text changes, verify how a reader decodes `&` and angle brackets and check any literal `-->` in the cue. Check whether SRT remains stable if the scope is WebVTT only. Reuse the fixture in `apps/web/features/video/lib/subtitle-export.test.ts` when it matches.
5. Report the commit, command, test count, expected versus observed text and timestamps, any reader used, and any behavior left unverified.
