# IIS Auth Forwarding Diagnosis

## Summary

The current IIS + ARR + URL Rewrite approach for injecting `X-Forwarded-User` is not reliable for Windows-auth identity propagation.

## Evidence

- IIS Windows Authentication succeeds before proxying
- FREB and IIS logs show authenticated requests with:
  - `authenticationType="Negotiate"`
  - `remoteUserName="PAARLMEDIA\brettl"`
  - `userName="PAARLMEDIA\brettl"`
  - populated `cs-username`
- The Node diagnostic endpoint shows proxied requests reaching the app with:
  - `trustedProxySource=true`
  - `authorization="Negotiate present"`
  - `x-original-url` present
  - `x-arr-log-id` present
  - `x-forwarded-user=""`
  - auth failure reason `empty_forwarded_identity_from_proxy`
- Direct local backend requests succeed when `X-Forwarded-User: PAARLMEDIA\brettl` is injected manually

## Conclusion

The remaining fault is in IIS/ARR + URL Rewrite runtime header derivation, not in the Node auth logic.

## Preferred Direction

1. Use an IIS-hosted integration path for the app process, such as HttpPlatformHandler, iisnode, or an equivalent IIS-native hosting approach.
2. Keep ARR only for simple proxying, not for dynamic derivation of Windows-auth identity headers.

## Short Migration Sketch

- App:
  - keep `AUTH_MODE=iis`
  - keep loopback-only trust rules unless hosting topology changes
  - simplify forwarded-identity assumptions if IIS-native hosting provides a more direct auth integration surface
- Deployment:
  - move away from URL Rewrite server-variable to header derivation for Windows identity
  - either host Node under IIS-native integration or use ARR strictly as a transport proxy
  - re-validate `/api/me` and `/api/debug/auth-context` after the hosting change
