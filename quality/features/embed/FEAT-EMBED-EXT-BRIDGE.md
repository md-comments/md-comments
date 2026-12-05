---
id: 'FEAT-EMBED-EXT-BRIDGE'
title: 'Zero-Proxy Extension Authentication Bridge for Embedded JavaScript'
category: 'embed'
interfaces:
  - 'embed-js'
  - 'chrome-extension'
flowId: 'FLOW-EMBED-EXT-BRIDGE'
dependsOn:
  - 'FEAT-AUTH-DEVICE'
  - 'FEAT-EMBED-RUNTIME'
implementedIn:
  - 'embed/src/runtime.js'
  - 'chrome-extension/src/bridge/bridge.ts'
  - 'chrome-extension/src/background.ts'
verifiedIn:
  - 'tests/embed-extension-bridge.test.ts'
  - 'tests/embed-zero-proxy-audit.test.ts'
  - 'tests/e2e/embed-zero-proxy-auth.spec.ts'
invariants:
  - 'INV-OAUTH-ONLY'
  - 'INV-ABSOLUTE-ZERO-PROXY'
minCoverage: 100
---

# Zero-Proxy Extension Authentication Bridge for Embedded JavaScript

## Overview

A secure, universal, and CORS-free in-browser authentication bridge between standalone embedded Markdown Comments runtimes (`@md-comments/embed`) and the Markdown Comments browser extension. Communicates across origins via a sandboxed `web_accessible_resources` hidden iframe bridge with zero intermediate proxy servers, zero proxy configuration parameters, and zero domain whitelists.

## User Journey (Gherkin Scenarios)

- Given an HTML documentation site with the embedded comments runtime loaded
- When an unauthenticated user opens the authentication modal
- And the Markdown Comments browser extension is installed
- Then the embed runtime detects the extension bridge and initiates direct GitHub OAuth Device Flow with zero proxy relays
- When the browser extension is not installed
- Then the modal renders a direct extension installation link and a GitHub discussion fallback link without offering or mentioning any proxy servers
