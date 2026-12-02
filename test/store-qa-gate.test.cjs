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
