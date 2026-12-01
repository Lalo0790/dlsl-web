# Cómo conectar la bandeja (cuenta de Lore, unos 10–15 minutos)

Esto se hace en una cuenta de Google de DL (por ejemplo el Gmail de Lore o `lorena@dlsl.com.mx`). No hace falta tarjeta. Eduardo puede acompañar por videollamada; la cuenta y la contraseña son de ella.

1. En [script.google.com](https://script.google.com) entra con el correo de DL y crea un proyecto nuevo. Nombre sugerido: `Bandeja DL`.
2. Borra el `Código.gs` vacío, pega el contenido de `Code.gs` de esta carpeta y guarda.
3. Archivo → Configuración del proyecto → anota el ID, o simplemente deja el proyecto unido a una Hoja: En el editor, pulsa el icono de Reloj / servicios no hace falta. Ve a **Proyecto** y, si quieres, crea una hoja de cálculo nueva llamada `Bandeja DL` y, en el script, deja que se cree sola la pestaña `leads` en la primera solicitud. Más limpio: crea la hoja, cópiale el ID de la URL (`/d/ESTE_ID/`) y agrégalo en el paso 5.
4. **Implementar → Nueva implementación → Tipo: aplicación web**.
   - Descripción: `bandeja`
   - Ejecutar como: `Yo`
   - Quién tiene acceso: `Cualquier usuario` (incluye a quienes no iniciaron sesión; el acceso a la bandeja sigue protegido con usuario y contraseña).
   - Implementar y **copiar la URL** de la aplicación web.
5. **Proyecto → Configuración → Propiedades del script** (o el engranaje → Propiedades del script). Crea:
   - `INBOX_USER` — por ejemplo `lore`
   - `INBOX_PASSWORD` — una contraseña suya, que no sea la de Google
   - `PUBLIC_KEY` — una clave larga al azar (la pega también en `chat-config.js`)
   - `NOTIFY_EMAIL` — el correo donde quiere enterarse de cada solicitud (su Gmail)
   - `SHEET_ID` — el ID de la hoja (si no lo pones, usa la hoja ligada al proyecto)
   - `DRIVE_FOLDER_ID` — (opcional) carpeta de Drive para los archivos que suban los clientes
6. La primera vez que se envíe un correo, Google pedirá autorización. Lore debe aceptarla (acceso a Gmail y, si hay archivos, a Drive).
7. En el sitio, en `chat-config.js`:
   - `mode: 'apps-script'`
   - `appsScriptUrl: 'https://script.google.com/macros/s/..../exec'`
   - `publicKey: 'la misma PUBLIC_KEY'`
8. Abre `/bandeja/` e inicia sesión con `INBOX_USER` e `INBOX_PASSWORD`. Haz una solicitud de prueba desde el asistente y confirma que te llega el correo.

Si se edita el `Code.gs` después, hay que **Implementar → Administrar implementaciones → editar → Nueva versión**.
