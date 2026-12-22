// Read a rubric file and say what is missing from it.
import { rubricProblems } from './rubric-rules.mjs';

const SECTIONS = ['Definition', 'PASS', 'FAIL', 'Edge cases', 'Examples', 'Ignore', 'Changelog'];

const sections = (parts) => parts.map((part) => [part.split('\n')[0].trim(), part.slice(part.indexOf('\n') + 1).trim()]);

const bullets = (body = '') => body.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim()).filter(Boolean);

const cells = (line) => line.trim().split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim().replace(/\\\|/g, '|'));

const table = (body = '', columns) => {
  const [header, rule, ...rows] = body.split('\n').filter((l) => l.startsWith('|')).map(cells);
  return String(header) === String(columns) && rule ? rows : null;
};

const bullet = (text, name) => new RegExp(`^- ${name}: (.+)$`, 'm').exec(text)?.[1].trim() ?? '';

const isExample = (r) => r.length === 4 && r.every(Boolean) && ['PASS', 'FAIL'].includes(r[0]) && ['yes', 'no'].includes(r[1]);

const parse = (text) => {
  const [head, ...parts] = text.replace(/\r\n/g, '\n').split(/^## /m);
  const list = sections(parts);
  const found = new Map(list);
  const examples = table(found.get('Examples'), ['Label', 'Borderline', 'Output', 'Why']);
  return {
    title: /^# Rubric: (\S+)\s*$/m.exec(head)?.[1],
    name: bullet(head, 'Name'), version: bullet(head, 'Version'), owner: bullet(head, 'Owner'), evaluator: bullet(head, 'Evaluator'),
    headings: list.map(([heading]) => heading),
    definition: found.get('Definition'), pass: found.get('PASS'), fail: found.get('FAIL'),
    edgeCases: bullets(found.get('Edge cases')), ignore: bullets(found.get('Ignore')),
    tableOk: examples?.every(isExample) ?? false,
    content: { definition: found.get('Definition') ?? '', pass: found.get('PASS') ?? '', fail: found.get('FAIL') ?? '',
      edgeCases: found.get('Edge cases') ?? '', ignore: found.get('Ignore') ?? '', examples: examples ?? [] },
    examples: (examples ?? []).filter(isExample)
      .map(([label, borderline, output, why]) => ({ label, borderline: borderline === 'yes', output, why })),
    changelog: table(found.get('Changelog'), ['Version', 'Date', 'Change']),
  };
};

const fileProblems = (r, id, type) => [
  [r.title === id, `the title must be "# Rubric: ${id}"`],
  [r.name, 'Name is missing'],
  [/^\d+\.\d+$/.test(r.version), 'Version must be MAJOR.MINOR'],
  [r.owner, 'Owner is missing'],
  [r.evaluator === type, `Evaluator must be ${type}, as in the plan`],
  [String(r.headings) === String(SECTIONS), `sections must be ${SECTIONS.join(', ')}, in order`],
  [r.definition && r.pass && r.fail, 'Definition, PASS and FAIL need text'],
  [r.tableOk, 'the Examples table has a wrong header or row'],
  [r.changelog?.length > 0 && r.changelog.every((row) => row.length === 3 && /^\d{4}-\d{2}-\d{2}$/.test(row[1])),
    'Changelog needs dated rows'],
].filter(([ok]) => !ok).map(([, message]) => message);

// { version: string | null, problems: string[], content: the text to compare with the approved plan }
export const readRubric = (text, id, type) => {
  const rubric = parse(text);
  return {
    version: /^\d+\.\d+$/.test(rubric.version) ? rubric.version : null,
    content: rubric.content,
    problems: [...fileProblems(rubric, id, type), ...rubricProblems(rubric, type).map((p) => `${p.path}: ${p.message}`)],
  };
};
