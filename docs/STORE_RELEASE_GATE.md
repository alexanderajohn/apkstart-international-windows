# Store release decision — BLOCKED (2026-12-02)

## Licensing and policy
- Google Android SDK License Agreement (https://developer.android.com/studio/terms), sections 2, 3.1–3.5 and 3.8: development scope, acceptance, component-specific open-source exceptions, limits on other uses and redistribution. Current runtime requires Emulator, platform-tools and an API 34 Google Play image. No documented permission for broad consumer APK-running or redistribution of those proprietary packages has been obtained. MIT applies to project-owned/fork code, not all components.
- Microsoft Store policies (https://learn.microsoft.com/windows/apps/publish/store-policies), 10.1.2/10.1.5, 10.2.2–10.2.4, 10.2.7–10.2.8, 10.3, 10.5–10.7: functionality, external dependencies, explicit consent, clean uninstall, testability, privacy and capabilities/localization. A separate runtime must be disclosed at the beginning of the description, not solely in a footnote. runFullTrust remains subject to review. Store package does not include a Google runtime, driver or proprietary image. No general-consumer licensing claim is made.
- Obtain component-specific license evidence and written clarification where necessary. Alternatively, develop and validate a runtime assembled from appropriately licensed components without proprietary Google images; that is a different technical project, not a one-line substitution.
- Audit upstream and third-party licenses, native helper binaries, bundled libraries and notices before a new release. Store acceptance validation is not certification or license clearance.

## Gates
1. Component permissions and intended use documented and reviewed by maintainer. OPEN. In-app SDK acquisition now fails closed in Store; standalone RC1 branch is unchanged.
2. Store-specific EN/VI/ZH privacy: [draft](STORE_PRIVACY.md). Review actual network behavior, personal data controls and public policy URL.
3. Exact package installation, activation, Profile/backup and restart; guest/API Demos testing with separately provisioned SDK. Previous results: runs 46699212092 and 46699817119. Re-test new source revision; no carryover of results to different bytes.
4. Verify download implementation using deterministic failure/success fixtures and, where permitted, a fresh developer SDK test. No consumer runtime acquisition enabled before license review. Record actual results separately.
5. Windows App Certification Kit: require genuine XML report with overall PASS and non-partial result, and review all warnings; runner limitations/failures are blockers. Also validate clean supported Windows 10/11 desktop, accessibility, runtime setup and uninstall.
6. Review all Store listings, age ratings, notes for certification, dependency disclosure, image accuracy and privacy link; use publication hold. No production package or submit/publish action unless all gates are cleared.

Existing 1.0.0.0 draft MSIX is not a release. Keep the main branch, RC1 assets and Partner Center draft intact. Use a higher Store package version for the final candidate after review. Do not remove NOT-FOR-SUBMISSION from an unapproved package.
