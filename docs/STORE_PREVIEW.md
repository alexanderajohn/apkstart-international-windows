# Microsoft Store readiness — packaging preview, do not submit

Partner Center reservation observed 2026-12-01. Product ID: 9P786RN6MRDX.
Identity is in [store-identity.json](../build/store-identity.json). The legacy disabled build/msix.js and upstream-specific Store instructions are not the International release procedure.

This isolated branch creates a Windows x64 unsigned MSIX using MakeAppx with schema validation enabled. It builds the existing RC1 launcher without a bundled Android SDK, system image, Google Play components, drivers or APKs. The CI checks the extracted file inventory against the packaged launcher. It does not sign, install, provision a runtime, submit or publish anything. The package version 1.0.0.0 is a preliminary mapping from the prerelease, not a claim of stable 1.0.0. A future submission must have an appropriate increasing four-part Store version (fourth component zero).

## Release blockers

- Confirm redistribution and permitted use of each Android component, including whether official SDK downloads and emulator use are permitted for this product. MIT licensing of the launcher does not grant SDK/image redistribution rights. Do not bundle proprietary Google components without authorization. Review the official [Android SDK terms](https://developer.android.com/studio/terms).
- Review the current [Microsoft Store policies](https://learn.microsoft.com/windows/apps/publish/store-policies), particularly secondary downloads, dependency disclosure, restricted capabilities, user consent, testability and clean uninstall. Obtain clarification about the runtime setup approach if needed.
- Store runtime detection, default autostart/automatic provisioning, direct AEHD/elevation entry points, update controls, registry file associations, app activation and shortcuts still need hardening and testing. This package intentionally declares only runFullTrust and no startup or file association extension; existing app code has not been adapted. Do not imply Store Explorer activation works yet.
- Confirm writable Profile/runtime paths and isolation from Setup/Portable data. Do not reuse or alter a real user's Profiles during tests. Test clean install, start, consent-based runtime setup, APK launch, restart, Profile switching, backups, upgrade, uninstall and data retention on supported Windows machines with WHPX. Review Windows App Certification Kit results.
- Finish Store-specific localized privacy and dependency notices, screenshots, metadata, IARC ratings and certification notes after functionality and licensing have been verified. The RC1 privacy document describes Setup/Portable, not the untested Store variant.
- A package passing MakeAppx is not certification. Unsigned packages with the reserved identity are not normal sideload installers. For testing use a disposable Windows environment and a correctly scoped development certificate if needed, never distribute that certificate or alter user trust stores.
- Microsoft signs the final MSIX for Store distribution after certification. This does not sign the GitHub/SourceForge EXEs.

## Build evidence

The new Store MSIX packaging preview workflow runs on the store-msix-preview branch. Download the preview artifact only for controlled engineering validation. Check SHA256SUMS.txt and the exact commit in candidate-files.json. Do not upload the package to the submission until all release blockers have been addressed.

Official references: [MSIX package requirements](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/package-version-numbering), [application capability declarations](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/app-capability-declarations), [Microsoft code signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options).

## Installed-package hardening pass

The CI now attempts real Add-AppxPackage installation using a test-only certificate generated in the disposable hosted Windows runner. Only a temporary copy is signed; neither the certificate nor the signed copy is uploaded. The unsigned MSIX is kept unchanged. Activation uses the actual Store AUMID. The app must show its UI, report real packaged execution, refuse startup/automatic download/shortcut changes, use Windows-managed update/uninstall, exercise Profile creation and encrypted backup inspection, preserve the Profile registry on restart, and uninstall successfully. Evidence is a separate CI artifact. This is not a Store certification or real Windows 10/11 desktop result.

Store edition data lives in %LOCALAPPDATA%\\Packages\\ApkStartInternational.ApkStartInternational_d8dbpa8ww8fg2\\LocalState, separate from standalone. Windows uninstall can remove this data. Export encrypted backups to an external folder first. Per-APK desktop shortcuts and Explorer association are disabled for this preview. Android setup uses explicit localized consent, with a link to Google SDK terms, and no AEHD installation or automated Windows feature elevation. The separate-runtime license, actual Android boot/APK execution, and Store certification remain open gates. Never use the test certificate on user machines.

## Real guest validation job

The separate Store guest workflow is an attempted end-to-end developer test using an already provisioned Google SDK on a disposable hosted runner. It builds the actual MSIX, uses a temporary local signing certificate, installs and activates by the reserved AUMID, creates a fresh secondary Store Profile, verifies an upstream signed API Demos APK, invokes the native approval, verifies the selected AVD and package via ADB, then launches and checks both the visible embedded window and foreground Android Activity. Only evidence is uploaded. It does not certify the consumer runtime download flow or license, native Explorer associations, real Windows 10/11 compatibility, or Microsoft Store approval. A failed or incomplete workflow is not a pass.

## Release gate update — 2026-12-02

See [release gate](STORE_RELEASE_GATE.md), [Store privacy policy](STORE_PRIVACY.md) and [developer setup](STORE_RUNTIME_SETUP.md). Licensing remains unresolved; Store in-app SDK downloads are disabled by a source-level gate. The separate developer acquisition test exercises the same archive verifier against official metadata on the disposable development runner (not a consumer permission). A new WACK job requests the actual full XML report; absence or failure is not certification. Keep preview warning and do not submit.
