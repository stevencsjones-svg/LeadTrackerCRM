# LeadTracker QA Rebuild Runbook

## Goal

Recreate the NHIIS04 hosting model in QA using IIS + `iisnode` + Windows Authentication, without ARR.

## Assumptions

- QA server is Windows Server with IIS available
- Node.js can be installed
- `iisnode` can be installed
- A QA SQL target exists or a suitable clone is available
- DNS may not be ready on day one

## Required software and features

- IIS
- Windows Authentication
- URL Rewrite
- `iisnode`
- Node.js

## Recommended folder layout

```text
C:\apps\leadtracker
```

## Exact order of operations

1. Install IIS features/modules
2. Install Node.js
3. Install `iisnode`
4. Create the deployment folder
5. Copy application files into `C:\apps\leadtracker`
6. Configure app settings / `.env` if used for QA
7. Create the IIS app pool
8. Create the IIS site
9. Enable Windows Authentication
10. Disable Anonymous Authentication
11. Apply the known-good `web.config`
12. Start the app pool and site
13. Validate from the server
14. Validate from a client machine

## IIS app pool setup

- No Managed Code
- Integrated pipeline
- Domain service account or QA equivalent with DB rights

## IIS site setup

- Physical path: `C:\apps\leadtracker`
- Binding:
  - `http`
  - QA hostname if available
- If QA DNS is not ready, use a hosts-file override from the client machine

## `iisnode` configuration

Use the known-good `web.config` pattern from the production runbook, including:

- rewrite to `server.js`
- `promoteServerVars="AUTH_USER,AUTH_TYPE,LOGON_USER,REMOTE_USER"`

Do not add nested environment-variable config that `iisnode` does not support in this repo’s working shape.

## Auth configuration

- Windows Authentication enabled
- Anonymous disabled
- Preserve app-side `AUTH_MODE=iis`
- Preserve the `trusted_iisnode_named_pipe` trust path

## DNS and hosts validation

- Preferred: real QA DNS entry
- Temporary: hosts-file override

Example:

```text
10.120.2.68  leadtracker.paarlmedia.local
```

Use the QA server IP and QA hostname appropriate to the environment.

## Validation steps

### On the QA server

- confirm IIS site is started
- confirm app pool is started
- confirm `node.exe` is launched by `iisnode`
- confirm startup logs show named-pipe listening

### From a client machine

1. Browse to the QA URL
2. Confirm integrated auth succeeds
3. Open `/api/debug/auth-context`
4. Confirm:
   - `authMode = iis`
   - `trustedProxySource = true`
   - `trustPath = trusted_iisnode_named_pipe`
   - IIS identity headers are populated
5. Open `/api/me`
6. Confirm `loggedIn = true`
7. Click every navigation item
8. Confirm no blank screens

## Gotchas and lessons learned from NHIIS04

- Do not use ARR for auth identity forwarding
- Do not use NSSM as the target hosting model
- Under `iisnode`, the app must bind to `process.env.PORT` / named pipe
- Local tests on the server can differ from real client tests
- Browser zone/integrated-auth behavior matters
- Hostname resolution matters

## Recommended smoke test sequence

1. Site loads at `/`
2. Redirect lands on `/lead-tracker.html`
3. `/api/debug/auth-context` succeeds
4. `/api/me` succeeds
5. Leads load
6. Reports load
7. History loads
8. Clients opens
9. Team opens
10. Settings opens

## Acceptance criteria

- IIS site serves the app successfully
- `iisnode` starts the app without binding errors
- Windows auth identity reaches Node
- `/api/me` resolves the app user correctly
- UI navigation never leaves the user on a blank screen
