# Context Pack

## Final known-good deployment

- App: LeadTracker Node/Express backend with static frontend
- Main entrypoint: `server.js`
- Publish host: `NHIIS04`
- App root on server: `C:\apps\leadtracker`
- Hosting model: IIS + `iisnode`
- Runtime user path: `http://leadtracker.paarlmedia.local/`
- DNS target: `leadtracker.paarlmedia.local -> 10.120.2.68`
- Temporary testing fallback: hosts-file override can be used until DNS is ready
- Protocol: HTTP only at present
- HTTPS is a future hardening task, not part of the current known-good baseline

## IIS and auth

- Windows Authentication: enabled
- Anonymous Authentication: disabled
- App pool runs under the domain service account and SQL connectivity works under `iisnode`
- `web.config` uses `iisnode`, rewrite rules, and promoted server vars
- ARR is not part of the final architecture
- NSSM is not part of the final architecture

## Known-good auth behavior

- `AUTH_MODE=iis`
- `trustedProxySource = true`
- `trustPath = trusted_iisnode_named_pipe`
- `identitySource = x-iisnode-logon_user`
- `rawForwardedIdentity = PAARLMEDIA\BrettL`
- `normalizedUsername = brettl`
- `wouldAuthenticate = true`
- `failureReason = null`

IIS identity resolution order:

1. `x-forwarded-user`
2. `x-iisnode-logon_user`
3. `x-iisnode-auth_user`
4. `x-iisnode-remote_user`

## Application behavior to preserve

- Under `iisnode`, the app must listen on `process.env.PORT` / named pipe when present
- Under non-`iisnode` runs, local/service behavior must still work with normal port binding
- `index.html` redirects immediately to `/lead-tracker.html`
- `/api/debug/auth-context` must remain safe but useful for support
- `/api/me` must report the authenticated app user and `auth.source`
- Protected routes accept the resolved IIS identity without ARR

## Lessons learned

- ARR + URL Rewrite header forwarding for Windows-auth identity was unreliable and is retired
- Browser/client-side integrated auth behavior must be validated from a real client machine, not only locally on the IIS server
- Hostname resolution matters: the browser must reach `leadtracker.paarlmedia.local`
- Blank-screen SPA navigation is not acceptable; every navigation action must leave the user in a visible, recoverable UI state
