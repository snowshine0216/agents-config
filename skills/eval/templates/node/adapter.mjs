// ============================================================================
// PROJECT-SPECIFIC ADAPTER: FILL THIS IN. It is used only by `run.mjs --live`.
// ============================================================================
// Call the real capability and return exactly what it returns, as an object.
//
// Every model or paid request MUST go through `call`, so the plan's ceilings apply:
//
//   const reply = await call({
//     worstCost: { amount: 0.01, currency: 'USD' },  // the most this request can cost
//     send: async ({ signal }) => {                  // pass `signal` to the client
//       const res = await client.create(request, { signal });
//       return { value: res.text, usage: { inputTokens: 0, outputTokens: 0, cost: null } };
//     },
//   });
//
// Each attempt is recorded as a model span. Give `call` a `name` and an `input` object to record with it.
// Record the other steps with `trace`: trace.tool(name, input, work), trace.retrieval, trace.delivery,
// trace.parse(name, raw, parser) and trace.span({ kind, name, input }, work). A span's work receives
// { set({ output, documents, endState }) }. Only the fields in the approved plan's tracing.record are kept.
// Return only what the user receives: never hidden reasoning.
//
// Report unknown numbers as null, never 0. Turn off the client's own retries.
// A request made outside `call` is not limited by anything.

export const versions = { code: 'unknown', prompt: 'unknown', model: 'unknown', settings: 'unknown' };

export const run = async ({ testCase, call, trace }) => {
  throw new Error('evals/adapter.mjs is not filled in');
};
