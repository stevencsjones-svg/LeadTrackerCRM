# Context Pack

## Deployment Facts

- App: LeadTracker Node/Express backend with static frontend
- Main entrypoint: `server.js`
- Publish host: `NHIIS04`
- Backend runtime: Windows Service via NSSM
- Service account: `PAARLMEDIA\SA_Orderhub`
- Backend upstream: `http://localhost:3000`
- Published URL: `http://leadtracker.paarlmedia.local`
- Protocol: HTTP only for the current internal deployment
- Front door: IIS + ARR reverse proxy with Windows Authentication

## Auth Model

- Local development uses NTLM directly in Node
- Published mode must disable Node NTLM and trust an IIS-forwarded identity header instead
- Forwarded identity must only be trusted from loopback/local proxy requests

## Known Issue

- Existing prototype enabled `express-ntlm` in Node while IIS also performed Windows Authentication
- That double-auth setup caused reverse-proxy failure symptoms, including ARR `502 Bad Gateway`

## Ops Notes

- Keep backend port `3000` off the network surface; bind to loopback in IIS mode and block with firewall posture
- Store production app logs on `D:\...` per IT operations guidance
- IIS/ARR troubleshooting is documented in [ops/runbook.md](C:/CodexScratch/LeadTracker/ops/runbook.md) and [ops/iis-arr-checklist.md](C:/CodexScratch/LeadTracker/ops/iis-arr-checklist.md)
