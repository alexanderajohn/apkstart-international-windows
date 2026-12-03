'use strict';
const {validPackageName}=require('./pkgname');

// Android's pm path returns exit 1 without output when a package is not yet
// visible. Distinguish that ordinary result from transport or permission errors.
function silentMissingPath(error) {
  return error?.code===1 && !error.killed && !error.signal &&
    typeof error.stdout==='string' && !error.stdout.trim() &&
    typeof error.stderr==='string' && !error.stderr.trim();
}
function parsePaths(text) {
  const lines=String(text).trim().split(/\r?\n/).filter(Boolean);
  if(!lines.length)return [];
  if(lines.some(line=>!/^package:\/[^\x00-\x1f\x7f]+\.apk$/.test(line)))
    throw Error('Android returned an invalid package path response');
  const paths=lines.map(line=>line.slice(8));
  if(new Set(paths).size!==paths.length || paths.some(p=>p.split('/').some(segment=>segment==='..'||segment==='.')))
    throw Error('Android returned ambiguous package paths');
  return paths;
}
async function readPackageState(client,pkg,{checkGuest=async()=>{}}={}) {
  if(!validPackageName(pkg))throw Error('Invalid package name');
  await checkGuest();
  let paths=[];
  try {
    const result=await client.exec(['shell','pm','path',pkg],{timeout:15000});
    paths=parsePaths(result.stdout);
  }catch(error){
    if(!silentMissingPath(error))throw error;
  }
  await checkGuest();
  if(paths.length)return {status:'present',paths};
  // A second, successful read-only command is required before interpreting
  // empty output. The filter is a substring match; compare the exact package.
  const result=await client.exec(['shell','pm','list','packages','--user','0',pkg],{timeout:15000});
  const lines=String(result.stdout).trim().split(/\r?\n/).filter(Boolean);
  if(lines.some(line=>!/^package:[A-Za-z_][A-Za-z0-9_.]*$/.test(line)))
    throw Error('Android returned an invalid package list response');
  await checkGuest();
  return {status:lines.includes('package:'+pkg)?'pending':'absent',paths:[]};
}
// Read-only confirmation. Never retry the destructive uninstall command and
// never drop a catalog record because transport or ownership became unknown.
async function confirmUninstalled(client,pkg,{checkGuest,attempts=5,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}) {
  if(typeof checkGuest!=='function')throw Error('Uninstall verification requires Profile ownership');
  for(let attempt=0;attempt<attempts;attempt++){
    const state=await readPackageState(client,pkg,{checkGuest});
    if(state.status==='absent')return true;
    if(attempt+1<attempts)await pause(400);
  }
  return false;
}
module.exports={readPackageState,silentMissingPath,confirmUninstalled};
