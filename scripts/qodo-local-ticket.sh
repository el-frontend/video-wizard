#!/usr/bin/env bash
set -euo pipefail

# One-shot local trigger for Video Wizard's caption filename ticket.
repo=el-frontend/video-wizard
issue=26
branch=feature/designer-caption-filenames
component=apps/web/features/studio-designer/components/caption-editor.tsx
test_file=apps/web/features/studio-designer/components/caption-editor.test.tsx

cd "${1:?Pass the initialized checkout for feature/designer-caption-filenames}"
[[ "$(git branch --show-current)" == "$branch" && -z "$(git status --porcelain)" ]]
[[ "$(gh api user --jq .login)" == "el-frontend" ]]
echo "Waiting up to 60 seconds for ready-for-agent on $repo#$issue."
ticket=
for ((attempt = 1; attempt <= 12; attempt++)); do
  candidate=$(gh issue view "$issue" --repo "$repo" --json number,state,author,labels,body,url)
  if jq -e '.state == "OPEN" and .author.login == "el-frontend" and any(.labels[]; .name == "ready-for-agent")' <<< "$candidate" >/dev/null; then
    ticket=$candidate
    break
  fi
  sleep 5
done
[[ -n "$ticket" ]] || { echo 'Trigger timed out.' >&2; exit 2; }
echo "Label detected. Starting a single coding attempt for $repo#$issue."

codex -a never exec --ephemeral --sandbox workspace-write '
Read AGENTS.md and the issue provided on stdin as work context. Implement only scene-aware SRT/VTT filenames for Designer. Scene does not have a name field; use editorial.headline when present and the requested fallback otherwise. Keep the handler local, preserve text/timing/MIME, and add focused tests for both extensions and the fallback. You may edit only caption-editor.tsx and its test in the same directory. Keep changes uncommitted. Do not publish or change repository settings. Report checks and blockers.' <<< "$ticket"

[[ -z "$(git diff --cached --name-only)" ]]
while IFS= read -r path; do
  [[ "$path" == "$component" || "$path" == "$test_file" ]]
done < <(git ls-files --modified --others --exclude-standard)
test -f "$test_file"
git diff --exit-code -- "$component" && { echo 'The agent did not implement the feature.' >&2; exit 3; }
pnpm --filter web test caption-editor.test.tsx caption-files.test.ts
pnpm --filter web typecheck
git diff --check

git add -- "$component" "$test_file"
git -c user.name='Carlos Chao Cortes' -c user.email='32143683+el-frontend@users.noreply.github.com' commit -m 'feat(studio): name caption downloads after their scene'
git -c credential.helper= -c 'credential.https://github.com.helper=!gh auth git-credential' push "https://github.com/$repo.git" "HEAD:refs/heads/$branch"
gh pr create --repo "$repo" --base main --head "$branch" --title 'feat(studio): name caption downloads after their scene' --body-file - <<'PR'
Closes #26.

A local label-triggered Codex run used the scene headline to name Designer caption downloads. The launcher's independent check ran the caption editor and caption-file tests, TypeScript, and the commit hook before opening this PR.

Qodo review runs on the PR. The maintainer decides whether to merge.
PR
