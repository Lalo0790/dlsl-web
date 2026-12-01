/* DL Servicios Lingüísticos — asistente de cotización en la página. */
(function () {
  const cfg = () => window.DL_CHAT_CONFIG || {};
  const EN = () => document.documentElement.lang === 'en';
  const t = (es, en) => EN() ? en : es;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = s => esc(s).replace(/\*(.+?)\*/g, '<b>$1</b>');
  const nowTime = () => new Date().toLocaleTimeString(EN() ? 'en-US' : 'es-MX', { hour: 'numeric', minute: '2-digit' });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const LOGO = (document.querySelector('meta[name=dl-mark]') || {}).content || 'assets/fav-180.png';
  const WA = () => cfg().waNumber || '525591850449';
  const PRIV = 'aviso-de-privacidad/';
  const MAX_FILE = 5 * 1024 * 1024;
  const TYPES = /\.(pdf|docx?|txt|jpe?g|png)$/i;
  const MIME = /^(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|text\/plain|image\/(jpeg|png))$/;

  const SVG = {
    back: '<svg viewBox="0 0 24 24"><path d="M15 5 8 12l7 7"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 13.66-5.66L20 8"/><path d="M20 4v4h-4"/><path d="M20 12a8 8 0 0 1-13.66 5.66L4 16"/><path d="M4 20v-4h4"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
    clip: '<svg viewBox="0 0 24 24"><path d="M21 12.5V17a5 5 0 0 1-10 0V7a3 3 0 1 1 6 0v9.5a1.5 1.5 0 0 1-3 0V8"/></svg>',
    chat: '<svg viewBox="0 0 24 24"><path d="M5 6.5A2.5 2.5 0 0 1 7.5 4h9A2.5 2.5 0 0 1 19 6.5v7A2.5 2.5 0 0 1 16.5 16H9l-4 3.2V6.5z"/></svg>'
  };

  function officeOpen() {
    const o = cfg().office || { tz: 'America/Mexico_City', days: [1, 2, 3, 4, 5], start: '09:00', end: '18:00' };
    const fmtP = new Intl.DateTimeFormat('en-GB', { timeZone: o.tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    const parts = fmtP.formatToParts(new Date());
    const get = typ => (parts.find(p => p.type === typ) || {}).value;
    const map = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 0 };
    const day = map[get('weekday')] ?? new Date().getDay();
    const hhmm = get('hour') + ':' + get('minute');
    return (o.days || [1, 2, 3, 4, 5]).indexOf(day) >= 0 && hhmm >= o.start && hhmm < o.end;
  }

  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v); }
  function validPhone(v) {
    const d = String(v).replace(/[^\d+]/g, '');
    if (/^\+?\d{8,15}$/.test(d)) return true;
    const mx = d.replace(/^\+?52/, '');
    return /^\d{10}$/.test(mx);
  }
  function parseDateish(v) {
    const s = String(v).trim();
    const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) {
      const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      const d = new Date(y, Number(m[2]) - 1, Number(m[1]));
      if (!isNaN(d) && d.getDate() === Number(m[1])) return d;
    }
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    return null;
  }
  function isPastDate(v) {
    const d = parseDateish(v);
    if (!d) return false;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return d < today;
  }

  function Chat(host, opts) {
    this.host = host; this.opts = opts || {}; this.build(); this.reset(true);
  }
  Chat.prototype.build = function () {
    const h = this.host; h.classList.add('dlc');
    h.innerHTML = `<div class="dlc-top">${this.opts.back ? `<button class="bk" type="button" aria-label="${t('Cerrar','Close')}">${SVG.back}</button>` : ''}
      <div class="dlc-av"><img src="${LOGO}" alt=""></div>
      <div class="dlc-id"><b>DL Servicios Lingüísticos</b><small class="st"></small></div>
      <div class="dlc-ic"><button class="rs" type="button" aria-label="${t('Reiniciar conversación','Restart conversation')}">${SVG.reset}</button></div></div>
      <div class="dlc-body" role="log" aria-live="polite"></div>
      <div class="dlc-hint"></div>
      <form class="dlc-bar">
        <label class="dlc-in">
          <button class="dlc-attach" type="button" hidden aria-label="${t('Adjuntar archivo','Attach a file')}">${SVG.clip}<input type="file" accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"></button>
          <input type="text" autocomplete="off" enterkeyhint="send" aria-label="${t('Mensaje','Message')}" placeholder="${t('Escribe tu respuesta','Type your reply')}">
        </label>
        <button class="dlc-send" type="submit" aria-label="${t('Enviar','Send')}">${SVG.send}</button>
      </form>`;
    this.body = h.querySelector('.dlc-body');
    this.st = h.querySelector('.st');
    this.inp = h.querySelector('.dlc-in input[type=text]');
    this.hint = h.querySelector('.dlc-hint');
    this.attachBtn = h.querySelector('.dlc-attach');
    this.fileInp = h.querySelector('input[type=file]');
    h.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const v = this.inp.value.trim();
      if (!v) return;
      this.inp.value = '';
      this.typed(v);
    });
    h.querySelector('.rs').addEventListener('click', () => { this.reset(); this.start(); });
    if (this.opts.back) h.querySelector('.bk').addEventListener('click', () => this.opts.back());
    this.attachBtn.addEventListener('click', e => {
      if (e.target !== this.fileInp) this.fileInp.click();
    });
    this.fileInp.addEventListener('change', () => {
      const f = this.fileInp.files && this.fileInp.files[0];
      this.fileInp.value = '';
      if (f) this.handleFile(f);
    });
    this.setStatus();
  };
  Chat.prototype.refreshCopy = function () {
    if (this.inp) {
      this.inp.placeholder = t('Escribe tu respuesta', 'Type your reply');
      this.inp.setAttribute('aria-label', t('Mensaje', 'Message'));
    }
    const rs = this.host.querySelector('.rs');
    if (rs) rs.setAttribute('aria-label', t('Reiniciar conversación', 'Restart conversation'));
    const bk = this.host.querySelector('.bk');
    if (bk) bk.setAttribute('aria-label', t('Cerrar', 'Close'));
    const send = this.host.querySelector('.dlc-send');
    if (send) send.setAttribute('aria-label', t('Enviar', 'Send'));
    if (this.attachBtn) this.attachBtn.setAttribute('aria-label', t('Adjuntar archivo', 'Attach a file'));
  };
  Chat.prototype.setStatus = function () {
    this.refreshCopy();
    if (!this.st) return;
    this.st.textContent = officeOpen()
      ? t('En horario de oficina', 'Within office hours')
      : t('Fuera de horario · 9:00–18:00', 'Outside hours · 9:00 am–6:00 pm');
  };
  Chat.prototype.reset = function () {
    this.gen = (this.gen || 0) + 1;
    this.q = Promise.resolve();
    this.wait = null;
    this.fileWait = false;
    this.d = {};
    this.last = null;
    this.started = false;
    this.leadId = null;
    this.seenAgent = 0;
    if (this.pollTimer) { clearInterval(this.pollTimer); this.pollTimer = null; }
    if (this.body) this.body.innerHTML = '';
    this.setAttach(false);
    this.setStatus();
  };
  Chat.prototype.setAttach = function (on) {
    this.fileWait = !!on;
    if (this.attachBtn) this.attachBtn.hidden = !on;
  };
  Chat.prototype.scroll = function () { this.body.scrollTop = this.body.scrollHeight; };
  Chat.prototype.day = function () {
    if (this.body.querySelector('.dlc-day')) return;
    const d = document.createElement('div');
    d.className = 'dlc-day';
    d.innerHTML = '<span>' + esc(new Date().toLocaleDateString(EN() ? 'en-US' : 'es-MX', { weekday: 'long', day: 'numeric', month: 'long' })) + '</span>';
    this.body.appendChild(d);
  };
  Chat.prototype.bubble = function (html, who) {
    this.day();
    const m = document.createElement('div');
    const first = !this.last || this.last !== who;
    m.className = 'm ' + (who === 'out' ? 'out' : 'in') + (first ? ' first' : '');
    m.innerHTML = `<div class="bb2">${html}<span class="meta">${esc(nowTime())}</span></div>`;
    this.body.appendChild(m);
    this.last = who;
    this.scroll();
    return m;
  };
  Chat.prototype.say = function (text, buttons, opts) {
    const g = this.gen;
    const o = opts || {};
    this.q = this.q.then(async () => {
      if (g !== this.gen) return;
      if (!o.skipType) {
        const typ = document.createElement('div');
        typ.className = 'm in first typing';
        typ.innerHTML = '<div class="bb2"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></div>';
        this.body.appendChild(typ); this.scroll();
        await sleep(o.pause || 550);
        typ.remove();
        if (g !== this.gen) return;
      }
      this.bubble(fmt(text), 'in');
      if (buttons && buttons.length) this.buttons(buttons, o.grid);
    });
    return this;
  };
  Chat.prototype.echo = function (text) { this.bubble(fmt(text), 'out'); };
  Chat.prototype.sys = function (text, cls) {
    const g = this.gen;
    this.q = this.q.then(async () => {
      if (g !== this.gen) return;
      const s = document.createElement('div');
      s.className = 'dlc-sys' + (cls ? ' ' + cls : '');
      s.innerHTML = fmt(text);
      this.body.appendChild(s); this.scroll();
    });
  };
  Chat.prototype.buttons = function (items, grid) {
    const wrap = document.createElement('div');
    wrap.className = 'btns' + (grid ? ' grid' : '');
    items.forEach(([label, fn]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.addEventListener('click', () => {
        if (wrap.classList.contains('used')) return;
        wrap.classList.add('used');
        b.classList.add('pick');
        this.echo(label);
        fn.call(this);
      });
      wrap.appendChild(b);
    });
    this.body.appendChild(wrap);
    this.last = null;
    this.scroll();
  };
  Chat.prototype.ask = function (prompt, ok, buttons) {
    this.say(prompt, buttons);
    this.wait = val => {
      this.wait = null;
      ok.call(this, val);
    };
  };
  Chat.prototype.typed = function (v) {
    this.echo(v);
    if (this.wait) return this.wait(v);
    const n = v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    if (/^(menu|inicio|empezar|start|main menu)\b/.test(n)) return this.menu();
    if (/(interpret|simultane|consecutiv|congreso|evento|junta|conference|meeting)/.test(n)) return this.interp();
    if (/(traduc|translat|documento|contrato|manual)/.test(n)) return this.trad();
    if (/(pregunt|faq|horario|idioma|perito|experiencia|quien|quién|about)/.test(n)) return this.faq();
    if (/(hablar|persona|lorena|guillermo|humano|human|agent)/.test(n)) return this.human();
    this.say(t(
      'No estoy seguro de haber entendido. Elige una opción o escribe *traducción*, *interpretación*, *preguntas* o *hablar con una persona*. También puedes escribirnos por WhatsApp.',
      'I’m not sure I understood. Pick an option, or type *translation*, *interpreting*, *questions* or *talk to a person*. You can also reach us on WhatsApp.'
    ), this.mainBtns().concat([[t('Abrir WhatsApp', 'Open WhatsApp'), () => this.waBtn('human')]]));
  };
  Chat.prototype.mainBtns = function () {
    return [
      [t('Cotizar traducción', 'Translation quote'), this.trad],
      [t('Cotizar interpretación', 'Interpreting quote'), this.interp],
      [t('Preguntas frecuentes', 'Frequently asked questions'), this.faq],
      [t('Hablar con Lorena o Guillermo', 'Talk to Lorena or Guillermo'), this.human]
    ];
  };
  Chat.prototype.start = function () {
    if (this.started) return;
    this.started = true;
    this.menu(true);
  };
  Chat.prototype.menu = function (first) {
    this.d = {};
    this.setAttach(false);
    const hours = officeOpen()
      ? t('Estamos en horario de oficina (lunes a viernes, 9:00 a 18:00, Ciudad de México).', 'We are within office hours (Monday to Friday, 9:00 am to 6:00 pm, Mexico City).')
      : t('Ahora estamos fuera de horario. Puedes dejar tu solicitud y la atendemos de lunes a viernes, de 9:00 a 18:00, Ciudad de México.', 'We are currently outside office hours. You can leave your request and we will handle it Monday to Friday, 9:00 am to 6:00 pm, Mexico City time.');
    if (first) {
      this.say(t(
        'Hola, soy el asistente de DL Servicios Lingüísticos. Te ayudo a armar una solicitud de cotización, resolver dudas o dejarle un mensaje a Lorena o a Guillermo.\n\n' + hours + '\n\n¿Qué necesitas?',
        'Hello, I am the assistant for DL Servicios Lingüísticos. I can help you put together a quote request, answer a few questions, or leave a message for Lorena or Guillermo.\n\n' + hours + '\n\nWhat do you need?'
      ), this.mainBtns());
    } else {
      this.say(t('¿En qué más te puedo ayudar?', 'What else can I help you with?'), this.mainBtns());
    }
  };

  /* ---- traducción ---- */
  Chat.prototype.trad = function () {
    this.d = { kind: 'traduccion', servicio: t('Traducción', 'Translation') };
    this.ask(t('¿De qué idioma a qué idioma? Nuestro par principal es español-inglés. También hemos trabajado con árabe, hebreo, japonés, francés, portugués, alemán, italiano y ruso, y buscamos lingüistas para otros pares.',
      'From which language into which? Our main pair is Spanish–English. We have also worked with Arabic, Hebrew, Japanese, French, Portuguese, German, Italian and Russian, and we look for linguists for other pairs.'),
      v => { this.d.par = v.slice(0, 80); this.tradTipo(); },
      [
        [t('Español → Inglés', 'Spanish → English'), function () { this.wait = null; this.d.par = t('Español → Inglés', 'Spanish → English'); this.tradTipo(); }],
        [t('Inglés → Español', 'English → Spanish'), function () { this.wait = null; this.d.par = t('Inglés → Español', 'English → Spanish'); this.tradTipo(); }],
        [t('Otro par', 'Another pair'), function () { this.wait = null; this.ask(t('Escríbeme el par, por ejemplo: *francés → español*.', 'Type the pair, for example: *French → Spanish*.'), v => { this.d.par = v.slice(0, 80); this.tradTipo(); }); }]
      ]);
  };
  Chat.prototype.tradTipo = function () {
    const set = v => { this.d.tipo = v; this.tradPerito(); };
    this.say(t('¿Qué tipo de documento es?', 'What type of document is it?'), [
      [t('Comercial', 'Commercial'), function () { set(t('Comercial', 'Commercial')); }],
      [t('Legal', 'Legal'), function () { set(t('Legal', 'Legal')); }],
      [t('Técnico', 'Technical'), function () { set(t('Técnico', 'Technical')); }],
      [t('Académico', 'Academic'), function () { set(t('Académico', 'Academic')); }],
      [t('Personal / para trámite', 'Personal / for a procedure'), function () { set(t('Personal / para trámite', 'Personal / for a procedure')); }],
      [t('Otro', 'Other'), function () { this.ask(t('Cuéntame de qué se trata el documento.', 'Tell me what the document is about.'), v => set(v.slice(0, 80))); }]
    ]);
  };
  Chat.prototype.tradPerito = function () {
    this.say(t('¿Necesitas traducción oficial con traductor perito?', 'Do you need an official certified translation with a court-certified translator (perito)?'), [
      [t('Sí, con perito', 'Yes, certified / perito'), function () { this.d.perito = t('Sí', 'Yes'); this.tradVol(); }],
      [t('No, traducción simple', 'No, a regular translation'), function () { this.d.perito = t('No', 'No'); this.tradVol(); }],
      [t('No lo sé', 'I’m not sure'), function () { this.d.perito = t('Por confirmar', 'To be confirmed'); this.say(t('Sin problema. Si el trámite lo pide, se la hacemos con traductor perito y te confirmamos el formato de entrega.', 'No problem. If the procedure requires it, we do it with a court-certified translator and confirm the delivery format.')); this.tradVol(); }]
    ]);
  };
  Chat.prototype.tradVol = function () {
    this.ask(t('¿De qué extensión es? Puedes decir el número de páginas o de palabras, por ejemplo *12 páginas* o *3 000 palabras*.',
      'How long is it? You can give the number of pages or words, for example *12 pages* or *3,000 words*.'), v => {
      if (!/[0-9]/.test(v) && !/(pag|hoja|word|palabr|cuartill)/i.test(v)) {
        this.say(t('Necesito una cifra aproximada de páginas o de palabras para cotizar bien.', 'I need an approximate number of pages or words to quote accurately.'));
        return this.tradVol();
      }
      this.d.volumen = v.slice(0, 60);
      this.tradFecha();
    });
  };
  Chat.prototype.tradFecha = function () {
    this.ask(t('¿Para cuándo la necesitas? Una fecha (por ejemplo *15/12/2026*) o un plazo (*esta semana*, *urgente*).',
      'When do you need it? A date (for example *15/12/2026*) or a timeframe (*this week*, *urgent*).'), v => {
      if (isPastDate(v)) {
        this.say(t('Esa fecha ya pasó. Indica un día de hoy en adelante, o un plazo como *esta semana*.', 'That date is in the past. Please give today or a later date, or a timeframe such as *this week*.'));
        return this.tradFecha();
      }
      this.d.fecha = v.slice(0, 80);
      this.fileStep();
    });
  };

  /* ---- interpretación ---- */
  Chat.prototype.interp = function () {
    this.d = { kind: 'interpretacion', servicio: t('Interpretación', 'Interpreting') };
    this.say(t('¿Qué modalidad necesitas?\n\n*Simultánea:* el intérprete habla al mismo tiempo, habitual en congresos.\n*Consecutiva:* el orador hace pausas.\n*Remota:* por videollamada.',
      'Which mode do you need?\n\n*Simultaneous:* the interpreter speaks at the same time, usual at conferences.\n*Consecutive:* the speaker pauses.\n*Remote:* by video call.'), [
      [t('Simultánea', 'Simultaneous'), function () { this.d.modo = t('Simultánea', 'Simultaneous'); this.interpLang(); }],
      [t('Consecutiva', 'Consecutive'), function () { this.d.modo = t('Consecutiva', 'Consecutive'); this.interpLang(); }],
      [t('Remota', 'Remote'), function () { this.d.modo = t('Remota', 'Remote'); this.interpLang(); }],
      [t('No sé cuál me conviene', 'I’m not sure which I need'), function () { this.d.modo = t('Por definir', 'To be defined'); this.say(t('Guillermo puede recomendarte la modalidad según el evento. Seguimos con los datos y lo vemos en la cotización.', 'Guillermo can recommend the best mode for the event. We’ll take the details now and cover it in the quote.')); this.interpLang(); }]
    ]);
  };
  Chat.prototype.interpLang = function () {
    this.ask(t('¿Qué idiomas se van a usar? Por ejemplo *español e inglés*.', 'Which languages will be used? For example *Spanish and English*.'), v => {
      this.d.par = v.slice(0, 80);
      this.interpFecha();
    }, [
      [t('Español e inglés', 'Spanish and English'), function () { this.wait = null; this.d.par = t('Español e inglés', 'Spanish and English'); this.interpFecha(); }]
    ]);
  };
  Chat.prototype.interpFecha = function () {
    this.ask(t('¿Qué día es el evento? (por ejemplo *20/01/2027*).', 'What is the date of the event? (for example *20/01/2027*).'), v => {
      if (isPastDate(v)) {
        this.say(t('Esa fecha ya pasó. Indica el día del evento.', 'That date is in the past. Please give the event date.'));
        return this.interpFecha();
      }
      this.d.fecha = v.slice(0, 80);
      this.ask(t('¿Cuánto dura, aproximadamente? (por ejemplo *3 horas* o *de 9:00 a 14:00*).', 'How long will it last, approximately? (for example *3 hours* or *from 9:00 am to 2:00 pm*).'), v2 => {
        this.d.duracion = v2.slice(0, 80);
        this.ask(t('¿Dónde es? Una sede en la Ciudad de México, otra ciudad, o *videollamada*.', 'Where is it? A venue in Mexico City, another city, or *video call*.'), v3 => {
          this.d.sede = v3.slice(0, 120);
          this.contact();
        });
      });
    });
  };

  /* ---- archivo y contacto ---- */
  Chat.prototype.fileStep = function () {
    this.setAttach(true);
    this.ask(t('Si tienes el documento, puedes adjuntarlo ahora (PDF, Word o imagen, hasta 5 MB). También puedes continuar y enviarlo después.',
      'If you have the document, you can attach it now (PDF, Word or an image, up to 5 MB). You can also continue and send it later.'),
      v => {
        if (/despues|later|omit|no|skip/i.test(v) || v.length < 40) {
          this.d.archivo = this.d.archivo || t('Lo envío después', 'Will send it later');
          this.setAttach(false);
          this.contact();
        } else {
          this.d.det = v.slice(0, 300);
          this.setAttach(false);
          this.contact();
        }
      },
      [[t('Continuar sin archivo', 'Continue without a file'), function () { this.wait = null; this.setAttach(false); this.d.archivo = t('Lo envío después', 'Will send it later'); this.contact(); }]]
    );
  };
  Chat.prototype.handleFile = function (file) {
    if (!this.fileWait) return;
    if (file.size > MAX_FILE || !(TYPES.test(file.name) || MIME.test(file.type))) {
      this.sys(t('El archivo debe ser PDF, Word o imagen (JPG o PNG) y no pesar más de 5 MB.', 'The file must be a PDF, Word document or image (JPG or PNG) and no larger than 5 MB.'), 'err');
      return;
    }
    const ext = (file.name.split('.').pop() || 'DOC').toUpperCase();
    const reader = new FileReader();
    reader.onload = () => {
      const data = reader.result;
      const keepData = typeof data === 'string' && data.length < 1.2e6;
      this.filePayload = { name: file.name, type: file.type, size: file.size, data: keepData ? data : '' };
      this.d.archivo = file.name;
      this.echoFile(file.name, ext, file.size);
      this.wait = null;
      this.setAttach(false);
      this.contact();
    };
    reader.readAsDataURL(file);
  };
  Chat.prototype.echoFile = function (name, ext, size) {
    const kb = size < 1024 * 1024 ? Math.max(1, Math.round(size / 1024)) + ' KB' : (size / 1048576).toFixed(1) + ' MB';
    this.bubble(`<div class="file"><i>${esc(ext.slice(0, 4))}</i><div>${esc(name)}<small>${esc(kb)}</small></div></div>`, 'out');
  };
  Chat.prototype.contact = function () {
    this.ask(t('¿A nombre de quién preparamos la cotización?', 'Who should we address the quote to?'), v => {
      const name = v.replace(/^(soy|me llamo|mi nombre es|i am|i'm|my name is)\s+/i, '').trim().slice(0, 80);
      if (name.length < 2) {
        this.say(t('Necesito un nombre para la cotización.', 'I need a name for the quote.'));
        return this.contact();
      }
      this.d.nombre = name;
      this.ask(t(`Gracias, *${name.split(' ')[0]}*. ¿Cuál es tu correo? Ahí te enviamos la cotización formal.`,
        `Thank you, *${name.split(' ')[0]}*. What is your email? We will send the formal quote there.`), v2 => {
        if (!validEmail(v2)) {
          this.say(t('Ese correo no parece válido. Escríbelo de nuevo, por favor.', 'That email does not look valid. Please type it again.'));
          return this.contactEmail();
        }
        this.d.correo = v2.trim();
        this.contactPhone();
      });
    });
  };
  Chat.prototype.contactEmail = function () {
    this.wait = v2 => {
      this.wait = null;
      if (!validEmail(v2)) {
        this.say(t('Ese correo no parece válido. Escríbelo de nuevo, por ejemplo *nombre@empresa.com*.', 'That email does not look valid. Please type it again, for example *name@company.com*.'));
        return this.contactEmail();
      }
      this.d.correo = v2.trim();
      this.contactPhone();
    };
  };
  Chat.prototype.contactPhone = function () {
    this.ask(t('¿Y un teléfono de contacto, con lada?', 'And a contact phone number, including the area code?'), v => {
      if (!validPhone(v)) {
        this.say(t('Necesito un número válido, a 10 dígitos en México o con clave de país.', 'I need a valid number: 10 digits in Mexico, or with a country code.'));
        return this.contactPhone();
      }
      this.d.telefono = v.trim();
      this.summary();
    });
  };

  /* ---- FAQ y hablar con una persona ---- */
  Chat.prototype.faq = function () {
    this.say(t('¿Sobre qué quieres saber?', 'What would you like to know?'), [
      [t('Quiénes son y desde cuándo', 'Who they are and since when'), function () { this.faqAnswer('who'); }],
      [t('Idiomas que trabajan', 'Languages they work with'), function () { this.faqAnswer('lang'); }],
      [t('Traducción oficial / perito', 'Official / certified translation'), function () { this.faqAnswer('perito'); }],
      [t('Horario y contacto', 'Hours and contact'), function () { this.faqAnswer('hours'); }],
      [t('Volver al menú', 'Back to the menu'), this.menu]
    ]);
  };
  Chat.prototype.faqAnswer = function (key) {
    const answers = {
      who: t(
        'DL Servicios Lingüísticos es una agencia de traducción e interpretación en la Ciudad de México, desde 2013. Lorena Lizama Alcalá, directora general y traductora, tiene 23 años de experiencia. Guillermo Díaz Díaz, socio e intérprete, tiene 26 años de experiencia.',
        'DL Servicios Lingüísticos is a translation and interpreting agency in Mexico City, since 2013. Lorena Lizama Alcalá, general director and translator, has 23 years of experience. Guillermo Díaz Díaz, partner and interpreter, has 26 years of experience.'
      ),
      lang: t(
        'Nuestro par principal es español-inglés. También hemos trabajado con árabe, hebreo, japonés, francés, portugués, alemán, italiano y ruso. Si es un idioma con el que no hemos trabajado aún, buscamos a los lingüistas.',
        'Our main pair is Spanish–English. We have also worked with Arabic, Hebrew, Japanese, French, Portuguese, German, Italian and Russian. If it is a language we have not worked with yet, we look for the linguists.'
      ),
      perito: t(
        'Sí, hacemos traducción oficial con traductor perito, la que piden muchos trámites. Te confirmamos qué exige tu procedimiento y en qué formato se entrega.',
        'Yes, we do official certified translation with a court-certified translator (perito), which many procedures require. We confirm what your process needs and the delivery format.'
      ),
      hours: t(
        'Atendemos de lunes a viernes, de 9:00 a 18:00, en la Ciudad de México. El asistente recibe solicitudes a cualquier hora. WhatsApp y teléfono: (55) 9185-0449. También (55) 5413-9266. Correo: lorena@dlsl.com.mx.',
        'We work Monday to Friday, 9:00 am to 6:00 pm, Mexico City time. The assistant takes requests at any hour. WhatsApp and phone: (55) 9185-0449. Also (55) 5413-9266. Email: lorena@dlsl.com.mx.'
      )
    };
    this.say(answers[key], [
      [t('Otra pregunta', 'Another question'), this.faq],
      [t('Cotizar ahora', 'Request a quote'), this.menu],
      [t('Abrir WhatsApp', 'Open WhatsApp'), function () { this.waBtn('human'); }]
    ]);
  };
  Chat.prototype.human = function () {
    this.d = { kind: 'mensaje', servicio: t('Hablar con una persona', 'Talk to a person') };
    this.say(t('Puedes dejarnos un mensaje aquí (Lore lo ve en su bandeja) o escribirnos directo por WhatsApp.',
      'You can leave a message here (Lore will see it in her inbox) or write to us directly on WhatsApp.'), [
      [t('Dejar un mensaje', 'Leave a message'), function () { this.humanForm(); }],
      [t('Hablar con Lorena', 'Talk to Lorena'), function () { this.d.para = 'Lorena'; this.humanForm(); }],
      [t('Hablar con Guillermo', 'Talk to Guillermo'), function () { this.d.para = 'Guillermo'; this.humanForm(); }],
      [t('Abrir WhatsApp', 'Open WhatsApp'), function () { this.waBtn('human'); }]
    ]);
  };
  Chat.prototype.humanForm = function () {
    this.ask(t('Cuéntanos de qué se trata. Luego te pido nombre y contacto.', 'Tell us what it is about. I will then ask for your name and contact details.'), v => {
      this.d.mensaje = v.slice(0, 800);
      this.contact();
    });
  };

  /* ---- resumen y envío ---- */
  Chat.prototype.rows = function () {
    const d = this.d;
    return [
      [t('Servicio', 'Service'), d.servicio],
      [t('Dirigido a', 'For'), d.para],
      [t('Modalidad', 'Mode'), d.modo],
      [t('Idiomas', 'Languages'), d.par],
      [t('Tipo de documento', 'Document type'), d.tipo],
      [t('Traducción oficial / perito', 'Official / certified'), d.perito],
      [t('Extensión', 'Length'), d.volumen],
      [t('Fecha o plazo', 'Date or deadline'), d.fecha],
      [t('Duración', 'Duration'), d.duracion],
      [t('Lugar', 'Location'), d.sede],
      [t('Mensaje', 'Message'), d.mensaje],
      [t('Archivo', 'File'), d.archivo],
      [t('Nombre', 'Name'), d.nombre],
      [t('Correo', 'Email'), d.correo],
      [t('Teléfono', 'Phone'), d.telefono]
    ].filter(r => r[1]);
  };
  Chat.prototype.summaryHTML = function () {
    const rows = this.rows().map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td></tr>`).join('');
    return `<div class="sum"><h4>${t('Resumen de tu solicitud', 'Summary of your request')}</h4><table>${rows}</table></div>`;
  };
  Chat.prototype.summary = function () {
    const g = this.gen;
    this.q = this.q.then(async () => {
      if (g !== this.gen) return;
      this.bubble(this.summaryHTML(), 'in');
    });
    this.say(t('¿Está correcto? Si algo falla, lo corregimos antes de enviarlo. Al enviarlo aceptas nuestro *aviso de privacidad*.',
      'Does this look right? If something is off, we can correct it before sending. By submitting you accept our *privacy notice*.'), [
      [t('Enviar solicitud', 'Submit request'), function () { this.submit(); }],
      [t('Corregir', 'Correct it'), function () { this.say(t('Sin problema. Volvemos al menú y lo armamos de nuevo.', 'No problem. We’ll go back to the menu and put it together again.'), this.mainBtns()); }],
      [t('Ver aviso de privacidad', 'View privacy notice'), function () { window.open(PRIV, '_blank', 'noopener'); this.summary(); }]
    ]);
  };
  Chat.prototype.submit = function () {
    const store = window.DLChatStore;
    const lead = {
      lang: EN() ? 'en' : 'es',
      kind: this.d.kind,
      fields: Object.assign({}, this.d),
      messages: [
        { role: 'system', text: t('Solicitud enviada desde el asistente del sitio.', 'Request sent from the website assistant.'), at: new Date().toISOString() }
      ],
      file: this.filePayload || (this.d.archivo ? { name: this.d.archivo } : null)
    };
    this.say(t('Estoy enviando tu solicitud…', 'I am sending your request…'));
    const go = store
      ? store.create(lead)
      : Promise.resolve({ id: 'local' });
    go.then(item => {
      this.leadId = item && item.id;
      this.filePayload = null;
      const late = !officeOpen();
      const conf = late
        ? t('Listo. Recibimos tu solicitud. Como estamos fuera de horario, Lorena o Guillermo te responden de lunes a viernes, de 9:00 a 18:00, Ciudad de México. Te escribiremos al correo que nos diste.',
          'Done. We have received your request. As we are outside office hours, Lorena or Guillermo will reply Monday to Friday, 9:00 am to 6:00 pm, Mexico City time. We will write to the email you gave us.')
        : t('Listo. Recibimos tu solicitud. En horario de oficina te enviamos la cotización o la respuesta al correo que nos diste.',
          'Done. We have received your request. During office hours we will send the quote or our reply to the email you gave us.');
      this.sys(t('Solicitud enviada', 'Request sent'), 'ok');
      this.say(conf);
      this.waBtn(this.d.kind === 'mensaje' ? 'human' : 'quote');
      this.say(t('Si sigues en esta página, también verás aquí una respuesta cuando la escriban. ¿Algo más?',
        'If you stay on this page, you will also see a reply here when they write one. Anything else?'), [
        [t('Menú principal', 'Main menu'), this.menu],
        [t('Nueva solicitud', 'New request'), function () { this.reset(); this.start(); }]
      ]);
      if (this.leadId && store) this.startPoll();
    }).catch(() => {
      this.sys(t('No se pudo enviar por la bandeja. Puedes mandarnos el resumen por WhatsApp.', 'The inbox could not take the request. You can send us the summary on WhatsApp.'), 'err');
      this.waBtn(this.d.kind === 'mensaje' ? 'human' : 'quote');
    });
  };
  Chat.prototype.waText = function (kind) {
    const head = kind === 'human'
      ? t('Hola, DL Servicios Lingüísticos. Me gustaría hablar con una persona.', 'Hello, DL Servicios Lingüísticos. I would like to talk to a person.')
      : t('Hola, DL Servicios Lingüísticos. Quisiera una cotización.', 'Hello, DL Servicios Lingüísticos. I would like a quote.');
    const rows = this.rows();
    return head + (rows.length ? '\n\n' + rows.map(r => r[0] + ': ' + r[1]).join('\n') : '') + '\n\n' + t('(Enviado desde el asistente del sitio web)', '(Sent from the website assistant)');
  };
  Chat.prototype.waBtn = function (kind) {
    const g = this.gen;
    this.q = this.q.then(async () => {
      await sleep(200);
      if (g !== this.gen) return;
      const w = document.createElement('div');
      w.className = 'wa-go';
      const a = document.createElement('a');
      a.href = 'https://wa.me/' + WA() + '?text=' + encodeURIComponent(this.waText(kind));
      a.target = '_blank'; a.rel = 'noopener';
      a.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 2.5 1 3 .8 3.6.8.6-.1 1.8-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4zM12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/></svg><span>${t('Abrir WhatsApp', 'Open WhatsApp')}</span>`;
      w.appendChild(a);
      const sm = document.createElement('small');
      sm.textContent = '(55) 9185-0449';
      w.appendChild(sm);
      this.body.appendChild(w); this.last = null; this.scroll();
    });
  };
  Chat.prototype.startPoll = function () {
    const store = window.DLChatStore;
    if (!store || !this.leadId) return;
    const tick = async () => {
      try {
        const item = await store.get(this.leadId);
        if (!item || !item.messages) return;
        const agents = item.messages.filter(m => m.role === 'agent');
        if (agents.length > this.seenAgent) {
          agents.slice(this.seenAgent).forEach(m => this.bubble(fmt(m.text), 'in'));
          this.seenAgent = agents.length;
        }
      } catch (e) { /* silencioso en la vista previa */ }
    };
    this.seenAgent = 0;
    this.pollTimer = setInterval(tick, 4000);
    tick();
  };

  /* ---- montaje ---- */
  const chats = [];
  const inl = document.getElementById('dlcInline');
  if (inl) {
    const c = new Chat(inl);
    chats.push(c);
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting) { c.start(); io.disconnect(); } }, { threshold: .35 });
    io.observe(inl);
  }
  const fab = document.getElementById('waFab');
  const panel = document.getElementById('waPanel');
  const tip = document.getElementById('waTip');
  let pc = null;
  function openP() {
    if (!pc && panel) { pc = new Chat(panel.querySelector('.dlc-host'), { back: closeP }); chats.push(pc); }
    if (!panel) return;
    panel.classList.add('open');
    fab && fab.classList.remove('ping');
    tip && tip.classList.remove('on');
    fab && fab.setAttribute('aria-expanded', 'true');
    if (matchMedia('(max-width:600px)').matches) document.body.classList.add('chat-lock');
    setTimeout(() => pc && pc.start(), 250);
  }
  function closeP() {
    panel && panel.classList.remove('open');
    document.body.classList.remove('chat-lock');
    fab && fab.setAttribute('aria-expanded', 'false');
  }
  window.dlOpenChat = openP;
  if (fab) {
    fab.addEventListener('click', () => panel && panel.classList.contains('open') ? closeP() : openP());
    document.querySelectorAll('[data-open-chat]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); openP(); }));
    addEventListener('keydown', e => { if (e.key === 'Escape') closeP(); });
    setTimeout(() => {
      if (panel && !panel.classList.contains('open')) {
        fab.classList.add('ping');
        tip && tip.classList.add('on');
        if (tip && matchMedia('(max-width:600px)').matches) setTimeout(() => tip.classList.remove('on'), 8000);
      }
    }, 4500);
    if (tip) tip.addEventListener('click', e => { if (e.target.classList.contains('x')) { tip.classList.remove('on'); return; } openP(); });
  }
  const _tog = window.tog;
  if (typeof _tog === 'function') {
    window.tog = function () {
      _tog();
      chats.forEach(c => { const was = c.started; c.reset(); if (was) c.start(); });
    };
  }
  if (location.hash === '#chat') openP();

  if (/dlsl-web-preview/.test(location.hostname) || /[?&]preview=1\b/.test(location.search)) {
    const bar = document.createElement('div');
    bar.className = 'dl-preview-bar';
    bar.innerHTML = t(
      'Vista previa del asistente — aún no es el sitio en producción. <a href="bandeja/">Abrir la bandeja de prueba</a>',
      'Preview of the assistant — not the live site. <a href="bandeja/">Open the preview inbox</a>'
    );
    document.body.insertBefore(bar, document.body.firstChild);
  }
})();
