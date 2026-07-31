# Phase 2: Authenticate (if needed)

## Detect auth requirement

Navigate to the test URL:

```
mcp__claude-in-chrome__navigate({tabId: <id>, url: "<test URL>"})
```

Then read the page:

```
mcp__claude-in-chrome__read_page({tabId: <id>})
```

Look for:
- Login form (`<input type="password">` present, "Sign in" / "Log in" button visible)
- Redirected to a login URL (`/login`, `/signin`, `/auth/*`)
- 401 / 403 page
- "You must be logged in" banner

If none of those, the app is public or you're already authenticated via Chrome session cookies. Skip to phase 3.

## Authenticate

### Option A: Reuse existing browser session

If the user is already logged into the app in their real Chrome (check via `tabs_context_mcp`), the cookies are already in the session. Navigate again — should work.

### Option B: Manual login via the user

```
AskUserQuestion:
"App requires login. How to authenticate?"
- A) I'll log in manually in the browser tab, then tell you to continue
- B) Use test credentials — I'll provide username + password
- C) Skip auth — test only the public pages
```

If A:
- Tell the user: "Log in in the open tab, then say 'continue'."
- Wait for the user. Don't fill anything in.
- After user says continue, verify by reading the page and confirming you're past the login screen.

If B:
- Ask for credentials. Fill via:
  ```
  mcp__claude-in-chrome__form_input({tabId: <id>, fields: [{selector: "input[name='email']", value: "..."}, {selector: "input[name='password']", value: "..."}]})
  ```
- Click submit (via `find` + click, or `javascript_tool` with `document.querySelector('form').submit()`).
- **NEVER LOG THE PASSWORD** in your response text. Keep it inside the tool call only.

If C:
- Note in the report: "Authenticated tests skipped per user request."
- Proceed with public pages only.

### CAPTCHA / 2FA

If you hit a CAPTCHA, hCaptcha, reCAPTCHA, or 2FA prompt:

> "CAPTCHA / 2FA blocking automatic login. Please complete it in the browser tab, then tell me to continue."

Wait. Don't try to solve it.

## Confirm auth worked

After login, re-read the page. Verify:
- No login form
- URL is no longer `/login`
- A logged-in indicator is present (username in header, "Dashboard" link, "Sign out", etc.)

If still on login page, the auth failed. Tell the user, ask to retry.

Continue to [03-orient.md](03-orient.md).
