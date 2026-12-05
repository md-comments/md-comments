---
id: 'INV-ABSOLUTE-ZERO-PROXY'
description: 'Authentication in embedded runtimes must never use any proxy servers, cloud relays, dev proxies, or proxy settings. Authentication is strictly handled via the browser extension bridge.'
enforcementMechanism: 'Static code analysis in tests/embed-security-hardening.test.ts and tests/embed-zero-proxy-audit.test.ts asserting zero banned proxy patterns.'
---

# Invariant: Absolute Zero Proxy

Authentication in embedded JavaScript environments must never use or offer any proxies—no third-party relays, no hosted proxies, no dev proxies, and no proxy configuration flags. All in-browser authentication calls are executed exclusively by the Markdown Comments browser extension background worker directly with GitHub OAuth endpoints, eliminating all proxies and CORS restrictions.
