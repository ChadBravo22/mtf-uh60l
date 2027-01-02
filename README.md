# MTF UH-60L Check Sheet

App web para diligenciar la **UH-60A/L Maintenance Test Flight Check Sheet** desde el celular o el iPad:

- Marca cada ítem (– / ✓ / X).
- Lee las fotos de CDU/PDU con Claude y ubica cada valor en su casilla.
- Calcula DA, autorrotación (Target NR), HIT y Maximum Power (TTV, STR, ETF, ATF).
- Avisa los valores fuera de límite.
- Genera el PDF sobre el formato digital de la hoja.

Funciona sin señal después de abrirla una vez. La lectura de fotos sí necesita internet.

## Estructura

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Pantallas de la app |
| `core.js` · `data.js` | Ítems, límites, tablas (Fig. 2, 5, 9, 12) y cálculos |
| `overlay.js` · `formato.pdf` | Llenado del PDF sobre el formato digital |
| `config.js` | Dirección del servidor de fotos (`proxyUrl`) |
| `bienvenida.js` · `bienvenida/` | Bienvenida con el Black Hawk en 3D, continuar o nuevo vuelo, TEST para el administrador (mantener presionado el escudo 2 segundos) y preguntas para empezar la hoja |
| `fuentes/` | Letra B612 (licencia OFL), guardada con la app para usarla sin señal |
| `web-bridge.js` | Lectura de fotos y descarga del PDF fuera de claude.ai |
| `sw.js` · `manifest.webmanifest` · `icons/` | Instalación en la pantalla de inicio y uso sin señal |
| `worker/` | Servidor intermedio (Cloudflare Worker) que guarda la clave de Anthropic |

## 1. Publicar la app (GitHub Pages)

1. En el repositorio entre a **Settings → Pages**.
2. En **Source** elija **Deploy from a branch**, luego la rama **main** y la carpeta **/ (root)**, y guarde.
3. En uno o dos minutos la app queda en `https://USUARIO.github.io/NOMBRE-DEL-REPO/`.

Sin el paso 2 la app ya funciona, pero todo se digita a mano.

## 2. Servidor de fotos (Cloudflare Worker)

La clave de Anthropic **nunca** va en el repositorio ni en el celular. Queda guardada como secreto en el Worker, y la app solo envía las fotos al Worker con un **código de acceso** que comparte la unidad.

1. Cree una cuenta gratuita en [Cloudflare](https://dash.cloudflare.com) y una clave de API en la [consola de Anthropic](https://console.anthropic.com).
2. Cree el Worker de una de estas dos formas:
   - **Desde el panel:** entre a **Workers & Pages → Create → Worker**, póngale de nombre `mtf-uh60l-fotos`, pegue el contenido de `worker/worker.js` y despliegue.
   - **Desde la terminal:**
     ```bash
     cd worker
     npx wrangler deploy
     ```
3. En **Settings → Variables and Secrets** del Worker, cree estas variables:

   | Variable | Tipo | Valor |
   |---|---|---|
   | `ANTHROPIC_API_KEY` | Secreto | La clave de la consola de Anthropic |
   | `APP_CODE` | Secreto | El código que se les da a los PPM |
   | `ALLOWED_ORIGINS` | Texto | `https://USUARIO.github.io` (sin barra final) |
   | `MODEL` | Texto, opcional | `claude-sonnet-5-5` |

4. Copie la dirección del Worker (`https://mtf-uh60l-fotos.SU-CUENTA.workers.dev`) en `config.js`:
   ```js
   window.MTF_CONFIG = { proxyUrl: 'https://mtf-uh60l-fotos.SU-CUENTA.workers.dev' };
   ```
5. Suba el cambio. La primera vez que un PPM lea fotos, la app le pide el código de acceso y lo guarda en su dispositivo.

**Protecciones del Worker:**
- Solo responde a la dirección de la app.
- Exige el código de acceso.
- Acepta máximo 2 fotos por lectura.

**Costo:** cada lectura de fotos se cobra a la cuenta de API de Anthropic. Si el código de acceso se filtra, cámbielo en el Worker. En la consola de Anthropic puede fijar un límite de gasto mensual.

## 3. Instalar en el iPad o celular

Abra la dirección de la app en Safari, toque **Compartir → Agregar a inicio**. Queda como una app con el escudo, a pantalla completa.

## Actualizar

Cuando cambie cualquier archivo, suba el número de `VERSION` en `sw.js` (por ejemplo `mtf-v2`). Así los dispositivos toman la versión nueva.

## Datos

Los datos del vuelo se guardan solo en el navegador de cada dispositivo. El botón **Nuevo vuelo** empieza una hoja limpia. No hay base de datos central.

**Mis vuelos de prueba** (`vuelos.js`): al generar el PDF, el vuelo queda en la base de datos del navegador (IndexedDB) con sus tareas y su PDF. Generar de nuevo el PDF de la misma hoja actualiza el vuelo. Se exporta en PDF y Excel, y el respaldo es un archivo cifrado (AES-GCM) con la clave que pone el PPM; sin la clave no se puede abrir. Es un apoyo personal y no reemplaza los registros oficiales.
