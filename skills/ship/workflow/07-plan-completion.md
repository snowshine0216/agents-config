# Step 7: Spec and ticket completion audit

Locate the originating spec and ticket set from the user's explicit reference, the current handoff/work context, or exact tracker and commit references. If several artifacts match, resolve their identity from those references; file modification time is not evidence of origin. If no durable artifact exists for a small known task, use the accepted request and its acceptance examples. If origin is ambiguous enough to change release scope, stop and request that material decision.

For each accepted requirement, inspect both the implementation at the exact candidate revision and executed verification evidence. A matching keyword in a diff, checked box, or passing unrelated test does not prove completion. Record a compact requirement → implementation → command/artifact → result map, including gaps. Confirm ticket dependency outcomes and any explicitly accepted deferrals.

Repair missing in-scope work and rerun the affected checks without another approval. If the repair changes accepted behavior, test boundaries, or scope materially, obtain a human decision before that change. If any accepted requirement remains unproven or incomplete, stop release and report it; do not ask the user to waive it just to continue Ship.

Continue to [08-pre-landing-review.md](08-pre-landing-review.md) only when the accepted requirements have implementation and executed evidence.
