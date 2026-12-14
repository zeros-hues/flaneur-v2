import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {linuxQualificationGate} from './qualify-linux.mjs';
test('Linux qualification cannot certify Windows, macOS or unsupported Node versions',()=>{
  for(const platform of ['win32','darwin'])assert.deepEqual(linuxQualificationGate(platform,'22.0.0'),{eligible:false,code:'LINUX_RUNTIME_REQUIRED'});
  for(const node of ['18.0.0','20.16.0','invalid'])assert.deepEqual(linuxQualificationGate('linux',node),{eligible:false,code:'SUPPORTED_NODE_RUNTIME_REQUIRED'});
});
test('eligible runtime still requires actual synthetic tests rather than declaring success',()=>{
  assert.deepEqual(linuxQualificationGate('linux','22.0.0'),{eligible:true,code:'SYNTHETIC_TESTS_REQUIRED'});
});
test('default command refuses non-Linux execution with explicit unvalidated status',{skip:process.platform==='linux'},()=>{
  const result=spawnSync(process.execPath,['scripts/visual-context/qualify-linux.mjs'],{encoding:'utf8'});
  assert.equal(result.status,2);const report=JSON.parse(result.stdout.trim());
  assert.equal(report.status,'not_validated');assert.equal(report.vercelValidated,false);assert.equal(report.code,'LINUX_RUNTIME_REQUIRED');
});
