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
// Report unknown numbers as null, never 0. Turn off the client's own retries.
// A request made outside `call` is not limited by anything.

export const versions = { code: 'unknown', prompt: 'unknown', model: 'unknown', settings: 'unknown' };

export const run = async ({ testCase, call }) => {
  throw new Error('evals/adapter.mjs is not filled in');
};
