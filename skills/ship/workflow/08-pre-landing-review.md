# Step 8: Pre-landing Standards and Spec review

Fix the review point before dispatch: record the verified base, its merge-base with the candidate branch, the candidate `HEAD`, and the originating spec/tickets from step 7. Invoke the installed Matt `code-review` skill with that fixed point and those artifacts. Its two independent axes are Standards against repository coding rules and Spec against accepted requirements. Give reviewers the same exact diff and commit list.

Record each finding with file/line, severity, axis, evidence, and disposition. Repair important reproducible findings inside accepted scope without another approval; rerun the affected tests and repeat review on the resulting exact revision. Material scope or authority changes stop for a human decision. Keep the tested and reviewed head identical before step 15; if later version, changelog, or commit work changes behavior, run the affected checks and review again.

Pass the finding summary and exact reviewed revision to the Matt `pr` body in step 15. Continue to [09-adversarial-review.md](09-adversarial-review.md).
