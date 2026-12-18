// Offline validation is the default. Execution requires a separate explicit live authorization.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseVerdict, runReview, REVIEWER_ADAPTERS, validateReceiptTiming } from './reviewer.mjs';
const json = p => JSON.parse(readFileSync(p,'utf8'));
export const DEFAULT_MATRIX_SPEC = Object.freeze({
  expectedClients: Object.freeze(['claude', 'codex']),
  expectedControls: Object.freeze(['good', 'broken', 'missing', 'stale']),
});
const UNSIGNED_NOTICE = 'local unsigned client receipts do not authenticate their producer';
export const validateMatrix = (matrix, root, spec = DEFAULT_MATRIX_SPEC) => {
  const expectedClients = spec?.expectedClients ?? DEFAULT_MATRIX_SPEC.expectedClients;
  const expectedControls = spec?.expectedControls ?? DEFAULT_MATRIX_SPEC.expectedControls;
  if (!Array.isArray(expectedClients) || !expectedClients.length || new Set(expectedClients).size !== expectedClients.length || !Array.isArray(expectedControls) || !expectedControls.length || new Set(expectedControls).size !== expectedControls.length)
    return {status:'UNPROVEN',reason:'nonempty unique declared expectedClients and expectedControls required',unsignedReceiptNotice:UNSIGNED_NOTICE,cells:[]};
  if (!Array.isArray(matrix.clients) || !matrix.clients.length || new Set(matrix.clients).size !== matrix.clients.length || !Array.isArray(matrix.controls) || !matrix.controls.length || new Set(matrix.controls.map(c=>c.id)).size !== matrix.controls.length)
    return {status:'UNPROVEN',reason:'nonempty unique clients and controls required',unsignedReceiptNotice:UNSIGNED_NOTICE,cells:[]};
  const cells=[];
  for(const client of matrix.clients) for(const control of matrix.controls) {
    const records=(matrix.records??[]).filter(r=>r.client===client && r.control===control.id);
    let status='UNPROVEN',reason='one actual client receipt required';
    if(records.length===1 && ['PASS','FAIL','UNPROVEN'].includes(control.expected)) try {
      const receipt=json(resolve(root,records[0].receipt));
      const request=json(resolve(root,control.request));
      const adapter=REVIEWER_ADAPTERS[client];
      if(receipt.controlId!==control.id || request.controlId!==control.id || receipt.kind!=='client-review' || receipt.adapter!==client || !adapter?.qualified || receipt.builderId!==request.builderId || receipt.reviewerId!==request.reviewerId || !request.builderId || !request.reviewerId || request.builderId===request.reviewerId || !request.approvedAdapters?.includes(client) || receipt.exitCode!==0)
        throw Error('unqualified, unavailable, self-review or malformed client receipt');
      const timing=validateReceiptTiming({startedAt:receipt.startedAt,completedAt:receipt.completedAt,runId:request.runId,runStartedAt:request.runStartedAt});
      if(!timing.ok) throw Error(timing.reason);
      const grade=parseVerdict(receipt.stdout,{...request,artifactRoot:resolve(root,request.artifactRoot)});
      const reasonMatches=control.expected==='PASS' || (typeof control.expectedReason==='string' && control.expectedReason.length>0 && grade.reason?.includes(control.expectedReason));
      status=grade.verdict===control.expected && reasonMatches?'PASS':'UNPROVEN';reason=grade.reason??`observed ${grade.verdict}; expected ${control.expected}`;
    } catch(e) {reason=e.message;}
    cells.push({client,control:control.id,status,reason});
  }
  const missingClients = expectedClients.filter(c => !matrix.clients.includes(c));
  const controlIds = matrix.controls.map(c => c.id);
  const missingControls = expectedControls.filter(c => !controlIds.includes(c));
  if (missingClients.length || missingControls.length) {
    const parts = [
      ...(missingClients.length ? [`missing clients: ${missingClients.join(', ')}`] : []),
      ...(missingControls.length ? [`missing controls: ${missingControls.join(', ')}`] : []),
    ];
    return {status:'UNPROVEN',partial:true,reason:`incomplete matrix (${parts.join('; ')})`,unsignedReceiptNotice:UNSIGNED_NOTICE,cells};
  }
  if(new Set((matrix.records??[]).map(r=>r.receipt)).size!==(matrix.records??[]).length) return {status:'UNPROVEN',reason:'client/control receipts must be distinct files',unsignedReceiptNotice:UNSIGNED_NOTICE,cells};
  if((matrix.records??[]).some(r=>!matrix.clients.includes(r.client)||!matrix.controls.some(c=>c.id===r.control))) return {status:'UNPROVEN',reason:'unknown control/client record',unsignedReceiptNotice:UNSIGNED_NOTICE,cells};
  return {status:cells.every(c=>c.status==='PASS')?'PASS':'UNPROVEN',unsignedReceiptNotice:UNSIGNED_NOTICE,cells};
};
export const main = args => {
  const arg=flag=>{const i=args.indexOf(flag);return i<0?null:args[i+1];};
  if(arg('--matrix')) {const path=resolve(arg('--matrix'));const spec=arg('--expected')?json(resolve(arg('--expected'))):DEFAULT_MATRIX_SPEC;return validateMatrix(json(path),dirname(path),spec);}
  if(!arg('--request')) throw Error('use --request request.json --grade verdict.md, --matrix matrix.json, or --execute --authorized-live --output receipt.json');
  const path=resolve(arg('--request')),request=json(path),options={...request,artifactRoot:resolve(dirname(path),request.artifactRoot)};
  if(arg('--grade')) return parseVerdict(readFileSync(resolve(arg('--grade')),'utf8'),options);
  if(!args.includes('--execute') || !args.includes('--authorized-live') || !arg('--output')) throw Error('execution requires --execute --authorized-live --output (project approval and budget required)');
  const startedAt=new Date().toISOString(),result=runReview(options);
  const receipt={kind:'client-review',controlId:request.controlId,adapter:request.adapterId,builderId:request.builderId,reviewerId:request.reviewerId,startedAt,completedAt:new Date().toISOString(),exitCode:result.stdout===undefined?null:0,...result};
  writeFileSync(resolve(arg('--output')),JSON.stringify(receipt,null,2)+'\n',{flag:'wx',mode:0o600});
  return receipt;
};
if(process.argv[1] && fileURLToPath(import.meta.url)===resolve(process.argv[1])) {
  try {const result=main(process.argv.slice(2));console.log(JSON.stringify(result,null,2));process.exitCode=['PASS'].includes(result.status??result.verdict)?0:1;}
  catch(e) {console.error(e.message);process.exitCode=1;}
}
