import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('ExtensionBridgeClient Unit Tests', () => {
  let listeners: Record<string, ((event: any) => void)[]> = {};
  let elements: Record<string, any> = {};
  let mockIframe: any;
  let ExtensionBridgeClient: any;
  let client: any;

  beforeEach(() => {
    listeners = {};
    elements = {};

    const mockStorage: Record<string, string> = {};
    (globalThis as any).localStorage = {
      getItem: vi.fn((k: string) => mockStorage[k] || null),
      setItem: vi.fn((k: string, v: string) => {
        mockStorage[k] = String(v);
      }),
      removeItem: vi.fn((k: string) => {
        delete mockStorage[k];
      }),
      clear: vi.fn(() => {
        for (const k of Object.keys(mockStorage)) delete mockStorage[k];
      }),
    };

    mockIframe = {
      id: '',
      src: '',
      style: {},
      tabIndex: 0,
      setAttribute: vi.fn(),
      contentWindow: {
        postMessage: vi.fn(),
      },
      remove: vi.fn(() => {
        delete elements['md-comments-extension-bridge'];
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    (globalThis as any).window = {
      location: {
        origin: 'https://docs.example.com',
        pathname: '/guides/quickstart.html',
        href: 'https://docs.example.com/guides/quickstart.html',
      },
      addEventListener: vi.fn((event: string, handler: (e: any) => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn((event: string, handler: (e: any) => void) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((h) => h !== handler);
        }
      }),
      postMessage: vi.fn((data: any) => {
        const event = { data, origin: 'chrome-extension://mjlhdjonjfcedkbpajkfeidfebefhkpp' };
        for (const handler of listeners['message'] || []) {
          handler(event);
        }
      }),
    };

    (globalThis as any).document = {
      readyState: 'loading',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      createElement: vi.fn((tag: string) => {
        if (tag === 'iframe') {
          return mockIframe;
        }
        return {
          style: {},
          setAttribute: vi.fn(),
          querySelector: vi.fn(() => null),
          querySelectorAll: vi.fn(() => []),
          appendChild: vi.fn(),
          remove: vi.fn(),
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        };
      }),
      getElementById: vi.fn((id: string) => elements[id] || null),
      body: {
        appendChild: vi.fn((el: any) => {
          if (el.id) elements[el.id] = el;
        }),
      },
    };

    // Load embed runtime script
    const runtimePath = path.resolve(__dirname, '../embed/src/runtime.js');
    const runtimeCode = fs.readFileSync(runtimePath, 'utf8');

    // Execute runtime in context
    const fn = new Function(runtimeCode);
    fn();

    ExtensionBridgeClient = (globalThis as any).window.ExtensionBridgeClient;
    expect(ExtensionBridgeClient).toBeDefined();
  });

  afterEach(() => {
    if (client) {
      client.destroy();
      client = null;
    }
    vi.restoreAllMocks();
  });

  it('initializes with default extension ID and creates hidden iframe', () => {
    client = new ExtensionBridgeClient();
    expect(client.extensionId).toBe('mjlhdjonjfcedkbpajkfeidfebefhkpp');

    client.ensureIframe();
    expect(mockIframe.id).toBe('md-comments-extension-bridge');
    expect(mockIframe.src).toBe('chrome-extension://mjlhdjonjfcedkbpajkfeidfebefhkpp/bridge.html');
    expect(mockIframe.tabIndex).toBe(-1);
    expect(mockIframe.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true');
  });

  it('supports custom extension ID for local development and test builds', () => {
    client = new ExtensionBridgeClient({ extensionId: 'custom-test-ext-id' });
    expect(client.extensionId).toBe('custom-test-ext-id');

    client.ensureIframe();
    expect(mockIframe.src).toBe('chrome-extension://custom-test-ext-id/bridge.html');
  });

  it('checkAvailability times out and resolves false when bridge is absent', async () => {
    client = new ExtensionBridgeClient();
    const available = await client.checkAvailability(20);
    expect(available).toBe(false);
  });

  it('checkAvailability resolves true when bridge responds to PING with PONG', async () => {
    client = new ExtensionBridgeClient();

    // Hook mock iframe postMessage to reply with PONG
    mockIframe.contentWindow.postMessage = vi.fn((msg: any) => {
      if (msg.target === 'MD_COMMENTS_EXTENSION_BRIDGE' && msg.action === 'PING') {
        const responseEvent = {
          data: {
            target: 'MD_COMMENTS_EMBED_RUNTIME',
            requestId: msg.requestId,
            action: 'PONG',
            success: true,
          },
          origin: 'chrome-extension://mjlhdjonjfcedkbpajkfeidfebefhkpp',
        };
        for (const handler of listeners['message'] || []) {
          handler(responseEvent);
        }
      }
    });

    const available = await client.checkAvailability(100);
    expect(available).toBe(true);
  });

  it('relays START_DEVICE_FLOW request and resolves response data', async () => {
    client = new ExtensionBridgeClient();

    mockIframe.contentWindow.postMessage = vi.fn((msg: any) => {
      if (msg.target === 'MD_COMMENTS_EXTENSION_BRIDGE' && msg.action === 'START_DEVICE_FLOW') {
        const responseEvent = {
          data: {
            target: 'MD_COMMENTS_EMBED_RUNTIME',
            requestId: msg.requestId,
            success: true,
            deviceCode: 'dev_mock_test_123',
            userCode: 'ABCD-9999',
            verificationUri: 'https://github.com/login/device',
          },
          origin: 'chrome-extension://mjlhdjonjfcedkbpajkfeidfebefhkpp',
        };
        for (const handler of listeners['message'] || []) {
          handler(responseEvent);
        }
      }
    });

    const result = await client.sendRequest('START_DEVICE_FLOW', { clientId: 'test-client' });
    expect(result.success).toBe(true);
    expect(result.deviceCode).toBe('dev_mock_test_123');
    expect(result.userCode).toBe('ABCD-9999');
  });

  it('rejects with error when bridge returns success: false', async () => {
    client = new ExtensionBridgeClient();

    mockIframe.contentWindow.postMessage = vi.fn((msg: any) => {
      const responseEvent = {
        data: {
          target: 'MD_COMMENTS_EMBED_RUNTIME',
          requestId: msg.requestId,
          success: false,
          error: 'Rate limit exceeded on device flow',
        },
        origin: 'chrome-extension://mjlhdjonjfcedkbpajkfeidfebefhkpp',
      };
      for (const handler of listeners['message'] || []) {
        handler(responseEvent);
      }
    });

    await expect(client.sendRequest('START_DEVICE_FLOW')).rejects.toThrow(
      'Rate limit exceeded on device flow'
    );
  });

  it('rejects when bridge request times out', async () => {
    client = new ExtensionBridgeClient();
    await expect(client.sendRequest('SLOW_ACTION', {}, 20)).rejects.toThrow(/timed out after 20ms/);
  });

  it('ignores messages from unrelated sources or with mismatched targets', () => {
    client = new ExtensionBridgeClient();
    client.ensureIframe();

    const rogueEvent = {
      data: { target: 'OTHER_TARGET', requestId: 'fake_req' },
      origin: 'https://evil.com',
    };
    for (const handler of listeners['message'] || []) {
      handler(rogueEvent);
    }

    expect(client.pendingRequests.size).toBe(0);
  });

  it('cleans up DOM and listeners upon destroy', () => {
    client = new ExtensionBridgeClient();
    client.ensureIframe();

    client.destroy();
    expect(mockIframe.remove).toHaveBeenCalled();
    expect(client.iframe).toBeNull();
    expect(client.isReady).toBe(false);
  });
});
