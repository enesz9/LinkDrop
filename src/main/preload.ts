
import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('linkdrop', {
  resolve: (url: string) =>
    ipcRenderer.invoke('linkdrop:resolve', url),

  copy: (value: string) =>
    ipcRenderer.invoke('linkdrop:copy', value),

  open: (value: string) =>
    ipcRenderer.invoke('linkdrop:open', value),

  setApiKey: (key: string) =>
    ipcRenderer.invoke('linkdrop:set-api-key', key),

  hasApiKey: () =>
    ipcRenderer.invoke('linkdrop:has-api-key')
});
