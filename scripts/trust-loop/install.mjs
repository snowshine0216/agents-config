// Idempotent, backup-first client entry-point installer & rollback helper (G09, G1/G4).
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, symlinkSync, lstatSync, rmSync, renameSync, chmodSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const MARK_START = '<!-- operating-contract:start -->';
const MARK_END = '<!-- operating-contract:end -->';
const AUTO_ROUTE = 'At task intake, route through `using-agent-skills` and the shared operating contract. Select relevant skills and checks without waiting for the user to name them. Reassess when scope changes, a correction arrives or the diff introduces new risks. Run authorized checks as work proceeds and before claiming completion. Respect planning-only requests, explicit skill restrictions and stricter project permissions. Report missing evidence.';
const BLOCK = `${MARK_START}\nShared workflow contract: read \`~/.agents/OPERATING-CONTRACT.md\` (plan-first, binary scoring, two-speed checks, independent read-only grading, strictest-rule-wins permissions). Client-specific settings remain active.\n${AUTO_ROUTE}\n${MARK_END}`;
const CLAUDE_BLOCK = `${MARK_START}\nShared workflow contract (auto-imported; client-specific settings above remain active):\n@~/.agents/OPERATING-CONTRACT.md\n${AUTO_ROUTE}\n${MARK_END}`;
const MATT_RE = /<!-- matt-model-routing:start -->[\s\S]*?<!-- matt-model-routing:end -->\n?/;

const upsertBlock = (existing, { replaceMatt = false, prepend = false, block = BLOCK } = {}) => {
  let text = existing ?? '';
  if (replaceMatt) text = text.replace(MATT_RE, '');
  const markerRe = new RegExp(`${MARK_START}[\\s\\S]*?${MARK_END}`);
  if (markerRe.test(text)) return text.replace(markerRe, block);
  if (!text.trim()) return `${block}\n`;
  return prepend ? `${block}\n\n${text}` : `${text.trimEnd()}\n\n${block}\n`;
};

const present = p => { try { lstatSync(p); return true; } catch (e) { if(e.code === 'ENOENT') return false; throw e; } };
const atomicWrite = (dest, text, mode = 0o600) => {
  const tmp = `${dest}.trust-${process.pid}.tmp`;
  try { writeFileSync(tmp, text, { flag: 'wx', mode }); chmodSync(tmp,mode); renameSync(tmp, dest); }
  finally { if(present(tmp)) rmSync(tmp); }
};
const preflight = (home, rel, file = true) => {
  const parts = rel.split('/');
  for(let i=1;i<=parts.length;i++) {
    const p=join(home,...parts.slice(0,i));
    if (!present(p)) continue;
    const st=lstatSync(p);
    if (st.isSymbolicLink() || (i===parts.length && file ? !st.isFile() : !st.isDirectory())) throw Error(`unsafe installation target: ${p}`);
  }
};
export const installGlobal = ({ homeDir, backupDir, dryRun = false, afterWrite = () => {} }) => {
  const absHome = resolve(homeDir);
  const targets = [
    { rel: '.agents/AGENTS.md', opts: {} },
    { rel: '.claude/CLAUDE.md', opts: { block: CLAUDE_BLOCK } },
    { rel: '.codex/AGENTS.md', opts: { replaceMatt: true } },
    { rel: '.gemini/GEMINI.md', opts: {} },
  ];
  const plan = targets.map(t => {
    preflight(absHome,t.rel);
    const path=join(absHome,t.rel), prev=present(path)?readFileSync(path,'utf8'):null;
    return {...t,path,prev,next:upsertBlock(prev,t.opts),mode:prev===null?0o600:lstatSync(path).mode & 0o777};
  }).filter(t=>t.prev!==t.next);
  const skillNames = ['bootstrap-trust-loop', 'correction-guard'];
  preflight(absHome,'.claude/skills',false);
  const addLinks = present(join(absHome,'.claude/skills'))
    ? skillNames
        .map(name => ({ name, rel: `.claude/skills/${name}`, src: join(absHome, `.agents/skills/${name}`) }))
        .filter(l => present(l.src) && !present(join(absHome, l.rel)))
    : [];
  const changes=[...plan.map(t=>t.rel),...addLinks.map(l=>l.rel)];
  if(dryRun || !changes.length) return {homeDir:absHome,dryRun,changes,backupDir:null};
  if(!backupDir) throw Error('backupDir required before applying installation');
  backupDir=resolve(backupDir);
  if(present(backupDir)) throw Error('backupDir must be a new recovery directory');
  mkdirSync(backupDir,{recursive:true});
  const files=plan.map(t=>({rel:t.rel,existed:t.prev!==null,mode:t.mode}));
  for(const l of addLinks) files.push({rel:l.rel,existed:false,symlink:true});
  for(const t of plan) if(t.prev!==null) { const p=join(backupDir,t.rel);mkdirSync(dirname(p),{recursive:true});writeFileSync(p,t.prev,{mode:t.mode}); }
  const manifest={homeDir:absHome,files,state:'prepared'};
  atomicWrite(join(backupDir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  try {
    for(const t of plan) {mkdirSync(dirname(t.path),{recursive:true});atomicWrite(t.path,t.next,t.mode);afterWrite(t.rel);}
    for(const l of addLinks) {symlinkSync(l.src,join(absHome,l.rel));afterWrite(l.rel);}
    atomicWrite(join(backupDir,'manifest.json'),JSON.stringify({...manifest,state:'installed'},null,2)+'\n');
  } catch(e) {restoreBackup(backupDir);throw e;}
  return {homeDir:absHome,dryRun,changes,backupDir};
};
export const restoreBackup = (backupDir) => {
  const {homeDir,files}=JSON.parse(readFileSync(join(backupDir,'manifest.json'),'utf8'));
  // Validate the entire recovery plan before restoring any file.
  for(const f of files) {
    if(!f.rel || f.rel.split('/').includes('..') || f.rel.startsWith('/')) throw Error('invalid backup path');
    if(f.existed) { preflight(homeDir,f.rel);if(!lstatSync(join(backupDir,f.rel)).isFile()) throw Error('missing backup file'); }
    else {preflight(homeDir,dirname(f.rel),false);if(present(join(homeDir,f.rel)) && lstatSync(join(homeDir,f.rel)).isDirectory()) throw Error('refusing to remove directory during restore');}
  }
  for(const f of [...files].reverse()) {
    const dest=join(homeDir,f.rel);
    if(f.existed) {mkdirSync(dirname(dest),{recursive:true});atomicWrite(dest,readFileSync(join(backupDir,f.rel)),f.mode);}
    else if(present(dest)) rmSync(dest);
  }
  return {homeDir,restored:files.map(f=>f.rel)};
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  if (arg('--restore')) {
    console.log(JSON.stringify(restoreBackup(resolve(arg('--restore'))), null, 2));
  } else {
    const homeDir = arg('--home') ? resolve(arg('--home')) : process.env.HOME;
    const dryRun = !process.argv.includes('--apply');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = arg('--backup-dir') ? resolve(arg('--backup-dir')) : join(homeDir, '.agents/backups', `trust-loop-${stamp}`);
    console.log(JSON.stringify(installGlobal({ homeDir, backupDir, dryRun }), null, 2));
  }
}
