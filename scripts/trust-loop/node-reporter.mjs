// node:test reporter: one JSON line per finished leaf test, consumed by node-check.mjs.
const row = (type, data) => ({
  name: data.name,
  file: data.file ?? null,
  ok: type === 'test:pass',
  skipped: Boolean(data.skip || data.todo),
  ...(type === 'test:fail' ? { failure: { kind: 'assertion', message: String(data.details?.error?.cause?.message ?? data.details?.error?.message ?? 'failed') } } : {}),
});

export default async function* checkReporter(source) {
  for await (const { type, data } of source) {
    if ((type === 'test:pass' || type === 'test:fail') && data.details?.type !== 'suite') yield `${JSON.stringify(row(type, data))}\n`;
  }
}
