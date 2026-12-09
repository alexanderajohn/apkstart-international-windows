# Core isolation gate

This experiment uses the exact source at 72f84bcb3a0afc3a34d07055eafee2b8d4736748 and its real Runtime, EmulatorEngine, Provisioner, Installer, profile registry, approved APK staging, authenticated ADB and guest readiness checks. It removes Electron, WinAgent, Windows shell association and display attachment from the path, uses a preinstalled verified Google SDK, and repeats the same default configuration on two fresh hosted Windows runners.

It is deliberately separate from the RC2 release branch; it must not cancel CI #59 or weaken the Setup gate. Test fixture: verified signed Fossify Calculator 1.4.0.

## Interpret results

- Both core repetitions fail at boot or install: investigate EmulatorEngine launch/config/environment and Runtime ownership/boot lifecycle independently of window code. Compare exact emulator logs with baseline #6, same version and image metadata. Change a single demonstrated difference at a time.
- Both core repetitions pass, but Setup fails: focus on main-process callbacks, WinAgent and provisioning/packaging differences. The existing SDK tests bypass Runtime.ensure; this experiment closes that coverage gap.
- Mixed: instability remains; compare host/guest diagnostics and repeat on a physical Windows host. No causal claim or release based on one pass.
- Core pass does not verify Windows pixels, maximize/minimize, shell shortcuts or installed Setup. Those remain mandatory in the release gate.

No user data, real machine or main branch is modified. Both runs are disposable GitHub-hosted runners using a generated private ADB key, exact Profile identity and read-only diagnostic capture. No automatic release or promotion.
