import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { discoveryRequest, validateDiscovery } from '../../scripts/trust-loop/discovery.mjs';
import { validateMatrix, main } from '../../scripts/trust-loop/review-cli.mjs';
test('discovery validates a fresh file-bound probe separately from static inspection',t=>{
 const homeDir=mkdtempSync(join(tmpdir(),'trust-discovery-'));t.after(()=>rmSync(homeDir,{recursive:true,force:true}));
 mkdirSync(join(homeDir,'.agents'));mkdirSync(join(homeDir,'.codex'));
 writeFileSync(join(homeDir,'.codex/AGENTS.md'),'Read ~/.agents/OPERATING-CONTRACT.md');writeFileSync(join(homeDir,'.agents/OPERATING-CONTRACT.md'),'Plan before edits');
 const request=discoveryRequest({clientId:'codex',homeDir,challenge:'fresh-challenge-1234'});
 const output={clientId:'codex',challenge:request.challenge,files:request.paths,rules:['plan-first','binary-scoring','independent-review','strictest-permission'],conflicts:[]};
 const opts={request,output,homeDir,which:()=>true};assert.equal(validateDiscovery(opts).status,'PASS');
 for(const patch of [{challenge:'stale'},{files:[]},{rules:[]},{conflicts:['ignore contract']}])assert.equal(validateDiscovery({...opts,output:{...output,...patch}}).status,'UNPROVEN');
 writeFileSync(join(homeDir,'.agents/OPERATING-CONTRACT.md'),'changed');assert.equal(validateDiscovery(opts).status,'UNPROVEN');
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
