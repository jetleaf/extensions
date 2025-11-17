# Extensions / Repository housekeeping

This document summarizes recent repository housekeeping performed across the JetLeaf mono-repo and lists remaining follow-ups to finish release-preparation and documentation work.

## What has been done (summary)

- Added or updated `CHANGELOG.md` files for many packages so each package has a dated, human-readable changelog entry (most entries use the date 2025-11-17):
  - jetleaf_build, jetleaf_lang, jetleaf_logging, jetleaf_utils, jetleaf_convert
  - jetson, jetleaf_web, jetleaf_validation, jetleaf_scheduling, jetleaf_retry
  - jetleaf_resource, jetleaf_devtool, jetleaf_data, jetleaf, jtl, jetleaf_pod, jetleaf_core

- Created or updated `README.md` where missing or incomplete:
  - Added `jetleaf_build/README.md` earlier.
  - Added `jetleaf_devtool/README.md` and `jetleaf_data/README.md`.
  - Left existing READMEs for packages that already had them (e.g. `jetson`, `jetleaf_web`, `jetleaf_validation`, `jetleaf`, etc.).

- Standardized changelog format (top-level section, date, Added/Changed/Fixed/Notes/Links) to make release notes consistent across packages.

- Updated `jetleaf/CHANGELOG.md` to include the `1.0.0+2` patch entry matching `pubspec.yaml` metadata.

These edits were made to improve release readiness and developer discoverability of package changes.

## What remains to be done (recommended follow-ups)

1. Verify changelog <> pubspec version alignment

   - Run a workspace script to compare each package `pubspec.yaml` `version` with the top-most changelog entry and flag mismatches.
   - Create or update changelog entries where the version is newer than the changelog.

2. Add small example snippets to new READMEs

   - `jetleaf_devtool/README.md` — show a minimal `jl` CLI example and basic `jl dev` workflow.
   - `jetleaf_data/README.md` — add a short repository/db connection example.

3. Create GitHub release drafts and tags

   - For each package that will be released (v1.0.0 / v1.0.1 etc), create a release draft using the top changelog entry as the body. Consider using a script or GitHub CLI to automate this.

4. Add badges and CI links to READMEs (optional but recommended)

   - Add build / test / coverage badges where CI is available.

5. Run quality gates locally (recommended)

   - For each package run:

     ```bash
     dart analyze
     dart test
     ```

   - Fix any lint/test failures before publishing.

6. Publish checklist

   - Ensure package `pubspec.yaml` metadata is correct (homepage, repository, documentation, authors, license).
   - Confirm changelog and README are committed.
   - Create Git tag and publish (`dart pub publish`) for each package as required.

7. Optional: Consolidated release notes and docs integration

   - Generate a consolidated releases page on the docs site pointing to package changelogs.
   - Add upgrade/migration notes for any breaking changes.

## How I verified edits

- All changed/added files were written via the repository editing workflow. I used each package's `pubspec.yaml` to gather metadata and ensure changelog links were accurate.
- The edits intentionally used the same straightforward changelog style (date 2025-11-17) to keep entries consistent across the mono-repo.

## Next actions I can take (choose one or more)

- Run an automated sweep that checks each package and reports any `pubspec.yaml` version not covered by `CHANGELOG.md`.
- Draft GitHub release notes for a set of packages and prepare release PRs or draft releases.
- Add brief example snippets to the two READMEs I created (`jetleaf_devtool`, `jetleaf_data`).
- Run `dart analyze` and `dart test` across the workspace and fix any failures.