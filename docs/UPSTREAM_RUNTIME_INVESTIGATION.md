# Upstream-first runtime investigation (RC2)

Reference: RoutineMiku/ApkStart v0.6.6, main 16790ddc426b9f94111a2a8f84f24671bdc70481. Preserve the international fork's ownership, APK approval, authentication, localization and release gates.

## Evidence

- [Upstream #46](https://github.com/RoutineMiku/apkstart/issues/46): a historical user report isolates handcrafted userdata initialization and later snapshot crashes. Not proof of our current ANR. Upstream still generates custom ext4; never copy its deletion of existing images.
- [Upstream #29](https://github.com/RoutineMiku/apkstart/issues/29): windowed boot failed while headless succeeded on one host. Different symptom from our currently observed guest ANR.
- [Upstream #171](https://github.com/RoutineMiku/apkstart/pull/171): embedded HWND lost across park/reattach; our fork already includes guarded embedded-window discovery. Do not import unreviewed self-healing restart or loosen ownership.
- [Upstream #41](https://github.com/RoutineMiku/apkstart/issues/41): physical panel aspect ratio constrains Qt; host resize and guest rendering must be tested separately.
- [Upstream #175](https://github.com/RoutineMiku/apkstart/issues/175): newer emulator can fail on some hosts; upgrading blindly is not a proven fix.
- [Baseline #5](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/48104343822): stock 3-vCPU muted and minimal-config 2-vCPU muted passed; stock 2-vCPU muted and audio failed. CPU saturation occurs even in passing cases. One sample per case cannot establish causation.
- [CI #53](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/48104344009): exact Setup installed the signed fixture, but System UI ANR prevented automatic open before app launch. [CI #55](https://github.com/alexanderajohn/apkstart-international-windows/actions/runs/48128165821): stale test assertion blocked build.

## Next controlled experiment

Repeat SDK-managed vs exact fork-generated fresh userdata twice per mode. Keep image, 2 vCPU, 3072 MB RAM, swiftshader, no audio, minimal config, no snapshots, APK digest and health checks identical. Only the custom arm invokes EmulatorEngine.ensureDataPartition; no production profile is touched. Record original seed inventory, SDK version, guest CPU, ANR and install/launch/relaunch/uninstall outcome. These hosted runners are not identical physical hardware; compare metadata and do not claim causation on one run.

If custom creation fails repeatedly while SDK controls pass, investigate SDK-managed initialization for genuinely new profiles only; keep existing userdata intact and fail closed on ambiguity. If both pass or both fail, compare wrapper flags, snapshot scheduling, and native-window behavior in separate controls. Do not substitute independent SDK success for the exact Setup desktop release gate. No public release until real APK and Windows window controls pass; physical Windows coverage remains a separate limitation.
