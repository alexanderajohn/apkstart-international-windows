const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.join(__dirname,'..');
const dict={};
for(const code of ['en','vi','zh-CN']) dict[code]=JSON.parse(fs.readFileSync(path.join(root,'src/ui/i18n',code+'.json'),'utf8'));
test('catalog keys align',()=>{const expected=Object.keys(dict.en).sort();for(const code of ['vi','zh-CN']) assert.deepEqual(Object.keys(dict[code]).sort(),expected);});
test('all translations are non-empty strings',()=>{for(const d of Object.values(dict)) for(const value of Object.values(d)) assert.ok(typeof value==='string' && value.trim());});
test('renderer loads all local i18n scripts',()=>{const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8'); for(const f of ['catalogs.js','translator.js','bridge.js']) assert.ok(html.includes('i18n/'+f));});
test('upstream MIT license remains',()=>assert.ok(fs.readFileSync(path.join(root,'LICENSE'),'utf8').includes('MIT')));

test('failed launches never clear installed app data automatically', () => {
  const source=fs.readFileSync(path.join(root,'src/core/installer.js'),'utf8');
  assert.doesNotMatch(source,/pm\s+clear\s+\$\{pkg\}/);
});
test('fork self-updater blocks automatic executable replacement', () => {
  const policy=require('../src/core/update-policy');
  assert.equal(policy.SELF_UPDATE_ENABLED,false);
  assert.throws(() => policy.assertSelfUpdateAllowed(), {code:'ASI_UPDATES_DISABLED'});
  const source=fs.readFileSync(path.join(root,'src/core/updater.js'),'utf8');
  assert.match(source,/async prepare\(info\)\s*\{\s*assertSelfUpdateAllowed\(\)/);
  assert.match(source,/apply\(job, opts = \{\}\)\s*\{\s*assertSelfUpdateAllowed\(\)/);
});
test('fork release endpoint stays separate from upstream', () => {
  const source=fs.readFileSync(path.join(root,'src/core/sources.js'),'utf8');
  assert.match(source,/OWNER_GH = 'alexanderajohn'/);
  assert.match(source,/REPO = 'apkstart-international'/);
});

test('primary user journeys have translated labels', () => {
  const keys=['运行时与环境','一键完成','重置安卓数据','系统语言','检查更新','打开设置','性能与资源占用'];
  for (const key of keys) {
    for (const locale of ['en','vi']) assert.notEqual(dict[locale][key], key, locale + ': ' + key);
  }
});
test('catalog includes at least 100 checked UI strings', () => {
  assert.ok(Object.keys(dict.en).length >= 100);
});

test('Android permission auto-grants require explicit opt-in', () => {
  const policy = require('../src/core/permission-policy');
  assert.equal(policy.autoGrantEnabled({}), false);
  assert.equal(policy.autoGrantEnabled({engine:{}}), false);
  assert.equal(policy.autoGrantEnabled({engine:{autoGrantAppPermissions:false}}), false);
  assert.equal(policy.autoGrantEnabled({engine:{autoGrantAppPermissions:'true'}}), false);
  assert.equal(policy.autoGrantEnabled({engine:{autoGrantAppPermissions:true}}), true);
  assert.ok(policy.installVariants('example.apk', {}).every(args => !args.includes('-g')));
  assert.ok(policy.installVariants('example.apk', {engine:{autoGrantAppPermissions:true}}).some(args => args.includes('-g')));
});
test('automatic special Android permission overrides are absent', () => {
  const adb=fs.readFileSync(path.join(root,'src/core/adb.js'),'utf8');
  assert.doesNotMatch(adb,/cmd appops set \$\{pkg\} \$\{op\} allow/);
  assert.match(adb,/installVariants\(file, store.getSettings\(\)\)/);
});
test('settings exposes an explicit permission opt-in', () => {
  const store=fs.readFileSync(path.join(root,'src/core/store.js'),'utf8');
  const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8');
  const app=fs.readFileSync(path.join(root,'src/ui/app.js'),'utf8');
  assert.match(store,/autoGrantAppPermissions:\s*false/);
  assert.match(html,/id="setAutoGrantAppPermissions"/);
  assert.match(app,/save\(\{ engine: \{ autoGrantAppPermissions: enabled \} \}\)/);
  assert.match(app,/autoGrantAppPermissions === true/);
});
test('installer does not automatically dismiss Android permission dialogs', () => {
  const installer=fs.readFileSync(path.join(root,'src/core/installer.js'),'utf8');
  assert.doesNotMatch(installer,/rt\.client\.dismissPermissionDialog\(/);
  assert.match(installer,/if \(autoGrant\) \{/);
});

test('dynamic renderer notifications follow the selected UI language', () => {
  const vm = require('node:vm');
  const context={window:{ASI_CATALOGS:dict}};
  const src=fs.readFileSync(path.join(root,'src/ui/i18n/translator.js'),'utf8');
  vm.runInNewContext(src,context,{filename:'translator.js'});
  const translate=context.window.ASI_TRANSLATOR.t;
  assert.equal(translate('3 个应用','en'),'3 apps');
  assert.equal(translate('1 个应用','en'),'1 app');
  assert.equal(translate('2 个应用','vi'),'2 ứng dụng');
  assert.equal(translate('正在打开 Example App','vi'),'Đang mở Example App…');
  assert.equal(translate('正在安装 Example App','en'),'Installing Example App…');
  assert.equal(translate('Example App 已安装','vi'),'Đã cài Example App');
  assert.equal(translate('5 分钟前','en'),'5 minutes ago');
  assert.equal(translate('2 小时前','vi'),'2 giờ trước');
  assert.equal(translate('正在安装 Example App','zh-CN'),'正在安装 Example App');
  assert.equal(translate('用户原始文本','vi'),'用户原始文本');
});
test('destructive app data prompt is localized and remains explicit', () => {
  const app=fs.readFileSync(path.join(root,'src/ui/app.js'),'utf8');
  assert.match(app,/window\.confirm\(question\)/);
  for (const language of ['en','vi','zh-CN']) {
    assert.ok(dict[language]['清除「{app}」的全部数据？此操作不可撤销。']);
  }
});

test('uninstall confirmation dialogs use localized strings', () => {
  const app=fs.readFileSync(path.join(root,'src/ui/app.js'),'utf8');
  assert.ok(app.includes('window.ASI_I18N?.t('));
  const required=["确定卸载「{app}」？\n\n应用数据会一并被清除，桌面快捷方式也会被删除。","确定卸载 ApkStart？\n\n将取消 .apk 文件关联并移除程序。此操作不可撤销。"];
  for (const key of required) for (const lang of ['en','vi','zh-CN']) assert.ok(dict[lang][key]);
});

test('runtime pack source only references this fork', () => {
  const source=fs.readFileSync(path.join(root,'src/core/provision.js'),'utf8');
  assert.match(source,/api\.github\.com\/repos\/alexanderajohn\/apkstart-international\/releases/);
  assert.doesNotMatch(source,/repos\/RoutineMiku\/apkstart\/releases/);
  assert.doesNotMatch(source,/gitee\.com\/daily-miku\/apkstart/);
});
test('preview package identity avoids upstream collisions', () => {
  const source=fs.readFileSync(path.join(root,'build/pack.js'),'utf8');
  const nsis=fs.readFileSync(path.join(root,'build/installer.nsh'),'utf8');
  assert.match(source,/ApkStart International\.exe/);
  assert.match(source,/numericFileVersion\(PKG\.version\)/);
  assert.match(nsis,/ApkStart International\\/);
  assert.doesNotMatch(nsis,/taskkill\.exe \/F \/T \/IM adb\.exe/);
  assert.doesNotMatch(nsis,/taskkill\.exe \/F \/T \/IM emulator\.exe/);
});

test('portable preview excludes redistributable third-party IME bundle', () => {
  const pack=fs.readFileSync(path.join(root,'build/pack.js'),'utf8');
  assert.ok(pack.includes("['package.json', 'src', 'LICENSE', 'CREDITS.md']"));
  assert.ok(pack.includes('xz-windows.cjs'));
  assert.ok(!pack.includes('lzma-win32-x64-msvc'));
  assert.ok(pack.includes('ApkStart-International-win64-portable'));
});

test('status counts and window branding are internationalized', () => {
  const vm=require('node:vm'), context={window:{ASI_CATALOGS:dict}};
  vm.runInNewContext(fs.readFileSync(path.join(root,'src/ui/i18n/translator.js'),'utf8'),context);
  const t=context.window.ASI_TRANSLATOR.t;
  assert.equal(t('1 项提示','en'),'1 notice');
  assert.equal(t('2 项提示','vi'),'2 thông báo');
  assert.equal(t('1 项待修复','en'),'1 item needs attention');
  assert.equal(t('3 项待修复','vi'),'3 mục cần sửa');
  const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8');
  assert.ok(html.includes('<span class="brand-name">ApkStart International</span>'));
});

test('privacy-safe diagnostics redact credentials and personal paths', () => {
  const { redactText, redactValue } = require('../src/core/diagnostic-privacy');
  const sample = 'C:\\Users\\Alice\\AppData\\Roaming\\sample login jane@example.com Authorization: Bearer abc123456789';
  const output=redactText(sample);
  assert.doesNotMatch(output,/Alice|jane@example\.com|abc123456789/);
  assert.match(output,/C:\\Users\\\[USER\]/);
  assert.match(output,/\[EMAIL\]/);
  assert.match(output,/Authorization: \[REDACTED\]/);
  assert.equal(redactText('https://example.com/download?token=verysecret&version=1').includes('verysecret'), false);
  assert.equal(redactText('X-API-Key: secret-value').includes('secret-value'), false);
  assert.equal(redactText('127.0.0.1:5555'), '127.0.0.1:5555');
  const obj=redactValue({ apiKey:'hello123', path:'/home/bob/project', nested:{password:'letmein', notes:'contact jane@example.com'} });
  assert.equal(obj.apiKey,'[REDACTED]');
  assert.equal(obj.nested.password,'[REDACTED]');
  assert.equal(obj.path,'/home/[USER]/project');
  assert.doesNotMatch(obj.nested.notes,/jane@example\.com/);
});
test('exported diagnostic reports mask secrets while retaining failure evidence', () => {
  const os=require('node:os'), temp=fs.mkdtempSync(path.join(os.tmpdir(),'asi-diagnostic-test-'));
  const { writeReport }=require('../src/core/doctor');
  try {
    const profile={memoryMB:4096,cores:4,gpu:'auto',port:5554,accelOk:true,
      homePath:'C:\\Users\\Alice\\Desktop', access_token:'hello123'};
    const result=writeReport({dataDir:temp,profile,extra:{password:'private123',runtimeDir:'C:\\Users\\Alice\\AppData'},
      logLines:['emulator: snapshot could not load','Authorization: Bearer qwerty123456','contact jane@example.com']});
    const body=fs.readFileSync(result.file,'utf8');
    assert.equal(result.privacy,'best-effort-redacted');
    assert.doesNotMatch(body,/Alice|hello123|private123|qwerty123456|jane@example\.com/);
    assert.match(body,/SNAPSHOT/);
    assert.match(body,/snapshot could not load/);
    assert.match(body,/Review its contents before sharing/);
  } finally {
    fs.rmSync(temp,{recursive:true,force:true});
  }
});
test('diagnostic export UI communicates local storage and manual review', () => {
  const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8');
  const app=fs.readFileSync(path.join(root,'src/ui/app.js'),'utf8');
  assert.ok(html.includes('导出隐私保护诊断报告'));
  assert.ok(app.includes("title: '隐私保护报告已导出'"));
});

test('settings action labels and option text have usable translations', () => {
  const html=fs.readFileSync(path.join(root,'src/ui/index.html'),'utf8');
  for(const m of html.matchAll(/<(button|option)\b[^>]*>([^<>]+)<\/\1>/g)){
    const key=m[2].trim();
    if (!/[\u3400-\u9fff]/.test(key)) continue;
    for(const lang of ['en','vi','zh-CN']){
      assert.ok(dict[lang][key]?.trim(),lang+' missing '+key);
      assert.ok(!dict[lang][key].includes('\ufffd'),lang+' has invalid text for '+key);
    }
  }
});

test('IPC requires the owning window, local page and authorized frame',()=>{
  const {authorizeSender,externalWebUrl}=require('../src/core/ipc-origin');
  const {pathToFileURL}=require('node:url');
  const frame={url:pathToFileURL(require('node:path').join(__dirname,'../src/ui/shell.html')).href};
  const sender={mainFrame:frame};
  const events={sender,senderFrame:frame}, windows={shell:{isDestroyed:()=>false,webContents:sender}};
  assert.doesNotThrow(()=>authorizeSender(events,'shell:close',windows));
  assert.throws(()=>authorizeSender(events,'backup:restore',windows),/denied/);
  assert.throws(()=>authorizeSender({...events,senderFrame:{...frame}},'shell:close',windows),/frame/);
  assert.throws(()=>externalWebUrl('file:///'),/web URL/);
});
test('official SDK selection binds component, Windows host, bytes and checksum',()=>{
  const {archiveFromIndex,base}=require('../src/core/sdk-archive');
  const part=host=>'<archive><host-os>'+host+'</host-os><complete><size>10</size><checksum type="sha256">'+'a'.repeat(64)+'</checksum><url>'+host+'.zip</url></complete></archive>';
  const xml='<remotePackage path="emulator"><archives>'+part('linux')+part('windows')+'</archives></remotePackage>';
  const ref=archiveFromIndex(xml,base+'repository2-3.xml','emulator');
  assert.equal(ref.url,base+'windows.zip');assert.equal(ref.size,10);
  assert.throws(()=>archiveFromIndex(xml,base+'repository2-3.xml','platform-tools'),/No verified/);
  assert.throws(()=>archiveFromIndex(xml.replaceAll('sha256','unknown'),base+'repository2-3.xml','emulator'),/No verified/);
});

test('offline update and rollback verification requires the separately trusted signing key',async t=>{
  const crypto=require('node:crypto'),os=require('node:os');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'asi-update-check-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const fixture=Object.fromEntries(['manifest','signature','key','artifact'].map(k=>[k,path.join(tmp,k)]));
  fixture.version='0.1.0-beta.1';
  const keys=crypto.generateKeyPairSync('ed25519');
  fs.writeFileSync(fixture.key,keys.publicKey.export({format:'pem',type:'spki'}));
  const payload=Buffer.from('disposable update fixture');
  fs.writeFileSync(fixture.artifact,payload);
  const meta=JSON.stringify({product:'org.apkstart.international',version:fixture.version,file:'artifact',
    size:payload.length,sha256:crypto.createHash('sha256').update(payload).digest('hex')});
  fs.writeFileSync(fixture.manifest,meta);
  fs.writeFileSync(fixture.signature,crypto.sign(null,Buffer.from(meta),keys.privateKey));
  const {verifyUpdate}=require('../scripts/asi/verify-update.cjs');
  assert.equal((await verifyUpdate(fixture)).version,fixture.version);
  await assert.rejects(verifyUpdate({...fixture,version:'1.0.0'}),/version/);
  fs.writeFileSync(fixture.artifact,Buffer.alloc(payload.length));
  await assert.rejects(verifyUpdate(fixture),/SHA-256/);
  fs.writeFileSync(fixture.key,crypto.generateKeyPairSync('ed25519').publicKey.export({format:'pem',type:'spki'}));
  await assert.rejects(verifyUpdate(fixture),/signature/);
});

test('candidate inventory detects a same-size file replacement',async t=>{
  const {inventory,validatePayload}=require('../scripts/asi/candidate-files.cjs');
  const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'asi-rc-files-'));
  t.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
  const file=path.join(tmp,'probe.dll');
  fs.writeFileSync(file,'1234');const first=await inventory(tmp);
  fs.writeFileSync(file,'4321');const second=await inventory(tmp);
  assert.equal(first[0].size,second[0].size);
  assert.notEqual(first[0].sha256,second[0].sha256);
  assert.throws(()=>validatePayload(second),/missing/);
});

test('app window labels and accessible controls use the selected language and current window state', () => {
  const vm = require('node:vm');
  const elements = new Map();
  const document = {documentElement:{},body:{style:{}},addEventListener(){},getElementById(id){
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id,{
        style:{},classList:{add:name=>classes.add(name),remove:name=>classes.delete(name),contains:name=>classes.has(name)},
        addEventListener(){},setAttribute(key,value){this[key]=value;}
      });
    }
    return elements.get(id);
  }};
  let update;
  const window = {ASI_CATALOGS:dict,addEventListener(){},apkstart:{shell:{
    onState(fn){update=fn;},state:async()=>null,
  }}};
  const timers=new Map();
  let nextTimer=0;
  const ctx=vm.createContext({window,document,
    setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},
    clearTimeout(id){timers.delete(id);}
  });
  const advanceTimers=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn();}};
  for (const file of ['i18n/translator.js','shell.js'])
    vm.runInContext(fs.readFileSync(path.join(root,'src/ui',file),'utf8'),ctx);
  for (const [locale,max,restore] of [['en','Maximize','Restore window'],['vi','Phóng to','Khôi phục cửa sổ'],['zh-CN','最大化','还原窗口']]) {
    update({locale,label:'Fossify Calculator',maximized:false});
    assert.equal(document.documentElement.lang,locale);
    assert.equal(elements.get('btnMax')['aria-label'],max);
    update({locale,label:'Fossify Calculator',maximized:true});
    assert.equal(elements.get('btnMax').title,restore);
    assert.equal(elements.get('appName').textContent,'Fossify Calculator');
  }
  // A stale fade-out timer must never hide the new boot overlay after a
  // rotation/restart (the previous shell could remain permanently black).
  const boot=elements.get('boot');
  update({locale:'vi',label:'Fossify Calculator',ready:true});
  assert.equal(boot.classList.contains('out'),true);
  assert.equal(timers.size,1);
  update({locale:'vi',label:'Fossify Calculator',ready:false,tip:'正在启动安卓运行时…'});
  assert.equal(timers.size,0);
  advanceTimers();
  assert.equal(boot.style.display,'');
  assert.equal(boot.classList.contains('out'),false);
  update({locale:'vi',label:'Fossify Calculator',ready:true});
  update({locale:'vi',label:'Fossify Calculator',ready:true,maximized:true});
  assert.equal(timers.size,1);
  advanceTimers();
  assert.equal(boot.style.display,'none');
  update({locale:'vi',label:'Fossify Calculator',ready:false});
  assert.equal(boot.style.display,'');
  assert.equal(boot.classList.contains('out'),false);
});

test('Store packaging cannot stage under the upstream publisher or sign a test certificate', t => {
  const { spawnSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'asi-store-gate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = path.join(root, 'build/msix.js');
  assert.throws(() => require(store).manifest(), /own Store registration/);
  const result = spawnSync(process.execPath, [store, '--sign', '--allow-placeholder', '--out', dir], { encoding: 'utf8' });
  assert.equal(result.status, 3);
  assert.match(result.stderr, /own Store registration/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('the preview opens the project releases page when a release advertises an executable', async () => {
  const vm = require('node:vm');
  const renderer = fs.readFileSync(path.join(root, 'src/ui/app.js'), 'utf8');
  const panel = renderer.slice(renderer.indexOf('function renderUpdate('), renderer.indexOf('function bindSettings('));
  const nodes = new Map();
  const events = new Map();
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, {
      style: {}, dataset: {}, addEventListener(event, fn) { events.set(id + ':' + event, fn); }
    });
    return nodes.get(id);
  };
  const opened = [];
  const info = { ok: true, hasUpdate: true, tag: 'example', asset: { name: 'setup.exe' }, htmlUrl: 'https://example.org/' };
  const api = { updateOpenRelease: (...args) => opened.push(args), updateCheck: async () => info };
  vm.runInNewContext('let lastUpdate;\n' + panel + '\nbindUpdate();', { $: get, api });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(get('btnDoUpdate').hidden, false);
  assert.equal(get('btnDoUpdate').textContent, '打开发行页');
  await events.get('btnDoUpdate:click')();
  assert.deepEqual(opened, [[]]);
  const { Updater } = require('../src/core/updater');
  assert.equal(Updater.repoUrl(), 'https://github.com/alexanderajohn/apkstart-international/releases');
});

test('the checked-in Windows icon sizes contain the current fork artwork', () => {
  const { drawAppIcon } = require('../src/core/png');
  const { inflateSync } = require('node:zlib');
  function pixels(png) {
    const chunks = [];
    for (let offset = 8; offset < png.length;) {
      const length = png.readUInt32BE(offset);
      if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') {
        chunks.push(png.subarray(offset + 8, offset + 8 + length));
      }
      offset += 12 + length;
    }
    return inflateSync(Buffer.concat(chunks));
  }
  const dir = path.join(root, 'src/ui/assets');
  const ico = fs.readFileSync(path.join(dir, 'appicon.ico'));
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  assert.equal(ico.readUInt16LE(4), sizes.length);
  sizes.forEach((size, i) => {
    const entry = 6 + 16 * i;
    const length = ico.readUInt32LE(entry + 8);
    const offset = ico.readUInt32LE(entry + 12);
    assert.equal(ico[entry] || 256, size);
    const expected = pixels(drawAppIcon(size));
    assert.deepEqual(pixels(ico.subarray(offset, offset + length)), expected);
    if (size <= 32) assert.deepEqual(pixels(fs.readFileSync(path.join(dir, 'tray-' + size + '.png'))), expected);
  });
});

test('empty release list, pre-release and service outage produce distinct update results', async t => {
  const http = require('node:http');
  const { SOURCES } = require('../src/core/sources');
  const { Updater } = require('../src/core/updater');
  const release = { tag_name: 'v2.0.0-rc.1', prerelease: true, draft: false, assets: [] };
  let releases = [];
  let down = false;
  const server = http.createServer((req, res) => {
    if (down) { res.writeHead(503).end(); return; }
    if (req.url === '/releases?per_page=10') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(releases));
    } else { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const github = SOURCES.github;
  const original = { api: github.api, web: github.web };
  t.after(async () => {
    Object.assign(github, original);
    await new Promise(resolve => server.close(resolve));
  });
  github.api = github.web = 'http://127.0.0.1:' + server.address().port;
  const updater = new Updater({ currentVersion: '1.0.0-rc.1', exePath: path.join(root, 'preview.exe') });
  const check = () => updater.check({ force: true });
  assert.equal((await check()).noPublishedRelease, true);
  releases = [release];
  const found = await check();
  assert.equal(found.tag, release.tag_name);
  assert.equal(found.hasUpdate, true);
  releases = [];
  const empty = await check();
  assert.equal(empty.noPublishedRelease, true);
  assert.equal(empty.hasUpdate, false);
  down = true;
  await assert.rejects(check, /503/);
});

test('First-run environment labels and missing-component templates translate without Chinese fallback',()=>{
 const vm=require('node:vm'),context={window:{ASI_CATALOGS:dict}};
 vm.runInNewContext(fs.readFileSync(path.join(root,'src/ui/i18n/translator.js'),'utf8'),context);
 const t=context.window.ASI_TRANSLATOR.t;
 const samples=['环境自检','重新检查','逐项检查（安全优先）','修复','尚未检查硬件加速','尚未安装模拟器，无法检查硬件加速','请先安装 Android Emulator，再检查 Windows Hypervisor Platform。','设置修改后立即生效','1 个提示','2 个严重','缺少 adb、引擎、系统镜像（硬件加速尚未检查）','还差 adb 工具链、Android 运行时、系统镜像；点下面「一键完成」，会在后台一次装好并自动开机'];
 for(const key of samples){
  for(const locale of ['en','vi'])assert.doesNotMatch(t(key,locale),/[\u3400-\u9fff]/,locale+': '+key);
  assert.equal(t(key,'zh-CN'),key);
 }
});

test('Setup offers an APK handler without changing Windows default choice',()=>{
 const nsis=fs.readFileSync(path.join(root,'build/installer.nsh'),'utf8');
 assert.ok(nsis.includes('OpenWithProgids'));assert.ok(nsis.includes('Software\\RegisteredApplications'));
 const install=nsis.split('!macro customUnInstall')[0];
 assert.doesNotMatch(install,/WriteRegStr HKCU "Software\\Classes\\\.apk" ""/i);
 assert.doesNotMatch(nsis,/(?:WriteReg\w+|DeleteReg\w+) .*UserChoice/i);
 const source=fs.readFileSync(path.join(root,'src/core/assoc.js'),'utf8');
 assert.ok(source.includes('function associationStatus('));
 assert.ok(source.includes("regValue(CHOICE_KEY,'ProgId')"));
 assert.ok(source.includes("return {...status,ok:ok&&status.available"));
 const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
 assert.ok(main.includes("shell.openExternal('ms-settings:defaultapps')"));
});


test('native and dynamic setup text is localized without altering app names',()=>{
 const {t}=require('../src/ui/i18n/translator');
 for(const locale of ['en','vi']) {
  for(const value of ['安装 Android 组件','下载并安装','ApkStart 仍在后台运行','选择要安装的 APK','解压运行时引擎…','安装失败：demo.apk','demo 已安装，桌面快捷方式已创建','关闭当前应用（Calculator）']) assert.doesNotMatch(t(value,locale),/[\u3400-\u9fff]/u);
  assert.equal(t('计算器',locale),'计算器');
 }
});
test('approved APK installation waits for shared SDK preparation before staging',()=>{
 const source=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
 assert.match(source,/if \(deploymentTask\) return deploymentTask/);
 assert.match(source,/if \(!manual && !store\.getSettings\(\)\.autoDeploy\)/);
 const install=source.slice(source.indexOf('async function runInstall('),source.indexOf('async function installFromShell('));
 assert.ok(install.indexOf('APK installation approved') < install.indexOf('await (deploymentTask'));
 assert.ok(install.indexOf('await (deploymentTask') < install.indexOf('await withApprovedCopy'));
 assert.match(install,/error\.needsSetup = 'provision'/);
});

test('ADB setup invalidates cached missing probe after archive extraction',()=>{
 const source=fs.readFileSync(path.join(root,'src/core/provision.js'),'utf8');
 const section=source.slice(source.indexOf('async installAdb('),source.indexOf('async resolveRuntimePack('));
 assert.match(section,/this\._adbCache = null;\s*const v = await this\.adbVersion\(\)/);
 assert.match(source,/this\._adbCache\?\.value\?\.ok/);
});


test('repeat embed reuses only an owned framebuffer under the same host before top-level discovery',()=>{
 const source=fs.readFileSync(path.join(root,'src/core/win/agent.ps1'),'utf8');
 assert.ok(source.includes('IntPtr previous = _emu;'));
 assert.ok(source.includes('if (OwnedEmbeddedWindow(previous, host)) return previous;'));
 assert.ok(source.includes('GetParent(candidate) != IntPtr.Zero && GetAncestor(candidate, 2) == host'));
 assert.ok(source.includes('return IsOurs(owner) &&'));
 assert.ok(source.includes('EnumChildWindows(host, delegate(IntPtr h, IntPtr p)'));
 assert.match(source,/FindEmbeddedEmulator\(_host, previous\);\s*if \(_emu == IntPtr.Zero\)\s*\{\s*_emu = FindEmulator\(\)/);
 assert.ok(source.includes('bool ok = AttachedToHost(_emu, _host);'));
});


test('runtime boot, recovery and shortcut progress are translated for English and Vietnamese',()=>{
 const {t}=require('../src/ui/i18n/translator');
 const source=[
  '未匹配到任何驱动，按默认参数启动',
  '启动运行时（第 1/4 次：software / 硬件加速）…',
  '启动运行时（第 2/4 次：关闭加速的软件模拟（慢，但兼容性最好））…',
  '正在开机… 127s',
  '运行时就绪（142s，software / 硬件加速）',
  '正在创建桌面快捷方式…',
  '虚拟机网络就绪（10.0.2.16）',
  '正在打开应用…',
  '快捷方式创建失败：未知错误',
  'Android 内核已启动，等待系统服务就绪…（14s）'
 ];
 for(const v of source)for(const lang of ['en','vi'])
  assert.doesNotMatch(t(v,lang),/[\u3400-\u9fff]/u,lang+': '+v);
 assert.equal(t('Waiting for a stable Android package manager…','vi'),'Đang chờ trình quản lý gói Android ổn định…');
 assert.equal(t('Installing Android app…','zh-CN'),'正在安装安卓应用…');
 assert.equal(t('Fossify Calculator','vi'),'Fossify Calculator');
 assert.equal(t('应用自定义名称','en'),'应用自定义名称');
});


test('splash selects EN/VI/ZH before showing first-run copy', async () => {
  const vm=require('node:vm');
  const source=fs.readFileSync(path.join(root,'src/ui/splash.js'),'utf8');
  for (const [locale, expected] of [['en','Android apps on Windows'],['vi','Chạy ứng dụng Android trên Windows'],['zh-CN','Windows 上的安卓应用运行器']]) {
    const elements={};
    const make=()=>({textContent:'',children:[],hidden:false,style:{},appendChild(child){this.children.push(child);}});
    const document={documentElement:{},getElementById:id=>elements[id]||(elements[id]=make()),createElement:make};
    const window={location:{search:'?locale='+locale},apkstartSplash:{version:async()=> '1.0.0-rc.2',isFirstRun:async()=>true,bundled:async()=>false}};
    vm.runInNewContext(source,{window,document,URLSearchParams,setTimeout});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(document.documentElement.lang,locale);
    assert.equal(elements.tagline.textContent,expected);
    assert.equal(elements.firstRun.hidden,false);
    if(locale!=='zh-CN')assert.doesNotMatch(elements.firstRunTitle.textContent, /[\u3400-\u9fff]/u);
  }
  const translator=require('../src/ui/i18n/translator');
  assert.match(translator.t('AVD lock is held or stale. Close the owning emulator before starting this Profile.','vi'),/bị khóa/);
});
test('Windows stale AVD lock recovery preserves data and refuses live/unknown ownership', () => {
  const os=require('node:os');
  const {recoverAvdLocks}=require('../src/core/avd-locks');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'asi-avd-lock-'));
  try {
    const marker=path.join(dir,'multiinstance.lock');
    const lock=path.join(dir,'hardware-qemu.ini.lock');
    fs.writeFileSync(path.join(dir,'userdata-qemu.img'),'profile-data');
    fs.writeFileSync(marker,'');
    fs.mkdirSync(lock);
    fs.writeFileSync(path.join(lock,'pid'),'12345\0');
    const opts={platform:'win32',isGone:()=>true,isIdle:()=>true};
    assert.throws(()=>recoverAvdLocks(dir,{...opts,isGone:()=>false}),/AVD lock/);
    assert.throws(()=>recoverAvdLocks(dir,{...opts,isIdle:()=>false}),/AVD lock/);
    assert.ok(fs.existsSync(lock));
    fs.writeFileSync(path.join(dir,'unknown.lock'),'unknown');
    assert.throws(()=>recoverAvdLocks(dir,opts),/AVD lock/);
    assert.ok(fs.existsSync(lock));
    fs.unlinkSync(path.join(dir,'unknown.lock')); // disposable test fixture only
    const moved=recoverAvdLocks(dir,opts);
    assert.equal(moved.length,1);
    assert.equal(fs.readFileSync(path.join(dir,moved[0],'pid'),'utf8'),'12345\0');
    assert.ok(fs.existsSync(marker));
    assert.equal(fs.readFileSync(path.join(dir,'userdata-qemu.img'),'utf8'),'profile-data');
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});


test('app catalog and context menu labels are complete in EN/VI/ZH',()=>{
  const t=require('../src/ui/i18n/translator').t;
  const keys=['添加应用','拖入 APK 即可安装','打开应用','关闭应用','创建桌面快捷方式','固定到顶部','取消固定','按键映射…','打开 APK 所在位置','清除应用数据','卸载','Switch to native window and open','Switch to embedded window and open','Profile is busy'];
  for(const lang of ['en','vi','zh-CN'])for(const key of keys) {
    assert.ok(dict[lang][key],lang+' '+key);
    if(lang!=='zh-CN')assert.doesNotMatch(t(key,lang),/[\u3400-\u9fff]/u);
  }
  assert.equal(t('v1.4.0 · 1 分钟前','vi'),'v1.4.0 · 1 phút trước');
  assert.equal(t('v1.4.0 · 1 分钟前','en'),'v1.4.0 · 1 minute ago');
  const bridge=fs.readFileSync(path.join(root,'src/ui/i18n/bridge.js'),'utf8');
  assert.ok(bridge.includes('.card[data-pkg] .name'));
});
test('package mutation waits for the current operation, but never crosses a Profile switch or backup',async()=>{
  const {waitForPackageIdle}=require('../src/core/package-operation');
  let id='default',busy=true,blocked=false,clock=0,notices=0;
  const opts={profileId:'default',getProfileId:()=>id,isBusy:()=>busy,isBlocked:()=>blocked,notify:()=>notices++,now:()=>clock,pause:async()=>{clock+=250;busy=false;}};
  await waitForPackageIdle(opts);assert.equal(notices,1);assert.equal(busy,false);
  busy=true;
  await assert.rejects(waitForPackageIdle({...opts,pause:async()=>{id='other';}}),/Profile changed/);
  id='default';blocked=true;
  await assert.rejects(waitForPackageIdle(opts),/Profile is busy/);
  blocked=false;
  await assert.rejects(waitForPackageIdle({...opts,timeoutMs:500,pause:async()=>{clock+=250;}}),/still running/);
});


test('Win32 display raise uses HWND_TOP=0 and refuses hidden Chromium parents or detached fits',()=>{
  const agent=fs.readFileSync(path.join(root,'src/core/win/agent.ps1'),'utf8');
  const window=fs.readFileSync(path.join(root,'src/core/appwin.js'),'utf8');
  assert.match(agent,/static readonly IntPtr HWND_TOP = IntPtr\.Zero;/);
  assert.doesNotMatch(agent,/HWND_TOP\s*=\s*new IntPtr\(1\)/);
  assert.match(agent,/IsWindowVisible\(c\) && GetClientRect\(c, out size\)/);
  assert.match(agent,/if \(_detachedMode \|\| !AttachedToHost\(_emu, _host\) \|\| IsIconic\(_host\)\) return false;/);
  assert.match(agent,/ok = fitted && IsWindowVisible\(_emu\) && AttachedToHost\(_emu, _host\)/);
  assert.match(window,/this\.detachedMode \|\| !this\.lastEmbedOk \|\| this\.win\.isMinimized\(\)/);
});
test('uninstall confirmation never treats a pending package or lost ownership as removal',async()=>{
  const {confirmUninstalled}=require('../src/core/package-state');
  const pkg='com.example.app';
  let present=true,removed=false,checks=0;
  const client={exec:async args=>{
    if(args[2]==='path')return {stdout:present?'package:/data/app/base.apk':''};
    if(args[2]==='list')return {stdout:removed?'':'package:'+pkg};
    throw Error('unexpected command');
  }};
  const options={checkGuest:async()=>{checks++;},attempts:2,pause:async()=>{}};
  assert.equal(await confirmUninstalled(client,pkg,options),false);
  present=false;
  assert.equal(await confirmUninstalled(client,pkg,options),false);
  removed=true;
  assert.equal(await confirmUninstalled(client,pkg,options),true);
  assert.ok(checks>=3);
  await assert.rejects(confirmUninstalled(client,pkg,{...options,checkGuest:async()=>{throw Error('owner changed');}}),/owner changed/);
  await assert.rejects(confirmUninstalled(client,pkg),/Profile ownership/);
});


test('app-owned display is the clean-install default and recorded native choice is preserved',()=>{
  const s=fs.readFileSync(path.join(root,'src/core/store.js'),'utf8');
  assert.match(s,/windowEmbed: true,\s*windowDisplayRevision: 1/);
  assert.match(s,/if\(saved\.display\?\.windowDisplayRevision !== 1\)s\.display\.windowEmbed=true/);
  assert.match(s,/typeof patch\?\.display\?\.windowEmbed==='boolean'/);
  const agent=fs.readFileSync(path.join(root,'src/core/win/agent.ps1'),'utf8');
  // Check the guarded operation in Detach, not the old single-line syntax.
  // A native Qt window must not be reparented or have its region reset.
  const detach=agent.slice(agent.indexOf('    static void Detach()'),agent.indexOf('    static void ParkEmulator()'));
  assert.match(detach,/if\(!IsOurs\(pid\)\)return;/);
  assert.match(detach,/if\s*\(GetAncestor\(_emu,\s*2\)\s*!=\s*_emu\)\s*\{\s*SetParent\(_emu,\s*IntPtr\.Zero\);\s*SetWindowRgn\(_emu,\s*IntPtr\.Zero,\s*false\);\s*\}/);
  assert.equal((detach.match(/\bSetParent\(/g)||[]).length,1);
  assert.equal((detach.match(/\bSetWindowRgn\(/g)||[]).length,1);
  assert.match(detach,/EnsureNativeFrame\(_emu\);/);
  const helper=fs.readFileSync(path.join(root,'scripts/asi/owned-desktop-check.cjs'),'utf8');
  const health=fs.readFileSync(path.join(root,'src/core/guest-ui-health.js'),'utf8');
  assert.match(health,/mCurrentFocus=/);
  assert.match(helper,/Calculator does not own healthy Android input focus/);
});
test('Android foreground exits forced idle and a delayed boot callback cannot demote an active operation',()=>{
  const adb=fs.readFileSync(path.join(root,'src/core/adb.js'),'utf8');
  const engine=fs.readFileSync(path.join(root,'src/core/engine.js'),'utf8');
  const emu=fs.readFileSync(path.join(root,'src/core/emulator.js'),'utf8');
  assert.match(adb,/async prepareForeground\(\{ minimal = false \} = \{\}\)[\s\S]{0,900}dumpsys deviceidle unforce/);
  assert.match(engine,/this\._activeApps\.size === 0 && !this\.apkOperationBusy/);
  assert.match(engine,/if\(this\.apkOperationBusy\)await this\.emulator\.setPriority\('normal'\)/);
  assert.doesNotMatch(emu,/this\.setPriority\(perf \? 'normal' : 'below'\)/);
});


test('native post-install launch avoids unnecessary guest writes and preserves readiness checks',()=>{
  const {needsNativeForegroundPreparation}=require('../src/core/guest-ui-health');
  const healthy={ready:true,focused:['Window{123 u0 com.android.launcher3/.Launcher}']};
  assert.equal(needsNativeForegroundPreparation(healthy,'  mWakefulness=Awake\n'),false);
  assert.equal(needsNativeForegroundPreparation(healthy,'  mWakefulness=Asleep\n'),true);
  assert.equal(needsNativeForegroundPreparation(healthy,''),true);
  assert.equal(needsNativeForegroundPreparation({...healthy,focused:['Window{123 u0 NotificationShade}']},'mWakefulness=Awake'),true);
  assert.equal(needsNativeForegroundPreparation({...healthy,ready:false},'mWakefulness=Awake'),true);
  const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
  const installer=fs.readFileSync(path.join(root,'src/core/installer.js'),'utf8');
  assert.match(main,/runLaunch\(result\.app\.package, \{ afterInstall: true \}\)/);
  assert.match(main,/if \(!\(afterInstall && rt\.engine === 'emulator'\)\)/);
  assert.doesNotMatch(installer,/client\.batteryOptimizeOff\(/);
  assert.match(installer,/const inspectUi=!!owner;/);
  assert.match(installer,/prepareForeground\(\{ minimal: true \}\)/);
  assert.match(installer,/requireHealthy\(health\);[\s\S]*?needsNativeForegroundPreparation\(health,power\)[\s\S]*?requireHealthy\(await stableUi\(\)\)/);
  assert.match(installer,/if \(!nativePostInstall && \(rt\.engine === 'emulator' \|\| rt\.engine === 'builtin'\)\)/);
});

test('interactive guest requires window focus and rejects System UI ANR even with a resumed Activity',()=>{
  const {parseGuestWindows}=require('../src/core/guest-ui-health');
  const pkg='org.fossify.math';
  const healthy='mCurrentFocus=Window{123 u0 org.fossify.math/.activities.MainActivity}\nmFocusedApp=ActivityRecord{45 u0 org.fossify.math/.activities.MainActivity}';
  assert.equal(parseGuestWindows(healthy,pkg).ready,true);
  assert.equal(parseGuestWindows('mCurrentFocus=null\n'+healthy.split('\n')[1],pkg).ready,false);
  const blocked=parseGuestWindows(healthy+'\nWindow #6 Window{345 u0 Application Not Responding: com.android.systemui}:',pkg);
  assert.equal(blocked.ready,false);assert.equal(blocked.systemAnr,true);
  const consent=parseGuestWindows('mCurrentFocus=Window{123 u0 com.google.android.permissioncontroller/.GrantPermissionsActivity}\n'+healthy.split('\n')[1],pkg);
  assert.equal(consent.ready,false);assert.equal(consent.permissionPrompt,true);
  assert.equal(parseGuestWindows('mCurrentFocus=Window{123 u0 org.fossify.math.other/.Main}',pkg).ready,false);
});
test('guest UI polling verifies ownership and waits for consecutive healthy observations',async()=>{
  const {waitGuestUi}=require('../src/core/guest-ui-health');
  let clock=0,checks=0,samples=0,diagnostics=0;
  const pkg='org.fossify.math';
  const client={shell:async cmd=>{assert.equal(cmd,'dumpsys window');samples++;
    return samples===1?'Window #6 Window{345 u0 Application Not Responding: com.android.systemui}:':
      'mCurrentFocus=Window{123 u0 org.fossify.math/.Main}';}};
  const opt={pkg,checkGuest:async()=>checks++,now:()=>clock,pause:async()=>{clock+=2000;},onDiagnostic:()=>diagnostics++,timeoutMs:6000};
  assert.equal((await waitGuestUi(client,opt)).status,'ready');
  assert.equal(samples,3);assert.equal(checks,6);assert.equal(diagnostics,1);
  const stuck={shell:async()=> 'Window #6 Window{345 u0 Application Not Responding: com.android.systemui}:'};
  assert.match((await waitGuestUi(stuck,opt)).error,/System UI is not responding/);
  await assert.rejects(waitGuestUi(client,{...opt,checkGuest:async()=>{throw Error('owner changed');}}),/owner changed/);
});


test('cold-start health gate requires elapsed stability and resets on transient ADB disconnect',async()=>{
  const {waitGuestUi,parseGuestWindows}=require('../src/core/guest-ui-health');
  const healthy='mCurrentFocus=Window{123 u0 com.android.launcher/.Launcher}';
  const systemAnr='Window #8 Window{321 u0 Application Not Responding: system}:';
  assert.equal(parseGuestWindows(healthy+'\n'+systemAnr).systemAnr,true);
  let clock=0,samples=0;
  const result=await waitGuestUi({shell:async()=>{samples++;return healthy;}},{
    checkGuest:async()=>{if(clock===5000)throw Object.assign(Error('device offline'),{code:'ADB_DISCONNECTED'});},
    now:()=>clock,pause:async()=>{clock+=5000;},intervalMs:5000,minStableMs:15000,timeoutMs:30000
  });
  assert.equal(result.status,'ready');
  assert.equal(clock,25000);
  assert.equal(samples,5);
  await assert.rejects(waitGuestUi({shell:async()=>healthy},{
    checkGuest:async()=>{throw Error('Android boot identity changed');}
  }),/boot identity changed/);
});
test('new runtime health messages are localized without Chinese in English and Vietnamese',()=>{
  const {t}=require('../src/ui/i18n/translator');
  for(const message of ['Waiting for a stable Android system interface…',
    'Android System UI is not responding. Restart Android from Runtime Manager; installed app data has been retained.',
    'Android app did not acquire input focus. Check the Android window and Runtime Manager.']){
    assert.equal(/[\u3400-\u9fff]/u.test(t(message,'en')),false);
    assert.equal(/[\u3400-\u9fff]/u.test(t(message,'vi')),false);
    assert.notEqual(t(message,'vi'),message);
    assert.match(t(message,'zh-CN'),/[\u3400-\u9fff]/u);
  }
});


test('software renderer uses compact automatic display with host CPU headroom',()=>{
  const {chooseProfile}=require('../src/core/doctor');
  const opts={host:{totalMB:16384,freeMB:12000,cores:4,tmp:root},accel:{ok:true},emulatorVersion:'37.3.10',diskMB:60000,gpuVendor:'virtual'};
  const p=chooseProfile(opts);
  assert.equal(p.gpu,'swiftshader');assert.equal(p.softwareRendering,true);
  assert.deepEqual(p.lcd,{w:540,h:960,dpi:240});assert.equal(p.cores,2);
  assert.equal(p.bootTimeoutMs,420000);
  const save=chooseProfile({...opts,settings:{engine:{resourceMode:'save'}}});
  assert.equal(save.cores,2);
  const manual=chooseProfile({...opts,overrides:{cores:2},settings:{engine:{renderSize:'720x1280'}}});
  assert.equal(manual.cores,2);assert.equal(manual.lcd.w,720);
  const hardware=chooseProfile({...opts,gpuVendor:'nvidia'});
  assert.equal(hardware.softwareRendering,false);assert.equal(hardware.lcd.w,720);
  const constrained=chooseProfile({...opts,host:{...opts.host,freeMB:3500}});
  assert.equal(constrained.cores,2);
  // Virtual software rendering must not steal the host's scheduling budget.
  // Same upstream half-host budget; manual settings and renderer overrides
  // stay available rather than forcing a CI-specific profile.
  for(const cores of [4,5,6,8,12]){
    const host={...opts.host,cores};
    const automatic=chooseProfile({...opts,host});
    assert.equal(automatic.cores,Math.min(4,Math.max(2,Math.floor(cores/2))));
    assert.equal(automatic.memoryMB,3072);
  }
  const manualThree=chooseProfile({...opts,overrides:{cores:3,gpuMode:'swangle'}});
  assert.equal(manualThree.cores,3);assert.equal(manualThree.gpu,'swangle');
  assert.equal(chooseProfile({...opts,settings:{engine:{liteMode:false}}}).cores,2);
  assert.equal(chooseProfile({...opts,host:{...opts.host,cores:8},settings:{engine:{resourceMode:'save'}}}).cores,2);
  // Keep the empirically tested preference narrow; user and older-version
  // choices remain available and GPU failure fallbacks never wipe data.
  const {gpuCandidates,planVariants}=require('../src/core/doctor');
  assert.equal(gpuCandidates('37.3.10.0','virtual')[0],'swiftshader');
  assert.equal(gpuCandidates('37.3.8.0','virtual')[0],'software');
  assert.equal(gpuCandidates('35.1.4.0','virtual')[0],'swiftshader_indirect');
  assert.equal(gpuCandidates('37.3.10.0','nvidia')[0],'host');
  assert.equal(gpuCandidates('37.3.10.0','intel')[0],'host');
  assert.equal(gpuCandidates('37.3.10.0','amd')[0],'swangle');
  assert.equal(chooseProfile({...opts,overrides:{gpuMode:'software'}}).gpu,'software');
  assert.equal(chooseProfile({...opts,overrides:{gpuMode:'host'}}).gpu,'host');
  const variants=planVariants(p);
  assert.equal(variants[0].gpu,'swiftshader');
  assert.ok(variants.some(v=>v.gpu==='swangle'));
  assert.ok(variants.every(v=>v.wipe===false));
  const emulator=fs.readFileSync(path.join(root,'src/core/emulator.js'),'utf8');
  assert.ok(emulator.includes('|gpu=${gpu}|accel=${accel}'));
  assert.ok(emulator.includes('|${cores}cpu|${memoryMB}mb|'));
  assert.match(emulator,/if \(snapshotStale \|\| wipe\) this\.invalidateSnapshot\(\)/);
});
test('first-boot ANR recovery prioritizes a different compatible renderer without changing resources',()=>{
  const {chooseProfile,planVariants,prioritizeFreshRecovery}=require('../src/core/doctor');
  const p=chooseProfile({host:{totalMB:16384,freeMB:12000,cores:4,tmp:root},
    accel:{ok:true},emulatorVersion:'37.3.10',diskMB:60000,gpuVendor:'virtual'});
  const variants=planVariants(p);
  const original=JSON.stringify(variants);
  const failed=variants[0];
  assert.equal(failed.gpu,'swiftshader');
  const retry=prioritizeFreshRecovery(variants,failed);
  assert.equal(retry[0].gpu,'swangle');
  for(const key of ['accel','memoryMB','cores','emulatorVersion','dataMB'])assert.equal(retry[0][key],failed[key]);
  assert.ok(retry.every(v=>v.wipe===false));
  assert.equal(retry.length,variants.length);
  assert.equal(JSON.stringify(variants),original);
  assert.equal(prioritizeFreshRecovery(variants,failed,{pinned:true}),variants);
  assert.equal(prioritizeFreshRecovery(variants,{...failed,emulatorVersion:'37.3.8'}),variants);
  assert.equal(prioritizeFreshRecovery(variants,{...failed,cores:99}),variants);
  assert.equal(prioritizeFreshRecovery(variants,null),variants);
  const alreadyAlternate=variants.find(v=>v.gpu==='swangle');
  assert.equal(prioritizeFreshRecovery(variants,alreadyAlternate)[0].gpu,'swiftshader');
  // The only recovery entry point passes the failed actual plan explicitly;
  // the ordinary startup path cannot inherit a stale GPU override.
  const runtime=fs.readFileSync(path.join(root,'src/core/engine.js'),'utf8');
  const emulator=fs.readFileSync(path.join(root,'src/core/emulator.js'),'utf8');
  assert.match(runtime,/this\.ensure\(\{onLog, freshRecovery\}\)/);
  assert.match(emulator,/freshRecovery\?\.profileId === startupProfile && this\._coldBoot/);
  assert.match(emulator,/prioritizeFreshRecovery\(variants, freshRecovery, \{ pinned \}\)/);
});
test('fresh guest shutdown is requested once, never on changed ownership, never force-killed',async()=>{
  const {requestFreshGuestStop}=require('../src/core/guest-ui-health');
  let requests=0,checks=0,clock=0,eligible=true;
  const client={exec:async(args)=>{assert.deepEqual(args,['emu','kill']);requests++;}};
  const opts={checkGuest:async()=>checks++,stillEligible:()=>eligible,isStopped:async()=>clock>=1000,
    now:()=>clock,pause:async()=>{clock+=500;},timeoutMs:2000};
  assert.equal(await requestFreshGuestStop(client,opts),true);
  assert.equal(requests,1);assert.equal(checks,1);
  eligible=false;assert.equal(await requestFreshGuestStop(client,opts),false);assert.equal(requests,1);
  eligible=true;await assert.rejects(requestFreshGuestStop(client,{...opts,checkGuest:async()=>{throw Error('owner changed');}}),/owner changed/);
  assert.equal(requests,1);
  clock=0;assert.equal(await requestFreshGuestStop(client,{...opts,isStopped:async()=>false}),false);
  assert.equal(requests,2);
});

test('AVD lock recovery recognizes snapshot double suffix, preserves records and waits for QEMU exit',async()=>{
  const os=require('node:os');
  const {recoverAvdLocks,waitForAvdLocks}=require('../src/core/avd-locks');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'asi-avd-shutdown-'));
  try{
    const lock=path.join(dir,'snapshot.lock.lock');
    const marker=path.join(dir,'multiinstance.lock');
    const disk=path.join(dir,'userdata-qemu.img');
    fs.mkdirSync(lock);
    const record=Buffer.from('12345\0identity-bytes','latin1');
    fs.writeFileSync(path.join(lock,'pid'),record);
    fs.writeFileSync(marker,'');fs.writeFileSync(disk,'keep');
    let clock=0,ready=true,eligible=true;
    const reasons=[];
    const opts={platform:'win32',isGone:()=>true,isIdle:()=>clock>=4000,
      ready:async()=>ready,stillEligible:()=>eligible,now:()=>clock,pause:async ms=>{clock+=ms;},
      timeoutMs:10000,onBlocked:(reason)=>reasons.push(reason)};
    const moved=await waitForAvdLocks(dir,opts);
    assert.equal(clock,4000);assert.equal(moved.length,1);
    assert.deepEqual(fs.readFileSync(path.join(dir,moved[0],'pid')),record);
    assert.deepEqual(reasons,['emulator-process-or-probe-busy']);
    assert.ok(fs.existsSync(marker));assert.equal(fs.readFileSync(disk,'utf8'),'keep');
    // A persistent unknown name is a hard failure, not permission to remove it.
    fs.writeFileSync(path.join(dir,'unrecognized.lock'),'keep');
    await assert.rejects(waitForAvdLocks(dir,opts),e=>e.lockReason==='unknown-lock-name');
    assert.ok(fs.existsSync(path.join(dir,'unrecognized.lock')));
    fs.unlinkSync(path.join(dir,'unrecognized.lock'));
    ready=false;clock=0;
    await assert.rejects(waitForAvdLocks(dir,{...opts,timeoutMs:2000}),e=>e.lockReason==='adb-or-console-busy');
    eligible=false;
    await assert.rejects(waitForAvdLocks(dir,opts),/Profile changed/);
    // A live or unverifiable PID is never relocated.
    fs.mkdirSync(lock);fs.writeFileSync(path.join(lock,'pid'),record);
    assert.throws(()=>recoverAvdLocks(dir,{platform:'win32',isGone:()=>false,isIdle:()=>true}),e=>e.lockReason==='pid-live-or-unverified');
    assert.ok(fs.existsSync(lock));
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('failed boot retries wait for lock release and never stop a different or unauthorized AVD',async()=>{
  const {retireBootAttempt}=require('../src/core/guest-ui-health');
  let alive=true,owned=true,state='offline',name='apkstart',stops=0,releases=0;
  const opt={eligible:()=>true,ownsProcess:()=>owned,consoleAlive:async()=>alive,
    deviceState:async()=>state,readAvd:async()=>name,expectedAvd:'apkstart',
    client:{exec:async args=>{assert.deepEqual(args,['emu','kill']);stops++;owned=false;alive=false;}},
    waitRelease:async()=>{assert.equal(alive,false);releases++;}};
  name='another_avd';await assert.rejects(retireBootAttempt(opt),/ownership/);assert.equal(stops,0);
  name='apkstart';state='unauthorized';await assert.rejects(retireBootAttempt(opt),/authorization/);assert.equal(stops,0);
  state='offline';owned=false;await assert.rejects(retireBootAttempt(opt),/ownership/);assert.equal(stops,0);
  owned=true;await retireBootAttempt(opt);assert.equal(stops,1);assert.equal(releases,1);
  await retireBootAttempt(opt);assert.equal(stops,1);assert.equal(releases,2);
  await assert.rejects(retireBootAttempt({...opt,eligible:()=>false}),/Profile changed/);
});


test('native maximize diagnostics preserve the real system-command gate',()=>{
  const smoke=fs.readFileSync(path.join(root,'scripts/asi/windows-shell-smoke.ps1'),'utf8');
  assert.match(smoke,/Invoke-NativeControl \$handle \$label 0xF030\s+try \{\s+Assert-WindowState \$handle \$false \$true\s+\} catch \{[\s\S]*?Trace-FailedNativeMaximize \$handle \$label[\s\S]*?throw \$maximizeFailure\s+\}/);
  const trace=smoke.slice(smoke.indexOf('function Trace-FailedNativeMaximize'),smoke.indexOf('function Open-Apk'));
  assert.match(trace,/Get-NativeAppWindows \$Label/);
  assert.match(trace,/RespondsToMessage\(\$Handle\)/);
  assert.match(trace,/ShowWindowAsync\(\$Handle,3\)/);
  assert.match(trace,/Save-WindowControlState \$Handle/);
  assert.match(trace,/finally/);
  assert.doesNotMatch(trace,/Save-DesktopPhase/);
  assert.match(smoke,/SendMessageTimeout\(h,0,UIntPtr\.Zero,null,2u,1500u,out result\)/);
});


test('cold boot avoids PackageManager and ActivityManager calls until boot_completed',async()=>{
  const {readBootSample,bootPollDelay}=require('../src/core/boot-probe');
  const a='01234567-89ab-cdef-0123-456789abcdef',b='01234567-89ab-cdef-0123-456789abcdee';
  const pkg='package:/system/framework/framework-res.apk';
  const fixture=(...answers)=>{
    const calls=[];
    return {calls,shell:async cmd=>{calls.push(cmd);assert.ok(answers.length,'unexpected shell query');return answers.shift();}};
  };
  for(const property of ['0','']){
    const c=fixture(property+'\n'+a);
    assert.deepEqual(await readBootSample(c,true,a),{status:'booting'});
    assert.equal(c.calls.length,1);
    assert.doesNotMatch(c.calls[0],/pm path|am get/);
  }
  const first=fixture('1\n'+a,pkg+'\nRUNNING_UNLOCKED\n'+a);
  assert.deepEqual(await readBootSample(first,true),{status:'booting',boot:a});
  assert.equal(first.calls.length,2);
  const stable=fixture('1\n'+a,pkg+'\nRUNNING_UNLOCKED\n'+a);
  assert.deepEqual(await readBootSample(stable,true,a),{status:'ok',boot:a});
  const changed=fixture('1\n'+a,pkg+'\nRUNNING_UNLOCKED\n'+b);
  assert.deepEqual(await readBootSample(changed,true,a),{status:'pending'});
  const locked=fixture('1\n'+a,pkg+'\nRUNNING_LOCKED\n'+a);
  assert.deepEqual(await readBootSample(locked,true,a),{status:'pending'});
  const noPackage=fixture('1\n'+a,'RUNNING_UNLOCKED\n'+a);
  assert.deepEqual(await readBootSample(noPackage,true,a),{status:'pending'});
  const missingIdentity=fixture('1');
  assert.deepEqual(await readBootSample(missingIdentity,true,a),{status:'pending'});
  assert.equal(missingIdentity.calls.length,1);
  const legacy=fixture('1',pkg);
  assert.deepEqual(await readBootSample(legacy,false),{status:'ok'});
  await assert.rejects(readBootSample({shell:async()=>{throw Error('device offline');}},true,a),/offline/);
  assert.equal(bootPollDelay(true),3000);
  assert.equal(bootPollDelay(true,1200),3000);
  assert.equal(bootPollDelay(false),200);
  assert.equal(bootPollDelay(false,200),320);
  assert.equal(bootPollDelay(false,1200),1200);
  const engine=fs.readFileSync(path.join(root,'src/core/engine.js'),'utf8');
  const emu=fs.readFileSync(path.join(root,'src/core/emulator.js'),'utf8');
  assert.match(engine,/previousReadyBoot = sample\.boot/);
  assert.match(engine,/catch \(e\) \{\s*previousReadyBoot = undefined/);
  assert.match(engine,/identifyStartedGuest\(client, store\.profiles, profileId, previousReadyBoot\)/);
  assert.match(emu,/let interval = bootPollDelay\(coldStart\)/);
  assert.match(emu,/interval = bootPollDelay\(coldStart, interval\)/);
});


test('native diagnostic retains failed maximize and hosted release gate checks actual controls',()=>{
  const smoke=fs.readFileSync(path.join(root,'scripts/asi/windows-shell-smoke.ps1'),'utf8');
  const probe=fs.readFileSync(path.join(root,'scripts/asi/native-host-probe.ps1'),'utf8');
  // Windows PowerShell 5.1 dot-sources non-ASCII scripts using ANSI without BOM.
  assert.equal(probe.charCodeAt(0),0xfeff,'localized PowerShell probe must be UTF-8 with BOM');
  assert.match(smoke,/Assert-WindowState \$handle \$false \$true\s+\} catch \{[\s\S]*?Invoke-OwnedNativeHostProbe \$handle \$label[\s\S]*?throw \$maximizeFailure/);
  assert.match(probe,/ASI_RUNNER_KIND -ne 'github-hosted'/);
  assert.match(probe,/Get-NativeAppWindows \$Label/);
  assert.match(probe,/Invoke-OwnedControl \$manager\[0\] \$Label/);
  assert.match(probe,/launch ok \$pkg embed=true/);
  assert.match(probe,/VisibleOwnedQtChildren\(\$HostHandle,\$owned\)/);
  for(const command of ['0xF030','0xF120','0xF020','0xF060'])assert.ok(probe.includes('Send-HostControl '+command));
  assert.match(probe,/Assert-RenderedCalculator \$surface 'host-probe-maximized' \$hostHandle/);
  assert.match(probe,/Assert-RenderedCalculator \$surface 'host-probe-restored' \$hostHandle/);
  assert.match(probe,/owned-desktop-check.cjs present/);
  assert.doesNotMatch(probe,/\bSetParent\s*\(|Save-DesktopPhase|report\.complete/);
  assert.match(smoke,/expectedAttach=if\(\$NativeDisplayDiagnostic\)\{'detached=true'\}else\{'embed=true'\}/);
  assert.match(smoke,/Invoke-HostedControl \$handle \$label \$uiText.maximize/);
  assert.match(smoke,/Assert-WindowState \$handle \$false \$true/);
  assert.match(smoke,/Host maximize did not enlarge the actual Qt window/);
  assert.match(smoke,/Assert-TestCalculator \$handle 'maximized' \$label/);
  assert.match(smoke,/Invoke-HostedControl \$handle \$label \$uiText.minimize/);
  assert.match(smoke,/Invoke-HostedControl \$handle \$label \$uiText.close/);
  assert.match(smoke,/Assert-TestCalculator \$reopened\[0\] 'reopen' \$label/);
  assert.match(smoke,/Unexpected native Qt fallback alongside hosted window/);
  const workflow=fs.readFileSync(path.join(root,'.github/workflows/ci.yml'),'utf8');
  assert.match(workflow,/record.displayMode -cne 'hosted-default'/);
  const capture=smoke.slice(smoke.indexOf('function Assert-RenderedCalculator'),smoke.indexOf('function Save-DesktopPhase'));
  assert.match(capture,/CaptureBounds\(\$Handle\)/);
  assert.match(capture,/FocusForCapture\(\$FocusHandle\)/);
  assert.match(capture,/OwnsPoint\(\$Handle/);
  assert.match(capture,/if\(!\$guestReady\)\{throw/);
  assert.match(capture,/if\(!\$captureCounts\.captured\)\{throw/);
});


test('embedded attach shows its own host before calling the agent and rejects stale results',async()=>{
  const vm=require('node:vm');
  const source=fs.readFileSync(path.join(root,'src/core/appwin.js'),'utf8');
  const mod={exports:{}};
  vm.runInNewContext(source,{module:mod,exports:mod.exports,require:id=>{
    if(id==='electron'||id==='./pointer'||id==='./store'||id==='./geometry')return {};
    return require(id);
  },setTimeout,clearTimeout,Buffer,console});
  const {AppWindow}=mod.exports;
  let visible=false, calls=0, resolveAttach;
  const host={isDestroyed:()=>false,isVisible:()=>visible,isMinimized:()=>false,show:()=>{visible=true;}};
  const view=new AppWindow({agent:{embed:()=>{assert.equal(visible,true);calls++;return new Promise(resolve=>{resolveAttach=resolve;});}}});
  view.win=host;view.detachedMode=false;view._hwnd=()=>123;view._rect=()=>({x:0,y:38,w:400,h:700});
  const result=view.embed();
  assert.equal(calls,1);
  view.win={isDestroyed:()=>false};
  resolveAttach({ok:true});
  assert.equal(await result,false);
  assert.equal(view.lastEmbedOk,false);
});

test('native shell close waits for parking, deduplicates close requests and preserves cleanup ordering',async()=>{
  const vm=require('node:vm'),{EventEmitter}=require('node:events');
  const source=fs.readFileSync(path.join(root,'src/core/appwin.js'),'utf8');
  const mod={exports:{}};
  vm.runInNewContext(source,{module:mod,exports:mod.exports,require:id=>{
    if(id==='electron'||id==='./pointer'||id==='./store'||id==='./geometry')return {};
    return require(id);
  },setTimeout,clearTimeout,Buffer,console});
  const {AppWindow}=mod.exports;
  const order=[];
  let release;
  const parked=new Promise(resolve=>{release=resolve;});
  const view=new AppWindow({agent:{park:async()=>{order.push('park');await parked;order.push('parked');}}});
  const shell=new EventEmitter();
  let destroyed=false;
  shell.isDestroyed=()=>destroyed;
  shell.destroy=()=>{order.push('destroy');destroyed=true;shell.emit('closed');};
  view.win=shell;view.pkg='org.fossify.math';view._syncHook=()=>{};
  view.onCloseApp(async pkg=>{assert.equal(pkg,'org.fossify.math');order.push('stop-app');});
  view._closedCb=pkg=>{assert.equal(pkg,'org.fossify.math');order.push('closed-callback');};
  view._bindShellClose(shell);
  const request=()=>{let blocked=false;shell.emit('close',{preventDefault:()=>{blocked=true;}});return blocked;};
  assert.equal(request(),true);
  const task=view._parkingTask;
  await Promise.resolve();
  assert.deepEqual(order,['park']);
  assert.equal(request(),true);
  assert.equal(destroyed,false);
  assert.equal(view._parkingTask,task);
  release();await task;
  assert.deepEqual(order,['park','parked','stop-app','destroy','closed-callback']);
  assert.equal(destroyed,true);
});


test('background guest observation drains prior reads and excludes new reads during core transactions',async()=>{
  const {GuestObservationGate}=require('../src/core/guest-observation');
  let busy=false,release,started=0,finished=false;
  const gate=new GuestObservationGate(()=>busy);
  const read=gate.run(()=>{started++;return new Promise(r=>{release=()=>{finished=true;r('read');};});});
  await Promise.resolve();
  assert.equal(started,1);
  busy=true;
  let drained=false;
  const drain=gate.drain().then(()=>{drained=true;});
  assert.equal(await gate.run(()=>{started++;throw Error('unexpected query');},'cached'),'cached');
  assert.equal(drained,false);
  release();
  assert.equal(await read,'read');
  await drain;
  assert.equal(finished,true);assert.equal(drained,true);assert.equal(started,1);
  busy=false;
  const raced=gate.run(()=>{started++;return 'unexpected';},'deferred');
  busy=true;
  assert.equal(await raced,'deferred');
  assert.equal(started,1);
  busy=false;
  await assert.rejects(gate.run(()=>{throw Error('read failed');}),/read failed/);
  await gate.drain();assert.equal(gate.pending.size,0);
  assert.equal(await gate.run(()=>++started),2);

  const engine=fs.readFileSync(path.join(root,'src/core/engine.js'),'utf8');
  const emulator=fs.readFileSync(path.join(root,'src/core/emulator.js'),'utf8');
  const main=fs.readFileSync(path.join(root,'src/main.js'),'utf8');
  assert.match(engine,/this\._apkOperations=\(this\._apkOperations\|\|0\)\+1;\s*try \{\s*await this\._guestReads\.drain\(\)/);
  assert.match(engine,/deferNetwork: this\.apkOperationBusy/);
  assert.match(emulator,/if\(!deferNetwork\)\{\s*try \{\s*network = await this\.checkNetwork/);
  assert.match(engine,/const observed=await this\.observeGuestRead/);
  assert.match(main,/if\(apps\.length\)\{[\s\S]*?running=await runtime\.observeGuestRead/);
});
