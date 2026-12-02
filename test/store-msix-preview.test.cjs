'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {manifest,storeVersion,assertPayload,assertOnlyLauncherChanged}=require('../build/msix-preview.cjs');
test('Partner Center identity and safe manifest',()=>{
  const m=manifest('1.0.0-rc.1');
  assert.match(m,/Name="ApkStartInternational\.ApkStartInternational"/);
  assert.match(m,/Publisher="CN=0A7BD7CB-73EB-4D98-9164-78FB0E2AB402"/);
  assert.match(m,/<PublisherDisplayName>ApkStart International<\/PublisherDisplayName>/);
  assert.match(m,/Version="1\.0\.0\.0"/);
  assert.match(m,/ProcessorArchitecture="x64"/);
  assert.match(m,/Executable="app\\ApkStart International\.exe"/);
  assert.match(m,/Name="runFullTrust"/);
  assert.match(m,/Language="vi-VN"/);
  assert.doesNotMatch(m,/broadFileSystemAccess|unvirtualizedResources|RoutineMiku|startupTask/);
});
test('Store numbering bounds and RC mapping',()=>{
  assert.equal(storeVersion('1.0.0-rc.1'),'1.0.0.0');
  assert.equal(storeVersion('1.0.1'),'1.0.1.0');
  assert.throws(()=>storeVersion('0.0.0'));
  assert.throws(()=>storeVersion('1.65536.0'));
  assert.throws(()=>storeVersion('1.0.0.1'));
  assert.throws(()=>storeVersion('1.0.0-rc.0'));
});
test('exclude runtime, drivers, APKs, guest data and keys',()=>{
  assert.doesNotThrow(()=>assertPayload([{file:'ApkStart International.exe'},{file:'resources/app/engine/README.md'}]));
  for(const file of ['resources/runtime/foo.txt','resources/app/engine/custom.zip','other/emulator.exe','adb.exe','aehd.sys','a.apk','a.apks','a.xapk','userdata.img','disk.qcow2','image.iso','private.pfx','private.p12']){
    assert.throws(()=>assertPayload([{file}]),/Disallowed/);
  }
});

test('Store DPI build permits only the staged launcher bytes to change',()=>{
  const exe={file:'ApkStart International.exe',size:100,sha256:'old'};
  const other={file:'resources/app/src/main.js',size:42,sha256:'same'};
  const patched={...exe,size:101,sha256:'new'};
  assert.doesNotThrow(()=>assertOnlyLauncherChanged([exe,other],[patched,other]));
  assert.throws(()=>assertOnlyLauncherChanged([exe,other],[exe,other]),/Expected staged launcher/);
  assert.throws(()=>assertOnlyLauncherChanged([exe,other],[patched,{...other,sha256:'changed'}]),/Unexpected Store staging change/);
  assert.throws(()=>assertOnlyLauncherChanged([exe,other],[patched]),/file count/);
  assert.throws(()=>assertOnlyLauncherChanged([exe,other],[patched,patched]),/Duplicate/);
});
