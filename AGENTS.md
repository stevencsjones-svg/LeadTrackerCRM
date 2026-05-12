# Agent Guide

## Commands First

- Install: `npm install`
- Run locally: `npm start`
- Lint: `npm run lint`
- Test: `npm test`

## Boundaries

- Do not commit secrets or create a real `.env` in version control.
- Do not change production hostnames, IIS site names, service account names, SQL targets, or log paths without updating [docs/context-pack.md](C:/CodexScratch/LeadTracker/docs/context-pack.md) and [ops/runbook.md](C:/CodexScratch/LeadTracker/ops/runbook.md).
- Preserve existing API routes and DB behavior unless the task explicitly requires a behavior change.
- In IIS mode, keep the backend bound to loopback and do not weaken forwarded-header trust rules without an ops review.

## Validation

1. Run `npm run lint`
2. Run `npm test`
3. For local dev, verify `AUTH_MODE=ntlm` still starts with `node server.js`
4. For IIS mode, verify forwarded-header auth only works from loopback/local proxy requests

## What Not To Touch

- Secrets, passwords, production certificates
- Domain service account `PAARLMEDIA\\SA_Orderhub`
- Published URL `http://leadtracker.paarlmedia.local`
- Deployment assumptions documented in the context pack unless the docs are updated in the same change
