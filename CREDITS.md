# Attribution and acknowledgements

**Original project:** [ApkStart by RoutineMiku](https://github.com/RoutineMiku/apkstart), and its contributors.

**Original license:** MIT — the upstream `LICENSE` must remain in all source distributions, together with its original copyright notice.

**ApkStart International:** an independent fork started in November 2026 to improve internationalization and maintain its own releases. New additions are intended to be shared under MIT where the contributor owns the rights. All upstream copyright and third-party component notices remain applicable.

The original app's bundled emulator, Android image, binaries, icons and tools may have additional licensing requirements. The MIT license on the repository does not automatically grant redistribution rights to every embedded third-party component.

This fork does not claim to be the official international edition and is not endorsed by the upstream author.

The International fork draws its own A mark for the application, shortcuts, system tray and Windows package icons. The geometry is in `src/core/png.js`. Run `npm run icons` to render the assets. Project support is available on the [fork issue tracker](https://github.com/alexanderajohn/apkstart-international/issues).

The Windows Developer Preview includes the x86-64 decoder from [XZ Utils 5.8.4](https://github.com/tukaani-project/xz/releases/tag/v5.8.4), copyright The XZ Utils authors and contributors. The publisher's original XZ and MinGW-w64 runtime notices are included next to the executable in `resources/app/vendor/xz/`. The build checks the SHA-256 of the official ZIP before extracting those files. Offline builders can set `APKSTART_XZ_ARCHIVE` to a local copy of that ZIP.
