# Try ApkStart International on Windows

**Developer Preview 1.0.0-rc.1 · Windows x64 · unsigned**

This kit contains the original Portable and Setup archives from commit `03c81415a48afe9019f0b6565c622c0bc4a0a11d`. The tester workflow downloads both archives, checks their pinned hashes, verifies the Portable inventory and exercises both downloaded packages on Windows Server 2025.

1. Download the Windows x64 preview ZIP and extract it into a new folder. A GitHub sign-in is required for the Actions artifact. Run `Get-FileHash .\portable.zip, .\setup.zip -Algorithm SHA256` in PowerShell and compare the results with `SHA256SUMS.txt`.
2. Choose one package. Extract all of `portable.zip` to a separate directory and open `ApkStart International.exe`, or extract `setup.zip` and run the `*-Setup.exe` file under `dist/release`. Compare the hash of the extracted EXE with `SETUP-EXE-SHA256.txt` in the outer kit before starting the installer. If your system requires a publisher signature, stop here.
3. Start with a new test Profile. Back up existing Profiles offline before trying an upgrade. The Android SDK and system image are obtained separately from Google.
4. Open a signed APK from a trusted source. Check the package name, Profile and SHA-256 in the approval dialog. Open the generated shortcut, minimize and restore the window, then try reopening it after restarting ApkStart.

On Windows Server 2025, API Demos and Fossify Calculator installed from Explorer and opened from their Profile-specific shortcuts. Their Android activities reached the foreground, and the Windows minimize, maximize and restore controls worked. Encrypted migration between two Profiles on one host preserved the app’s private data. Physical Windows 10/11 and migration between separate computers still need testing.

The Windows Android 14 guest passed 21/26 checks at its default resolution and 25/26 at 720p. Both resumed from Quick Boot. Android, System UI or Gboard sometimes displayed a nonresponding dialog during foreground checks, including XAPK relaunch on both configurations. In a separate Windows run, App Manager passed all six universal and split APK checks. Include the app version, package format, Windows version, CPU/GPU, boot mode and last successful step in a bug report.

[Android results by host](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473490234) · [Original Windows builds](https://github.com/alexanderajohn/apkstart-international/actions/runs/46473507657)
