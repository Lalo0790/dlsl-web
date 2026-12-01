/* Configuración del asistente y la bandeja.
   Vista previa: mode 'demo' (datos en este navegador, sin cuentas).
   Producción: Lore crea el Apps Script (ver bandeja/apps-script/README.md)
   y cambia mode a 'apps-script' con la URL de su implementación. */
window.DL_CHAT_CONFIG = {
  mode: 'demo',
  waNumber: '525591850449',
  office: {
    tz: 'America/Mexico_City',
    days: [1, 2, 3, 4, 5],
    start: '09:00',
    end: '18:00'
  },
  notifyEmail: 'lorena@dlsl.com.mx',
  appsScriptUrl: '',
  publicKey: '',
  /* Solo para la vista previa. En producción la contraseña vive en el script de Lore. */
  demoUser: 'lore',
  demoPass: 'dlsl-preview'
};
