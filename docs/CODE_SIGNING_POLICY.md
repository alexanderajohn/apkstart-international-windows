# Code signing policy — ApkStart International

**Status (2026-12-01): application submitted to SignPath Foundation; approval, certificate, account configuration and Authenticode signing are pending.** The public v1.0.0-rc.1 Setup and Portable packages remain unsigned. No endorsement or signing service is claimed.

[Official downloads](https://github.com/alexanderajohn/apkstart-international-windows/releases) · [Privacy policy](privacy.md) · [Build verification](BUILD_PROVENANCE.md) · [Signing integration readiness](signing/INTEGRATION.md)

## Ownership and responsibilities

This is the independent MIT-licensed community fork of [RoutineMiku/ApkStart](https://github.com/RoutineMiku/apkstart), not the upstream project's official distribution.

Current maintainer account: [alexanderajohn](https://github.com/alexanderajohn). As a single-maintainer project, the proposed roles for the signing program are:
- Author/committer: alexanderajohn.
- Reviewer: alexanderajohn, responsible for reviewing contributions and changes to upstream-derived code, dependencies, workflows and build scripts.
- Release/signing approver: alexanderajohn, **subject to SignPath's acceptance and actual role assignment**. No signing approval automation or independent reviewer is represented as being in place.

Enable MFA on GitHub and SignPath before production signing. The maintainer must verify the account security settings; this document does not attest to MFA being configured.

## Release requirements

1. Review a specific source revision, the dependency and license inventory, third-party redistribution rights, and every relevant change. Require all release CI and applicable real-device checks; retain test evidence and record remaining limitations.
2. Build on a trusted GitHub-hosted runner, from that revision, without personal Android data, production secrets in source, arbitrary user-supplied binaries, or PR-controlled signing credentials.
3. Submit only explicitly approved project-owned signing targets. Do not re-sign upstream Electron/Chromium DLLs, Android Emulator, SDK tools, images, third-party libraries, fixtures or other publishers' binaries under this project's certificate. Confirm eligibility of the modified Electron launcher with SignPath.
4. Require explicit human approval of each production signing request through SignPath, with source commit, immutable artifact ID, hashes, allowed product metadata and release scope. No automatic approval or unsigned fallback labeled as signed.
5. Verify trusted Authenticode signatures, expected publisher certificate and timestamp, metadata, installation/uninstallation and the final package inventory. Sign approved launcher before constructing installers that contain it, and sign eligible final installer/uninstaller according to the approved configuration. Recompute checksums and generate provenance for the exact final distributed bytes. Publish only a reviewed new version; never silently replace existing RC1 assets.
6. Use least-privilege secrets in a protected environment only after enrollment. No secrets in logs, artifacts, PRs or the repository. If review/signature/verification fails, stop the release.
7. Investigate suspected signing misuse, suspend signing and publication if needed, preserve evidence and contact the provider. Report sensitive incidents privately through the maintainer's verified contact channel; do not put secrets or personal backups in public issues.

## SignPath Foundation status

If the application is accepted and the integration is verified, the provider attribution will be published as: “Free code signing provided by SignPath.io, certificate by SignPath Foundation”. This is prospective, not a statement that the project has already received that service.

Review the [Foundation conditions](https://signpath.org/terms), particularly fork eligibility, signed upstream builds and branch lineage, own-binary scope, open-source dependency eligibility, product metadata, end-user notices, uninstall behavior, and manual approval. The current public repository is an independent fork distribution, and eligibility has not been determined by SignPath.

## Privacy

See the [ApkStart International privacy policy](privacy.md), which describes local data, network requests and third-party runtime behavior.
