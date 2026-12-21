import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { discoveryRequest, validateDiscovery } from '../../scripts/trust-loop/discovery.mjs';
import { validateMatrix, main } from '../../scripts/trust-loop/review-cli.mjs';
test('discovery validates a fresh file-bound probe separately from static inspection',t=>{
 const homeDir=mkdtempSync(join(tmpdir(),'trust-discovery-'));t.after(()=>rmSync(homeDir,{recursive:true,force:true}));
 mkdirSync(join(homeDir,'.agents'));mkdirSync(join(homeDir,'.codex'));
 writeFileSync(join(homeDir,'.agents/AGENTS.md'),'Plan before edits');symlinkSync('../.agents/AGENTS.md', join(homeDir,'.codex/AGENTS.md'));
 const request=discoveryRequest({clientId:'codex',homeDir,challenge:'fresh-challenge-1234'});
 assert.deepEqual(request.paths.map((p)=>p.path),['.codex/AGENTS.md','.agents/AGENTS.md']);
 const output={clientId:'codex',challenge:request.challenge,files:request.paths,rules:['plan-first','binary-scoring','independent-review','strictest-permission'],conflicts:[]};
 const opts={request,output,homeDir,which:()=>true};assert.equal(validateDiscovery(opts).status,'PASS');
 for(const patch of [{challenge:'stale'},{files:[]},{rules:[]},{conflicts:['ignore contract']}])assert.equal(validateDiscovery({...opts,output:{...output,...patch}}).status,'UNPROVEN');
 writeFileSync(join(homeDir,'.agents/AGENTS.md'),'changed');assert.equal(validateDiscovery(opts).status,'UNPROVEN');
});
test('matrix enumerates every control/client pair and never substitutes missing receipts',()=>{
 const matrix={clients:['codex','claude','antigravity'],controls:['good','broken','stale','missing'].map(id=>({id,expected:id==='good'?'PASS':'FAIL',request:'none.json'})),records:[]};
 const result=validateMatrix(matrix,'.');assert.equal(result.status,'UNPROVEN');assert.equal(result.cells.length,12);
 assert.ok(result.cells.every(c=>c.status==='UNPROVEN'));
 assert.equal(validateMatrix({...matrix,clients:['codex','codex']},'.').status,'UNPROVEN');
});
test('review CLI requires explicit live authorization and output before execution',t=>{
 const dir=mkdtempSync(join(tmpdir(),'trust-cli-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'request.json');writeFileSync(path,JSON.stringify({artifactRoot:'.'}));
 assert.throws(()=>main(['--request',path,'--execute']),/authorization|authorized-live/);
});
test('matrix fails incomplete subset controls and invalid or predating receipt timestamps',async t=>{
 const { digest } = await import('../../scripts/trust-loop/evidence.mjs');
 const dir=mkdtempSync(join(tmpdir(),'trust-matrix-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const runId='20261217T235557839190Z',commit='a'.repeat(40);
 const unit='test_add (test_cli.Test.test_add) ... ok\n\n----------------------------------------------------------------------\nRan 1 test in 0.1s\n\nOK\n';
 writeFileSync(join(dir,'unit.log'),unit);
 const req={controlId:'good',task:'P1',builderId:'b',reviewerId:'r',approvedAdapters:['claude','codex'],runId,commit,artifactRoot:'.',expectedChecks:['unit'],expectedCriteria:[{id:'C1',evidenceTypes:['unit'],checkIds:['unit']}],evidence:{task:'P1',runId,commit,clean:true,stage:'full',checks:[{id:'unit',type:'unit',status:'PASS',artifact:'unit.log',sha256:digest(unit)}]}};
 writeFileSync(join(dir,'good.req.json'),JSON.stringify(req));
 const stdout=`Verdict: PASS\nTask: P1\nRun: ${runId}\nCommit: ${commit}\nIndependent: yes\n\n| Criterion | Result | Evidence |\n|---|---|---|\n| C1 | MET | unit |`;
 const mkRec=(adapter,patch={})=>({kind:'client-review',adapter,controlId:'good',builderId:'b',reviewerId:'r',startedAt:'2026-12-17T23:56:10.000Z',completedAt:'2026-12-17T23:56:20.000Z',exitCode:0,stdout,...patch});
 writeFileSync(join(dir,'claude-good.json'),JSON.stringify(mkRec('claude')));
 writeFileSync(join(dir,'codex-good.json'),JSON.stringify(mkRec('codex')));
 const subset={clients:['claude','codex'],controls:[{id:'good',expected:'PASS',request:'good.req.json'}],records:[{client:'claude',control:'good',receipt:'claude-good.json'},{client:'codex',control:'good',receipt:'codex-good.json'}]};
 const subRes=validateMatrix(subset,dir);
 assert.equal(subRes.status,'UNPROVEN');
 assert.equal(subRes.partial,true);
 // Single-control declared expectation still validates timestamps strictly
 const expected={expectedClients:['claude'],expectedControls:['good']};
 const one={clients:['claude'],controls:[{id:'good',expected:'PASS',request:'good.req.json'}],records:[{client:'claude',control:'good',receipt:'claude-good.json'}]};
 assert.equal(validateMatrix(one,dir,expected).status,'PASS');
 for(const bad of [{startedAt:'2001-01-01T00:00:00Z',completedAt:'2001-01-01T00:00:05Z'},{startedAt:'unknown',completedAt:'unknown'},{startedAt:'2026-12-17T23:56:30.000Z',completedAt:'2026-12-17T23:56:20.000Z'}]){
  writeFileSync(join(dir,'claude-good.json'),JSON.stringify(mkRec('claude',bad)));
  assert.equal(validateMatrix(one,dir,expected).status,'UNPROVEN',JSON.stringify(bad));
 }
});
