# Phase 2: Authenticate (if needed)

## Detect authentication

Use the snapshot opened in phase 1. Look for password inputs, sign-in actions, login redirects, 401 or 403 content, or access-required messages.

If the application is public or already authenticated in the named Playwright session, continue to phase 3.

## Authenticate safely

Prefer, in order:

1. Reuse authenticated state already present in the current named Playwright session.
2. Let the user complete login manually in the headed browser for CAPTCHA, 2FA, SSO, passkeys, or personal credentials.
3. Enter explicitly provided test credentials manually in the headed browser.
4. Restrict testing to public pages when the user chooses to skip authentication.

Do not pass usernames, passwords, tokens, or recovery codes as Playwright CLI arguments; tool transcripts, process listings, or shell history may expose them. Ask the user to enter credentials directly in the headed browser, then continue with `"<qa-runner-path>" snapshot`. Never print credentials in commentary, reports, command output, or committed files.

## Confirm authentication

Re-snapshot after the login state changes. Verify that the login form or redirect is gone and that an authenticated indicator or protected page is present. If authentication still fails after a reasonable retry, report the exact blocker and stop testing protected routes.

Continue to [03-orient.md](03-orient.md).
