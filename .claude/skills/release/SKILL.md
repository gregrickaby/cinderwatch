---
name: release
description: Cut a Cinderwatch release. Works out what changed since the last release, picks the version, drafts the notes for approval, opens the version PR, then publishes the GitHub release and checks the Android and iOS downloads. Use only when the user says "/release", "cut a release", or "time for a release". Never start it after a merge on your own.
---

# Release

**Triggers:** "/release", "cut a release", "time for a release".

A release has two halves with the version PR's merge between them. Switch to `main` and pull, then run `node tools/release.ts status`. It prints the last release, the version in `package.json`, and every commit since that release. A tag can exist without a release (`v1.0.1` does), so always count from the last release. If the version is newer than the last release, the version PR has merged: go to step 5.

## Before the merge

1. **Is there anything to release?** Count only what a player can notice. Docs, CI, tooling and refactors don't count. If nothing is left, say so and stop.
2. **Pick the version.** A new feature is a minor. Only fixes is a patch. A major is the user's call.
3. **Draft the notes.**
   - Account for every commit that `status` lists, whatever its type. A `chore` can change what players download. Read the diff when the subject doesn't say what a player sees. Leave out a fix for something that never shipped in an earlier release.
   - Check each claim against the code, not just the commit subject.
   - Follow the last release's layout (`gh release view`): one opening line, the changes with the biggest first, then the play and install links pointing at the new tag.
   - Run `humanizer`.
   - Show the user the version, the notes, and any `feat` or `fix` you left out, with the reason. Ask once for approval.
4. **Open the version PR.** On a branch named `chore/v<version>`, run `node tools/release.ts bump <version>` and `npm run check`. Commit as `chore: set the version to <version>`. The PR body is the approved notes, so step 5 can find them. The user merges it.

## After the merge

5. **Publish.**
   - Take the merge commit of the `chore/v<version>` PR and wait for its CI and Pages runs to pass.
   - Run `git log --no-merges` from the last release to that commit. If it has a player-facing change that the notes don't cover, update the notes, ask again, and write the approved notes into the version PR's body with `gh pr edit <number> --body-file <file>`.
   - Save the PR body to a file, then run `gh release create v<version> --target <merge commit> --title v<version> --notes-file <file>`.
6. **Check the downloads.** Publishing starts the Android and iOS workflows. Wait for both, then confirm that the release has `cinderwatch-release.apk` and `cinderwatch-unsigned.ipa`. Rerun a failed build with `gh run rerun <id> --failed`.
7. Report the release link and the two downloads.
