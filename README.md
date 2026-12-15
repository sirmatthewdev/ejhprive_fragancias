# EJH PRIVÉ: tienda web

Sitio de EJH PRIVÉ, perfumería árabe original con frascos de 100 ml y decants de 3 y 5 ml.

## Stack

| Capa | Elección | Por qué |
|---|---|---|
| Framework | **Astro 7** (SSG + rutas de servidor) | Sitio de contenido y catálogo corto: HTML estático, cero JS por defecto, SEO y rendimiento de base |
| Interactividad | **React 19** como islas | Solo donde hay estado: bolsa, selector de formato y cantidad |
| Estado | **nanostores** | Bolsa compartida entre islas y páginas, persistida en `localStorage` |
| Estilos | **Tailwind CSS v4** | Tokens de marca en `@theme` (`src/styles/global.css`) |
| Animación | **GSAP** (ScrollTrigger, SplitText, Flip) + **Lenis** | Revelados por línea, cortinas de imagen, parallax, filtros con Flip, scroll suave |
| Transiciones | **View Transitions** de Astro | Fundido entre páginas e imagen compartida de tarjeta a producto |
| Íconos de marca | **simple-icons** | Visa, Amex, Mercado Pago, Instagram, TikTok y WhatsApp oficiales |
| Fuentes | **API de fuentes de Astro** | Cormorant Garamond y Manrope descargadas al compilar y servidas desde el propio dominio |

## Dos aplicaciones

| Carpeta | Qué es | Puerto local |
|---|---|---|
| `/` (raíz) | Tienda pública (Astro) | http://localhost:4321 |
| `cms/` | Panel de administración y API (Payload CMS 3 + Next.js) | http://localhost:3000/admin |

La tienda pide al CMS precios, stock y visibilidad en cada visita, con 30 s de caché. También registra ahí los pedidos, usando la API key del usuario «Tienda (API)». Si el CMS no responde, la tienda sigue funcionando con precios «A confirmar».

## Comandos

```sh
# panel (primera vez)
cd cms && npm install && npm run seed   # crea los 6 productos, 2 administradores y la API key de la tienda
npm run dev                             # http://localhost:3000/admin

# tienda
npm install
cp .env.example .env                    # pegar CMS_API_KEY que imprimió el seed
npm run dev                             # http://localhost:4321
npm run build                           # genera .vercel/output (producción en Vercel)
```

## Panel de administración (cms/)

- **Pedidos:**
  - Los que vienen de la web llegan como **Pendiente**, con número `EJH-0001`, `EJH-0002`, etc. Ese número viaja en el mensaje de WhatsApp.
  - Estados: Pendiente → Confirmado → En preparación → Enviado (transportista y código de seguimiento) → Entregado, o Cancelado.
  - Cada cambio queda en el **Historial** con la fecha y quién lo hizo.
  - El botón **«Avisar al cliente por WhatsApp»** arma el mensaje según el estado.
- **Stock por fragancia:** frascos sellados (para vender frascos de 100 ml) y ml abiertos para decants (lo único con lo que se venden decants de 3 y 5 ml).
  - Si no hay ml suficientes, la tienda muestra los decants agotados y no deja agregarlos a la bolsa. El stock lo envía el sistema de gestión (ventas, compras, aperturas de frasco y traslados); en el panel es de solo lectura.
  - Al **confirmar** un pedido se descuenta.
  - Al **cancelar** o volver a Pendiente, se repone.
  - Un pedido que ya descontó stock no permite editar sus productos.
- **Precios:** por formato hay precio regular y precio de oferta, más una fecha opcional de fin de la oferta. La tienda muestra la oferta con el regular tachado y el % de descuento; los pedidos se cobran al precio vigente.
- **Libro de Reclamaciones:** cada hoja enviada desde `/libro-de-reclamaciones/` llega con número correlativo (`000001-2026`) y la fecha límite de respuesta (15 días hábiles). El inicio del panel avisa cuando hay hojas sin responder.
- **Movimientos de stock:** registro automático de ventas, devoluciones, aperturas de frasco y ajustes manuales.
- **Inicio del panel:** pedidos por estado, últimos pedidos y alertas de stock bajo o agotado.
- **Roles:**
  - *Administrador*: todo.
  - *Equipo*: pedidos, productos y stock.
  - *Tienda (API)*: solo puede crear pedidos pendientes; los precios los recalcula el servidor.
- **Base de datos:** SQLite en local (`cms/ejh.db`). Para producción se recomienda Postgres (por ejemplo Neon) con `@payloadcms/db-postgres`.

## Estructura

```
src/
  config/site.ts          datos del negocio (WhatsApp, redes, dominio)
  data/products.ts        catálogo, notas, precios (null = a confirmar)
  data/faq.ts             preguntas frecuentes + JSON-LD
  lib/cart.ts             store de la bolsa
  lib/motion.ts           capa de animación (data-split, data-reveal, data-clip, data-parallax, data-magnetic, cursor)
  layouts/Base.astro      head/SEO, header, footer, bolsa, cursor
  components/             Header, Footer, ProductCard, home/Hero, home/FamilyIndex, ui/*
  components/islands/     CartButton, CartDrawer, ProductBuy (React)
  pages/                  index, productos/, productos/[slug], nosotros, como-comprar, contacto, politica-de-devolucion, cuenta (→ panel), api/orders, sistema, 404
  lib/seo.ts              títulos, canonical y datos estructurados
  lib/categories.ts       páginas de marca, familia y género
  lib/cms.ts              conexión con el CMS: catálogo en vivo y creación de pedidos
cms/src/
  collections/            Orders, Products, InventoryMovements, Users, Media
  inventory.ts            lógica de stock (ml por decant, apertura de frascos)
  components/             Dashboard, aviso por WhatsApp, marca del panel
  seed.ts                 datos iniciales
docs/ANALISIS.md          análisis de maquetación, semántica y SEO
docs/SEO-*.md             informe SEO y guía de Search Console / Analytics
```

## Para lanzar

1. Cargar precios de decants y stock real desde el panel (los frascos ya tienen S/ 139 y Hawas Ice S/ 159).
2. Cargar los datos de contacto, la razón social, el RUC y la dirección fiscal (se muestran en el Libro de Reclamaciones y el footer) y el dominio en `src/config/site.ts` y `astro.config.mjs` (`site`).
3. Redactar los textos legales que faltan (términos) en `src/pages/politica-de-devolucion.astro`; cambios y devoluciones ya están, y sus plazos se editan en `src/config/site.ts` (`RETURNS`). Configurar un adaptador de correo en el panel (por ejemplo Resend) para enviar al consumidor la copia de su hoja de reclamación.
4. Desplegar el panel (`cms/`) en Vercel o Railway con Postgres, configurando `PAYLOAD_SECRET`, `DATABASE_URL`, `CMS_URL` y `STORE_URL`.
5. Desplegar la tienda en **Vercel** (adaptador `@astrojs/vercel`, ya configurado): importar el repo con la raíz del proyecto como directorio y cargar estas variables de entorno:
   - `CMS_URL` y `CMS_API_KEY`: URL pública del panel y la API key del usuario «Tienda (API)». Sin ellas la tienda funciona igual, pero con precios «A confirmar» y sin registrar pedidos ni reclamos en el panel.
   - `SITE_URL`: dominio final (canonical, sitemap y Open Graph).
   - Seguimiento (opcional): `PUBLIC_GTM_ID`, `PUBLIC_GA4_ID`, `PUBLIC_META_PIXEL_ID`, `PUBLIC_TIKTOK_PIXEL_ID`, `PUBLIC_CF_BEACON_TOKEN`.

## Panel de administración en producción

**URL del equipo: https://ejhprive-fragancias.vercel.app/admin**

```
navegador → ejhprive-fragancias.vercel.app (tienda, Astro)
              ├─ /, /productos, … , /api/orders, /api/stock, /api/reclamos   → la tienda
              └─ /admin, /cms-api, /cms-assets                               → proxy → ejhprive-cms (Payload)
                                                                                       ├─ Postgres (Neon)
                                                                                       └─ Vercel Blob (fotos)
```

- El panel es el proyecto de Vercel **`ejhprive-cms`** (carpeta `cms/`). La tienda reenvía solo esos tres prefijos (`src/lib/cmsProxy.ts`), así que sus páginas y su `/api` no se tocan. La API del panel vive en `/cms-api` y sus archivos en `/cms-assets` justamente para no chocar con la tienda.
- La sesión es una cookie `payload-token` **HttpOnly**, **Secure** en producción y **SameSite=Lax**, del dominio de la tienda. Contraseñas con hash (PBKDF2 de Payload). Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. Los permisos se validan en el servidor (`cms/src/access.ts`).
- **Base de datos:** Postgres en Neon. Las migraciones (`cms/src/migrations`) se aplican solas al arrancar en producción (`prodMigrations`); son aditivas. Los despliegues de prueba (Preview) usan la misma base y **no** las aplican: el cambio llega al publicar en `main`. Para crear una, usa un Postgres desechable y un `BLOB_READ_WRITE_TOKEN` simulado (sin él, la migración borra la columna `_objectkey` de las fotos). En local, sin `DATABASE_URL` de Postgres, se usa SQLite (`cms/ejh.db`).
- **Primer arranque:** se crean las 6 fragancias (S/ 139, Hawas Ice S/ 159, stock 0) y el usuario técnico «Tienda (API)» con `SEED_API_KEY`. **Los administradores no se crean solos.**

### Crear las cuentas de administración (una vez por persona)

```sh
cd cms
ADMIN_EMAIL=persona@dominio.com ADMIN_NAME="Nombre Apellido" npx vercel env run -e production -- npm run create-admin
```

Genera una contraseña temporal segura y la muestra **una sola vez** en esa terminal; la persona la cambia en «Mi cuenta» al entrar. Si el correo ya existe, no hace nada. No hay registro público de administradores.

### Variables de entorno

| Proyecto | Variable | Para qué | Tipo |
|---|---|---|---|
| ejhprive-cms | `DATABASE_URL` | Postgres (la crea la integración Neon) | secreta |
| ejhprive-cms | `PAYLOAD_SECRET` | Firma de sesiones y tokens | secreta |
| ejhprive-cms | `CMS_URL` | URL pública del panel: `https://ejhprive-fragancias.vercel.app` | pública |
| ejhprive-cms | `STORE_URL` | Origen permitido (CORS/CSRF): `https://ejhprive-fragancias.vercel.app` | pública |
| ejhprive-cms | `SEED_API_KEY` | Clave del usuario «Tienda (API)» | secreta |
| ejhprive-cms | `BLOB_READ_WRITE_TOKEN` | Subida de fotos (la crea Vercel Blob) | secreta |
| ejhprive-fragancias | `CMS_URL` | Dirección interna del panel: `https://ejhprive-cms.vercel.app` | servidor |
| ejhprive-fragancias | `CMS_API_KEY` | Igual a `SEED_API_KEY` | secreta |

Sin `CMS_URL`/`CMS_API_KEY` la tienda sigue funcionando (precios «A confirmar», `/admin` muestra «Panel en configuración»).

## Seguimiento y analítica

- Google Tag Manager, Google Analytics 4, Meta (Facebook) Pixel y TikTok Pixel cargan **solo si tienen ID y el visitante acepta las cookies** en el aviso inferior (Ley N.º 29733). Cloudflare Web Analytics no usa cookies y carga siempre que tenga token.
- Eventos enviados a las cuatro herramientas: `view_item`, `add_to_cart`, `begin_checkout`, `generate_lead` (pedido registrado, con su número) y `contact` (cualquier clic a WhatsApp). Solo a GA4: `view_item_list`, `select_item` y `remove_from_cart`. No hay `purchase`: la web no cobra.
- Con `PUBLIC_GTM_ID`, GA4 viene dentro del contenedor (que también cuenta las páginas vistas): dejar `PUBLIC_GA4_ID` vacía. Ver `docs/SEO-GOOGLE-SEARCH-CONSOLE.md`.
- Para que Cloudflare figure como CDN, el dominio debe pasar por Cloudflare (DNS con proxy activado) apuntando a Vercel.

## Créditos de imágenes

- Decants: fotos de Pexels [#7000326](https://www.pexels.com/photo/7000326/) (estuche de cuero; también recortado sobre fondo transparente para las fichas), [#7000410](https://www.pexels.com/photo/7000410/) (plato de cerámica) y [#30599186](https://www.pexels.com/photo/30599186/) (muestras sobre seda). Licencia Pexels: uso comercial gratuito, sin atribución obligatoria. Ajuste de color y recorte propios.
- Logos de Lattafa, Armaf, Rasasi, Afnan, Powerpay, Yape y Plin: marcas de sus respectivos titulares, usadas para identificar los productos y medios de pago que se comercializan.
- Fotos de producto, video del hero y composiciones: generadas para este proyecto a partir de recortes de producto.
