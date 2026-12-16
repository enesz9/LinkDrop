
import {
  app,
  BrowserWindow,
  clipboard,
  ipcMain,
  shell,
  safeStorage
} from 'electron';

import path from 'node:path';
import fs from 'node:fs/promises';
import { resolveLink } from './resolver';

const keyFile = () =>
  path.join(app.getPath('userData'), 'api-key.dat');

const LINKVERTISE_DOMAINS = [
  'linkvertise.com',
  'link-to.net',
  'link-center.net',
  'up-to-down.net'
];

async function saveApiKey(key: string) {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows şifreleme sistemi kullanılamıyor.');
  }

  const value = key.trim();

  if (!value || value.length > 500) {
    throw new Error('Geçersiz API anahtarı.');
  }

  const encrypted = safeStorage.encryptString(value);
  await fs.writeFile(keyFile(), encrypted, { mode: 0o600 });

  return true;
}

async function getApiKey() {
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('Windows şifreleme sistemi kullanılamıyor.');
  }

  const encrypted = await fs.readFile(keyFile());
  return safeStorage.decryptString(encrypted);
}

async function hasApiKey() {
  try {
    await fs.access(keyFile());
    return true;
  } catch {
    return false;
  }
}

function isLinkvertise(host: string) {
  return LINKVERTISE_DOMAINS.some(
    domain => host === domain || host.endsWith('.' + domain)
  );
}

async function resolveWithProvider(raw: string) {
  let url: URL;

  try {
    url = new URL(raw.trim());
  } catch {
    return {
      ok: false,
      source: raw,
      message: 'Geçerli bir bağlantı gir.'
    };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');

  if (!isLinkvertise(host)) {
    return resolveLink(raw);
  }

  if (!['http:', 'https:'].includes(url.protocol)) {
    return {
      ok: false,
      source: raw,
      kind: 'ad-link' as const,
      message: 'Yalnızca HTTP ve HTTPS bağlantıları destekleniyor.'
    };
  }

  try {
    const apiKey = await getApiKey();

    const response = await fetch(
      'https://bypass-links.com/api/v1/bypass',
      {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          url: url.toString()
        }),
        signal: AbortSignal.timeout(20000)
      }
    );

    const data = await response.json() as {
      success?: boolean;
      direct?: string;
      message?: string;
      error?: string;
    };

    if (!response.ok || !data.success || !data.direct) {
      let message = data.message || data.error || 'API bağlantısı başarısız.';

      if (response.status === 401 || response.status === 403) {
        message = 'API anahtarı geçersiz veya yetkisiz.';
      } else if (response.status === 402) {
        message = 'API kullanım kredisi yetersiz.';
      } else if (response.status === 429) {
        message = 'API istek sınırına ulaşıldı. Biraz sonra tekrar dene.';
      }

      return {
        ok: false,
        source: raw,
        kind: 'ad-link' as const,
        message
      };
    }

    const destination = new URL(data.direct);

    if (
      !['http:', 'https:'].includes(destination.protocol) ||
      destination.username ||
      destination.password
    ) {
      throw new Error('API güvenli olmayan bir hedef adres döndürdü.');
    }

    return {
      ok: true,
      source: raw,
      destination: destination.toString(),
      hops: 1,
      kind: 'ad-link' as const,
      message: 'Linkvertise bağlantısı çözümlendi.'
    };
  } catch (error) {
    return {
      ok: false,
      source: raw,
      kind: 'ad-link' as const,
      message: error instanceof Error
        ? error.message
        : 'API bağlantısında bilinmeyen bir hata oluştu.'
    };
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 760,
    height: 560,
    minWidth: 620,
    minHeight: 500,
    title: 'LinkDrop',
    backgroundColor: '#f5f5f5',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  } else {
    win.loadURL('http://localhost:5173');
  }
}

app.whenReady().then(() => {
  ipcMain.handle('linkdrop:resolve', async (_event, input: string) =>
    resolveWithProvider(input)
  );

  ipcMain.handle('linkdrop:copy', (_event, value: string) => {
    clipboard.writeText(value);
    return true;
  });

  ipcMain.handle('linkdrop:open', async (_event, value: string) => {
    const url = new URL(value);

    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error('Yalnızca HTTP ve HTTPS bağlantıları açılabilir.');
    }

    await shell.openExternal(url.toString());
    return true;
  });

  ipcMain.handle('linkdrop:set-api-key', async (_event, key: string) =>
    saveApiKey(key)
  );

  ipcMain.handle('linkdrop:has-api-key', async () =>
    hasApiKey()
  );

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
