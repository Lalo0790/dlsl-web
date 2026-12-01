/**
 * Bandeja y notificaciones de DL Servicios Lingüísticos.
 * Lore: sigue las instrucciones de README.md. No subas este archivo
 * con contraseñas. Las secretos van en Propiedades del script.
 */
const PROPS = PropertiesService.getScriptProperties();
const TZ = 'America/Mexico_City';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData && e.postData.contents || '{}');
    return json_(handle_(data));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doGet() {
  return json_({ ok: true, service: 'dlsl-bandeja' });
}

function handle_(d) {
  switch (d.action) {
    case 'create': return create_(d);
    case 'visitorList': return visitorList_(d);
    case 'getPublic': return getPublic_(d);
    case 'visitorMessage': return visitorMessage_(d);
    case 'login': return login_(d);
    case 'session': return { ok: !!session_(d.token) };
    case 'list': return list_(d);
    case 'get': return getInbox_(d);
    case 'reply': return reply_(d);
    case 'status': return status_(d);
    default: return { ok: false, error: 'Acción no válida' };
  }
}

function ss_() {
  const id = PROPS.getProperty('SHEET_ID');
  const ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('leads');
  if (!sh) {
    sh = ss.insertSheet('leads');
    sh.appendRow(['id', 'visitorId', 'createdAt', 'updatedAt', 'status', 'lang', 'kind', 'fieldsJson', 'messagesJson', 'fileName', 'fileUrl']);
    sh.setFrozenRows(1);
  }
  let ses = ss.getSheetByName('sessions');
  if (!ses) {
    ses = ss.insertSheet('sessions');
    ses.appendRow(['token', 'expires']);
  }
  return { ss, sh, ses };
}

function rows_(sh) {
  const values = sh.getDataRange().getValues();
  const head = values.shift() || [];
  return values.filter(r => r[0]).map(r => {
    const o = {};
    head.forEach((h, i) => o[h] = r[i]);
    return rowToItem_(o);
  });
}

function rowToItem_(o) {
  return {
    id: o.id,
    visitorId: o.visitorId,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    status: o.status,
    lang: o.lang,
    kind: o.kind,
    fields: JSON.parse(o.fieldsJson || '{}'),
    messages: JSON.parse(o.messagesJson || '[]'),
    file: o.fileName ? { name: o.fileName, url: o.fileUrl || '' } : null
  };
}

function writeItem_(sh, item, rowIndex) {
  const file = item.file || {};
  const values = [item.id, item.visitorId, item.createdAt, item.updatedAt, item.status, item.lang, item.kind,
    JSON.stringify(item.fields || {}), JSON.stringify(item.messages || []), file.name || '', file.url || ''];
  if (rowIndex) sh.getRange(rowIndex, 1, 1, values.length).setValues([values]);
  else sh.appendRow(values);
}

function findRow_(sh, id) {
  const col = sh.getRange(2, 1, Math.max(sh.getLastRow() - 1, 1), 1).getValues();
  for (let i = 0; i < col.length; i++) if (col[i][0] === id) return i + 2;
  return 0;
}

function publicOk_(d) {
  const key = PROPS.getProperty('PUBLIC_KEY') || '';
  return key && d.key === key;
}

function create_(d) {
  if (!publicOk_(d)) return { ok: false, error: 'Clave no válida' };
  const lead = d.lead || {};
  const { sh } = ss_();
  const item = {
    id: 'lead-' + Utilities.getUuid(),
    visitorId: d.visitorId || ('vis-' + Utilities.getUuid()),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'nuevo',
    lang: lead.lang || 'es',
    kind: lead.kind || 'otro',
    fields: lead.fields || {},
    messages: lead.messages || [],
    file: null
  };
  if (lead.file && lead.file.data && lead.file.name) {
    item.file = saveFile_(lead.file);
  } else if (lead.file && lead.file.name) {
    item.file = { name: lead.file.name, url: '' };
  }
  writeItem_(sh, item);
  notifyNew_(item);
  return { ok: true, item: publicItem_(item) };
}

function saveFile_(file) {
  const folderId = PROPS.getProperty('DRIVE_FOLDER_ID');
  const folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  const blob = Utilities.newBlob(Utilities.base64Decode(file.data.split(',').pop()), file.type || 'application/octet-stream', file.name);
  const f = folder.createFile(blob);
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { name: file.name, url: f.getUrl() };
}

function visitorList_(d) {
  if (!d.visitorId) return { items: [] };
  const items = rows_(ss_().sh).filter(x => x.visitorId === d.visitorId).map(publicItem_);
  return { ok: true, items };
}

function getPublic_(d) {
  const item = rows_(ss_().sh).find(x => x.id === d.id && x.visitorId === d.visitorId);
  return { ok: !!item, item: item ? publicItem_(item) : null };
}

function visitorMessage_(d) {
  const { sh } = ss_();
  const row = findRow_(sh, d.id);
  if (!row) return { ok: false, error: 'No encontrado' };
  const item = rowToItem_(objectRow_(sh, row));
  if (item.visitorId !== d.visitorId) return { ok: false, error: 'No encontrado' };
  item.messages.push({ role: d.role || 'visitor', text: String(d.text || '').slice(0, 4000), at: new Date().toISOString() });
  item.updatedAt = new Date().toISOString();
  writeItem_(sh, item, row);
  return { ok: true, item: publicItem_(item) };
}

function objectRow_(sh, row) {
  const head = sh.getRange(1, 1, 1, 11).getValues()[0];
  const vals = sh.getRange(row, 1, 1, 11).getValues()[0];
  const o = {};
  head.forEach((h, i) => o[h] = vals[i]);
  return o;
}

function login_(d) {
  const user = (PROPS.getProperty('INBOX_USER') || 'lore').toLowerCase();
  const pass = PROPS.getProperty('INBOX_PASSWORD') || '';
  if (!pass || String(d.user || '').toLowerCase() !== user || String(d.pass) !== pass) {
    return { ok: false, error: 'Datos incorrectos' };
  }
  const token = Utilities.getUuid();
  const expires = Date.now() + 1000 * 60 * 60 * 12;
  ss_().ses.appendRow([token, expires]);
  return { ok: true, token, name: 'Lorena' };
}

function session_(token) {
  if (!token) return false;
  const ses = ss_().ses;
  const values = ses.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (values[i][0] === token && Number(values[i][1]) > Date.now()) return true;
  }
  return false;
}

function needAuth_(d) {
  if (!session_(d.token)) throw new Error('auth');
}

function list_(d) {
  needAuth_(d);
  let items = rows_(ss_().sh).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  if (d.status && d.status !== 'todos') items = items.filter(x => x.status === d.status);
  return { ok: true, items };
}

function getInbox_(d) {
  needAuth_(d);
  const item = rows_(ss_().sh).find(x => x.id === d.id);
  return { ok: !!item, item: item || null };
}

function reply_(d) {
  needAuth_(d);
  const { sh } = ss_();
  const row = findRow_(sh, d.id);
  if (!row) return { ok: false, error: 'No encontrado' };
  const item = rowToItem_(objectRow_(sh, row));
  const text = String(d.text || '').trim().slice(0, 4000);
  if (!text) return { ok: false, error: 'Escribe una respuesta' };
  item.messages.push({ role: 'agent', text, at: new Date().toISOString() });
  item.updatedAt = new Date().toISOString();
  if (item.status === 'nuevo') item.status = 'en-proceso';
  writeItem_(sh, item, row);
  const emailed = notifyReply_(item, text);
  return { ok: true, item, emailed };
}

function status_(d) {
  needAuth_(d);
  const allowed = ['nuevo', 'en-proceso', 'cotizado', 'cerrado'];
  if (allowed.indexOf(d.status) < 0) return { ok: false, error: 'Estado no válido' };
  const { sh } = ss_();
  const row = findRow_(sh, d.id);
  if (!row) return { ok: false, error: 'No encontrado' };
  const item = rowToItem_(objectRow_(sh, row));
  item.status = d.status;
  item.updatedAt = new Date().toISOString();
  writeItem_(sh, item, row);
  return { ok: true, item };
}

function publicItem_(item) {
  return item;
}

function fieldLines_(item) {
  const f = item.fields || {};
  const labels = {
    servicio: 'Servicio', service: 'Service', par: 'Idiomas', tipo: 'Tipo de documento',
    perito: 'Traducción oficial / perito', volumen: 'Extensión', fecha: 'Fecha o plazo',
    modo: 'Modalidad', duracion: 'Duración', sede: 'Lugar', nombre: 'Nombre',
    correo: 'Correo', telefono: 'Teléfono', para: 'Dirigido a', mensaje: 'Mensaje'
  };
  return Object.keys(f).filter(k => f[k]).map(k => (labels[k] || k) + ': ' + f[k]).join('\n');
}

function notifyNew_(item) {
  const to = PROPS.getProperty('NOTIFY_EMAIL') || Session.getActiveUser().getEmail();
  const f = item.fields || {};
  const subject = '[DL] Nueva solicitud: ' + (item.kind || 'consulta') + (f.nombre ? ' — ' + f.nombre : '');
  const body = 'Llegó una solicitud desde el asistente del sitio.\n\n' +
    fieldLines_(item) +
    (item.file && item.file.name ? '\nArchivo: ' + item.file.name + (item.file.url ? '\n' + item.file.url : '') : '') +
    '\n\nÁbrela en la bandeja del sitio para responder y cambiar el estado.';
  MailApp.sendEmail({ to, subject, body, name: 'Asistente DL' });
}

function notifyReply_(item, text) {
  const to = (item.fields || {}).correo;
  if (!to || !/@/.test(to)) return false;
  const subject = 'DL Servicios Lingüísticos — respuesta a tu solicitud';
  const body = 'Hola' + (item.fields.nombre ? ' ' + item.fields.nombre.split(' ')[0] : '') + ',\n\n' +
    text + '\n\n— DL Servicios Lingüísticos\n' +
    'Si prefieres, también puedes escribirnos por WhatsApp al (55) 9185-0449.';
  MailApp.sendEmail({ to, subject, body, name: 'DL Servicios Lingüísticos', replyTo: PROPS.getProperty('NOTIFY_EMAIL') || undefined });
  return true;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
