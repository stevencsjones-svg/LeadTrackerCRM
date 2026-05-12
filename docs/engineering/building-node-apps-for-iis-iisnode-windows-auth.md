# Building Node Apps For IIS + iisnode + Windows Auth

## Purpose

This guide captures the development standards proven by LeadTracker so future internal Node/Express apps work cleanly behind IIS + `iisnode` with Windows Authentication.

## Design principles

- Prefer direct IIS hosting with `iisnode` over ARR-based auth forwarding
- Keep auth trust boundaries simple and explicit
- Support local development and IIS mode cleanly
- Make every route and nav action recoverable
- Build safe diagnostics into the app
- Keep the hosting model boring and testable

## Hosting assumptions

- IIS hosts the app directly from disk
- `iisnode` launches `node.exe`
- IIS performs Windows Authentication
- Node receives promoted IIS server vars as headers

## Listen/bind behavior

- If `process.env.PORT` exists, listen on it directly
- Do not force `127.0.0.1` or a fixed TCP port in `iisnode` mode
- If `process.env.PORT` is absent, use the configured/default local bind host and port

## Detecting `iisnode` / named pipe mode

Practical signal:

- `process.env.PORT` is populated with a named pipe or IIS-provided target

App startup logs should include:

- raw `process.env.PORT`
- effective listen target actually used

## Auth abstraction

Support at least two modes:

- local/dev mode
- IIS mode

IIS mode should:

- trust only approved hosting paths
- resolve identity from known headers in a deterministic order
- keep safe diagnostics available

## Identity resolution pattern

For this repo, IIS-mode identity resolution order is:

1. `x-forwarded-user`
2. `x-iisnode-logon_user`
3. `x-iisnode-auth_user`
4. `x-iisnode-remote_user`

Then:

- normalize `DOMAIN\user` to the internal app username format
- map to the app’s user table
- keep track of `identitySource`

## Trust rules

Preserve explicit trust paths:

- loopback proxy path for old self-hosted patterns where still needed
- `trusted_iisnode_named_pipe` for IIS + `iisnode` named-pipe requests

Do not broadly trust blank-IP requests. Only trust the named-pipe pattern when the expected IIS markers are present.

## What to log

At startup:

- auth mode
- auth debug flag
- configured bind host/port
- raw `process.env.PORT`
- effective listen target

For auth diagnostics:

- request path and method
- safe request addressing fields
- selected auth-related headers
- trust result and trust path
- matched identity source
- raw and normalized identity
- final auth decision

Never log full Authorization tokens.

## Debug endpoints

Safe debug endpoints are acceptable for internal support if they:

- are gated behind an env flag such as `AUTH_DEBUG=true`
- do not expose secrets or full tokens
- clearly show why auth succeeds or fails

`/api/debug/auth-context` is the model used here.

## Static assets and routing under IIS

- Keep static files simple
- Keep `web.config` rewrite rules minimal
- Let existing files remain static
- Rewrite app requests to `server.js`
- Avoid unnecessary reverse-proxy layers

## Avoid ARR dependencies

- Do not make ARR part of the auth design for internal Windows-auth identity propagation
- Prefer IIS-native hosting and promoted server vars

## Avoid localhost-port assumptions

- Do not assume `127.0.0.1:3000` in production hosting logic
- `iisnode` requires the app to listen where IIS tells it to listen

## Testability

- Keep auth extraction in a helper/module
- Make identity resolution testable without IIS
- Make DB lookup boundaries mockable
- Keep API smoke tests DB-free where possible

## Frontend Navigation & SPA Safety Rules

### Non-negotiable rule

Never allow a navigation action to produce a blank screen.

Every route or nav target must produce one of:

- fully implemented UI
- loading state
- error state
- explicit placeholder / fallback

### Required patterns

- define a safe default route
- define a fallback renderer for unknown or incomplete pages
- keep a visible way back to Home
- handle API failure with visible UI, not silence
- use a client-side error boundary or equivalent global fallback

### Recommended implementation pattern

```js
function renderPage(page) {
  if (page === 'home') return renderHome();
  if (page === 'reports') return renderReports();
  return renderFallback(page);
}
```

Fallback UI should:

- show the requested page name
- explain the page is unavailable or not yet implemented
- provide `Back to Home`
- log the failure path to the console

### Navigation checklist

- click every nav item
- verify visible output appears
- verify no blank screen
- verify browser console is clean or intentionally informative
- verify recovery path exists
- verify back/home navigation works

### Anti-patterns to avoid

- state changes that hide the old page before the new page can render
- assuming every route is implemented
- swallowing frontend render errors silently
- leaving modals/pages without a close or recover path
- showing nothing on API failure

## Checklist for new apps before deployment

- [ ] App listens on `process.env.PORT` under IIS
- [ ] Windows Authentication path is documented
- [ ] Auth diagnostics exist and are safe
- [ ] `/api/me` reflects the authenticated user and source
- [ ] UI has no blank-screen navigation paths
- [ ] Fallback renderer exists
- [ ] Error boundary or equivalent exists
- [ ] Client-machine integrated-auth test has been performed

## Migration advice for apps using proxy-forwarded identity

- Remove ARR as an auth dependency
- Move to IIS + `iisnode` direct hosting where possible
- Promote IIS server vars into Node
- Keep temporary compatibility for old headers only while migrating
- Verify the final trust path and identity source with a debug endpoint
