# LeadTracker

LeadTracker is a Node.js/Express internal CRM app published behind IIS + ARR on `http://leadtracker.paarlmedia.local`. Local development uses NTLM directly against Node; published mode uses IIS Windows Authentication with a forwarded identity header.

## Quickstart

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env` and adjust values if needed
3. Run locally: `npm start`
4. Run checks: `npm run lint` and `npm test`

## Auth modes

- `AUTH_MODE=ntlm`: local development mode, Node runs NTLM middleware directly
- `AUTH_MODE=iis`: published mode, IIS handles Windows Authentication and forwards the authenticated user header to Node

## Local run

Default local settings come from `.env.example` and are loaded automatically from `.env` if present:

- `AUTH_MODE=ntlm`
- `PORT=3000`
- `BIND_HOST=` which resolves to `0.0.0.0` in NTLM mode

Start the app:

```bash
npm start
```

## Tests

Tests are DB-free and do not require AD or IIS:

```bash
npm run lint
npm test
```

See [docs/context-pack.md](C:/CodexScratch/LeadTracker/docs/context-pack.md) for deployment facts and [ops/runbook.md](C:/CodexScratch/LeadTracker/ops/runbook.md) for operator steps.
