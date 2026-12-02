'use strict';
// Isolated packaging candidate: no Store submission, signing, runtime bundling or installation.
const fs=require('node:fs');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const {run,inventory}=require('../scripts/asi/candidate-files.cjs');
const {assertStandalone}=require('./guard-standalone');
const identity=require('./store-identity.json');
const root=path.resolve(__dirname,'..');
const exe='ApkStart International.exe';
const assets=['StoreLogo.png','Square44x44Logo.png','Square150x150Logo.png'];
function storeVersion(version){
  const m=/^([1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-rc\.[1-9]\d*)?$/.exec(version);
  if(!m||m.slice(1).some(x=>Number(x)>65535))throw Error('Unsupported Store version');
  return m.slice(1).join('.')+'.0';
}
function xml(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function manifest(version){
  const i=identity;
  return '<?xml version="1.0" encoding="utf-8"?>\n'+
    '<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10" xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10" xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities" IgnorableNamespaces="uap rescap">\n'+
    '  <Identity Name="'+xml(i.name)+'" Publisher="'+xml(i.publisher)+'" Version="'+storeVersion(version)+'" ProcessorArchitecture="x64"/>\n'+
    '  <Properties><DisplayName>'+xml(i.displayName)+'</DisplayName><PublisherDisplayName>'+xml(i.publisherDisplayName)+'</PublisherDisplayName><Description>Android app launcher; separate Android runtime required.</Description><Logo>Assets\\StoreLogo.png</Logo></Properties>\n'+
    '  <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.22621.0"/></Dependencies>\n'+
    '  <Resources><Resource Language="en-US"/><Resource Language="vi-VN"/><Resource Language="zh-CN"/></Resources>\n'+
    '  <Applications><Application Id="'+xml(i.applicationId)+'" Executable="app\\'+exe+'" EntryPoint="Windows.FullTrustApplication"><uap:VisualElements DisplayName="'+xml(i.displayName)+'" Description="Android app launcher; separate runtime required." BackgroundColor="#14161B" Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png"/></Application></Applications>\n'+
    '  <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>\n</Package>\n';
}
function assertPayload(files){
  for(const file of files){
    const n=file.file.toLowerCase();
    if(n.startsWith('resources/runtime/')||n.startsWith('resources/app/engine/')&&n!=='resources/app/engine/readme.md'||/(^|\/)(emulator\.exe|adb\.exe|qemu[^/]*\.exe)$|\.(apk|apks|xapk|qcow2|iso|img|sys|pfx|p12)$/i.test(n))
      throw Error('Disallowed runtime, driver, guest data or certificate in preview: '+file.file);
  }
}
// The Store-specific PE manifest change must not change any other payload file.
function assertOnlyLauncherChanged(before,after){
  if(before.length!==after.length)throw Error('Store staging file count changed');
  const old=new Map(before.map(f=>[f.file,f]));
  if(old.size!==before.length||new Set(after.map(f=>f.file)).size!==after.length)throw Error('Duplicate payload paths');
  let changed=false;
  for(const f of after){
    const prior=old.get(f.file);
    if(!prior)throw Error('Unexpected Store staging file: '+f.file);
    if(f.file===exe){
      if(!f.size||f.sha256===prior.sha256)throw Error('Expected staged launcher manifest change');
      changed=true;
    } else if(f.sha256!==prior.sha256||f.size!==prior.size)throw Error('Unexpected Store staging change: '+f.file);
  }
  if(!changed)throw Error('Store launcher missing');
}
function makeappx(){
  const base=path.join(process.env['ProgramFiles(x86)']||'C:\\Program Files (x86)','Windows Kits','10','bin');
  const versions=fs.readdirSync(base).filter(x=>/^\d+\.\d+\.\d+\.\d+$/.test(x)).sort((a,b)=>b.localeCompare(a,'en',{numeric:true}));
  for(const ver of versions){const p=path.join(base,ver,'x64','makeappx.exe');if(fs.existsSync(p))return p;}
  throw Error('Windows SDK MakeAppx not installed');
}
async function main(){
  if(process.platform!=='win32')throw Error('Windows SDK is required');
  const revision=process.env.GITHUB_SHA;
  if(!/^[0-9a-f]{40}$/.test(revision||''))throw Error('Expected a reviewed GitHub CI revision');
  const payload=path.join(root,'dist','ApkStart-International-win64-portable');
  const out=path.join(root,'dist','store-preview');
  if(fs.existsSync(out))throw Error('Output already exists; use a fresh workspace');
  const files=await inventory(payload);assertPayload(files);
  const pkg=JSON.parse(fs.readFileSync(path.join(payload,'resources','app','package.json'),'utf8'));
  if(pkg.name!=='apkstart-international')throw Error('Unexpected product');
  const version=storeVersion(pkg.version);
  fs.mkdirSync(out,{recursive:false});
  const report=path.join(out,'candidate-files.json');
  const stage=path.join(out,'stage');
  const appDir=path.join(stage,'app');
  fs.mkdirSync(stage);fs.cpSync(payload,appDir,{recursive:true,errorOnExist:true,force:false});
  if(JSON.stringify(await inventory(appDir))!==JSON.stringify(files))throw Error('Store staging copy differs before DPI patch');
  const ps = path.join(process.env.SystemRoot || 'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
  // CI is already running in PowerShell 7. Avoid invoking Windows PowerShell
  // with PowerShell 7's inherited module search path.
  const pwsh=path.join(process.env.ProgramFiles||'C:\\Program Files','PowerShell','7','pwsh.exe');
  if(!fs.existsSync(pwsh))throw Error('PowerShell 7 required for the Store DPI resource build');
  execFileSync(pwsh,['-NoProfile','-NonInteractive','-File',path.join(root,'scripts','asi','store-dpi-manifest.ps1'),
    '-Executable',path.join(appDir,exe),'-Evidence',path.join(out,'dpi-evidence'),'-AssemblyVersion',version],{stdio:'inherit',windowsHide:true});
  const patched=await inventory(appDir);
  assertPayload(patched);
  assertOnlyLauncherChanged(files,patched);
  if(JSON.stringify(await inventory(payload))!==JSON.stringify(files))throw Error('Standalone payload changed');
  assertStandalone(appDir,{label:'MSIX preview payload'});
  // The inventory now describes the exact Store-staged bytes, not the
  // pre-patch standalone executable. Unpacked MSIX is checked against it.
  await run(['create',appDir,report,revision]);
  await run(['verify',appDir,report,revision]);
  const assetDir=path.join(stage,'Assets');fs.mkdirSync(assetDir);
  for(const a of assets)fs.copyFileSync(path.join(root,'build','store-assets',a),path.join(assetDir,a),fs.constants.COPYFILE_EXCL);
  const m=manifest(pkg.version);fs.writeFileSync(path.join(stage,'AppxManifest.xml'),m,{flag:'wx'});
  fs.writeFileSync(path.join(out,'AppxManifest.xml'),m,{flag:'wx'});
  const file=path.join(out,'ApkStart-International-'+version+'-x64-STORE-PREVIEW-NOT-FOR-SUBMISSION.msix');
  const sdk=makeappx();
  execFileSync(sdk,['pack','/d',stage,'/p',file,'/v'],{stdio:'inherit',windowsHide:true});
  const check=path.join(out,'unpacked');
  execFileSync(sdk,['unpack','/p',file,'/d',check,'/v'],{stdio:'inherit',windowsHide:true});
  // MakeAppx unpack does not materialize every OPC metadata part.
  // Check the actual archive rather than requiring [Content_Types].xml in the unpacked directory.
  const archiveCheck = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    '$zip = [System.IO.Compression.ZipFile]::OpenRead($env:ASI_MSIX_ARCHIVE)',
    'try { foreach ($name in @("AppxManifest.xml","AppxBlockMap.xml","[Content_Types].xml")) {',
    '  $entries = @($zip.Entries | Where-Object { $_.FullName -ceq $name })',
    '  if ($entries.Count -ne 1 -or $entries[0].Length -le 0) { throw "Missing, duplicate or empty package part: $name" }',
    '} } finally { $zip.Dispose() }'
  ].join('\n');
  execFileSync(ps,['-NoProfile','-NonInteractive','-Command',archiveCheck],{
    env:{...process.env,ASI_MSIX_ARCHIVE:file},stdio:'inherit',windowsHide:true
  });
  for(const name of ['AppxManifest.xml','AppxBlockMap.xml']){
    if(!fs.statSync(path.join(check,name)).size)throw Error('Missing or empty extracted '+name);
  }
  if(fs.readFileSync(path.join(check,'AppxManifest.xml'),'utf8')!==m)throw Error('Unpacked manifest changed');
  await run(['verify',path.join(check,'app'),report,revision]);
  for(const a of assets){
    if(!fs.readFileSync(path.join(assetDir,a)).equals(fs.readFileSync(path.join(check,'Assets',a))))throw Error('Unpacked asset differs: '+a);
  }
  console.log('Verified package structure and exact payload: '+file);
  console.log('Not installed, not signed, not certified. Do not submit.');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={manifest,storeVersion,assertPayload,assertOnlyLauncherChanged};
