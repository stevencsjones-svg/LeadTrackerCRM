# LeadTracker IT Support Runbook

## What the app is

LeadTracker is an internal sales CRM used through a browser at:

- `http://leadtracker.paarlmedia.local/`

It is hosted directly in IIS on `NHIIS04` using `iisnode`. It is not fronted by ARR in the final design.

## What it depends on

- IIS site and app pool
- `iisnode`
- Node.js
- Windows Authentication
- SQL Server connectivity
- DNS or temporary hosts-file resolution for `leadtracker.paarlmedia.local`

## Healthy state

- IIS site is started
- App pool is started
- The app opens in a browser without blank screens
- `/api/me` returns `loggedIn = true`
- `/api/debug/auth-context` shows:
  - `authMode = iis`
  - `trustedProxySource = true`
  - `trustPath = trusted_iisnode_named_pipe`
  - `identitySource = x-iisnode-logon_user`
  - `wouldAuthenticate = true`

## URL and DNS expectations

- Primary URL: `http://leadtracker.paarlmedia.local/`
- DNS A record should point to `10.120.2.68`
- If DNS is not ready, a temporary client hosts-file entry may be used

## Quick health checks

### IIS health

Check:

- IIS service is running
- Site is started
- App pool is started

### Authentication health

Check in IIS:

- Windows Authentication: enabled
- Anonymous Authentication: disabled

### App-serving health

Open from a client machine:

- `http://leadtracker.paarlmedia.local/`
- `http://leadtracker.paarlmedia.local/api/me`
- `http://leadtracker.paarlmedia.local/api/debug/auth-context`

## Healthy auth proof

`/api/debug/auth-context` should show populated IIS identity headers, for example:

- `x-iisnode-auth_user`
- `x-iisnode-logon_user`
- `x-iisnode-remote_user`

And:

- `trustedProxySource = true`
- `trustPath = trusted_iisnode_named_pipe`
- `wouldAuthenticate = true`

## Logs to check

- IIS logs
- `iisnode` logs
- application stdout lines
- auth diagnostics written by the app

## Restart order

1. Recycle or start the app pool
2. Start the IIS site if stopped
3. If needed, restart IIS services only after checking whether an app-pool recycle is enough

## What not to change casually

- Do not enable Anonymous Authentication
- Do not disable Windows Authentication
- Do not remove `iisnode`
- Do not remove the `web.config` promoted server vars
- Do not reintroduce ARR as an auth dependency
- Do not change the host header/binding casually

## Specific checks

### Site bindings

- Confirm `http` binding exists for `leadtracker.paarlmedia.local`

### App pool identity

- Confirm the pool is running under the approved domain service account
- SQL issues often trace back to identity/permission drift

### `iisnode` logs

- Confirm `node.exe` is starting
- Confirm startup logs show the app listening on a named pipe, not forcing `127.0.0.1:3000`

### SQL connectivity symptoms

Signs:

- app starts but API returns server errors
- stdout does not show `Connected to SQL Server`

Checks:

- app pool identity
- SQL permissions
- server reachability

### Browser/client integrated auth symptoms

Signs:

- repeated credential prompts
- `/api/me` returns 401
- app shell loads but user data does not

Checks:

- client is on the domain
- browser/intranet zone settings allow integrated auth
- hostname resolves to `leadtracker.paarlmedia.local`
- test from a real client, not only the IIS server itself

## Escalate to development when

- `/api/debug/auth-context` returns unexpected JSON after IIS health is confirmed
- auth headers are present but `wouldAuthenticate = false`
- the UI shows blank content after navigation
- a regression appears after code deployment rather than after IIS config changes
