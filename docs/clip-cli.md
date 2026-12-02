# Headless clipping CLI

The [clipping CLI and folder watcher](https://github.com/elfrontend-org/video-wizard/issues/41)
take local video files through the same Studio Shorts and export workflow used
by the editor. Each clip has an editable Studio project and an exported MP4.

## Setup

Run the Studio web app, database, export worker and selected renderer. Enable
the processing engine for captions. See [Studio setup](authentication.md).
The CLI uses local Whisper for transcription. It needs no OpenAI key.

Apply the web database migrations before first use. The default origin is
`http://app.video-wizard.localhost:3000`. If yours differs, set `origin` to the
exact editor origin in your defaults file and use that file with login and
clipping commands. The hostname must resolve to your Studio server.

## Sign in through your browser

```sh
pnpm clip login
# For a custom Studio origin
pnpm clip login --config ./defaults.json
```

Open the URL printed in the terminal, check that the code and account match,
then choose **Autorizar CLI**. If you already have a Studio browser session, you
can approve from that session. Otherwise, Studio prompts you to sign in and
returns to the authorization page. The CLI stores its own session for that
origin under `$XDG_CONFIG_HOME/video-wizard` or `~/.config/video-wizard` and
reuses it for `clip` and `watch`. If Studio rejects an expired session,
run login again and restart the watcher.

For unattended environments with externally managed credentials, the CLI also
accepts `VIDEO_WIZARD_SESSION_COOKIE` or `VIDEO_WIZARD_EMAIL` and
`VIDEO_WIZARD_PASSWORD` as environment overrides.

## Configure source access

The CLI sends Studio a source reference. The web service opens the local file
or downloads the URL and registers it as an owned Studio asset.

- For local files and watch mode, set the web server's `STUDIO_CLI_IMPORT_DIR`
  to an absolute directory dedicated to media intake. Create a subdirectory
  named after the Studio account ID printed by `pnpm clip login`. Put source
  videos inside that subdirectory. The CLI and the web service must be able to
  open the same files at the same canonical path. The web service uses Python 3
  to open that path without following symlinks. For containers, mount the
  directory at that path. Keep credentials and other application data outside it.
- YouTube links use Studio's existing downloader. For direct URLs, set
  `STUDIO_CLI_VIDEO_ORIGINS` on the web server to a comma-separated list of
  trusted HTTPS origins such as `https://media.example.com`. Direct downloads
  require a final URL and support files up to 2 GiB.

## Run once or watch a folder

```sh
pnpm clip clip --input "/media/incoming/$ACCOUNT_ID/source.mp4" --output ./clips
pnpm clip clip --input 'https://media.example.com/source.mp4' --output ./clips
pnpm clip watch --input "/media/incoming/$ACCOUNT_ID" --output ./clips --config ./defaults.json
```

Watch processes the existing files and new files directly inside the input
folder. It waits for size and file timestamps to stabilize, then processes one
video at a time. For slow or paused copies, write the video with a temporary
extension and rename it to its final name when copying finishes. Supported
extensions are MP4, MOV, M4V, WebM and MKV. Use a separate output directory.
Ctrl-C stops the CLI. Submitted export jobs can be resumed on the next run.

The defaults file is optional. This example also shows how to supply ranges
agreed in a linked Codex or Claude conversation. Use the source duration and
timestamps returned by Studio Shorts or the MCP source tool. Times are
integer milliseconds from the start of the original file.

```json
{
  "origin": "http://app.video-wizard.localhost:3000",
  "engine": "remotion",
  "width": 1080,
  "height": 1920,
  "fps": 30,
  "captions": true,
  "clipMs": 30000,
  "maxClips": 3,
  "ranges": [{ "startMs": 12000, "endMs": 42000 }],
  "settleMs": 5000,
  "pollMs": 2000,
  "timeoutMs": 1800000
}
```

Omit `ranges` to make consecutive fixed-length clips from the beginning of
each video, up to `maxClips`. The last clip can be shorter. Explicit ranges
in the defaults apply to every video in that run. Set `captions` to
`false` to skip transcription. To use an existing Shorts-compatible library
template, set `templateRef` to an object with its `id` and `version`.

## Retry a file

The CLI prints MP4 paths to stdout and per-file errors to stderr. Watch
continues to the next file after an error. Rerun the one-shot command with the
same input, output and defaults to retry or resume. The output directory's
`.video-wizard` state uses the account, local file hash or source URL, and clip settings to
reuse saved projects, export jobs and verified MP4s across runs. Completed
artifacts are checked against the SHA-256 Studio publishes.

If the Shorts creation response is lost, the CLI reports the state file and
pauses that batch to avoid duplicate Studio projects. Check the project list
before resetting that state. A forced process exit can leave a `.lock` file.
Remove that lock only after verifying that the original process has stopped.

Pass `--ranges ./ranges.json` to keep agent-selected ranges separate from
reusable defaults. The file contains a JSON array of `{startMs, endMs}` pairs
and overrides the defaults file's ranges.
