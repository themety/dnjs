# Contributing

## Branches

`master` is the only permanent branch and always works.

- Work in a short-lived branch from `master`: `feat/<name>` or `fix/<name>`.
- Merge through a pull request, squashed, after the checks pass on Linux, Windows, and macOS.
- The title of the pull request says what changes for the user: it becomes a line of the release notes.
- A small documentation fix may go straight to `master`.

Run `npm run check` before pushing; `npm run format` fixes formatting.

## Versions

[Semantic versioning](https://semver.org). A release goes out when it is ready, with no schedule, and may hold several features and changes.

Before `1.0`:

- minor (`0.1.0` to `0.2.0`): new features or incompatible changes;
- patch (`0.1.0` to `0.1.1`): fixes only.

A fix for lost or damaged data is released at once.

## Releases

1. In a pull request, set the version: `npm version minor --no-git-tag-version` (or `patch`).
2. After the merge, tag that commit of `master` and push the tag:

   ```sh
   git switch master && git pull
   git tag v0.2.0
   git push origin v0.2.0
   ```

The `release` workflow runs the checks, publishes to npm, and creates the GitHub release with generated notes.
