import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, validateEvidence } from '../../scripts/trust-loop/evidence.mjs';
import { parseVerdict } from '../../scripts/trust-loop/reviewer.mjs';
import { buildCompletionReport } from '../../scripts/trust-loop/report.mjs';
import { routeCorrection, validateCorrectionFix } from '../../scripts/trust-loop/correct-check.mjs';
import { checkMapParity } from '../../scripts/trust-loop/verify-map.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
const bind = { task: 'P1', runId: 'r1', commit: 'a'.repeat(40) };
const result = { schema: 'trust-loop/check-v1', ...bind, stage: 'full', id: 'unit', type: 'unit', status: 'PASS', assertions: [{ name: 'addition', ok: true }] };
const grade = `Verdict: PASS\nTask: P1\nRun: r1\nCommit: ${bind.commit}\nIndependent: yes\n\n| Criterion | Result | Evidence |\n|---|---|---|\n| C1 | MET | unit |`;
const fixture = t => {
 const dir = mkdtempSync(join(tmpdir(), 'reaudit-global-')); t.after(() => rmSync(dir, {recursive:true, force:true})); return dir;
};
test('reaudit: both closure consumers reject empty, meaningless, failing and mismatched result content', t => {
 const artifactRoot = fixture(t);
 const options = bytes => {
  writeFileSync(join(artifactRoot, 'result'), bytes);
  return {...bind, artifactRoot, expectedChecks:['unit'], expectedCriteria:[{id:'C1',checkIds:['unit'],evidenceTypes:['unit']}], evidence:{...bind,clean:true,stage:'full',checks:[{id:'unit',type:'unit',status:'PASS',artifact:'result',sha256:digest(bytes)}]}};
 };
 const valid = options(JSON.stringify(result));
 assert.equal(parseVerdict(grade, valid).verdict, 'PASS');
 for (const bytes of ['', ' \n', 'passed', 'test ok', '{}', '[]', JSON.stringify({...result, assertions:[]}), ...['id','type','task','runId','commit','stage','status'].map(key => JSON.stringify({...result,[key]:'other'})), JSON.stringify({...result,assertions:[{name:'addition',ok:false}]})]) {
  const p = options(bytes);
  assert.equal(parseVerdict(grade,p).verdict,'UNPROVEN',bytes);
  assert.equal(buildCompletionReport({...p,expectedStages:{full:['unit']},stages:{full:{status:'PASS',evidence:p.evidence}}}).overall,'UNPROVEN',bytes);
 }
});
test('reaudit: native unit summaries and named journey assertions are checked by claimed kind', t => {
 const artifactRoot = fixture(t);
 const validate = (type, bytes) => {
  writeFileSync(join(artifactRoot,'result'), bytes);
  return validateEvidence({...bind,artifactRoot,expectedChecks:['check'],evidence:{...bind,clean:true,stage:'full',checks:[{id:'check',type,status:'PASS',artifact:'result',sha256:digest(bytes)}]}}).ok;
 };
 const python = 'test_add (test_cli.Test.test_add) ... ok\n\n----------------------------------------------------------------------\nRan 1 test in 0.1s\n\nOK\n';
 const journey = JSON.stringify([{name:'state persisted',ok:true}]);
 assert.equal(validate('unit',python),true);
 assert.equal(validate('journey',journey),true);
 for (const [kind, bytes] of [['journey',python],['unit',journey],['unit',python.replace('OK','FAILED (failures=1)')],['unit',python.replace('Ran 1 test','Ran 0 tests')],['journey','[{"name":"persisted","ok":false}]'],['journey','[{"ok":true}]'],['unknown',journey]]) assert.equal(validate(kind,bytes),false,`${kind}: ${bytes}`);
});
test('reaudit: correction executability defaults consistently and proof requires booleans', () => {
 assert.equal(routeCorrection({kind:'behavior-regression'}).layer,'executable-test');
 for (const executable of [undefined,null,0,'false',true]) {
  const fix = {defect:{kind:'behavior-regression',executable},appliedLayer:'prose',ledgerUpdated:true};
  assert.equal(validateCorrectionFix(fix).ok,false);
  assert.equal(validateCorrectionFix({...fix,appliedLayer:'executable-test'}).ok,false);
 }
 assert.equal(validateCorrectionFix({defect:{executable:false},appliedLayer:'prose',ledgerUpdated:true}).ok,true);
 assert.equal(validateCorrectionFix({defect:{},appliedLayer:'executable-test',failedBeforeFix:'yes',passedAfterFix:'yes',ledgerUpdated:'yes'}).ok,false);
});
test('reaudit: empty, duplicate or malformed inventories cannot establish coverage', () => {
 for (const ids of [[], ['J1','J1'], [''], [null]]) assert.equal(checkMapParity({mapIds:ids,recipeIds:ids,testIds:ids}).ok,false);
 assert.equal(checkMapParity({mapIds:['J1'],recipeIds:['J1'],testIds:['J1']}).ok,true);
});
test('reaudit: doctor checks canonical relative recipes, mandatory records and effective grader', t => {
 const repoDir = fixture(t), features = join(repoDir,'.claude/skills/verify-app/features');
 mkdirSync(features,{recursive:true});
 writeFileSync(join(features,'README.md'),'- [J1](./j1-missing.md)\n- [J2](nested/j2.md#outcome)\n');
 writeFileSync(join(repoDir,'package.json'),JSON.stringify({scripts:{test:'test','check:fast':'quick',verify:'verify',gate:'echo PASS'}}));
 const diagnosis = diagnose({repoDir});
 assert.equal(diagnosis.ok,false);
 assert.equal(diagnosis.issues.filter(i=>i.code==='missing-recipe').length,2);
 for(const code of ['missing-map','missing-ledger','missing-criteria','missing-grader']) assert.ok(diagnosis.issues.some(i=>i.code===code),code);
});
test('reaudit: doctor rejects absent, inert, cyclic and broken grader entrypoints', t => {
 const repoDir = fixture(t);
 writeFileSync(join(repoDir,'grade.mjs'),'// Never execute during doctor\n');
 const missingGrader = scripts => {
  writeFileSync(join(repoDir,'package.json'),JSON.stringify({scripts}));
  return diagnose({repoDir}).issues.some(i=>i.code==='missing-grader');
 };
 for (const gate of [undefined,'',' ','no-such-trust-grader-1234',':','true','echo PASS','node missing.mjs','npm run absent','npm run absent -- --read-only','npm run gate']) assert.equal(missingGrader({gate}),true,String(gate));
 assert.equal(missingGrader({gate:'npm run grading',grading:'npm run gate'}),true);
 assert.equal(missingGrader({gate:'npm run grading',grading:'node grade.mjs'}),false);
 rmSync(join(repoDir,'package.json'));
 for (const [command, expected] of [['echo PASS',true],['node missing.mjs',true],['node grade.mjs',false]]) {
  writeFileSync(join(repoDir,'Makefile'),`gate:\n\t${command}\n`);
  assert.equal(diagnose({repoDir}).issues.some(i=>i.code==='missing-grader'),expected,command);
 }
});
