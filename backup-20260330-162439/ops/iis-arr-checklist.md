# IIS + ARR Checklist

## Site

- [ ] DNS entry exists for `leadtracker.paarlmedia.local`
- [ ] IIS site binding created for `http://leadtracker.paarlmedia.local`
- [ ] Windows Authentication enabled
- [ ] Anonymous Authentication disabled

## Reverse Proxy

- [ ] ARR proxy enabled at server level
- [ ] URL Rewrite rule proxies all app traffic to `http://localhost:3000/{R:0}`
- [ ] Authenticated user is forwarded in the agreed header, such as `X-Forwarded-User`
- [ ] Required IIS server variables are allowed if distributed rewrite rules are used

## Backend

- [ ] NSSM service runs as `PAARLMEDIA\SA_Orderhub`
- [ ] `AUTH_MODE=iis`
- [ ] `BIND_HOST=127.0.0.1`
- [ ] `PORT=3000`
- [ ] SQL connectivity verified
- [ ] App log directory points to `D:\...` and is writable

## Security Posture

- [ ] Port `3000` is not exposed externally
- [ ] Firewall allows only `80/443` as required for the site
- [ ] Forwarded-user headers are trusted only from loopback/local proxy requests

## Validation

- [ ] `http://localhost:3000/api/health` works on the server
- [ ] Published site opens without double-auth loops
- [ ] `/api/me` resolves the IIS-authenticated user
- [ ] ARR 502 troubleshooting steps are available to IT

References:

- [ARR 502 troubleshooting](https://learn.microsoft.com/en-us/troubleshoot/developer/webapps/iis/application-request-routing/troubleshooting-502-errors-in-arr)
- [ARR reverse proxy guidance](https://learn.microsoft.com/en-us/iis/extensions/url-rewrite-module/reverse-proxy-with-url-rewrite-v2-and-application-request-routing)
