# Candidate engineering review

The review covers Electron IPC entry points, Profile-bound Android package changes, restore and cleanup paths, ZIP destinations, runtime provisioning, the build dependency graph and the update mechanism. Independent audit and physical NTFS race testing remain open.

| Area | Evidence | Remaining release gate |
| --- | --- | --- |
| Desktop IPC | Main checks top-level frame, owning window and exact bundled page. App and splash windows have narrower action lists. Renderer preloads use sandboxing. Web links accept HTTP(S). | Exercise real shell windows and all privileged workflows in a physical session. |
| Android data | Uninstall and clear-data require a native confirmation, catalog membership, current Profile and recorded guest. Android must confirm success. Restored catalog paths cannot direct host file deletion on uninstall. | Test signing mismatch, lost ADB transport, legacy shortcuts and recovery on-device. Uninstall retains host caches and existing shortcuts. |
| Host paths | ZIP extraction rejects existing linked components. Restore verifies installed inventory and hashes before completion. Cleanup retains all AVDs and disk images. | Same-user concurrent reparse swaps, power-loss recovery and multi-GB datasets on NTFS. |
| SDK provenance | Windows platform-tools, emulator, API 34 Play x86_64 and AEHD resolve against Google's HTTPS indexes. Downloads go directly to dl.google.com with exact byte count and index digest. Locally verified the Windows platform-tools archive (8,044,989 bytes). Google supplied SHA-1 for these four entries. | Physical installation, terms acceptance and redistribution review. Automatic third-party runtime packs, QEMU installers and ISO downloads lack an independent trust anchor and are disabled. Existing local SDK files have separate provenance. |
| Dependencies | Electron 45.3.4 is pinned, including its npm-packaged distribution checksums. Full npm audit of the candidate lock returned zero reported findings on 2026-11-19. Builder dependencies using minimatch 7–10 resolve to 11.0.1. Windows packaging generates a CycloneDX lockfile inventory that includes Electron. | Review native Chromium and OS components independently. npm's advisory database and package declarations have limited coverage. |
| Notices | The Windows Portable and its prepackaged Setup carry the upstream MIT license, fork credits, Electron license and Chromium notices. The official XZ Utils x86-64 archive is pinned by SHA-256. The build extracts the executable and original XZ and MinGW-w64 notices, records XZ in the SBOM, and rejects native Node addons in the candidate inventory. [Publisher's Windows notice](https://github.com/tukaani-project/xz/blob/v5.8.4/windows/README-Windows.txt) · [Pinned distribution](https://github.com/tukaani-project/xz/releases/tag/v5.8.4) | This review covers the Windows Developer Preview recipe. Independently packaged runtimes, Store builds, production signing and third-party legal review for Stable remain open. |
| Updates | Local verifier checks detached Ed25519 signature over exact manifest bytes, fork ID, expected version, filename, artifact length and SHA-256 against a separately obtained key. | Establish a fork-owned production key and rollover/revocation process, verify Authenticode, exercise an actual signed upgrade and rollback. Automatic updates remain disabled. |

Earlier Preview builds through `67e4de7d` used a native Rust LZMA addon whose linked dependency inventory could not be confirmed. Those builds remain evaluation artifacts. The combined tester ZIP adds the NSIS, electron-builder and elevation-helper notices in `INSTALLER-NOTICES.txt`. The replacement decoder is selected from the Windows application directory. Source checkouts and the legacy full-runtime builder can still use the original Node dependency. Android SDK components are downloaded separately. The legacy IME APK is excluded from both the Windows Preview and Git source archives.


The runtime waits for Android debugging consent on the selected emulator. An authorization timeout leaves the running guest and its snapshots in place. The startup regression test exercises denial followed by consent on the same boot. The hosted install fixtures normally start with authorized ADB. A physical Android debugging prompt still needs separate validation.

For an offline update or rollback check, supply the expected version and a trusted release public key obtained separately from the download.

```
node scripts/asi/verify-update.cjs manifest.json manifest.sig trusted-release.pem setup.exe EXPECTED_VERSION
```

The manifest fields are `product`, `version`, `file`, `size` and `sha256`. The signature is a raw 64-byte Ed25519 signature. Verification reads the artifact and does not install it. Test keys are generated in memory and discarded.
