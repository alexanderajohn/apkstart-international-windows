# Upstream parity first

This diagnostic branch leaves the RC2 release gate and public releases unchanged.

## Provenance
- Imported upstream: RoutineMiku/apkstart at c5ee14be9ce75e05761a537c4286688fcdb7a7de (v0.5.7; docs/BASELINE.md).
- Later upstream reviewed: 16790ddc426b9f94111a2a8f84f24671bdc70481.
- Candidate at comparison start: 13ef781f7d5dd7782ee9a97776afb422a882e397.

## Controlled source comparison
Three independent disposable GitHub-hosted Windows 2025 runners; same requested SDK, Android 14 Google Play image, SwiftShader, hardware acceleration, 3 vCPU, 3072 MB, 540x960, signed Fossify Calculator. Record SDK executable/image hashes and actual launch plans. Compare only runs whose fingerprints and launch configurations match. The APK is SHA-256 checked and signature verified. No external emulators or user data. Source dependencies are installed without lifecycle scripts; no credentials persisted in checkout. Run the actual Runtime and Installer modules from each pinned source; separate guest boot, install, launch, close/relaunch and uninstall phases. Capture guest focus, ANR, CPU, screenshots and package evidence. Original source has no Profile support; RC2 uses an isolated secondary Profile. Matching settings deliberately disable locale injection, IME, fast DNS and snapshots in test data only. This is a controlled experiment, not a reproduction of every upstream default.

The stock SDK control has already demonstrated a single complete SwiftShader run, while Software encountered system ANRs. This does not establish repeatability or a unique cause. The full packaged RC2 Explorer/native-window/locale/removal gate remains required. Source parity does not validate provisioning, Windows UI, signing, or physical machines. Do not ship a release based on these jobs.

## Decision rules
- If stock and upstream also fail with matched fingerprints, investigate environment/SDK before changing application code.
- If upstream passes but RC2 fails at a particular phase, inspect the corresponding actual source delta; keep Profile ownership and install/data protections.
- If source parity passes but the full packaged gate fails, isolate provisioning or desktop integration rather than rewriting Android boot.
- Repeat the matched experiment before claiming stable behavior. Record failures, not just success.
- No automatic merge, publishing, existing-profile migration or runtime redistribution.
