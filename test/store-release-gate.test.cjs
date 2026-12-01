'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const policy=require('../src/core/store-edition');
test('Store in-app acquisition is denied in every locale; standalone unaffected',()=>{
 assert.equal(policy.runtimeAcquisitionApproved,false);
 for(const locale of ['en','vi','zh-CN']) {
   assert.throws(()=>policy.assertAcquisition(true,locale),e=>e.message===policy.acquisitionNotice(locale));
   assert.doesNotThrow(()=>policy.assertAcquisition(false,locale));
 }
});
test('Store policy links identify the Store edition rather than standalone RC1',()=>{
 assert.match(policy.privacyUrl,/store-msix-preview\/docs\/STORE_PRIVACY\.md$/);
 assert.match(policy.runtimeGuideUrl,/store-msix-preview\/docs\/STORE_RUNTIME_SETUP\.md$/);
});
