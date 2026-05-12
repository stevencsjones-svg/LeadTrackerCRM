# LeadTracker Production Runbook

## Purpose

This runbook documents the final known-good LeadTracker production architecture and the operational steps required to deploy, validate, recover, and troubleshoot the app on IIS + `iisnode`.

## Final architecture overview

- Server: `NHIIS04`
- Site URL: `http://leadtracker.paarlmedia.local/`
- DNS target: `10.120.2.68`
- App path: `C:\apps\leadtracker`
- Runtime host: IIS + `iisnode`
- Entry point: `server.js`
- Static UI entry: `/lead-tracker.html`
- Landing page: `/` via `index.html` redirect to `/lead-tracker.html`
- Authentication: IIS Windows Authentication
- Anonymous Authentication: disabled
- SQL access: app pool identity / domain service account under IIS
- ARR: not used in the final architecture
- NSSM: not used in the final architecture

## Prerequisites

- Windows Server with IIS installed
- Node.js installed at `C:\Program Files\nodejs\node.exe`
- `iisnode` installed and working
- Windows Authentication feature available in IIS
- SQL Server reachable from the IIS server
- Application files copied to `C:\apps\leadtracker`
- DNS record for `leadtracker.paarlmedia.local` pointing to `10.120.2.68`

If DNS is not ready yet, use a temporary client hosts-file override:

```text
10.120.2.68  leadtracker.paarlmedia.local
```

## Required IIS features and modules

- Web Server (IIS)
- Static Content
- Default Document
- HTTP Errors
- Request Filtering
- Windows Authentication
- URL Rewrite Module
- `iisnode`

## Folder layout

```text
C:\apps\leadtracker
  server.js
  web.config
  index.html
  lead-tracker.html
  src\
  logs\
```

## App pool configuration

- .NET CLR version: `No Managed Code`
- Managed pipeline mode: `Integrated`
- Identity: domain service account used for production SQL access
- Load User Profile: enabled if required by environment policy
- Start mode: `AlwaysRunning` if your IIS standard requires it

## IIS site configuration

- Site name: your standard IIS site name for LeadTracker
- Physical path: `C:\apps\leadtracker`
- Binding:
  - Type: `http`
  - Host name: `leadtracker.paarlmedia.local`
- Default document should allow `index.html`

## Authentication settings

- Windows Authentication: enabled
- Anonymous Authentication: disabled
- No ARR reverse-proxy auth forwarding is required

## Known-good `web.config`

```xml
<?xml version="1.0" encoding="utf-8"?>
<configuration>
  <system.webServer>
    <handlers>
      <add name="iisnode" path="server.js" verb="*" modules="iisnode" />
    </handlers>

    <rewrite>
      <rules>
        <rule name="StaticContent" stopProcessing="true">
          <match url=".*" />
          <conditions logicalGrouping="MatchAll">
            <add input="{REQUEST_FILENAME}" matchType="IsFile" negate="true" />
            <add input="{REQUEST_FILENAME}" matchType="IsDirectory" negate="true" />
          </conditions>
          <action type="Rewrite" url="server.js" />
        </rule>
      </rules>
    </rewrite>

    <iisnode
      nodeProcessCommandLine="C:\Program Files\nodejs\node.exe"
      promoteServerVars="AUTH_USER,AUTH_TYPE,LOGON_USER,REMOTE_USER"
      loggingEnabled="true"
      devErrorsEnabled="true"
      flushResponse="true" />
  </system.webServer>
</configuration>
```

### Why this matters

- `rewrite` sends app requests to `server.js`
- static files stay static because existing files are not rewritten
- `promoteServerVars` exposes Windows-auth identity to Node through `x-iisnode-*` headers

## App environment expectations

- `AUTH_MODE=iis`
- `AUTH_DEBUG=true` only while diagnosing
- Under `iisnode`, `process.env.PORT` will be set and the app must listen on that named pipe target
- The app must not force `127.0.0.1:3000` when `process.env.PORT` is present

## Startup behavior

Known-good stdout includes lines like:

```text
Lead Tracker API running on \\.\pipe\...
Runtime config: {"authMode":"iis","authDebug":true,"bindHost":"127.0.0.1","port":3000,"rawProcessEnvPort":"\\\\.\\pipe\\...","effectiveListenTarget":"\\\\.\\pipe\\..."}
Connected to SQL Server
Ready!
```

## Validation checklist

- [ ] IIS site started
- [ ] App pool started
- [ ] URL resolves from a client machine
- [ ] Browser reaches `http://leadtracker.paarlmedia.local/`
- [ ] `/` lands correctly and redirects to `/lead-tracker.html`
- [ ] `/api/debug/auth-context` returns JSON
- [ ] `/api/debug/auth-context` shows:
  - `authMode = iis`
  - `trustedProxySource = true`
  - `trustPath = trusted_iisnode_named_pipe`
  - `identitySource = x-iisnode-logon_user`
  - `wouldAuthenticate = true`
- [ ] `/api/me` returns `loggedIn = true`
- [ ] UI navigation renders real content for all nav items
- [ ] No blank-screen navigation failures

## Known-good verification steps

From a client browser:

1. Open `http://leadtracker.paarlmedia.local/`
2. Confirm the page loads without a credentials prompt loop
3. Browse to `http://leadtracker.paarlmedia.local/api/debug/auth-context`
4. Confirm JSON includes populated `x-iisnode-auth_user`, `x-iisnode-logon_user`, and `x-iisnode-remote_user`
5. Browse to `http://leadtracker.paarlmedia.local/api/me`
6. Confirm the app user is mapped correctly

Expected `/api/debug/auth-context` shape:

```json
{
  "authMode": "iis",
  "trustedProxySource": true,
  "trustPath": "trusted_iisnode_named_pipe",
  "identitySource": "x-iisnode-logon_user",
  "rawForwardedIdentity": "PAARLMEDIA\\BrettL",
  "normalizedUsername": "brettl",
  "wouldAuthenticate": true,
  "failureReason": null
}
```

Expected `/api/me` shape:

```json
{
  "loggedIn": true,
  "user": {
    "adUsername": "brettl"
  },
  "auth": {
    "mode": "iis",
    "source": "x-iisnode-logon_user"
  }
}
```

## Backup and rollback

Before deployment:

- Copy the current `C:\apps\leadtracker` folder to a dated backup location
- Keep the previous known-good `web.config`
- Keep a dated export/backup of app data if change scope requires it

Rollback:

1. Stop the IIS site or app pool
2. Restore the previous app files
3. Restore the previous `web.config`
4. Start the app pool
5. Re-test `/api/me` and user navigation

## Logs and where to find them

- IIS logs: standard IIS log location
- `iisnode` logs: under the site/app path in the configured log output location used by `iisnode`
- Application diagnostics:
  - stdout startup lines
  - `[auth-diagnostic]` log lines
- Browser/client symptoms remain important because integrated auth success is client-dependent

## Troubleshooting matrix

| Symptom | Likely cause | What to check | Likely fix |
| --- | --- | --- | --- |
| HTTP 500.1001 from `iisnode` | app failed to bind/start | `iisnode` log, stdout, `process.env.PORT` behavior | confirm app listens on `process.env.PORT` when present |
| Site loads but `/api/me` returns 401 | IIS auth identity not reaching Node or user mapping failed | `/api/debug/auth-context` | confirm promoted server vars, confirm `identitySource`, confirm user exists in DB |
| `/api/debug/auth-context` shows `trustedProxySource=false` | trust-path regression | debug JSON | preserve `trusted_iisnode_named_pipe` logic |
| `/api/debug/auth-context` shows no IIS identity headers | IIS / `iisnode` server vars not promoted | `web.config` | restore `promoteServerVars="AUTH_USER,AUTH_TYPE,LOGON_USER,REMOTE_USER"` |
| SQL connection fails | app pool identity or SQL permissions | stdout, app pool identity, DB rights | correct service account / DB permissions |
| Blank page in UI after navigation | frontend render failure | browser console, nav actions | restore fallback renderer and error boundary behavior |

## Common failure signatures and fixes

### `Lead Tracker API running on http://127.0.0.1:3000` under `iisnode`

Cause:
- app ignored `process.env.PORT`

Fix:
- restore named-pipe-aware listen behavior in `server.js`

### `failureReason = untrusted_proxy_source`

Cause:
- trust-path logic regressed

Fix:
- preserve the `trusted_iisnode_named_pipe` path for blank-IP named-pipe requests with `x-original-url` and `host`

### `failureReason = missing_iis_identity_header`

Cause:
- IIS auth server vars are not being promoted into Node

Fix:
- restore `promoteServerVars` in `web.config`

### `wouldAuthenticate = false` with populated IIS identity

Cause:
- AD username not mapped to a user row

Fix:
- add or correct `Users.adUsername`

## What not to change casually

- Do not reintroduce ARR as an auth dependency
- Do not move hosting back to NSSM without a conscious architecture change
- Do not remove `promoteServerVars`
- Do not disable Windows Authentication
- Do not enable Anonymous Authentication
- Do not remove `/api/debug/auth-context` without replacing its support value
