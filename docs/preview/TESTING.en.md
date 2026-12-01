# Try ApkStart International on Windows

**Developer Preview 1.0.0-rc.1 · Windows x64 · unsigned**

[English](TESTING.en.md) · [Tiếng Việt](TESTING.vi.md) · [简体中文](TESTING.zh-CN.md)

## Download and install

1. Choose [Setup](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Setup.exe) or [Portable](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/ApkStart-International-1.0.0-rc.1-Windows-x64-Portable.zip) on the [public Release page](https://github.com/alexanderajohn/apkstart-international-windows/releases/tag/v1.0.0-rc.1).
2. In PowerShell, run `Get-FileHash -Algorithm SHA256 -LiteralPath .\<downloaded-file>` with the real filename and compare the result against [SHA256SUMS.txt](https://github.com/alexanderajohn/apkstart-international-windows/releases/download/v1.0.0-rc.1/SHA256SUMS.txt).
3. For **Setup**, run the verified `*-Setup.exe` and follow the prompts. If your computer requires signed software, ask your administrator which builds you may use.
4. For **Portable**, extract the whole ZIP to a folder, then open `ApkStart International.exe` from that folder.
5. Use a new test Profile and follow the Android setup wizard. It downloads Google's emulator and system image separately. Keep an offline backup of existing Profiles before trying an upgrade.
6. Open a trusted APK from Windows File Explorer. Check the package name, Profile and SHA-256 in the approval dialog before approving.

## What CI verified

[Windows CI](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/46568786647) passed both Node test jobs, built Setup and Portable, exercised native APK approval with a synthetic APK, and checked installer behavior on a disposable Profile. Physical Windows 10/11 and full Android runtime validation are pending.

## Report a problem

[Open a bug report](https://github.com/alexanderajohn/apkstart-international-windows/issues/new?template=bug-report.yml) with the ApkStart version, Windows version and build, package format, and steps to reproduce. Remove private file paths and data from logs before attaching them.

[Code signing policy](../CODE_SIGNING_POLICY.md) · [Privacy policy](../privacy.md) · [Build provenance](../BUILD_PROVENANCE.md). SignPath application pending; RC1 remains unsigned.
