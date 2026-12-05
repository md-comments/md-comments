import { test, expect } from '@playwright/test';
import path from 'path';
import { startStaticServer, type StaticServer } from './fixtures/staticServer.js';

const WEBSITE_DIR = path.resolve(process.cwd(), 'website');

test.describe('Absolute Zero-Proxy Authentication Bridge for Embedded Comments', () => {
  let server: StaticServer;

  test.beforeAll(async () => {
    server = await startStaticServer(WEBSITE_DIR);
  });

  test.afterAll(async () => {
    if (server) {
      await server.close();
    }
  });

  test('Scenario B (No Extension): Displays clean Install Extension or GitHub fallback with ZERO proxies', async ({
    page,
  }) => {
    const interceptedProxyRequests: string[] = [];

    // Monitor all outbound network requests from the page
    page.on('request', (req) => {
      const url = req.url();
      if (
        url.includes('vercel.app') ||
        url.includes('md-comments-oauth') ||
        url.includes('corsproxy.io') ||
        url.includes('proxy.cors.sh') ||
        url.includes('/api/md-comments/auth')
      ) {
        interceptedProxyRequests.push(url);
      }
    });

    // 1. Navigate to HTML demo page
    await page.goto(`${server.url}/demo-html/index.html`);
    await page.waitForLoadState('domcontentloaded');

    // 2. Open drawer and trigger sign in modal
    const fab = page.locator('.md-comments-fab-toggle');
    await expect(fab).toBeVisible({ timeout: 5000 });
    await fab.click();

    // Trigger auth modal from user action
    const signInBtn = page.locator('.md-comments-sign-in-btn, .login-prompt-btn').first();
    if (await signInBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await signInBtn.click();
    } else {
      // Evaluate show auth modal directly if button is nested
      await page.evaluate(() => {
        if ((window as any).AuthModal) {
          const modal = new (window as any).AuthModal();
          modal.show();
        }
      });
    }

    // 3. Wait for 500ms extension bridge ping timeout to transition to Scenario B fallback
    const modal = page.locator('.md-comments-auth-modal');
    await expect(modal).toBeVisible({ timeout: 5000 });

    const installLink = modal.locator('a[href*="chromewebstore.google.com"]');
    await expect(installLink).toBeVisible({ timeout: 3000 });
    await expect(installLink).toContainText('Add to Chrome / Edge / Safari');

    const githubLink = modal.locator('a.md-comments-btn-secondary');
    await expect(githubLink).toBeVisible();
    await expect(githubLink).toContainText('Open Discussion on GitHub');

    const authPanel = modal.locator('.md-comments-auth-panel');
    await expect(authPanel).toContainText('Comment directly on GitHub');

    // 4. Assert zero proxy text or inputs anywhere in the modal
    const modalText = await modal.innerText();
    expect(modalText).not.toContain('proxy');
    expect(modalText).not.toContain('Proxy');
    expect(modalText).not.toContain('Personal Access Token');
    expect(modalText).not.toContain('PAT');

    // 5. Assert zero network requests to any proxy endpoint
    expect(interceptedProxyRequests).toEqual([]);
  });

  test('Scenario A (Mock Bridge Active): Relays device flow via extension bridge with zero CORS proxies', async ({
    page,
  }) => {
    const interceptedProxyRequests: string[] = [];

    page.on('request', (req) => {
      const url = req.url();
      if (
        url.includes('vercel.app') ||
        url.includes('md-comments-oauth') ||
        url.includes('corsproxy.io') ||
        url.includes('proxy.cors.sh') ||
        url.includes('/api/md-comments/auth')
      ) {
        interceptedProxyRequests.push(url);
      }
    });

    // Intercept iframe creation before page loads to mock extension bridge window
    await page.addInitScript(() => {
      const origCreate = document.createElement.bind(document);
      document.createElement = function (tagName: string, options?: any) {
        const el = origCreate(tagName, options);
        if (tagName.toLowerCase() === 'iframe') {
          Object.defineProperty(el, 'contentWindow', {
            get: () => ({
              postMessage: (msg: any) => {
                if (!msg || msg.target !== 'MD_COMMENTS_EXTENSION_BRIDGE') return;

                if (msg.action === 'PING') {
                  window.postMessage(
                    {
                      target: 'MD_COMMENTS_EMBED_RUNTIME',
                      requestId: msg.requestId,
                      success: true,
                      action: 'PONG',
                      version: '1.4.8',
                    },
                    '*'
                  );
                } else if (msg.action === 'START_DEVICE_FLOW') {
                  window.postMessage(
                    {
                      target: 'MD_COMMENTS_EMBED_RUNTIME',
                      requestId: msg.requestId,
                      success: true,
                      deviceCode: 'mock-device-code-abc',
                      userCode: 'SAFE-ZERO',
                      verificationUri: 'https://github.com/login/device',
                      interval: 5,
                    },
                    '*'
                  );
                }
              },
            }),
            configurable: true,
          });
        }
        return el;
      };
    });

    await page.goto(`${server.url}/demo-html/index.html`);
    await page.waitForLoadState('domcontentloaded');

    // Trigger AuthModal
    await page.evaluate(() => {
      if ((window as any).AuthModal) {
        const modal = new (window as any).AuthModal();
        modal.show();
      }
    });

    // Verify modal receives extension device code
    const modal = page.locator('.md-comments-auth-modal');
    await expect(modal).toBeVisible({ timeout: 5000 });

    const codeEl = modal.locator('.md-comments-user-code');
    await expect(codeEl).toBeVisible({ timeout: 5000 });
    await expect(codeEl).toHaveText('SAFE-ZERO');

    const verifyBtn = modal.locator('.md-comments-btn-verify');
    await expect(verifyBtn).toBeEnabled();

    // Verify Zero Proxy badge
    const badge = modal.locator('.md-comments-auth-panel');
    await expect(badge).toContainText('Connected via Markdown Comments Extension (Zero Proxy)');

    // Assert zero requests made to any proxy
    expect(interceptedProxyRequests).toEqual([]);
  });
});
