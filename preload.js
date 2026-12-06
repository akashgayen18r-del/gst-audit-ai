// Bridge between the audit page and the main process. Exposes only these calls.
const { contextBridge, ipcRenderer } = require('electron');
let seq = 0;
const listeners = new Map();
ipcRenderer.on('ai:delta', (_e, { id, text }) => { const f = listeners.get(id); if (f) f(text); });
contextBridge.exposeInMainWorld('gstDesktop', {
  ai: {
    status: () => ipcRenderer.invoke('ai:status'),
    setKey: (key) => ipcRenderer.invoke('ai:setKey', key),
    clearKey: () => ipcRenderer.invoke('ai:clearKey'),
    test: () => ipcRenderer.invoke('ai:test'),
    run: async (req, onText) => {
      const id = ++seq;
      if (onText) listeners.set(id, onText);
      try { return await ipcRenderer.invoke('ai:run', { ...req, id, stream: !!onText }); }
      finally { listeners.delete(id); }
    },
  },
  save: (filename, data) => ipcRenderer.invoke('file:save', { filename, data }),
});
