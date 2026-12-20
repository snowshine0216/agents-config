import { spawnSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync, readFileSync, existsSync, chmodSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest } from '../../scripts/trust-loop/evidence.mjs';
import { parseVerdict } from '../../scripts/trust-loop/reviewer.mjs';
import { buildCompletionReport } from '../../scripts/trust-loop/report.mjs';
import { installGlobal, restoreBackup } from '../../scripts/trust-loop/install.mjs';
const unitResult = 'test_add (test_cli.Test.test_add) ... ok\n\n----------------------------------------------------------------------\nRan 1 test in 0.1s\n\nOK\n';
const commit='a'.repeat(40);
const makeProof = t => {
 const artifactRoot=mkdtempSync(join(tmpdir(),'trust-proof-'));t.after(()=>rmSync(artifactRoot,{recursive:true,force:true}));
 writeFileSync(join(artifactRoot,'unit.log'),unitResult);
 return {task:'T1',commit,runId:'r1',artifactRoot,expectedChecks:['unit'],expectedCriteria:[{id:'C1',evidenceTypes:['unit'],checkIds:['unit']}],evidence:{task:'T1',commit,runId:'r1',clean:true,stage:'full',checks:[{id:'unit',type:'unit',status:'PASS',artifact:'unit.log',sha256:digest(unitResult)}]}};
};
const grade=`Verdict: PASS\nTask: T1\nRun: r1\nCommit: ${commit}\nIndependent: yes\n\n| Criterion | Result | Evidence |\n|---|---|---|\n| C1 | MET | unit |`;
test('G07 strict grade accepts typed exact executed evidence and rejects each falsification',t=>{
 const proof=makeProof(t);assert.equal(parseVerdict(grade,proof).verdict,'PASS');
 const probes=[
  {...proof,expectedCriteria:[]},
  {...proof,expectedCriteria:[...proof.expectedCriteria,...proof.expectedCriteria]},
  {...proof,expectedChecks:['unit','missing']},
  {...proof,evidence:{...proof.evidence,clean:false}},
  {...proof,evidence:{...proof.evidence,runId:'other'}},
  {...proof,evidence:{...proof.evidence,stage:'quick'}},
  {...proof,evidence:{...proof.evidence,checks:[...proof.evidence.checks,...proof.evidence.checks]}},
  {...proof,evidence:{...proof.evidence,checks:[{...proof.evidence.checks[0],type:'browser'}]}},
  {...proof,evidence:{...proof.evidence,checks:[{...proof.evidence.checks[0],artifact:'missing.log'}]}},
  {...proof,evidence:{...proof.evidence,checks:[{...proof.evidence.checks[0],sha256:'b'.repeat(64)}]}},
 ];
 for(const p of probes)assert.notEqual(parseVerdict(grade,p).verdict,'PASS',JSON.stringify(p));
 for(const [before,after] of [['C1 | MET','C2 | MET'],['C1 | MET','C1 | NOT PROVEN'],['unit |','not-unit |']])assert.notEqual(parseVerdict(grade.replace(before,after),proof).verdict,'PASS');
 assert.equal(parseVerdict(grade.replace('C1 | MET | unit','C1 | NOT MET | MET'),proof).verdict,'FAIL');
 writeFileSync(join(proof.artifactRoot,'unit.log'),'changed');assert.notEqual(parseVerdict(grade,proof).verdict,'PASS');
});
test('G08 stage readiness requires exact identity full clean manifests and all declared stages',t=>{
 const p=makeProof(t);const options={...p,expectedStages:{full:['unit']},stages:{full:{status:'PASS',evidence:p.evidence}}};
 assert.equal(buildCompletionReport(options).overall,'LOCAL_PASS');
 for(const patch of [{runId:null},{expectedStages:{full:['unit','missing']}},{expectedStages:{full:['unit'],deep:['mutation']}},{stages:{full:{status:'PASS',evidence:{...p.evidence,stage:'quick'}}}}])assert.equal(buildCompletionReport({...options,...patch}).overall,'UNPROVEN');
});
test('G09 interrupted writes rollback and durable prepared manifests support repeated recovery',t=>{
 const root=mkdtempSync(join(tmpdir(),'trust-recovery-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const home=join(root,'home'),backup=join(root,'backup');mkdirSync(join(home,'.claude'),{recursive:true});
 const file=join(home,'.claude/CLAUDE.md');writeFileSync(file,'original');chmodSync(file,0o640);
 assert.throws(()=>installGlobal({homeDir:home,backupDir:backup,afterWrite:()=>{assert.equal(JSON.parse(readFileSync(join(backup,'manifest.json'),'utf8')).state,'prepared');throw Error('interrupted');}}),/interrupted/);
 assert.equal(readFileSync(file,'utf8'),'original');assert.equal(statSync(file).mode & 0o777,0o640);
 assert.equal(existsSync(join(home,'.codex/AGENTS.md')),false);
 writeFileSync(file,'partial installation');restoreBackup(backup);restoreBackup(backup);
 assert.equal(readFileSync(file,'utf8'),'original');
});

test('G09 process death leaves prepared recovery metadata before mutations',t=>{
 const root=mkdtempSync(join(tmpdir(),'trust-process-'));t.after(()=>rmSync(root,{recursive:true,force:true}));
 const home=join(root,'home'),backup=join(root,'backup');mkdirSync(join(home,'.claude'),{recursive:true});writeFileSync(join(home,'.claude/CLAUDE.md'),'original');
 const script=`import {installGlobal} from ${JSON.stringify(new URL('../../scripts/trust-loop/install.mjs',import.meta.url).href)};installGlobal({homeDir:${JSON.stringify(home)},backupDir:${JSON.stringify(backup)},afterWrite:()=>process.exit(23)});`;
 const child=spawnSync(process.execPath,['--input-type=module','-e',script]);assert.equal(child.status,23);
 assert.equal(JSON.parse(readFileSync(join(backup,'manifest.json'),'utf8')).state,'prepared');
 restoreBackup(backup);assert.equal(readFileSync(join(home,'.claude/CLAUDE.md'),'utf8'),'original');
});
