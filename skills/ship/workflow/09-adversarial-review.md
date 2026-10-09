# Step 9: Focused adversarial review

Dispatch one read-only reviewer against the fixed diff and candidate revision from step 8. Ask for concrete counterexamples involving boundary inputs, concurrent operations, partial failure, untrusted input, and state recovery where those risks apply. Each finding must state an input or timing, expected contract, observed or reasoned break, severity, and supporting file/line. A speculative possibility without a plausible path is a question, not a defect.

In Codex, use a separate configured Sol reviewer thread and record the adversarial axis under [model routing](../../../docs/agents/model-routing.md). Bounded in-scope repairs may use the Luna implementer; substantive repairs use the Sol implementer. Recheck actual runtime settings and the resulting exact revision before accepting a repair.

Verify important findings with a focused reproduction or code path. Repair reproducible issues within accepted scope, rerun affected checks, and refresh Standards/Spec review when the revision changes. Stop and report findings requiring material scope or missing authority. Record the exact reviewed revision and remaining known risks for the PR body. Do not start a second automatic CLI review.

Continue to [10-version-bump.md](10-version-bump.md).
