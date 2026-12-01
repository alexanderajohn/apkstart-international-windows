# SignPath integration readiness (not activated)

The SignPath Foundation application has been submitted; the organization ID, project slug, artifact configurations, actual roles, certificate and token are not yet assigned. Do not create dummy secrets or claim a signed build.

## Before activation

- Obtain written acceptance of the independent fork, its upstream branch lineage/signed builds, modified Electron launcher, package composition, and third-party licensing. Review [Foundation requirements](https://signpath.org/terms).
- Confirm MFA and actual roles, restrict GitHub write access, protect main and the release environment, and review source/build scripts. A single maintainer is proposed; provider acceptance of the role arrangement is not verified.
- Check automatic startup, file associations, runtime acquisition, system-change warnings and uninstall behavior against the conditions. The RC1 source enables automatic startup/provisioning by default; consent and installation notices need review before production signing.
- Inspect PE-METADATA.json from the opt-in provenance build. The launcher uses four-part numeric PE version fields; verify that Setup and eligible uninstaller product names and versions match the provider's restrictions. Do not assume version string equivalence.
- In SignPath configure separate artifact layouts/allowlists for the eligible launcher and final installer (including the eligible uninstaller where required). Sign only approved own binaries. Never recursively sign all .exe/.dll files. Use provider-approved handling for NSIS and the modified Electron launcher.

## Proposed CI stages

1. Build reviewed source and test it on GitHub-hosted Windows. Record commit, inventory, SBOM and exact artifact ID.
2. Upload only the allowed signing target(s) in the same trusted build pipeline, and use the pinned SignPath request action in [the dormant example](signpath-step.yml.example). Require human approval for every production signing request.
3. Download the signed launcher separately, verify its expected certificate, timestamp and metadata, then assemble the Portable ZIP and Setup containing those signed bytes. Where the provider requires nested NSIS signing, use the approved NSIS procedure instead of simply signing the outer EXE.
4. Submit the final eligible installer/uninstaller for the approved signing configuration. Reject unsigned, unexpected, invalid or mismatched outputs. The read-only [verification script](../../scripts/asi/verify-authenticode.ps1) can check a known expected certificate and exact PE metadata; it is not a complete installer/chain policy or a substitute for SignPath restrictions.
5. Re-extract/test Portable, install/uninstall in a disposable Windows runner, inspect installed launcher/uninstaller signatures and preserve user data. Verify real-device gates separately. Generate final checksums and provenance only after the last byte-changing step. Release a new version after human review; never replace RC1 silently or fall back to an unsigned asset labeled signed.

## Configuration (after acceptance only)

Create a protected environment named `release-signing` restricted to reviewed main/tag deployments. Add the provider-issued submitter-only API token as secret `SIGNPATH_API_TOKEN`, and the assigned organization ID, project slug, signing policy slug, artifact configuration slug, and verified certificate thumbprint as environment variables. The token must not have approval authority. Never disclose it in chat or commit it. Confirm current connector endpoint, artifact upload compatibility, action version, timeout and provider's exact configuration before copying the example into a workflow. The example is documentation, deliberately not executable.

References: [SignPath signing documentation](https://docs.signpath.io/signing-code), [official GitHub action](https://github.com/SignPath/github-action-submit-signing-request), [Foundation terms](https://signpath.org/terms).
