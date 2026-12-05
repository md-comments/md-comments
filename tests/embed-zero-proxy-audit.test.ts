import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Zero-Proxy Comprehensive Codebase Audit', () => {
  const ROOT_DIR = path.resolve(__dirname, '..');
  const DIRS_TO_SCAN = [
    path.join(ROOT_DIR, 'embed'),
    path.join(ROOT_DIR, 'chrome-extension/src'),
    path.join(ROOT_DIR, 'website'),
  ];

  const BANNED_PATTERNS = [
    'authProxyUrl',
    'md-comments-oauth',
    'vercel.app/api/device',
    'corsproxy.io',
    'proxy.cors.sh',
    '/api/md-comments/auth/device-code',
    '/api/md-comments/auth/access-token',
  ];

  function getAllFiles(dir: string, fileList: string[] = []): string[] {
    if (!fs.existsSync(dir)) return fileList;
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (
          entry.name === 'node_modules' ||
          entry.name === '.git' ||
          entry.name === 'dist' ||
          entry.name === '.cache'
        ) {
          continue;
        }
        getAllFiles(fullPath, fileList);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (['.js', '.ts', '.mjs', '.cjs', '.html', '.json', '.css'].includes(ext)) {
          fileList.push(fullPath);
        }
      }
    }
    return fileList;
  }

  it('INV-ABSOLUTE-ZERO-PROXY: confirms 0 banned proxy strings exist across embed, chrome-extension, and website', () => {
    const allFiles: string[] = [];
    for (const dir of DIRS_TO_SCAN) {
      getAllFiles(dir, allFiles);
    }

    expect(allFiles.length).toBeGreaterThan(10);

    const violations: { file: string; pattern: string; line: number }[] = [];

    for (const filePath of allFiles) {
      const content = fs.readFileSync(filePath, 'utf8');
      const lines = content.split('\n');

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const pattern of BANNED_PATTERNS) {
          if (line.includes(pattern)) {
            violations.push({
              file: path.relative(ROOT_DIR, filePath),
              pattern,
              line: i + 1,
            });
          }
        }
      }
    }

    expect(
      violations,
      `Found banned proxy patterns in codebase:\n${violations
        .map((v) => `  - ${v.file}:${v.line} matches "${v.pattern}"`)
        .join('\n')}`
    ).toEqual([]);
  });
});
