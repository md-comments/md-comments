/**
 * Markdown Comments Browser Extension Auth Bridge.
 * Loaded inside a hidden iframe (web_accessible_resources) to relay
 * GitHub OAuth requests directly between embed web pages and the extension background worker.
 * Operates with ZERO CORS proxies and ZERO hardcoded domain whitelists.
 */

window.addEventListener('message', (event: MessageEvent) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.target !== 'MD_COMMENTS_EXTENSION_BRIDGE') return;

  const { requestId, action, payload } = data;
  if (!requestId || !action) return;

  const targetOrigin: string = event.origin === 'null' ? '*' : event.origin;

  const reply = (message: Record<string, unknown>) => {
    if (event.source && 'postMessage' in event.source) {
      (event.source as Window).postMessage(message, targetOrigin);
    }
  };

  // 1. Instant Ping/Pong liveness handshake
  if (action === 'PING') {
    const version =
      typeof chrome !== 'undefined' && chrome.runtime?.getManifest
        ? chrome.runtime.getManifest()?.version || '1.0.0'
        : '1.0.0';

    reply({
      target: 'MD_COMMENTS_EMBED_RUNTIME',
      requestId,
      success: true,
      action: 'PONG',
      version,
    });
    return;
  }

  // 2. Relay request to background service worker
  try {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      reply({
        target: 'MD_COMMENTS_EMBED_RUNTIME',
        requestId,
        success: false,
        error: 'Extension runtime messaging unavailable',
      });
      return;
    }

    chrome.runtime.sendMessage(
      {
        type: action,
        ...(payload || {}),
      },
      (response: Record<string, unknown> | undefined) => {
        const lastErr = chrome.runtime.lastError;
        if (lastErr) {
          reply({
            target: 'MD_COMMENTS_EMBED_RUNTIME',
            requestId,
            success: false,
            error: lastErr.message || 'Extension runtime error',
          });
          return;
        }

        reply({
          target: 'MD_COMMENTS_EMBED_RUNTIME',
          requestId,
          ...(response || {}),
        });
      }
    );
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    reply({
      target: 'MD_COMMENTS_EMBED_RUNTIME',
      requestId,
      success: false,
      error: errorMsg,
    });
  }
});

// Broadcast BRIDGE_READY event upon script execution
try {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(
      {
        target: 'MD_COMMENTS_EMBED_RUNTIME',
        action: 'BRIDGE_READY',
      },
      '*'
    );
  }
} catch {
  // Ignore cross-origin broadcast restrictions
}
