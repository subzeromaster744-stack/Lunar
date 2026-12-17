import * as A from './app.js';
import { initUI, newDocument } from './ui.js';
import { initAI } from './ai.js';

let me = { username: '', role: 'user', ai: {} };
try {
  const r = await fetch('/api/me');
  if (r.status === 401) location.replace('/login');
  else if (r.ok) me = await r.json();
} catch { /* offline: editor still works, AI does not */ }

initUI(me);
initAI(me);
newDocument(1600, 1000, '#ffffff');
A.setTool('brush');
A.toast('Arraste uma imagem para cá ou use Arquivo › Abrir');
