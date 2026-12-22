// The one way to make a live request. It checks every ceiling before dispatch and reserves the worst case.
// Spend and calls limit the run. Retries and time limit one request: it fails and the run goes on.
const ceilingReached = (reason) => Object.assign(new Error(`ceiling reached: ${reason}`), { name: 'CeilingReached', reason });

// Money is counted in billionths, so sums of small amounts stay exact.
const units = (amount) => Math.round(amount * 1e9);
const costIn = (cost, currency) => (cost?.currency === currency && Number.isFinite(cost.amount) && cost.amount >= 0
  ? units(cost.amount) : null);

const blocker = (state, limits, worst) => {
  if (state.stopped) return state.stopped;
  // Written so that a ceiling that is not a number blocks the call.
  const { amount } = limits.spend;
  if (!(Number.isFinite(amount) && amount > 0) || worst === null) return 'spend';
  if (!(state.calls < limits.calls)) return 'calls';
  return state.spent + worst <= units(amount) ? null : 'spend';
};

const timed = async (send, ms) => {
  const controller = new AbortController();
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Object.assign(new Error(`no reply within ${ms} ms`), { timedOut: true }));
    }, Math.min(ms, 2 ** 31 - 1));
  });
  try { return await Promise.race([send({ signal: controller.signal }), late]); } finally { clearTimeout(timer); }
};

const stoppedBy = (state, reason) => ({ ...state, stopped: state.stopped ?? reason });

const reserved = (state, worst) => ({ ...state, calls: state.calls + 1, spent: state.spent + worst });

const settled = (state, limits, worst, cost) => {
  const spent = state.spent + (costIn(cost, limits.spend.currency) ?? worst) - worst;
  const next = { ...state, spent };
  return spent > units(limits.spend.amount) ? stoppedBy(next, 'spend') : next;
};

const ledger = (limits) => {
  let state = { calls: 0, spent: 0, stopped: null };
  return {
    stopped: () => state.stopped,
    // Synchronous, so parallel calls cannot pass the same check.
    reserve: (worst) => {
      const why = blocker(state, limits, worst);
      state = why ? stoppedBy(state, why) : reserved(state, worst);
      if (why) throw ceilingReached(why);
    },
    settle: (worst, cost) => { state = settled(state, limits, worst, cost); },
  };
};

const attempt = async (context, request, { onAttempt, around }, tried) => {
  const { limits, book } = context;
  const worst = costIn(request.worstCost, limits.spend.currency);
  book.reserve(worst);
  try {
    const reply = await around(() => timed(request.send, limits.requestTimeoutMs));
    book.settle(worst, reply.usage?.cost);
    onAttempt(reply.usage ?? {});
    return reply.value;
  } catch (error) {
    onAttempt({});
    if (tried < limits.retries) return attempt(context, request, { onAttempt, around }, tried + 1);
    throw error;
  }
};

export const createGuard = (limits) => {
  const context = { limits, book: ledger(limits) };
  // `around` wraps each attempt that passed the ceilings, so a recorder can see it.
  const call = (request, onAttempt = () => {}, around = (work) => work()) => attempt(context, request, { onAttempt, around }, 0);
  return { call, stopped: context.book.stopped };
};
