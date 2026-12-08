'use strict';
/**
 * 安装 / 启动 / 卸载 编排层
 * 把「解析 APK → 安装进运行时 → 落本地元数据 → 生成桌面快捷方式」串成一条流水线。
 */
const fs = require('fs');
const { parseBundle } = require('./apk-bundle');
const path = require('path');
const { sha256File } = require('./smartcheck');
const { shortcutIdentity } = require('./shortcut-profile');
const { readOwner, verifyOwner, verifyOwnerWhenReady, waitForOwnedReconnect } = require('./runtime-owner');
const { installSession, waitForInstallReady, confirmInstalledParts, reconcileExistingApproved } = require('./install-session');
const store = require('./store');
const { autoGrantEnabled } = require('./permission-policy');
const { parseApk } = require('./apk');
const {waitGuestUi,needsNativeForegroundPreparation}=require('./guest-ui-health');
const { assertProfileGuest, assertProfileUnchanged } = require('./profile-runtime-guard');
const { iconToIco, writeShortcut, safeFileName, shortcutExt } = require('./shortcut');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function accentOf(pkg) {
  let h = 0;
  for (let i = 0; i < pkg.length; i++) h = (h * 31 + pkg.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  return `hsl(${hue} 62% 52%)`;
}

class Installer {
  constructor(runtime, ctx) {
    this.runtime = runtime;
    this.ctx = ctx; // { launcherTarget, launcherArgs, cwd, isDev, desktopDir }
  }

  shortcutTarget() {
    const { launcherTarget, launcherArgs } = this.ctx;
    return { target: launcherTarget, baseArgs: launcherArgs || '' };
  }

  iconFile(pkg) { return store.iconPath(pkg); }

  icoFile(pkg) { return path.join(store.ICON_DIR, `${pkg}.ico`); }

  shortcutFileName(app) {
    const key = shortcutIdentity(app.package,store.profiles.currentId()).suffix;
    return safeFileName(app.label) + ' [' + key + ']' + shortcutExt();
  }

  shortcutPath(app) {
    const s = store.getSettings();
    const dir = s.shortcutDir && s.shortcutDir.trim() ? s.shortcutDir : this.ctx.desktopDir;
    return path.join(dir, this.shortcutFileName(app));
  }

  /**
   * 桌面 + 开始菜单两份。
   * Windows 搜索索引的是「开始菜单 \ 程序」里的 .lnk，只放桌面会搜不到；
   * 有些机器的桌面被 OneDrive 重定向，开始菜单这份也保证入口不丢。
   *
   * Linux（FydeOS）那边对应的是 freedesktop 的 .desktop：
   * 桌面一份，应用菜单 ~/.local/share/applications 一份。
   */
  shortcutPaths(app) {
    const out = [this.shortcutPath(app)];
    if (this.ctx.startMenuDir && store.getSettings().createStartMenuShortcut !== false) {
      // 放在独立子目录：既能被 Windows 搜索索引到，又不会覆盖同名第三方应用的快捷方式
      // （实测「红果免费短剧」在开始菜单里已被另一个桌面助手占用）
      out.push(path.join(this.ctx.startMenuDir, 'ApkStart International', this.shortcutFileName(app)));
    }
    return [...new Set(out)];
  }

  async install(staged, replace, onProgress = () => {}) {
    const expectedProfileId=store.profiles.currentId();
    assertProfileUnchanged(staged.profileId, () => expectedProfileId);
    const filePath = staged.path;
    const bundle = staged.format === 'apk' ? null : await parseBundle(filePath);
    try {
      const meta = bundle ? bundle.meta : parseApk(filePath);
      if (staged.package && (meta.package !== staged.package || meta.versionName !== staged.version))
        throw Error('APK package identity changed after approval');
      onProgress({
        stage: 'parse-done',
        message: `已识别 ${meta.label}（${meta.package}）`,
        meta: { label: meta.label, package: meta.package, versionName: meta.versionName },
      });

      // 50GB 级游戏：先核对模拟器数据盘剩余空间，而不是装到一半才报
      // INSTALL_INSUFFICIENT_STORAGE（用户看到的是「装了很久然后失败」）。
      try {
        const backend = this.runtime && this.runtime.backend;
        if (backend && typeof backend.checkDiskFor === 'function') {
          let bytes = 0;
          if (bundle && bundle.files) {
            for (const f of bundle.files) {
              try { bytes += fs.statSync(f).size; } catch (_) { /* 忽略临时文件 */ }
            }
          } else {
            try { bytes = fs.statSync(filePath).size; } catch (_) { /* 用 0 兜底 */ }
          }
          const verdict = backend.checkDiskFor(bytes);
          if (!verdict.ok) {
            onProgress({ stage: 'error', message: verdict.message });
            const err = new Error(verdict.message);
            err.needsSetup = 'disk';
            throw err;
          }
        }
      } catch (e) {
        if (e && e.needsSetup === 'disk') throw e;
        // 容量探测失败不能挡住安装
      }

      onProgress({ stage: 'runtime', message: '正在准备安卓运行时…' });
      const rt = await this.runtime.ensure({ onLog: (m) => onProgress({ stage: 'runtime', message: m }) });
      if (!rt.ok) {
        const err = new Error(rt.error || '运行时不可用');
        err.needsSetup = rt.needsSetup || 'provision';
        throw err;
      }
      assertProfileUnchanged(expectedProfileId,()=>store.profiles.currentId());
      return await this.finishInstall(rt, meta, staged, bundle, onProgress, expectedProfileId, replace);
    } finally {
      if (bundle) bundle.cleanup();
    }
  }

  async finishInstall(rt, meta, staged, bundle, onProgress, expectedProfileId, replace) {
    const filePath = staged.path;
    let client = rt.client;
    let serial = client.serial;
    let owner = rt.engine === 'emulator' ? readOwner(store.profiles, expectedProfileId) : null;
    const checkGuest = () => rt.engine === 'emulator'
      ? verifyOwnerWhenReady(client, store.profiles, expectedProfileId, owner)
      : assertProfileGuest({ expectedProfileId, getProfileId: () => store.profiles.currentId(), client, serial, engine: rt.engine });
    if (owner) {
      // boot_completed and Package Manager alone do not establish interactive
      // readiness. On cold boot, let the same guest settle before the first
      // APK write; installing during System UI startup can amplify overload.
      if(store.getSettings().display?.windowEmbed===false){
        onProgress({stage:'runtime',message:'Waiting for a stable Android system interface…'});
        const waitForStableUi=()=>waitGuestUi(client,{
          checkGuest:()=>verifyOwner(client,store.profiles,expectedProfileId,owner),
          timeoutMs:rt.reused?120000:(rt.profile?.softwareRendering?300000:180000),
          intervalMs:rt.reused?3000:6000,minStableMs:rt.reused?5000:15000,
          onDiagnostic:message=>onProgress({stage:'runtime',message})
        });
        let ui=await waitForStableUi();
        // No install session exists yet. Only a verified fresh guest may
        // receive one orderly cold restart; never replay an APK write.
        if(!ui.ready && ui.systemAnr && rt.freshData){
          const next=await this.runtime.restartFreshGuest(rt,expectedProfileId,owner,{
            onLog:message=>onProgress({stage:'runtime',message})
          });
          if(next){
            rt=next;client=rt.client;serial=client.serial;
            owner=readOwner(store.profiles,expectedProfileId);
            await checkGuest();
            ui=await waitForStableUi();
          }
        }
        if(!ui.ready){
          this.runtime.emulator.snapshotWorthSaving=false;
          this.runtime.emulator.invalidateSnapshot();
          throw Error(ui.error);
        }
      }
      onProgress({stage:'runtime',message:'Waiting for a stable Android package manager…'});
      if (!await waitForInstallReady(client,checkGuest))
        throw Error('Android Package Manager is not stable. Check the runtime connection before retrying.');
    }
    await checkGuest();
    const existing = store.getApp(meta.package);
    const parts = bundle ? bundle.parts : [{path:filePath, bytes:staged.bytes, sha256:staged.sha256}];
    if (bundle && JSON.stringify(parts.map(p => p.sha256)) !== JSON.stringify(staged.splitDigests))
      throw Error('Split payloads differ from the approved package set');
    const required = bundle ? bundle.parts.map(p => p.meta.abis) : [meta.abis];
    if (required.some(abis => abis.length)) {
      const { stdout } = await client.exec(['shell','getprop','ro.product.cpu.abilist']);
      const available = stdout.trim().split(',');
      if (required.some(abis => abis.length && !abis.some(abi => available.includes(abi))))
        throw Error('No matching Android ABI. Choose APKs built for ' + available.join(', '));
    }
    const allowReplace=replace && staged.package===meta.package;
    const grant=autoGrantEnabled(store.getSettings());
    const diagnostic=message=>onProgress({stage:'install-diagnostic',message});
    onProgress({ stage: 'install', message: allowReplace ? 'Updating Android app…' : 'Installing Android app…' });
    // Only an uncataloged package, no update permission and no permission
    // auto-grant request: exact approved APK bytes may already be installed.
    const reconciled=owner && !existing && !allowReplace && !grant &&
      await reconcileExistingApproved(client,parts,{pkg:meta.package,checkGuest,onDiagnostic:diagnostic});
    if(reconciled) {
      onProgress({stage:'install-reconnect',message:'Previously installed approved APK verified; restoring its desktop entry without reinstalling.'});
    } else {
      if (rt.engine === 'emulator') this.runtime.emulator.invalidateSnapshot();
      await installSession(client, parts, { pkg: meta.package, replace: allowReplace,
        grant, checkGuest,
        onDiagnostic: diagnostic,
      recoverWrite: owner && (async () => {
        if (!await waitForOwnedReconnect(client,store.profiles,expectedProfileId,owner)) return false;
        onProgress({stage:'install-reconnect',message:'Android reconnected to the same Profile during APK transfer.'});
        return true;
      }),
      recoverCommit: owner && (async () => {
        onProgress({stage:'install-reconnect',message:'Android commit reply interrupted. Checking the original Profile and approved APK bytes.'});
        if (!await waitForInstallReady(client,checkGuest)) return false;
        const verified=await confirmInstalledParts(client,parts,{pkg:meta.package,checkGuest,
          onDiagnostic:message=>onProgress({stage:'install-diagnostic',message})});
        if(verified)onProgress({stage:'install-reconnect',message:'Approved APK bytes verified on the original Android Profile; no installation replayed.'});
        return verified;
      }) });
    }
    if(owner && !await waitForInstallReady(client,checkGuest))
      throw Error('Android install was submitted but the original Profile is not ready. Check its package status before retrying.');
    await checkGuest();
    if (!await client.isInstalled(meta.package))
      throw Error('Android committed the install but package files could not be confirmed. Check this Profile before retrying.');
    await checkGuest();
    this.runtime.touch();

    // 图标落盘。APK 图标大量是 WebP，nativeImage 解不了，交给渲染进程解码 +
    // 品牌占位图兜底，保证 .lnk 一定带图标（之前 icoPath 一直是 null）。
    // iconFallback 记录「真实图标解不出来、用了占位图」——这种要作为软警告告诉用户，
    // 否则桌面上只有一片绿色三角，用户会以为是 ApkStart 弄错了图标。
    let iconPath = null;
    let icoPath = null;
    let iconFallback = '';
    if (meta.iconPng) {
      try {
        iconPath = store.iconPath(meta.package);
        fs.writeFileSync(iconPath, meta.iconPng);
      } catch (_) { /* ignore */ }
      try {
        const ico = await iconToIco(meta.iconPng, {
          decode: this.ctx.decodeIcon,
          onFallback: (why) => { iconFallback = why; },
        });
        if (ico) {
          icoPath = this.icoFile(meta.package);
          fs.writeFileSync(icoPath, ico);
        }
      } catch (_) { /* 图标失败不影响安装 */ }
    }

    // 备份 APK，便于日后重装/找回
    let apkCopy = null;
    try {
      const cache = store.apkPath(meta.package, staged.sha256).replace(/\.apk$/, '.' + staged.format);
      try {
        fs.copyFileSync(filePath, cache, fs.constants.COPYFILE_EXCL);
      } catch (error) { if (error.code !== 'EEXIST') throw error; }
      if (await sha256File(cache) === staged.sha256) apkCopy = cache;
    } catch { /* Android already committed. Report the missing local cache below. */ }

    // 启动入口以系统解析结果为准：APK 里解析到的「主 Activity」经常不是
    // 真正的 LAUNCHER 入口，直接用它启动会跳过应用的初始化页导致闪退。
    let launchActivity = meta.launchActivity;
    try {
      const resolved = await client.resolveLauncher(meta.package);
      if (resolved) launchActivity = resolved;
    } catch (_) { /* 保留 APK 解析结果 */ }

    const app = {
      package: meta.package,
      label: meta.label,
      versionName: meta.versionName,
      versionCode: meta.versionCode,
      activity: launchActivity,
      abis: meta.abis,
      minSdk: meta.minSdk,
      sizeBytes: meta.sizeBytes,
      iconPath,
      icoPath,
      apkPath: apkCopy,
      bundle: !!bundle,
      accent: existing ? existing.accent : accentOf(meta.package),
      installedAt: existing ? existing.installedAt : Date.now(),
      updatedAt: Date.now(),
      launchCount: existing ? existing.launchCount || 0 : 0,
      lastLaunchAt: existing ? existing.lastLaunchAt || 0 : 0,
      shortcutPath: existing ? existing.shortcutPath || null : null,
      bounds: existing ? existing.bounds || null : null,
      // 应用天然的横竖屏（离线从 APK 清单算出来）：
      // 决定模拟器物理面板用哪个方向，方向一致画面才能铺满窗口不留黑边。
      // 用户手动设过 orientationOverride 时以用户的为准，这里只是「默认值」。
      orientation: meta.orientation || (existing ? existing.orientation || null : null),
      pinned: existing ? !!existing.pinned : false,
    };

    if(expectedProfileId!==null)
      assertProfileUnchanged(expectedProfileId,()=>store.profiles.currentId());
    store.upsertApp(app);

    const settings = store.getSettings();
    // Secondary profile shortcuts need profile-qualified CLI routing first.
    // Never create a plain --launch shortcut that could target Default by accident.
    if (settings.createShortcutOnInstall) {
      onProgress({ stage: 'shortcut', message: '正在创建桌面快捷方式…' });
      try {
        app.shortcutPath = this.createShortcut(app);
        store.upsertApp({ package: app.package, shortcutPath: app.shortcutPath });
      } catch (e) {
        onProgress({ stage: 'shortcut-warn', message: `快捷方式创建失败：${e.message}` });
      }
    }

    // 兼容性提示：只有 ARM 原生库时，x86 运行时需要转译层
    const warnings = [];
    if (!apkCopy) warnings.push('Installed on Android. The local APK backup could not be verified.');
    if (meta.minSdk && meta.minSdk > 34) {
      warnings.push(`此应用要求 Android ${meta.minSdk}+，高于当前运行时，可能无法正常运行。`);
    }
    if (iconFallback === 'placeholder') {
      warnings.push('应用图标无法解析（可能是特殊格式的自适应图标），快捷方式暂时使用占位图标。');
    } else if (iconFallback === 'webp-decode-failed') {
      warnings.push('应用图标（WebP）解码失败，快捷方式暂时使用占位图标。');
    }
    // The native path does not need a persistent Android battery exemption.
    // Avoid an unawaited device-idle write racing the first Activity launch.
    if(settings.display?.windowEmbed!==false){
      await checkGuest();
      await client.batteryOptimizeOff(meta.package).catch(() => {});
    }
    // 装应用时作废了旧快照，这里补排一次：空闲时把「已装好新应用」的状态存下来，
    // 否则下次开机要重新冷启动（20 多秒）。
    try { this.runtime.scheduleSnapshotSave?.(12000); } catch (_) { /* ignore */ }

    onProgress({ stage: 'done', message: `${app.label} 安装完成`, app });
    return { app, warnings, engine: rt.engine };
  }

  createShortcut(app) {
    const identity = shortcutIdentity(app.package,store.profiles.currentId());
    const { target, baseArgs } = this.shortcutTarget();
    const args = `${baseArgs ? baseArgs + ' ' : ''}${identity.args}`.trim();
    const ico = app.icoPath && fs.existsSync(app.icoPath) ? app.icoPath : undefined;
    // Linux 的 .desktop 只认 PNG/SVG 绝对路径，ICO 无效 —— 所以两条路径都传下去，
    // 由 writeShortcut 按平台挑。（Windows 用 ico，FydeOS 用 png）
    const png = app.iconPath && fs.existsSync(app.iconPath) ? app.iconPath : undefined;
    const paths = this.shortcutPaths(app);

    const write = (shortcutPath) => writeShortcut({
      shortcutPath,
      target,
      args,
      iconIcoPath: ico,
      iconPngPath: png,
      description: `${app.label} — 由 ApkStart 运行`,
      cwd: this.ctx.cwd,
      // 每个应用一个 AUMID：任务栏上按应用分组，不会全挤到 ApkStart 里
      appUserModelId: identity.aumid,
    });

    let first = null;
    let startMenuPath = null;
    const errors = [];
    paths.forEach((p, i) => {
      try {
        write(p);
        if (!first) first = p;
        if (i === 1) startMenuPath = p;
      } catch (e) {
        errors.push(`${p}: ${e.message}`);
      }
    });

    // 主路径全失败（自定义快捷方式目录不可写 / 被安全软件拦截）：
    // 退回桌面再试一次——桌面上有图标，用户才找得到应用。
    if (!first) {
      const fallback = path.join(this.ctx.desktopDir, this.shortcutFileName(app));
      try {
        write(fallback);
        first = fallback;
      } catch (e) {
        errors.push(`${fallback}: ${e.message}`);
      }
    }
    if (!first) throw new Error(errors.join('; ') || '创建快捷方式失败');
    // 开始菜单那份的路径也存下来，卸载时一起删
    if (startMenuPath || first) {
      store.upsertApp({ package: app.package, startMenuPath });
    }
    return first;
  }

  /** 补全缺失的快捷方式与图标：老版本只建了桌面那份，且 WebP 图标当时没转成功 */
  async ensureShortcuts() {
    // Avoid rewriting Default's Start Menu and desktop links from a secondary profile.
    const profileId = store.profiles.currentId();
    const made = [];
    // 用户明确关掉「安装后自动创建」、且这个应用本来就没有任何入口时不要擅自补，
    // 否则开关关掉了也挡不住启动时被重建。
    const auto = store.getSettings().createShortcutOnInstall !== false;
    for (const app of store.getApps()) {
      if (!auto && !app.shortcutPath && !app.startMenuPath) continue;
      let dirty = false;
      if ((!app.icoPath || !fs.existsSync(app.icoPath)) && app.iconPath && fs.existsSync(app.iconPath)) {
        try {
          const ico = await iconToIco(fs.readFileSync(app.iconPath), { decode: this.ctx.decodeIcon });
          if (ico) {
            const p = this.icoFile(app.package);
            fs.writeFileSync(p, ico);
            store.upsertApp({ package: app.package, icoPath: p });
            app.icoPath = p;
            dirty = true;
          }
        } catch (_) { /* 图标补建失败不影响入口 */ }
      }
      if (profileId !== store.profiles.currentId() || store.profileSwitching) return made;
      const missing = this.shortcutPaths(app).filter((p) => !fs.existsSync(p));
      if (!missing.length && !dirty) continue;
      try {
        // 图标刚补出来时，即使 .lnk 存在也要重建，让快捷方式换上真实应用图标
        const madePath = this.createShortcut(app);
        store.upsertApp({ package: app.package, shortcutPath: madePath });
        made.push(app.label);
      } catch (_) { /* 单个失败不阻塞启动 */ }
    }
    return made;
  }

  async changePackage(pkg, profileId, uninstall) {
    if (!require('./pkgname').validPackageName(pkg) || !store.getApp(pkg)) throw Error('Unknown Profile package');
    const checkProfile = () => assertProfileUnchanged(profileId, () => store.profiles.currentId());
    checkProfile();
    const rt = await this.runtime.ensure();
    if (!rt.ok) throw Error(rt.error);
    const owner=readOwner(store.profiles,profileId);
    const checkGuest=async()=>{checkProfile();await verifyOwner(rt.client,store.profiles,profileId,owner);};
    await checkGuest();
    if (uninstall) {
      await rt.client.uninstall(pkg);
      const {confirmUninstalled}=require('./package-state');
      if(!await confirmUninstalled(rt.client,pkg,{checkGuest}))
        throw Error('Android has not confirmed package removal. Keep the catalog and retry verification.');
      await checkGuest();
      // Restored catalogs may refer to files outside the application. Keep all host copies.
      store.removeApp(pkg);
    } else {
      await rt.client.clearData(pkg);
    }
  }

  async uninstall(pkg) {
    return this.changePackage(pkg,store.profiles.currentId(),true);
  }

  async launch(pkg, { onLog = () => {}, beforeStart = null, onMark = () => {}, onAppUp = null, afterInstall = false } = {}) {
    const expectedProfileId=store.profiles.currentId();
    const app = store.getApp(pkg);
    if(!app)throw new Error('Cannot launch an app outside the active Android Profile');
    // 用 let：beforeStart 可能因为「面板方向和应用方向不一致」而重启运行时并
    // 返回一个新的 rt（旧 client 已随 stop 失效）。以前这里是 const，一旦真的
    // 走了重启分支就抛 "Assignment to constant variable."，把整个启动打断 ——
    // 表现为「切横屏/竖屏后点应用直接失败」。
    let rt = await this.runtime.ensure({ onLog });
    onMark('ensure done');
    if (!rt.ok) {
      const err = new Error(rt.error || '运行时不可用');
      err.needsSetup = rt.needsSetup;
      throw err;
    }
    // Verify the selected guest before any beforeStart callback can modify it.
    // An intentional orientation restart can create a new boot, so bind again
    // after the callback returns rather than reusing the old owner's boot ID.
    const verifyLaunchTarget=async()=>{
      assertProfileUnchanged(expectedProfileId,()=>store.profiles.currentId());
      if(rt.engine==='emulator'){
        const owner=readOwner(store.profiles,expectedProfileId);
        await verifyOwner(rt.client,store.profiles,expectedProfileId,owner);
        return owner;
      }
      await assertProfileGuest({expectedProfileId,getProfileId:()=>store.profiles.currentId(),client:rt.client,serial:rt.client?.serial,engine:rt.engine});
      return null;
    };
    let owner=await verifyLaunchTarget();
    // 分辨率要在拉起应用之前改，避免 wm size 触发配置变更把刚启动的 Activity 重建
    if (beforeStart) {
      // An orientation restart may have invalidated the previous ADB client.
      // Propagate failure rather than attempting to launch in an unknown guest.
      const replaced = await beforeStart(rt);
      // beforeStart 可以返回一个新的 rt（重启运行时后旧 client 已失效），
      // 后续全部用新的。不返回就继续用原来的。
      if (replaced && replaced.client) { rt = replaced; afterInstall = false; }
      owner=await verifyLaunchTarget();
    }
    const checkGuest=()=>owner?verifyOwner(rt.client,store.profiles,expectedProfileId,owner):assertProfileGuest({expectedProfileId,getProfileId:()=>store.profiles.currentId(),client:rt.client,serial:rt.client?.serial,engine:rt.engine});
    await checkGuest();
    const nativeDisplay=store.getSettings().display?.windowEmbed===false;
    const inspectUi=owner&&nativeDisplay;
    const nativePostInstall=!!(inspectUi&&afterInstall);
    if(inspectUi){
      onMark('checking Android window and input readiness');
      const stableUi=()=>waitGuestUi(rt.client,{checkGuest,timeoutMs:nativePostInstall?120000:90000,intervalMs:nativePostInstall?4000:3000,minStableMs:nativePostInstall?12000:6000,onDiagnostic:onLog});
      const requireHealthy=health=>{
        if(!health.ready){
          this.runtime.emulator.snapshotWorthSaving=false;
          this.runtime.emulator.invalidateSnapshot();
          throw Error(health.error);
        }
      };
      const health=await stableUi();
      requireHealthy(health);
      if(nativePostInstall){
        // Match the SDK control: a healthy, awake guest does not need another
        // device-idle/unlock sequence before launching the approved package.
        await checkGuest();
        const power=await rt.client.shell('dumpsys power',{timeout:8000}).catch(()=> '');
        await checkGuest();
        if(needsNativeForegroundPreparation(health,power)){
          await rt.client.prepareForeground();
          requireHealthy(await stableUi());
        }
        onMark('native post-install foreground verified');
      }
      onMark('Android interactive readiness confirmed');
    }
    // 清掉旧版本可能残留在 /data 里的 wm size / density 覆盖与自动旋转设置。
    // 这些覆盖是持久化的，不清理的话每次启动画面都会被转 90° 躺倒、留黑边、
    // 鼠标点击也无法对应（用户反馈的「旋转黑边 / 未填满 / 点不动同意」）。
    if(!nativeDisplay)await rt.client.resetDisplayOverrides(!!(store.getSettings().display || {}).landscape).catch(() => {});
    // 冷启动时顺手做过网络体检：没网就直接说清楚。否则用户只会看到「这个应用一直黑屏」，
    // 完全想不到是虚拟机没网（联网页面拿不到数据就是一块黑底）。
    // 关键修复：Wi-Fi 关联往往比 sys.boot_completed 晚几十秒，红果一进去就拉首页数据，
    // 没网时首页渲染成整块黑底 —— 这就是「点同意并继续后一直黑屏」的真正原因。
    // 所以拉起应用前先等网络就绪（最多 90 秒），宁可多等几秒也不要给用户一块黑屏。
    // 拉起来之前先看一眼网络：**只等，不重启**。
    // 之前这里调的是 ensureNetwork()，网络慢时会「停掉虚拟机 → 冷启动」，
    // 结果 adb 设备在安装途中消失，直接变成「红果打不开」。
    // 启动路径上绝不能做这种破坏性动作，等不到就先启动，大不了页面暂时加载慢。
    // Starting a just-installed native APK must not depend on Wi-Fi probes.
    // The app can use the network normally after launch.
    if (!nativePostInstall && (rt.engine === 'emulator' || rt.engine === 'builtin')) {
      let net = await this.runtime.waitForNetwork({ onLog, timeoutMs: 20000 }).catch(() => null);
      if (net && net.ok) {
        onLog(`虚拟机网络就绪（${net.ip || ''}）`);
      } else {
        // 等不到网络时，做一次**非破坏性**的补救：把「已保存但不会自动连」
        // 的 AndroidWifi 点一下。它不重启虚拟机、不碰用户数据，只是拉起设置页
        // 点一条已保存的热点，所以放在启动路径上是安全的。
        // 实机上「虚拟机一直没网」绝大多数就是这个原因（见 emulator.repairWifi）。
        onLog('虚拟机连不上 Wi-Fi，正在尝试重新连接…');
        try {
          // 注意：repairWifi 挂在 engine（this.runtime）上，不在 rt 上。
          // rt 是 ensure() 的返回对象 { ok, client, engine, ... }，里面只有 client；
          // 写成 rt.repairWifi 会是 undefined，一调就抛 TypeError 被 catch 吞掉，
          // 表现就是「日志打了正在重连，但 1 毫秒后就说还是没网」。
          // In native mode leave Wi-Fi recovery to the user's explicit repair action;
          // opening Settings and injecting clicks during app startup races input focus.
          const fixed = !nativeDisplay && await this.runtime.repairWifi().catch(() => false);
          if (fixed) {
            net = await this.runtime.waitForNetwork({ onLog, timeoutMs: 15000 }).catch(() => null);
            if (net && net.ok) {
              onLog(`虚拟机网络已恢复（${net.ip || ''}）`);
              // 关键：把「网络已连上」这个状态立刻存进快照。
              // 不存的话下次开机还是从「没网」的旧快照恢复，每次都要再花十几秒重连。
              // 用 forceSnapshotSave 是因为马上要启动应用，永远等不到「空闲」。
              try { this.runtime.forceSnapshotSave?.(3000); } catch (_) { /* 存不下不影响启动 */ }
            }
          }
        } catch (e) {
          // 不要把异常吞得无声无息：这条日志就是「重连到底跑没跑」的唯一证据。
          onLog(`自动重连 Wi-Fi 失败：${e.message}`);
        }
        if (!net || !net.ok) {
          onLog('虚拟机网络还没就绪，先启动应用（联网页面可能稍后才加载出来）');
        }
      }
    }
    const settings = store.getSettings();
    const autoGrant = autoGrantEnabled(settings);
    const start = () => rt.client.startApp(app ? app.package : pkg, app ? app.activity : null, {
      freeform: settings.freeform,
      bounds: app ? app.bounds : null,
    });
    if (!await rt.client.isInstalled(pkg))
      throw Error('Android package files are missing. Select the APK in SmartCheck to reinstall.');
    // 观察 25 秒并要求「连续存活 5 秒」才算启动成功。
    // 关键：进程"还没起来"和"起来过又没了"必须分开看。以前一看到 pidof 为空就判失败，
    // 结果大型应用（红果这种首启要十几秒的）在加载途中就被 force-stop 重启，
    // 反复三轮才勉强起来，用户感知就是"点了要等一分钟"。
    const staysAlive = async () => {
      const t0 = Date.now();
      let aliveSince = 0;
      let seen = false;
      while (Date.now() - t0 < 25000) {
        // 先查再睡：常驻容器里热启动往往 1 秒内就能看到进程，
        // 先 sleep 1 秒等于把最快的那条路径硬生生拖慢一秒。
        // eslint-disable-next-line no-await-in-loop
        const pid = await rt.client.shell(`pidof ${pkg}`, { timeout: 6000 }).catch(() => '');
        if (!String(pid).trim()) {
          if (seen) return false; // 起来过又消失 = 真的崩了
        } else {
          if (!seen && typeof onAppUp === 'function') {
            // 进程刚出现就把画面接上去（不等那 4 秒观察期）。
            // 这 4 秒是在等「确认不会马上崩」，但用户看到的是「点了没反应」；
            // 先让他看到应用在加载，观感比藏 4 秒好得多。
            // 回调是 fire-and-forget：它失败了也不影响后面的存活判定。
            try { onAppUp(); } catch (_) { /* ignore */ }
          }
          seen = true;
          if (!aliveSince) aliveSince = Date.now();
          if (Date.now() - aliveSince >= 4000) return true;
        }
        // eslint-disable-next-line no-await-in-loop
        await sleep(700);
      }
      return seen; // 一直没见过进程才算失败
    };
    {
      // Default: preserve Android's normal permission prompts.
      // Advanced users may explicitly opt into runtime permission grants.
      if (autoGrant) {
        await rt.client.grantRuntimePermissions(pkg).catch(() => {});
        onMark('runtime permissions auto-granted (user opt-in)');
      } else {
        onMark('Android permission prompts enabled');
      }
      let ok = false;
      for (let attempt = 1; attempt <= 3 && !ok; attempt += 1) {
        if (attempt > 1) {
          // eslint-disable-next-line no-await-in-loop
          await rt.client.forceStop(pkg).catch(() => {});
          // Never dismiss a permission prompt on behalf of the user.
          if (autoGrant) {
            // eslint-disable-next-line no-await-in-loop
            await rt.client.grantRuntimePermissions(pkg).catch(() => {});
          }
          // eslint-disable-next-line no-await-in-loop
          await sleep(600 * attempt);
        }
        let started = true;
        try {
          // eslint-disable-next-line no-await-in-loop
          await start();
        } catch (e) {
          // 有明确崩溃日志才交给外层（可能要切兼容镜像）；没有证据多半只是启动慢，重试即可
          if (e.code === 'APP_CRASHED' && e.crash) throw e;
          started = false;
        }
        onMark(`am start #${attempt} ${started ? 'ok' : 'fail'}`);
        // Activity 起来后立刻把方向锁死。放在这里是因为应用启动过程本身会触发
        // 配置变更（Activity 重建），启动前设的 user-rotation 可能被系统重置回 0 ——
        // 一旦回 0，横屏面板上的画面就会躺倒 90°（用户看到的就是「转不正」）。
        if (started && !nativeDisplay) {
          // eslint-disable-next-line no-await-in-loop
          await rt.client.setOrientation(!!(store.getSettings().display || {}).landscape).catch(() => {});
        }
        // eslint-disable-next-line no-await-in-loop
        ok = started ? await staysAlive() : false;
        onMark(`alive #${attempt} ${ok}`);
        if (!ok && attempt < 3) onLog(`应用启动后退出（第 ${attempt} 次），正在自动重试…`);
      }
      if (!ok) {
        // Fork safety policy: failed launches must never erase installed-app data.
        // The user can explicitly clear app data from the application's context menu.
        onLog('应用多次启动失败：为保护用户数据，已跳过自动清除应用数据。');
      }
      if (!ok) {
        const err = new Error('应用启动后立即退出，已自动重试；未清除应用数据，请检查兼容性或手动排障');
        err.code = 'APP_UNSTABLE';
        throw err;
      }
    }
    let permissionPending=false;
    if(inspectUi){
      const health=await waitGuestUi(rt.client,{pkg,checkGuest,timeoutMs:45000,onDiagnostic:onLog,allowPermissionPrompt:true});
      if(health.status==='blocked'){
        this.runtime.emulator.snapshotWorthSaving=false;
        this.runtime.emulator.invalidateSnapshot();
        throw Error(health.error);
      }
      permissionPending=health.status==='permission-pending';
      onMark(permissionPending?'Android permission confirmation pending':'Android app owns input focus');
    }
    this.runtime.touch();
    if (app && !permissionPending) {
      store.upsertApp({
        package: app.package,
        launchCount: (app.launchCount || 0) + 1,
        lastLaunchAt: Date.now(),
      });
    }
    return { ok: true, engine: rt.engine, permissionPending };
  }
}

module.exports = { Installer, accentOf, parseBundle };
