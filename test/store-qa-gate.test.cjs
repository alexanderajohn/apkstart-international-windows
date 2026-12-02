'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {evaluate,flags}=require('../scripts/asi/store-qa-gate.cjs');
const hash='a'.repeat(64),xml='b'.repeat(64),commit='c'.repeat(40);
const context={commit,packageHash:hash,wackHash:xml};
function fixture(){
 return {commit,unsignedHash:hash,...Object.fromEntries(flags.map(k=>[k,true])),
  policy:{licenseBlocked:true},publicationReady:false,dpiProcessAwareness:2,
  actualWindowPerMonitorV2:true,dpiWindows:[{PerMonitorV2:true,Dpi:96}],
  dpiManifest_installed:{exit:0,manifestExtracted:true,dpiAware:['true/pm'],dpiAwareness:['PerMonitorV2, PerMonitor']},
  wackRequested:true,wackXmlSha256:xml,wack:'PASS',wackPartial:'FALSE',wackExitCode:0,wackFullPass:true,
  wackTests:[{name:'Required',optional:'FALSE',result:'PASS'},{name:'Optional',optional:'TRUE',result:'PASS'}]};
}
test('all local evidence passes only the preview gate, not publication',()=>{
 const r=evaluate(fixture(),context);assert.equal(r.previewGatePass,true);assert.equal(r.publicationReady,false);
});
test('observed local WACK warning never becomes a pass from independent DPI evidence',()=>{
 const e=fixture();e.wack='WARNING';e.wackFullPass=false;
 e.wackTests=[{name:'Blocked executables',optional:'TRUE',result:'FAIL'},{name:'DPIAwarenessValidation',optional:'FALSE',result:'WARNING'}];
 const r=evaluate(e,context);assert.equal(r.functionalPass,true);assert.equal(r.independentDpiPass,true);
 assert.equal(r.wackFullPass,false);assert.equal(r.previewGatePass,false);
});
test('missing or mismatched evidence fails closed',()=>{
 for(const flag of flags){const e=fixture();delete e[flag];assert.equal(evaluate(e,context).previewGatePass,false,flag);}
 for(const e of [{...fixture(),commit:'d'.repeat(40)},{...fixture(),unsignedHash:'d'.repeat(64)},{...fixture(),policy:{}},{...fixture(),publicationReady:true}])assert.equal(evaluate(e,context).functionalPass,false);
 for(const wackHash of [null,'d'.repeat(64)])assert.equal(evaluate(fixture(),{...context,wackHash}).previewGatePass,false);
});
test('partial, tool failure, absent tests or even optional failure remain blocked by strict project gate',()=>{
 for(const patch of [{wackPartial:'TRUE'},{wackToolError:'timeout'},{wackExitCode:1},{wackRequested:false},{wackTests:[]},{wackTests:[{name:'Optional',optional:'TRUE',result:'FAIL'}]}]){
  assert.equal(evaluate({...fixture(),...patch},context).wackFullPass,false);
 }
});
test('independent DPI check rejects missing actual native evidence',()=>{
 for(const patch of [{dpiProcessAwareness:0},{dpiWindows:[]},{dpiManifest_installed:{}},{actualWindowPerMonitorV2:false}]){
  const r=evaluate({...fixture(),...patch},context);assert.equal(r.independentDpiPass,false);assert.equal(r.previewGatePass,false);
 }
});

const reviewed=require('../scripts/asi/store-wack-reviewed.json');
function reviewedFixture(){
 return {...fixture(),...JSON.parse(JSON.stringify(reviewed)),wackFullPass:false};
}
test('only exact reviewed legacy findings can pass development QA; strict preview and publication stay blocked',()=>{
 const e=reviewedFixture();
 const r=evaluate(e,context);
 assert.equal(r.developmentQaPass,true);
 assert.equal(r.wackDisposition,'REVIEWED_LEGACY_WARNING');
 assert.equal(r.wackFullPass,false);
 assert.equal(r.previewGatePass,false);
 assert.equal(r.publicationReady,false);
});
test('review is not a blanket exception for optional failures, DPI warnings or access errors',()=>{
 const changes=[
  e=>e.host='Windows 11',
  e=>e.wackKit='different build',
  e=>e.wackFindingDetails[0].messages.push('new blocked executable'),
  e=>e.wackFindingDetails[1].messages[0]='different DPI warning',
  e=>e.wackTests[0].result='FAIL',
  e=>e.wackTests[23].result='FAIL',
  e=>e.wackTests.pop(),
  e=>e.wackPartial='TRUE',
  e=>e.wackToolError='timeout',
  e=>e.activationContextProbe.probes[0].win32Error=0,
  e=>e.activationContextProbe.probes[1].win32Error=5,
  e=>e.activationContextProbeError='probe failed',
  e=>e.actualWindowPerMonitorV2=false,
  e=>e.functionalSuccess=false,
  e=>e.policy.licenseBlocked=false
 ];
 for(const change of changes){
  const e=reviewedFixture();change(e);
  const r=evaluate(e,context);assert.equal(r.developmentQaPass,false,String(change));assert.equal(r.publicationReady,false);
 }
 const e=reviewedFixture();assert.equal(evaluate(e,{...context,wackHash:null}).developmentQaPass,false);
 assert.equal(evaluate(e,{...context,wackHash:'d'.repeat(64)}).developmentQaPass,false);
});
test('review comparison ignores ordering only',()=>{
 const e=reviewedFixture();
 e.wackTests.reverse();e.wackFindingDetails.reverse();e.wackFindingDetails[0].messages.reverse();e.activationContextProbe.probes.reverse();
 assert.equal(evaluate(e,context).developmentQaPass,true);
 e.wackFindingDetails[0].messages.push(e.wackFindingDetails[0].messages[0]);
 assert.equal(evaluate(e,context).developmentQaPass,false);
});
