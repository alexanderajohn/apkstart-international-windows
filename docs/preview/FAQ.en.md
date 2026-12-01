# How to open APK files and run Android apps on Windows — ApkStart FAQ

[ApkStart International](../../README.md) · [Download the Developer Preview](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1) · [Installation guide](TESTING.en.md)

ApkStart International is an independent, MIT-licensed community fork of [RoutineMiku/ApkStart](https://github.com/RoutineMiku/apkstart). This guide describes v1.0.0-rc.1, an unsigned Windows x64 Developer Preview, not a stable release.

## Can I open an APK from Windows File Explorer?

The preview supports Windows APK file association and a native approval dialog. Choose a trusted APK, review its package, Profile and SHA-256, and confirm deliberately before installation. See the [recorded Windows demo](../images/windows-apk-approval.gif): it shows the approval flow and cancels before installation. It does not demonstrate full Android execution.

## Does ApkStart run Android apps without an emulator?

No. ApkStart manages Google's Android Emulator and system image and aims to provide a more desktop-like Windows experience. The Android runtime is downloaded separately during setup. APK files are not native Windows executables.

## Is ApkStart a Windows Subsystem for Android (WSA) alternative?

It is an experimental option for users who want Android apps on a Windows desktop. It uses a different runtime architecture and is not a drop-in replacement for WSA. It does not promise identical performance, app compatibility, or features. Physical Windows 10/11 and full Android runtime validation remain open.

## Setup or Portable: which package should I choose?

Both are Windows x64 preview packages. Setup provides an installer; Portable can be launched from the extracted ZIP folder. Both need the Android runtime setup. Download only from the [project release](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1), compare SHA-256 hashes using the [installation guide](TESTING.en.md), and follow your organization's software security policy. The binaries are unsigned; a matching hash verifies integrity against the published checksum, not publisher identity.

## Can I keep Android app data separate for work and testing?

Additional Android Profiles use separate app catalogs, APK/icon caches, Android Virtual Device (AVD) names, userdata and snapshots, while sharing emulator binaries and official system images. Only one Profile can run at a time. Stop the Android runtime and close app windows before switching. See [Android Profiles](../ANDROID_PROFILES.md).

## Can I inspect an APK before installing it?

SmartCheck inspects package metadata locally, including requested permissions, Android API requirements, CPU architectures and SHA-256. Its APK signing evidence is not cryptographic signature verification, and SmartCheck is not an antivirus or malware guarantee. Install only APKs from trusted sources. See [SmartCheck](../SMARTCHECK.md).

## Can I back up or transfer my Android Profile?

New backups are password-encrypted using AES-256-GCM and scrypt. The restore flow checks integrity and available space, requires explicit confirmation, and retains previous components in safety copies. Keep independent backups; a lost password cannot be recovered. Cross-machine migration and restore of real Android data still need validation. See [Encrypted Backup](../ENCRYPTED_BACKUP.md) and [Portable Migration](../PORTABLE_MIGRATION.md).

## What has actually been tested?

The [RC1 Windows CI run](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46568786647) passed Node test jobs, package builds, native APK approval with a synthetic APK, and installer checks using a disposable Profile. The [recorded demo](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46588633578) uses Windows Server 2025. Physical Windows 10/11 and full Android runtime validation are still open. Do not rely on this preview for critical data.

## How can I help test ApkStart?

Start with a new test Profile, follow the [installation guide](TESTING.en.md) and use a trusted test APK. Share your Windows version/build, hardware, package type, steps and observed outcome in [Discussions](https://github.com/alexanderajohn/apkstart-international-windows/discussions). Use [GitHub Issues](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml) for reproducible bugs. Remove sensitive file paths, credentials and personal data from any logs or screenshots.

Install guides: [English](TESTING.en.md) · [Tiếng Việt](TESTING.vi.md) · [简体中文](TESTING.zh-CN.md).
