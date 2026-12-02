---
name: video-wizard-studio
description: Guide or perform a Video Wizard Studio browser workflow. Use for creating projects, selecting clips in Shorts, editing scenes or captions in Designer, reusing library items, and exporting saved revisions.
---

# Use Video Wizard Studio

Start at `/docs#studio` on the user's Studio instance. Use the browser if it is available and the user requested an action. For a walkthrough, provide links and steps the user can follow. If the session is signed out, let the user sign in through Studio.

## Choose the starting point

- **Shorts** (`/shorts`) creates an editable project for each selected source range. Choose a local video or YouTube source in the UI, optionally transcribe it, then choose the ranges and canvas before creating projects.
- **Projects** (`/projects`) starts a blank project or continues one. **Templates** (`/templates`) starts from a reusable composition. Check the selected engine, Remotion or HyperFrames, when choosing templates or components.
- **Subtitle Generator** (`/subtitle-generator`) is the dedicated workflow for transcription and SRT, VTT, or captioned-video delivery. Use the Designer caption editor when the captions belong to a Studio project.
- **Activity** (`/jobs`) shows job status and failures. Use it to locate an existing job before enqueuing another export.

## Edit and deliver

1. Open the correct project in Designer. Identify the target scene or layer and use the inspector to edit it. Preserve existing scenes, layers, and library versions outside the request.
2. Preview the result and save the revision. When an agent proposal exists, use **Revisar propuestas** to preview it before the creator applies it. Save an approved reusable component to the library when requested.
3. Use **Guardar y exportar** for edits that still need saving, or **Exportar revisión guardada** for the saved revision. Follow the same job through completion and report the MP4 location or the job error.

If the task calls for scripted exports or folder watching, use the CLI workflow documented in `docs/clip-cli.md`. For a linked conversation that reads project context or stages a proposal, use the MCP workflow in `docs/companion.md`.
