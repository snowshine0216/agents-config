// What makes a rubric complete enough for its evaluator. The same rules check the plan and the Markdown file.
const count = (list) => (Array.isArray(list) ? list.length : 0);
const objects = (list) => (Array.isArray(list) ? list.filter((e) => e !== null && typeof e === 'object') : []);

const exampleProblems = (examples, type) => ['PASS', 'FAIL'].flatMap((label) => {
  const own = objects(examples).filter((e) => e.label === label);
  const need = type === 'code' ? 1 : 2;
  if (own.length < need) return [{ path: 'examples', message: `needs ${need} or more ${label} examples` }];
  if (type === 'code' || own.some((e) => e.borderline === true)) return [];
  return [{ path: 'examples', message: `needs a borderline ${label} example` }];
});

export const rubricProblems = (rubric, type) => {
  const examples = exampleProblems(rubric.examples, type);
  if (type === 'code') return examples;
  return [
    ...(rubric.owner === 'unassigned' ? [{ path: 'owner', message: `a ${type} rubric needs a named owner` }] : []),
    ...['edgeCases', 'ignore'].filter((key) => count(rubric[key]) === 0)
      .map((key) => ({ path: key, message: `a ${type} rubric needs at least one item` })),
    ...examples,
  ];
};
