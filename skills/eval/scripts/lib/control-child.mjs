// Run one evaluator on one control in its own process. The answer goes to fd 3, away from the evaluator's logs.
import { readFileSync, writeSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const { path, testCase, output } = JSON.parse(readFileSync(0, 'utf8'));
const call = async () => { throw new Error('controls run offline: no calls'); };
const { evaluate } = await import(pathToFileURL(path));
const answer = await evaluate({ testCase, output, trace: [], call });
writeSync(3, JSON.stringify({ verdict: answer?.verdict ?? null }));
process.exit(0);
