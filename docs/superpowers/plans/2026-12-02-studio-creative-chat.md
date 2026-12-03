# Studio Creative Chat Implementation Plan

Creators can start a project from a conversation in Studio and continue the same work in Codex or Claude Code. Studio stores the conversation per project. The paired companion delivers a turn to the selected session and returns its reply through the project request. Creators review proposed changes to scenes and components before applying them.

## Tasks

- [x] Add an owned, persistent conversation API with bounded and idempotent turns. Test owner isolation, normal replies, failure handling and duplicate submissions.
- [x] Let the linked session propose storyboards and components and upload generated media to the project's asset library. Keep templates and timeline edits in Studio.
- [x] Add an entry point from Projects and a project conversation page with transcript, proposal review, and a companion handoff.
- [x] Add companion transcript and reply operations to CLI and MCP, restricted to active, explicitly opted-in requests. Verify older grants cannot read creative history.
- [x] Run targeted checks and document setup and provider requirements.
