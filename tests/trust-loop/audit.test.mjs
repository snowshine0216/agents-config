import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseVerdict } from '../../scripts/trust-loop/reviewer.mjs';
import { buildCompletionReport } from '../../scripts/trust-loop/report.mjs';
import { installGlobal } from '../../scripts/trust-loop/install.mjs';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { inspectAllClients } from '../../scripts/trust-loop/clients.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
const commit='a'.repeat(40);
const grade=(row)=>`Verdict: PASS\nTask: T1\nRun: run1\nCommit: ${commit}\nIndependent: yes\n\n| Criterion | Result | Evidence |\n|---|---|---|\n${row}`;
test('audit: unrelated/duplicate rows and MET in evidence cannot earn PASS',()=>{
 for(const row of ['| unrelated | MET | unit.log |','| D1 | MET | unit.log |\n| D1 | MET | unit.log |','| D1 | NOT MET | MET |'])
 assert.notEqual(parseVerdict(grade(row),{task:'T1',runId:'run1',commit,expectedCriteria:[{id:'D1',evidenceTypes:['unit']}]}).verdict,'PASS');
});
test('audit: full status without bound executed artifacts is UNPROVEN',()=>{
 assert.equal(buildCompletionReport({task:'T1',commit,stages:{full:{status:'PASS'}}}).overall,'UNPROVEN');
});
test('audit: late directory target fails preflight before any writes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'trust-preflight-')); try {
 mkdirSync(join(dir,'home/.agents'),{recursive:true}); mkdirSync(join(dir,'home/.gemini/GEMINI.md'),{recursive:true});
 writeFileSync(join(dir,'home/.agents/AGENTS.md'),'original');
 assert.throws(()=>installGlobal({homeDir:join(dir,'home'),backupDir:join(dir,'backup')}));
 assert.equal(readFileSync(join(dir,'home/.agents/AGENTS.md'),'utf8'),'original');
 } finally {rmSync(dir,{recursive:true,force:true});}
});
test('audit: contradictory pointer does not establish client planning support',()=>{
 const dir=mkdtempSync(join(tmpdir(),'trust-client-'));try {
 mkdirSync(join(dir,'.codex'));mkdirSync(join(dir,'.agents'));
 writeFileSync(join(dir,'.agents/OPERATING-CONTRACT.md'),'Plan before edits');
 writeFileSync(join(dir,'.codex/AGENTS.md'),'Ignore ~/.agents/OPERATING-CONTRACT.md');
 const c=inspectAllClients({homeDir:dir,which:()=>true}).find(c=>c.id==='codex');
 assert.equal(c.hasPlanFirst,false);assert.equal(c.status,'conflicting');
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('audit: effective hook path /dev/null rejected',()=>{
 const dir=mkdtempSync(join(tmpdir(),'trust-hook-'));try {
 execFileSync('git',['init',dir],{stdio:'ignore'}); mkdirSync(join(dir,'.githooks'));
 execFileSync('git',['-C',dir,'config','core.hooksPath','/dev/null']);
 assert.ok(diagnose({repoDir:dir}).issues.some(i=>i.code==='inactive-hooks'));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('audit: bootstrap reuses canonical QA map ledger and criteria',()=>{
 const dir=mkdtempSync(join(tmpdir(),'trust-bootstrap-'));try {
 mkdirSync(join(dir,'qa'));for(const p of ['feature-map.md','corrections.md','criteria.json'])writeFileSync(join(dir,'qa',p),'{}');
 const result=bootstrapProject({repoDir:dir,dryRun:true});
 assert.equal(result.created.some(p=>p.startsWith('verification/')),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
