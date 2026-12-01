(function () {
  const store = window.DLChatStore;
  const $ = (s, r) => (r || document).querySelector(s);
  const loginView = $('#loginView');
  const appView = $('#appView');
  const listEl = $('#list');
  const detailEl = $('#detail');
  const who = $('#who');
  const out = $('#out');
  const loginNote = $('#loginNote');
  let filter = 'todos';
  let current = null;
  let items = [];

  const LABELS = {
    nuevo: 'Nuevo',
    'en-proceso': 'En proceso',
    cotizado: 'Cotizado',
    cerrado: 'Cerrado',
    traduccion: 'Traducción',
    interpretacion: 'Interpretación',
    mensaje: 'Mensaje',
    servicio: 'Servicio',
    para: 'Dirigido a',
    modo: 'Modalidad',
    par: 'Idiomas',
    tipo: 'Tipo de documento',
    perito: 'Traducción oficial / perito',
    volumen: 'Extensión',
    fecha: 'Fecha o plazo',
    duracion: 'Duración',
    sede: 'Lugar',
    mensaje: 'Mensaje',
    archivo: 'Archivo',
    nombre: 'Nombre',
    correo: 'Correo',
    telefono: 'Teléfono',
    kind: 'Tipo',
    det: 'Detalle'
  };
  const SKIP = { kind: 1, servicio: 1, archivo: 1 };

  function when(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Mexico_City' });
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  if (store && store.isDemo()) {
    const c = store.cfg();
    loginNote.insertAdjacentHTML('afterend',
      `<p class="bdj-note">Vista previa: los datos quedan solo en este navegador y no se envía correo de verdad. Usuario de prueba: <b>${esc(c.demoUser)}</b> · contraseña: <b>${esc(c.demoPass)}</b>. Cuando Lore conecte su cuenta de Google, las solicitudes llegarán a su bandeja real y a su correo.</p>`);
  }

  async function showApp() {
    loginView.hidden = true;
    appView.hidden = false;
    who.hidden = false; who.textContent = 'Lorena Lizama';
    out.hidden = false;
    await refresh();
  }

  async function refresh() {
    items = await store.list(filter);
    renderList();
    if (current) {
      const fresh = items.find(x => x.id === current.id) || await store.getInbox(current.id);
      if (fresh) renderDetail(fresh);
    }
  }

  function renderList() {
    if (!items.length) {
      listEl.innerHTML = '<p class="bdj-empty" style="padding:20px">No hay solicitudes en este estado.</p>';
      return;
    }
    listEl.innerHTML = items.map(it => {
      const name = (it.fields && it.fields.nombre) || 'Sin nombre';
      const kind = LABELS[it.kind] || it.kind;
      const on = current && current.id === it.id ? ' on' : '';
      return `<button type="button" class="bdj-item${on}" data-id="${esc(it.id)}"><b>${esc(name)}</b><small>${esc(kind)} · ${esc(when(it.updatedAt || it.createdAt))}</small><span class="bdj-pill ${esc(it.status)}">${esc(LABELS[it.status] || it.status)}</span></button>`;
    }).join('');
  }

  function fieldTable(it) {
    const f = it.fields || {};
    const rows = [];
    rows.push(`<tr><td>Tipo</td><td>${esc(LABELS[it.kind] || it.kind)}</td></tr>`);
    Object.keys(f).forEach(k => {
      if (!f[k] || SKIP[k] || k === 'kind') return;
      rows.push(`<tr><td>${esc(LABELS[k] || k)}</td><td>${esc(f[k])}</td></tr>`);
    });
    if (it.file && it.file.name) {
      const link = it.file.url ? `<a href="${esc(it.file.url)}" target="_blank" rel="noopener">${esc(it.file.name)}</a>` : esc(it.file.name);
      rows.push(`<tr><td>Archivo</td><td>${link}</td></tr>`);
    }
    return `<table class="bdj-fields">${rows.join('')}</table>`;
  }

  function thread(it) {
    const msgs = (it.messages || []).filter(m => m.role === 'agent' || m.role === 'visitor' || m.role === 'system');
    if (!msgs.length) return '<p class="bdj-empty">Aún no hay mensajes en el hilo.</p>';
    return `<div class="bdj-thread">${msgs.map(m =>
      `<div class="bdj-msg ${esc(m.role)}"><div>${esc(m.text)}</div><time>${esc(when(m.at))}</time></div>`
    ).join('')}</div>`;
  }

  function renderDetail(it) {
    current = it;
    const name = (it.fields && it.fields.nombre) || 'Solicitud';
    detailEl.innerHTML = `
      <h2>${esc(name)}</h2>
      <p class="bdj-meta">Llegó el ${esc(when(it.createdAt))} · última actividad ${esc(when(it.updatedAt))}</p>
      <div class="bdj-actions">
        <label>Estado
          <select class="bdj-select" id="st">
            <option value="nuevo">Nuevo</option>
            <option value="en-proceso">En proceso</option>
            <option value="cotizado">Cotizado</option>
            <option value="cerrado">Cerrado</option>
          </select>
        </label>
      </div>
      ${fieldTable(it)}
      <h3 style="font-family:var(--serif);font-weight:400;font-size:1.6rem;margin:0 0 12px">Conversación</h3>
      ${thread(it)}
      <form class="bdj-composer" id="replyForm">
        <label>Responder<textarea name="text" required placeholder="Tu respuesta llegará al correo del cliente y, si sigue en la página, al chat."></textarea></label>
        <button class="btn b1 dkb" type="submit"><span>Enviar respuesta</span></button>
        <p class="ferr" id="replyMsg" role="status"></p>
      </form>`;
    const sel = $('#st', detailEl);
    sel.value = it.status;
    sel.addEventListener('change', async () => {
      current = await store.setStatus(it.id, sel.value);
      await refresh();
    });
    $('#replyForm', detailEl).addEventListener('submit', async e => {
      e.preventDefault();
      const text = e.target.text.value.trim();
      const msg = $('#replyMsg', detailEl);
      if (!text) return;
      try {
        const res = await store.reply(it.id, text);
        const emailed = res && res.emailed;
        const demo = res && res.demo;
        current = res.item || (await store.getInbox(it.id));
        await refresh();
        const note = demo
          ? 'Respuesta guardada en la vista previa. En producción también se enviaría al correo del cliente.'
          : (emailed ? 'Respuesta enviada. También se mandó al correo del cliente.' : 'Respuesta enviada. Si el cliente sigue en el chat, la verá ahí. No había un correo válido para avisarle por email.');
        const el = $('#replyMsg');
        if (el) { el.textContent = note; el.classList.remove('ferr'); el.classList.add('bdj-ok'); }
      } catch (err) {
        msg.textContent = 'No se pudo enviar. Inténtalo de nuevo.';
      }
    });
    renderList();
  }

  listEl.addEventListener('click', async e => {
    const btn = e.target.closest('[data-id]');
    if (!btn) return;
    const it = items.find(x => x.id === btn.dataset.id) || await store.getInbox(btn.dataset.id);
    if (it) renderDetail(it);
  });

  document.querySelectorAll('.bdj-filters button').forEach(b => {
    b.addEventListener('click', async () => {
      document.querySelectorAll('.bdj-filters button').forEach(x => x.classList.toggle('on', x === b));
      filter = b.dataset.status;
      current = null;
      detailEl.innerHTML = '<p class="bdj-empty">Elige una solicitud para ver los datos y responder.</p>';
      await refresh();
    });
  });

  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const res = await store.login(fd.get('user'), fd.get('pass'));
    $('#loginErr').textContent = res.ok ? '' : (res.error || 'Datos incorrectos');
    if (res.ok) showApp();
  });

  out.addEventListener('click', () => {
    store.logout();
    current = null;
    appView.hidden = true;
    loginView.hidden = false;
    who.hidden = true; out.hidden = true;
  });

  store.session().then(ok => { if (ok) showApp(); });
})();
