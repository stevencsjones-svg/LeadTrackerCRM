# LeadTracker Ops Runbook

## Scope

This runbook covers publishing LeadTracker behind IIS + ARR on `NHIIS04`, with Windows Authentication at IIS and Node bound to loopback.

## Core Facts

- Upstream app: `http://localhost:3000`
- Published URL: `http://leadtracker.paarlmedia.local`
- Service wrapper: NSSM
- Service account: `PAARLMEDIA\SA_Orderhub`

## Deploy / Update

1. Place the app files on the server
2. Provide environment variables to the NSSM service
3. Confirm `AUTH_MODE=iis`
4. Confirm `BIND_HOST=127.0.0.1`
5. Restart the NSSM service
6. Verify `http://localhost:3000/api/health` on the server
7. Verify the IIS site and published URL

## IIS / ARR

1. Enable ARR proxy at the server level
2. Create or update the site binding for `leadtracker.paarlmedia.local`
3. Enable Windows Authentication and disable Anonymous Authentication
4. Add the reverse-proxy rewrite rule to `http://localhost:3000/{R:0}`
5. Forward the authenticated user into a documented request header such as `X-Forwarded-User`
6. If using distributed rewrite rules that set server variables, allow the required server variables first

Microsoft references:

- [Reverse Proxy with URL Rewrite v2 and Application Request Routing](https://learn.microsoft.com/en-us/iis/extensions/url-rewrite-module/reverse-proxy-with-url-rewrite-v2-and-application-request-routing)
- [Setting HTTP request headers and IIS server variables](https://learn.microsoft.com/en-us/iis/extensions/url-rewrite-module/setting-http-request-headers-and-iis-server-variables)
- [Troubleshooting 502 errors in ARR](https://learn.microsoft.com/en-us/troubleshoot/developer/webapps/iis/application-request-routing/troubleshooting-502-errors-in-arr)

## Permissions

- SQL: grant the service account the required rights on the LeadTracker database
- NTFS: read/execute on the app folder
- NTFS: modify/create on the configured log directory, preferably on `D:\...`

## Logging

- App logs: configured with `LOG_DIR`, production target should be on `D:\...`
- IIS logs: keep enabled
- Failed Request Tracing: enable for proxy troubleshooting

## Troubleshooting

### ARR 502 / 502.3

1. Confirm the Node service is running
2. Confirm `http://localhost:3000/api/health` works on the server
3. Confirm ARR proxy is enabled
4. Confirm the rewrite rule points to the correct loopback upstream
5. Check IIS logs and Failed Request Tracing
6. Correlate with ARR diagnostics such as `X-ARR-LOG-ID`
7. If auth is failing, confirm IIS is forwarding the expected identity header and Node is in `AUTH_MODE=iis`

### Service Startup / Port Binding

1. Confirm `BIND_HOST=127.0.0.1` and `PORT=3000`
2. Confirm no other process is bound to port `3000`
3. Confirm the service account can read the app folder and write logs
4. Review NSSM stdout/stderr capture and Windows Event Viewer

### Auth Failures

1. Confirm Windows Authentication is enabled in IIS
2. Confirm Anonymous Authentication is disabled
3. Confirm the forwarded header is present on loopback requests only
4. Confirm the user exists in the `Users` table with the expected `adUsername`
