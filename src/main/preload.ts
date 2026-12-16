import { contextBridge, ipcRenderer } from 'electron';
contextBridge.exposeInMainWorld('linkdrop', {
  resolve: (url: string) => ipcRenderer.invoke('linkdrop:resolve', url),
  copy: (value: string) => ipcRenderer.invoke('linkdrop:copy', value),
  open: (value: string) => ipcRenderer.invoke('linkdrop:open', value)
});
