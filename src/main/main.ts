import { app, BrowserWindow, clipboard, ipcMain, shell } from 'electron';
import path from 'node:path';
import { resolveLink } from './resolver';

function createWindow() {
  const win = new BrowserWindow({
    width: 760, height: 560, minWidth: 620, minHeight: 500,
    title: 'LinkDrop', backgroundColor: '#f5f5f5', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  if (app.isPackaged) win.loadFile(path.join(__dirname, '../renderer/index.html'));
  else win.loadURL('http://localhost:5173');
}

app.whenReady().then(() => {
  ipcMain.handle('linkdrop:resolve', async (_event, input: string) => resolveLink(input));
  ipcMain.handle('linkdrop:copy', (_event, value: string) => { clipboard.writeText(value); return true; });
  ipcMain.handle('linkdrop:open', async (_event, value: string) => {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Yalnızca HTTP ve HTTPS bağlantıları açılabilir.');
    await shell.openExternal(url.toString()); return true;
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
