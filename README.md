# LeadTracker

LeadTracker is an internal Node.js/Express CRM published from IIS on `NHIIS04` using `iisnode` and Windows Authentication. The current known-good user URL is `http://leadtracker.paarlmedia.local/`.

## Current hosting model

- App files are hosted directly from `C:\apps\leadtracker`
- IIS hosts the app directly with `iisnode`
- ARR is not part of the final architecture
- Windows Authentication is enabled
- Anonymous Authentication is disabled
- `web.config` rewrites app requests to `server.js`
- IIS promotes Windows-auth server variables so Node can resolve the authenticated user
- `index.html` redirects to `/lead-tracker.html`

## Auth modes

- `AUTH_MODE=ntlm`: local development mode, Node handles NTLM directly
- `AUTH_MODE=iis`: IIS + iisnode Windows Authentication mode

In IIS mode the app resolves identity in this order:

1. `x-forwarded-user`
2. `x-iisnode-logon_user`
3. `x-iisnode-auth_user`
4. `x-iisnode-remote_user`

## Quickstart

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env`
3. For local dev keep `AUTH_MODE=ntlm`
4. Start the app: `npm start`
5. Run checks: `npm run lint` and `npm test`

## Main docs

- [Context Pack](C:/CodexScratch/LeadTracker/docs/context-pack.md)
- [Production Runbook](C:/CodexScratch/LeadTracker/docs/runbooks/leadtracker-iis-iisnode-production-runbook.md)
- [IT Support Runbook](C:/CodexScratch/LeadTracker/docs/runbooks/leadtracker-it-support-runbook.md)
- [QA Rebuild Runbook](C:/CodexScratch/LeadTracker/docs/runbooks/leadtracker-qa-rebuild-runbook.md)
- [Developer Guide](C:/CodexScratch/LeadTracker/docs/engineering/building-node-apps-for-iis-iisnode-windows-auth.md)

## Historical notes

- [IIS auth forwarding diagnosis](C:/CodexScratch/LeadTracker/docs/iis-auth-forwarding-diagnosis.md) records the ARR-based approach that was investigated and then retired.
- [Legacy ops note](C:/CodexScratch/LeadTracker/ops/runbook.md) now points to the final runbooks.
