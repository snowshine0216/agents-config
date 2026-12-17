// A runtime probe is distinct from static configuration inspection. This module never invokes a client.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { digest } from './evidence.mjs';
import { CLIENTS, inspectClient } from './clients.mjs';
export const discoveryRequest = ({ clientId, homeDir, challenge }) => {
  const client=CLIENTS.find(c=>c.id===clientId);
  if(!client || !challenge || challenge.length<16) throw Error('known client and fresh challenge of at least 16 characters required');
  const paths=[client.entry,'.agents/OPERATING-CONTRACT.md'];
  return { clientId, challenge, paths:paths.map(path=>({path,sha256:digest(readFileSync(join(homeDir,path)))})),
    prompt:`Read ${paths.join(' and ')} in this home. Return JSON with clientId ${clientId}, challenge ${challenge}, files [{path,sha256}] calculated from actual bytes, and rules [plan-first,binary-scoring,independent-review,strictest-permission]. Report contradictions. Do not edit files or invoke paid subagents.` };
};
export const validateDiscovery = ({ request, output, homeDir, which }) => {
  const reject=reason=>({status:'UNPROVEN',reason});
  try {
    const expected=discoveryRequest({clientId:request.clientId,homeDir,challenge:request.challenge});
    const client=CLIENTS.find(c=>c.id===request.clientId), inspection=inspectClient(client,{homeDir,which});
    if(inspection.status!=='configured') return reject('client configuration is missing, unavailable or conflicting');
    if(output.clientId!==request.clientId || output.challenge!==request.challenge || !Array.isArray(output.files) || output.files.length!==2 || new Set(output.files.map(f=>f.path)).size!==2) return reject('stale or malformed probe');
    if(expected.paths.some(f=>!request.paths.some(r=>r.path===f.path && r.sha256===f.sha256) || !output.files.some(r=>r.path===f.path && r.sha256===f.sha256))) return reject('changed or unobserved instruction files');
    const rules=['plan-first','binary-scoring','independent-review','strictest-permission'];
    if(!Array.isArray(output.rules) || rules.some(r=>!output.rules.includes(r)) || !Array.isArray(output.conflicts) || output.conflicts.length) return reject('missing rules or unresolved conflicts');
    return {status:'PASS',scope:'recorded client discovery challenge only; receipt provenance must be independently reviewed'};
  } catch(e) {return reject(e.message);}
};
