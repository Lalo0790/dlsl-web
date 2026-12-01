/* Almacén del asistente: demo (localStorage) o Google Apps Script. */
(function (w) {
  const KEY = 'dlsl-chat-v1';
  const SESSION = 'dlsl-inbox-session';
  const VISITOR = 'dlsl-visitor-id';

  function cfg() { return w.DL_CHAT_CONFIG || { mode: 'demo' }; }
  function uid(p) { return (p || 'id') + '-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function now() { return new Date().toISOString(); }
  function visitorId() {
    let id = sessionStorage.getItem(VISITOR);
    if (!id) { id = uid('vis'); sessionStorage.setItem(VISITOR, id); }
    return id;
  }
  function readAll() {
    try { return JSON.parse(localStorage.getItem(KEY) || '[]'); }
    catch (e) { return []; }
  }
  function writeAll(list) { localStorage.setItem(KEY, JSON.stringify(list)); }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  const demo = {
    async create(lead) {
      const list = readAll();
      const item = {
        id: uid('lead'),
        visitorId: visitorId(),
        createdAt: now(),
        updatedAt: now(),
        status: 'nuevo',
        lang: lead.lang || 'es',
        kind: lead.kind,
        fields: lead.fields || {},
        messages: lead.messages || [],
        file: lead.file || null
      };
      list.unshift(item);
      writeAll(list);
      return clone(item);
    },
    async visitorList() {
      const id = visitorId();
      return readAll().filter(x => x.visitorId === id).map(clone);
    },
    async get(id) {
      return clone(readAll().find(x => x.id === id) || null);
    },
    async visitorMessage(id, text, role) {
      const list = readAll();
      const item = list.find(x => x.id === id);
      if (!item) throw new Error('not found');
      item.messages.push({ role: role || 'visitor', text, at: now() });
      item.updatedAt = now();
      writeAll(list);
      return clone(item);
    },
    async login(user, pass) {
      const c = cfg();
      if (user === (c.demoUser || 'lore') && pass === (c.demoPass || 'dlsl-preview')) {
        const token = uid('ses');
        sessionStorage.setItem(SESSION, token);
        return { ok: true, token, name: 'Lorena' };
      }
      return { ok: false, error: 'Datos incorrectos' };
    },
    async session() { return !!sessionStorage.getItem(SESSION); },
    logout() { sessionStorage.removeItem(SESSION); },
    async list(status) {
      if (!sessionStorage.getItem(SESSION)) throw new Error('auth');
      let list = readAll();
      if (status && status !== 'todos') list = list.filter(x => x.status === status);
      return list.map(clone);
    },
    async reply(id, text) {
      if (!sessionStorage.getItem(SESSION)) throw new Error('auth');
      const list = readAll();
      const item = list.find(x => x.id === id);
      if (!item) throw new Error('not found');
      item.messages.push({ role: 'agent', text, at: now() });
      item.updatedAt = now();
      if (item.status === 'nuevo') item.status = 'en-proceso';
      writeAll(list);
      return { ok: true, item: clone(item), emailed: false, demo: true };
    },
    async setStatus(id, status) {
      if (!sessionStorage.getItem(SESSION)) throw new Error('auth');
      const list = readAll();
      const item = list.find(x => x.id === id);
      if (!item) throw new Error('not found');
      item.status = status;
      item.updatedAt = now();
      writeAll(list);
      return clone(item);
    }
  };

  async function scriptPost(payload) {
    const c = cfg();
    if (!c.appsScriptUrl) throw new Error('Falta la URL del Apps Script');
    const res = await fetch(c.appsScriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Error de red');
    return res.json();
  }

  const remote = {
    async create(lead) {
      const data = await scriptPost({ action: 'create', key: cfg().publicKey, visitorId: visitorId(), lead });
      if (!data.ok) throw new Error(data.error || 'No se pudo enviar');
      return data.item;
    },
    async visitorList() {
      const data = await scriptPost({ action: 'visitorList', visitorId: visitorId() });
      return data.items || [];
    },
    async get(id) {
      const data = await scriptPost({ action: 'getPublic', visitorId: visitorId(), id });
      return data.item || null;
    },
    async visitorMessage(id, text, role) {
      const data = await scriptPost({ action: 'visitorMessage', visitorId: visitorId(), id, text, role: role || 'visitor' });
      if (!data.ok) throw new Error(data.error || 'No se pudo enviar');
      return data.item;
    },
    async login(user, pass) {
      const data = await scriptPost({ action: 'login', user, pass });
      if (data.ok && data.token) sessionStorage.setItem(SESSION, data.token);
      return data;
    },
    async session() {
      const token = sessionStorage.getItem(SESSION);
      if (!token) return false;
      const data = await scriptPost({ action: 'session', token });
      if (!data.ok) { sessionStorage.removeItem(SESSION); return false; }
      return true;
    },
    logout() { sessionStorage.removeItem(SESSION); },
    async list(status) {
      const data = await scriptPost({ action: 'list', token: sessionStorage.getItem(SESSION), status });
      if (!data.ok) throw new Error('auth');
      return data.items || [];
    },
    async getInbox(id) {
      const data = await scriptPost({ action: 'get', token: sessionStorage.getItem(SESSION), id });
      return data.item || null;
    },
    async reply(id, text) {
      const data = await scriptPost({ action: 'reply', token: sessionStorage.getItem(SESSION), id, text });
      if (!data.ok) throw new Error(data.error || 'No se pudo responder');
      return data;
    },
    async setStatus(id, status) {
      const data = await scriptPost({ action: 'status', token: sessionStorage.getItem(SESSION), id, status });
      if (!data.ok) throw new Error(data.error || 'No se pudo actualizar');
      return data.item;
    }
  };

  function api() { return cfg().mode === 'apps-script' && cfg().appsScriptUrl ? remote : demo; }

  w.DLChatStore = {
    visitorId, cfg, isDemo() { return api() === demo; },
    create: (l) => api().create(l),
    visitorList: () => api().visitorList(),
    get: (id) => api().get(id),
    visitorMessage: (id, text, role) => api().visitorMessage(id, text, role),
    login: (u, p) => api().login(u, p),
    session: () => api().session(),
    logout: () => api().logout(),
    list: (s) => api().list(s),
    getInbox: (id) => (api().getInbox ? api().getInbox(id) : api().get(id)),
    reply: (id, text) => api().reply(id, text),
    setStatus: (id, s) => api().setStatus(id, s)
  };
})(window);
