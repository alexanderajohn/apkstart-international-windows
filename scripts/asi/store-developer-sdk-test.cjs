'use strict';
// Developer-only CI acquisition check. Never package SDK files or auto-accept licenses.
// The developer SDK on this hosted image must already have the applicable license accepted.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {verifiedSdkArchive}=require('../../src/core/sdk-archive');
const {ZipArchive,resolveZipEntry}=require('../../src/core/zip');
async function main(){
 if(process.platform!=='win32'||process.env.GITHUB_ACTIONS!=='true'||process.env.ASI_RUNNER_KIND!=='github-hosted')throw Error('Disposable hosted Windows developer runner required');
 const sdk=process.env.ANDROID_HOME;
 if(!sdk||!fs.existsSync(path.join(sdk,'licenses','android-sdk-license')))throw Error('Developer SDK license record unavailable; no download attempted');
 const tmp=fs.mkdtempSync(path.join(process.env.RUNNER_TEMP||os.tmpdir(),'asi-sdk-dev-'));
 try {
  const file=await verifiedSdkArchive('https://dl.google.com/android/repository/repository2-3.xml','platform-tools',tmp,()=>{});
  const bytes=fs.readFileSync(file);
  const zip=new ZipArchive(bytes);
  const dest=path.join(tmp,'unpacked');
  fs.mkdirSync(dest);
  for(const name of zip.names()){
   const target=resolveZipEntry(dest,name);if(!target)throw Error('Unsafe archive entry');
   if(name.endsWith('/'))fs.mkdirSync(target,{recursive:true});
   else {fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,zip.read(name),{flag:'wx'});}
  }
  const exe=path.join(dest,'platform-tools','adb.exe');
  const version=execFileSync(exe,['version'],{encoding:'utf8',timeout:15000,windowsHide:true});
  if(!/Android Debug Bridge/i.test(version))throw Error('Fresh platform-tools failed version check');
  console.log('DEVELOPER_SDK_DOWNLOAD_VERIFIED '+JSON.stringify({component:'platform-tools',sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,version:version.trim()}));
  console.log('Only platform-tools acquisition was tested; consumer download remains disabled.');
 } finally {fs.rmSync(tmp,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
