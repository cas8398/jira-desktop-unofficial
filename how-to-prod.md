# Release JDU with GitHub Actions

Run these commands from the repository root. This guide uses version `0.1.6`, tag `v0.1.6`, branch `master`, and remote `origin`. Replace the example version and tag throughout for each release.

## 1. Prepare the release

Set the version to `0.1.6` without the leading `v` in all three files.

- [package.json](package.json)
- [src-tauri/Cargo.toml](src-tauri/Cargo.toml)
- [src-tauri/tauri.conf.json](src-tauri/tauri.conf.json)

Update the release date and notes in [CHANGELOG.md](CHANGELOG.md). Run the checks below and review any changes to `src-tauri/Cargo.lock`.

```sh
pnpm install --frozen-lockfile
pnpm build
cargo check --manifest-path src-tauri/Cargo.toml
git status --short
git diff --check
```

GitHub Actions reads the version and Content Security Policy from `tauri.conf.json`. On each runner, [prepare-tauri.mjs](.github/scripts/prepare-tauri.mjs) copies `app.windows` and `bundle` from the matching OS template. The runner handles this automatically. Leave the generated configuration out of your commits.

## 2. Commit and push the release changes

Check your branch and stage the intended changes.

```sh
git branch --show-current
git add -p
git status --short
```

Use `git add <path>` for each new file, including any new workflows and scripts under `.github/`. Review the staged changes before committing.

```sh
git diff --cached --stat
git diff --cached
git commit -m "Release v0.1.6"
```

If you work directly on `master`, push the commit.

```sh
git push origin master
```

If you use a pull request, merge it first. Then switch to `master` and update your local branch before tagging.

```sh
git switch master
git pull --ff-only origin master
```

## 3. Create and push the tag

> [!WARNING]
> Pushing a tag matching `v*` starts four workflows. The desktop workflows request a draft release, but the Flatpak upload step omits `draft: true`. The release could become public before all builds finish. If publication requires manual approval, set `draft: true` in the **Upload Release** step of [build-flatpak.yml](.github/workflows/build-flatpak.yml) and include that change in the release commit before tagging.

Confirm that `HEAD` is the intended release commit and check for an existing tag locally and on GitHub.

```sh
git log -1 --oneline
git tag --list v0.1.6
git ls-remote --tags origin refs/tags/v0.1.6
```

If both tag checks succeed and return no matches, create the annotated tag and push it.

```sh
git tag -a v0.1.6 -m "JDU v0.1.6"
git push origin refs/tags/v0.1.6
```

## 4. Monitor GitHub Actions

Open the repository’s **Actions** tab and check all four runs for `v0.1.6`.

| Workflow | Platform | Expected packages |
| --- | --- | --- |
| [build-mac.yml](.github/workflows/build-mac.yml) | macOS Universal (Intel and Apple Silicon) | `.dmg` |
| [build-windows.yml](.github/workflows/build-windows.yml) | Windows | `.msi` |
| [build-linux.yml](.github/workflows/build-linux.yml) | Linux | `.deb`, `.rpm`, `.AppImage` |
| [build-flatpak.yml](.github/workflows/build-flatpak.yml) | Linux Flatpak | `.flatpak` |

The three desktop workflows call [package-desktop.yml](.github/workflows/package-desktop.yml). Snap packaging runs separately.

For a temporary failure, open the failed run and select **Re-run failed jobs**. If the fix requires code changes, commit the fix and release a new version. Keep published tags on their original commits.

## 5. Verify and publish the release

Open **Releases** and locate `v0.1.6`.

- [ ] Confirm that all six packages appear on the same release. Exclude the automatic source ZIP and TAR.GZ archives from the count.
- [ ] Install and launch JDU on each target OS.
- [ ] Select **Edit** and verify the tag and title (`JDU v0.1.6`).
- [ ] Copy the release notes for this version from [CHANGELOG.md](CHANGELOG.md).
- [ ] For a stable release, clear **Set as a pre-release**.
- [ ] Select **Publish release** for a draft or **Update release** for an existing public release.
- [ ] Check the public download links.

## Build one platform manually

Open **Actions**, select the platform workflow, choose **Run workflow**, and select the branch to test.

For desktop builds, leave `version` blank to use the default test tag, such as `v0.1.6-test`. This input controls the release tag only. The package version comes from `tauri.conf.json`.

A manual Flatpak run from a branch produces a downloadable artifact on the workflow run page.

## Build and publish a Snap separately (optional)

Update the version in [snapcraft.yaml](snapcraft.yaml), then build the Linux binary and package it.

```sh
pnpm tauri build --no-bundle
snapcraft clean
snapcraft pack --use-lxd --verbose --debug
```

Register the Snap name once if needed.

```sh
snapcraft register jira-unofficial-desktop
```

When ready to publish to the stable channel, use the actual filename produced by Snapcraft.

```sh
snapcraft upload --release=stable jira-unofficial-desktop_0.1.6_amd64.snap
```
