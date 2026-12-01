'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const p=require('../src/core/store-edition');
test('Store data root and enforced restrictions',()=>{
 const root=path.resolve('local-app-data');
 assert.equal(p.localState(root),path.join(root,'Packages',p.FAMILY,'LocalState'));
 assert.throws(()=>p.localState('relative'));
 const source={autoStart:true,autoDeploy:true,createShortcutOnInstall:true,createStartMenuShortcut:true,engine:{prewarm:true,memoryMB:1024}};
 const s=p.constrain(source);
 assert.equal(s.storeEdition,true);
 for(const k of ['autoStart','autoDeploy','createShortcutOnInstall','createStartMenuShortcut'])assert.equal(s[k],false);
 assert.equal(s.engine.prewarm,false);
 assert.equal(s.engine.memoryMB,1024);
 assert.equal(source.autoStart,true);
 for(const lang of ['en','vi','zh-CN']) {
  assert.equal(p.message(lang,'download').length,5);
  for(const topic of ['uninstall','association','shortcuts','update','driver']) assert.ok(p.message(lang,topic));
 }
});
