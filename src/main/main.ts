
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

const keyFile = () => path.join(app.getPath('userData'), 'api-key.dat');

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

async function hasApiKey() {
  try {
    await fs.access(keyFile());
    return true;
  } catch {
    return false;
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
    resolveLink(input)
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
