'use strict';
// Separate functional evidence from the legacy WACK report. Never infer
// Microsoft certification or publication permission from local test results.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const reviewed=require('./store-wack-reviewed.json');
const flags=['installed','activated','dpiBuildVerified','policyVerified','profileAndBackupSmoke',
  'restartPreservedProfile','uninstalled','installLifecyclePassed','cleanupVerified','functionalSuccess'];
const isHash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/i.test(v);
const sha=b=>crypto.createHash('sha256').update(b).digest('hex').toUpperCase();
// Compare the reviewed evidence structurally (order-independent for tests,
// messages and probes). Unknown or changed findings fail development QA.
// This does not establish a WACK PASS or diagnose WACK's internal process.
function canonicalReview(e){
  if(!e||!Array.isArray(e.wackTests)||!Array.isArray(e.wackFindingDetails)||!Array.isArray(e.activationContextProbe?.probes))return null;
  const ordered=a=>a.map(v=>JSON.stringify(v)).sort();
  const details=e.wackFindingDetails.map(v=>({
    index:v?.index,name:v?.name,messages:Array.isArray(v?.messages)?[...v.messages].sort():null
  }));
  return JSON.stringify({
    host:e.host,kit:e.wackKit,package:e.packageFullName,
    overall:e.wack,partial:e.wackPartial,exit:e.wackExitCode,
    tests:ordered(e.wackTests.map(v=>({name:v?.name,optional:v?.optional,result:v?.result}))),
    details:ordered(details),
    caller:e.activationContextProbe.callerPackageQueryStatus,
    is64Bit:e.activationContextProbe.callerIs64Bit,
    probes:ordered(e.activationContextProbe.probes.map(v=>({label:v?.label,status:v?.status,win32Error:v?.win32Error})))
  });
}
function evaluate(e,{commit,packageHash,wackHash}){
  const functionalIssues=[];
  if(!e||typeof e!=='object'||Array.isArray(e))throw Error('Invalid evidence');
  if(!/^[a-f0-9]{40}$/.test(commit||'')||e.commit!==commit)functionalIssues.push('revision mismatch');
  if(!isHash(packageHash)||!isHash(e.unsignedHash)||e.unsignedHash.toUpperCase()!==packageHash.toUpperCase())functionalIssues.push('package checksum mismatch');
  for(const flag of flags)if(e[flag]!==true)functionalIssues.push('missing '+flag);
  if(e.policy?.licenseBlocked!==true)functionalIssues.push('runtime acquisition lock not verified');
  if(e.publicationReady!==false)functionalIssues.push('preview must remain non-publishable');
  const dpiIssues=[];
  if(e.dpiProcessAwareness!==2) dpiIssues.push('per-monitor process DPI not verified');
  if(e.actualWindowPerMonitorV2!==true||!Array.isArray(e.dpiWindows)||!e.dpiWindows.some(v=>v?.PerMonitorV2===true&&Number.isInteger(v.Dpi)&&v.Dpi>0))dpiIssues.push('visible PMv2 window not verified');
  const m=e.dpiManifest_installed;
  if(m?.exit!==0||m.manifestExtracted!==true||!Array.isArray(m.dpiAware)||!m.dpiAware.includes('true/pm')||!Array.isArray(m.dpiAwareness)||!m.dpiAwareness.includes('PerMonitorV2, PerMonitor'))dpiIssues.push('installed manifest not independently verified');
  const wackIssues=[];
  if(e.wackRequested!==true)wackIssues.push('WACK not requested');
  if(e.wackToolError)wackIssues.push('WACK tool error');
  if(!isHash(wackHash)||!isHash(e.wackXmlSha256)||e.wackXmlSha256.toUpperCase()!==wackHash.toUpperCase())wackIssues.push('raw WACK XML missing or checksum mismatch');
  if(!['PASS','PASSED'].includes(e.wack)||e.wackPartial!=='FALSE'||e.wackExitCode!==0||e.wackFullPass!==true)wackIssues.push('WACK did not report a complete pass');
  const tests=e.wackTests;
  if(!Array.isArray(tests)||!tests.length)wackIssues.push('missing individual WACK results');
  else for(const t of tests){
    if(!t||typeof t.name!=='string'||!t.name.trim()||!['TRUE','FALSE'].includes(t.optional)||t.result!=='PASS')wackIssues.push('unresolved WACK finding: '+(t?.name||'unknown'));
  }
  const functionalPass=!functionalIssues.length,independentDpiPass=!dpiIssues.length;
  const wackFullPass=!wackIssues.length;
  const rawReportValid=e.wackRequested===true&&!e.wackToolError&&
    isHash(wackHash)&&isHash(e.wackXmlSha256)&&e.wackXmlSha256.toUpperCase()===wackHash.toUpperCase()&&
    e.wackPartial==='FALSE'&&e.wackExitCode===0;
  const knownLegacyReview=rawReportValid&&e.wackFullPass===false&&
    !e.activationContextProbeError&&canonicalReview(e)!==null&&canonicalReview(e)===canonicalReview(reviewed);
  const wackDisposition=wackFullPass?'PASS':knownLegacyReview?'REVIEWED_LEGACY_WARNING':'BLOCKED';
  return {functionalPass,independentDpiPass,wackFullPass,
    developmentQaPass:functionalPass&&independentDpiPass&&(wackFullPass||knownLegacyReview),
    previewGatePass:functionalPass&&independentDpiPass&&wackFullPass,
    wackDisposition,publicationReady:false,functionalIssues,dpiIssues,wackIssues,
    publicationBlockers:['Runtime license review unresolved','Official certification of exact candidate not established','Clean Windows 10/11 desktop validation required']};
}
function main(){
  const [dir,file,mode]=process.argv.slice(2);
  if(!dir||!file||(mode!==undefined&&mode!=='--development-qa'))throw Error('Usage: store-qa-gate.cjs EVIDENCE_DIRECTORY UNSIGNED_MSIX [--development-qa]');
  const e=JSON.parse(fs.readFileSync(path.join(dir,'install-evidence.json'),'utf8').replace(/^\uFEFF/,''));
  const xml=path.join(dir,'WACK.xml');
  const result=evaluate(e,{commit:process.env.GITHUB_SHA,packageHash:sha(fs.readFileSync(file)),wackHash:fs.existsSync(xml)?sha(fs.readFileSync(xml)):null});
  fs.writeFileSync(path.join(dir,'qa-gate.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
  // The strict preview gate remains the default, and always controls any
  // candidate artifact. Only the explicitly named development check may
  // return success for the previously reviewed legacy warning.
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'strict_preview_pass='+result.previewGatePass+'\n');
  if(mode==='--development-qa'&&result.developmentQaPass&&!result.wackFullPass)
    console.log('::warning title=Reviewed legacy WACK findings::Functional and native DPI tests passed. Original WACK remains WARNING; strict preview and publication remain BLOCKED.');
  if(process.env.GITHUB_STEP_SUMMARY){
    const label=v=>v?'PASS':'BLOCKED';
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n### Independent Store development QA\n\n| Check | Result |\n|---|---|\n| Installed package lifecycle | '+label(result.functionalPass)+' |\n| Native DPI evidence | '+label(result.independentDpiPass)+' |\n| Local WACK | '+result.wackDisposition+' |\n| Development QA | '+label(result.developmentQaPass)+' |\n| Strict preview gate | '+label(result.previewGatePass)+' |\n| Publication | BLOCKED |\n\nThe original WACK result is retained. Reviewed legacy warnings are not a WACK pass. No Microsoft certification or publication permission is inferred.\n');
  }
  if(!(mode==='--development-qa'?result.developmentQaPass:result.previewGatePass))process.exitCode=1;
}
if(require.main===module){try{main()}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={evaluate,flags};
