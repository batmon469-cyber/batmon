# BATMON CROWD — contexto del proyecto

Lee este archivo antes de revisar código. Resume qué es el proyecto, dónde está cada cosa, qué falta y qué falla. Actualízalo cuando cambie un módulo o se corrija una falla.

## Reglas para trabajar aquí

- Lee `ARQUITECTURA.md` antes de cambiar código: indica dónde vive cada cosa.
- Cada cosa se define una sola vez: variables de diseño en `src/app/styles/00-tokens.css`, ventanas con `src/app/ui/sheet.js`, Volver/Cerrar con `src/app/ui/back-button.js`, cards con `class="card"`.
- Capas: solo los `data.js` importan `supabase.js`; una feature no importa otra (lo compartido va en `core/` o `ui/`).
- Antes de subir cambios: `npm run check` debe pasar.
- Diseño: Soft UI, textura de papel, monocromo, títulos en Anton. La skill de diseño ya está terminada: `diseño.md`. Cualquier color distinto de blanco, negro o gris va oscuro y apagado (excepción pedida: amarillo `--warn` en el aviso «vence pronto»).
- Cambia solo lo que se pide.
- El repositorio es **público**: no subas claves, datos personales ni detalles de seguridad.

## Qué es y qué queremos lograr

Club de running y pliometría en Sucre, Bolivia. Tres piezas en un mismo proyecto:

1. **Landing** (`index.html`): presenta el club y lleva a la app.
2. **App de socios** (`app.html`): entrenar, seguir el progreso, comunidad del club y pagar la membresía por QR.
3. **Panel de administración** (`admin.html`): pagos, socios, contenido del club y el cobro del alquiler de la app (Súper Admin).

Meta: que todo esté listo para producción y se use bien en el teléfono, sin perder datos de los socios.

## Tecnologías

| Qué | Con qué |
|---|---|
| Construcción | Vite 5 (3 páginas), JavaScript sin framework (módulos ES) |
| Datos | Supabase: Auth, Postgres con RLS, Storage, Edge Functions (`username-login`, `username-signup`, `account-recovery`) |
| Mapas | Leaflet; capas OpenStreetMap (la «Oscuro» es la misma oscurecida en el teléfono), OpenTopoMap, Esri; rutas `routing.openstreetmap.de`; lugares Nominatim y Photon |
| Landing | three (3D), gsap, cursor de tinta (basado en `tahabakri/fluid-cursor`, ver `NOTICE`) |
| Acceso | usuario o correo + contraseña, y Google |
| Sin conexión | `public/sw.js`, `core/offline.js`, `features/running/run-outbox.js` |
| Velocidad y gasto | pantallas que se descargan al abrirlas (`core/lazy.js`; Running se baja por adelantado), lecturas reutilizadas 30 s (`core/http-cache.js`), fotos reducidas y direcciones firmadas guardadas 6 h (`core/media/`). Límites gratis y consumo: `LIMITES.md` |
| Publicación | Render (sitio estático, publica solo al subir a `main`): https://batmon-crowd.onrender.com |
| Mantenimiento | `.github/workflows/keepalive.yml` (evita que Supabase gratis se pause) |

Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (`.env`, ver `.env.example`).

```
npm run dev       # desarrollo
npm run check     # pruebas (arquitectura, memoria de lecturas, cobros, membresía, sesiones, GPS) + build
```

- Arnés con datos falsos: `/tests/harness/` y `/tests/harness/?admin`; en consola `snapshot('x')`, `compare('x')`, `smoke()`. Parámetros: `?club`, `?dias=-3`, `?prorroga=5`, `?modo=paused|blocked`.
- El nombre en `package.json` sigue siendo `fluid-cursor`.
- Base de datos: `supabase/schema.sql` + `supabase/migrations/0002…0039`. Desde aquí solo hay clave pública: los cambios de base de datos o del panel de Supabase los ejecuta una persona (o su agente de navegador) con las instrucciones que se le preparen.
- `bat-work/` es el taller del murciélago 3D.

- Página de error: `public/404.html` (animación del hámster; Render la usa para direcciones que no existen).
- Ícono: el murciélago del club (`public/icons/`, `public/manifest.webmanifest`) como favicon, ícono de la pantalla de inicio y de la app instalada.
- Los desplegables propios (`core/dropdown.js`) cuelgan del `<dialog>` abierto si lo hay: un `<dialog>` con `showModal` tapa todo lo que cuelga del body.

## Roles

| Rol | Quién es |
|---|---|
| `member` | Cliente |
| `socio` | Equipo del club, con permisos por sección: pagos, clientes, módulos, ejercicios, eventos, retos |
| `admin` | Administrador |
| Súper Admin | Dueño de la app: tabla `app_owner` + función `is_super_admin()`; solo se cambia desde el SQL Editor |

Para registrar entrenamientos: app sin pausa y (equipo, o membresía vigente (30 días desde la aprobación), o acceso libre vigente). Estados de la app: `open`, `paused`, `blocked`.

## App de socios

Pestañas: **Inicio, Club, Entrenamiento, Perfil**. Rutas: `#inicio #club #training #running #cycling #swimming #plyo #gym #perfil #membresia #evento/<id> #reto/<id> #perfil/<id>`. Arranque y rutas en `src/app/app.js`.

| Área | Qué tiene | Carpeta (`src/app/features/`) |
|---|---|---|
| Inicio | Saludo, cumplimiento del plan semanal, calendario (eventos, retos, planes, campana), avisos de membresía, tarjetas del día, resumen semanal, actividad reciente | `home/` |
| Club · Actividad | Actividades compartidas con fotos y mapa, «me gusta», comentarios; publicaciones con una foto para amigos o mejores amigos | `club/` |
| Club · Eventos | Lista, página con mapa, confirmar asistencia, asistentes, usar la ruta en Running, compartir | `club/` |
| Club · Retos | Filtros, unirse o salir, tabla de posiciones, premio en logros e insignia | `club/` |
| Club · Miembros | Directorio, solicitudes de amistad, perfiles | `club/` |
| Entrenamiento | Tarjetas de las disciplinas activas para la persona | `training/hub.js` |
| Running | GPS en vivo, pausa automática, guardado sin conexión, tramos sin señal estimados (línea punteada), rutas, historial, progreso, plan guiado, editar y publicar; una foto por carrera con un lápiz para ponerle los datos (se mueven por separado o «todo junto», sin salirse de la imagen) y guardarla: en el teléfono va a la galería por la hoja de compartir, en la PC se descarga (`run-photo.js`, `share-image/`) | `running/` |
| Ciclismo y Natación | Solo registro manual e historial | `running/ui.js` |
| Pliometría | Entrenar (sesión con series, descanso y notas), Mi plan (rutinas semanales), Progreso (récords, historial, pruebas CMJ/SJ/Drop Jump), plan guiado de 8 semanas, ejercicios propios | `plyo/`, `core/coach.js`, `ui/coach.js` |
| Gimnasio (módulo `training`) | Mi plan por día, sesión con series y descanso, historial | `training/` |
| Perfil | Foto y rango, notificaciones, descripción breve (≤150), pestañas Fotos / Progreso / Logros, perfil público | `profile/`, `notifications/` |
| Editar perfil | Foto, nombre, usuario y descripción; mis fotos; qué ven de mí; mejores amigos | `profile/` |
| Configuración | Tema (si el club no lo fija), mis datos y contraseña, entrar a Administración (equipo) y a Súper Admin (dueño), cerrar sesión | `profile/` |
| Membresía | 200 Bs al mes: QR + comprobante (≤5 MB) o pago en efectivo; tarjeta «Próximamente»; historial | `membership/` |
| Acceso | Registro (nombre, usuario, carnet, celular de 8 dígitos, correo opcional, contraseña ≥8). No hay recuperación pública: el administrador pone una contraseña nueva | `auth/` |

Logros y rangos (Hierro … Campeón): `core/logros.js`, `core/ranks.js`, reglas en `rangos.md`.

## Panel de administración

Menú en `src/app/admin/sections.js`; pantallas en `src/app/admin/pages/`. Con la app cortada solo se ve el pago de la app.

| Sección | Qué permite |
|---|---|
| Pagos | Revisar, aprobar, rechazar, editar y borrar membresías; filtros; QR del club (recorte, vencimiento, animación). Subpestaña «Pago de la app»: estado, planes, pagar por QR o efectivo |
| Clientes | Buscar y filtrar; detalle: acceso libre hasta una fecha, pagos, módulos, actividades, pliometría, gimnasio; cuenta: contraseña, subir o bajar rol, eliminar |
| Socios (solo rol `admin`) | Permisos por sección, contraseña, quitar rol |
| Módulos | Tema de la app y disciplinas activas |
| Ejercicios | Categorías, filtros, agregar, editar, carga masiva, aviso de duplicados |
| Eventos | Crear y editar con imagen, mapa y ruta; avisar; asistentes; recordatorios |
| Retos | Disciplina, meta (sesiones o km), premio, insignia; los de running piden ruta |
| Súper Admin | Resumen; Cobros (anotar, aprobar, editar, rechazar, hasta 6 adjuntos); QR propio; Planes y ofertas; Control (automático, pausada, cortada, vencimiento, días de aviso y gracia, prórroga +3/+7/+15) |

Alquiler de la app: reglas en `core/billing/rules.js` (repiten el SQL de `0035`/`0036`: cambiarlas juntas). Planes iniciales: 1 mes 200, 2 meses 400, 3 meses 550, 6 meses 1050, 1 año 1900, 2 años 3500 Bs. Son dos fechas distintas: vencimiento de la app y vencimiento del QR.

## Landing

`index.html` + `src/*.js` + `src/style.css`. Secciones: portada, comunidad, complejos (carrusel 3D), indumentaria (galería 3D con precios en `src/indumentaria-precios.js`), app (celulares con capturas `public/app/phone-N.webp`; skill `.claude/skills/modelo-de-celulares`), murciélago 3D que sigue el scroll (`bat-flight.js`) y pie. Ayudas de scroll en `scroll-*.js`. Si la app está cortada, `pausa-landing.js` tapa la página.

## Datos

Tablas: `profiles, activities, memberships, exercises, workouts, workout_sets, training_plans, plyo_plans, plyo_routines, plyo_assessments, run_plans, athlete_profiles, body_measurements, profile_modules, app_modules, site_settings, friendships, close_friends, profile_posts, post_reactions, post_comments, comment_likes, shared_activities, activity_likes, activity_comments, events, event_rsvps, event_notifications, user_notifications, club_challenges, challenge_participants, club_routes, payment_qr, app_owner, app_billing, app_plans, app_payments, app_qrs, recovery_attempts`.

Archivos (buckets): `receipts, profile-media, event-media, exercise-media, payment-qr, app-qr, app-receipts`.

- Toda consulta «mía» filtra por `user_id`; las listas que crecen usan `core/paging.js` (Supabase corta en 1000).
- Tabla nueva del club → agregarla a las políticas `app_lock_*` (`0035`).
- Límites de actividades: distancia entre 0 y 1000 km, duración < 5000 min, notas ≤1000, ruta ≤2 MB y **1 foto** (las antiguas pueden tener hasta 3).
- **Solo fotos (30/11/2026):** ya no se suben videos; los antiguos se siguen viendo en el Club y su dueño puede borrarlos en Editar perfil → Mis fotos. Una foto se sube una vez y se reutiliza (carrera, Club y perfil): para borrar archivos usar `removeUnusedPhotos` (`core/share/data.js`).
- En el teléfono: carrera en curso `batmon_running_live_<id>`, pendientes de subir `batmon_running_pending_<id>`, arranque sin servidor `batmon_arranque`.

## Revisión de errores — 29/11/2026

Cómo se revisó: lectura del código y arnés con datos falsos (44 pantallas de la app y 54 del panel abren sin errores). **No** se probó contra Supabase real ni en un teléfono. Sin revisar a fondo: animaciones 3D de la landing, editor de la imagen para compartir y selectores de ruta y lugar. **«Comprobado»** = se reprodujo; el resto sale de leer el código. Graves, medias y menores corregidas el 30/11/2026 (sin probar en un teléfono); los pendientes están al final de cada grupo.

### Graves — corregidas el 30/11/2026

1. Pliometría guarda solo las series marcadas.
2. Empezar otra sesión de pliometría pide confirmación si hay una pendiente.
3. Gimnasio exige membresía (o acceso libre / equipo) y app sin pausa.
4. Membresía: vale la regla de **30 días desde la aprobación** (decidida el 30/11/2026); renovar antes de vencer suma los días. Está en `core/membership/rules.js` (pruebas en `tests/membership.test.js`) y la usan la app y la lista de clientes. Se puede volver a pagar cuando quedan 5 días o menos. La función SQL `admin_member_overview` aún mira el mes calendario; el panel ignora ese dato.
5. Admin → Eventos usa la fecha local al crear y editar.
6. Si no cargan el plan de pliometría o los datos de los planes guiados, se avisa con «Reintentar» y no se guarda encima.

### Medias — corregidas el 30/11/2026

7. Las fechas se cuentan con el día de Bolivia (acceso libre en la app; unirse a retos y recordatorios en `0038`).
8 y 9. Borrar una actividad o sesión quita su tarjeta del Club y borra solo las fotos que nadie más usa (`deleteWithShare` en `core/share/data.js`; en el panel, función `admin_release_share`).
10. Eliminar cuenta borra los archivos después de la cuenta e incluye las subcarpetas.
11. Perfil, perfil público, Club y Admin → Pagos avisan si una consulta falla.
12. Las flechas del calendario ya no saltan meses.
13. La insignia aparece en todos los rangos (`rankByName` en `core/ranks.js`).
14. Gimnasio tiene «Descartar sesión».
15. Un solo término, «amigos»: «Agregar amigo», «Cancelar solicitud», «Quitar amigo» y un solo contador.
16. Un usuario liberado se puede volver a registrar, no se repite el correo de contacto y entrar con un correo repetido ya no falla.
17. Con el QR vencido no se envían comprobantes (queda el efectivo). El precio se define en `MEMBERSHIP_PRICE_BS` (`core/membership/rules.js`).

La migración `0038` y las funciones `username-signup` y `username-login` se publicaron en Supabase el 30/11/2026 (respuestas de error probadas desde el panel).

La migración `0039` (descripción del perfil y almacén solo para fotos) se aplicó en Supabase el 30/11/2026 (columna y tipos permitidos comprobados desde el panel).

Por comprobar con cuentas de prueba: entrar con usuario y con correo, registrar una cuenta, borrar una actividad compartida desde el panel y eliminar una cuenta que tenga fotos (Supabase puede negarse a borrar un usuario dueño de archivos).

### Menores — corregidas el 30/11/2026

- «Antes» / «Última vez» usan solo la última sesión de cada ejercicio.
- Pliometría: los ratos de más de 30 minutos sin la sesión abierta no cuentan en la duración; 0 repeticiones se guarda vacío; el plan guiado respeta pesos, repeticiones, series y descansos cambiados a mano (reglas en `core/workouts.js`).
- Gimnasio: el temporizador usa el descanso de la serie que se está llenando; aviso de catálogo corregido.
- Historial sin topes en perfil, logros, Inicio, Pliometría, Gimnasio y detalle de cliente.
- Admin: editar un ejercicio conserva su nombre en inglés y la imagen anterior se borra después de guardar; un evento editado avisa como «Evento actualizado»; los comprobantes se piden al tocar «Ver comprobante».
- Contraseña de 8 caracteres en todas partes, sin el código muerto citado y «Eliminar cuenta» en rojo oscuro.
- Landing: aviso en español, meta descripción, enlace a la privacidad (también en el acceso y en Configuración) y sin los PNG grandes que nada usaba.

Siguen pendientes: datos de contacto en «Contacto» y precios reales de indumentaria (los tiene que dar el dueño); colores de `diseño.md` que chocan con la regla de colores apagados.

**Decisión (30/11/2026): el zoom del teléfono queda limitado** en las 3 páginas para no perder las proporciones. No cambiarlo.

## Velocidad — 30/11/2026

Primera carga de la pantalla de acceso: de unos 705 kB a 287 kB. Portada completa: de 5,5 MB a 4 MB. Medido en el navegador de la PC, no en un teléfono con internet lento.

- Una función SQL nueva que solo lea se agrega a `HARMLESS_RPC` en `core/http-cache.js`.
- Un cambio hecho por otra persona puede tardar hasta 30 s en verse (el catálogo de ejercicios, 10 min). Recargar lo trae al momento.
- Las carreras nuevas guardan la ruta solo en `route_segments` (`route_points` queda vacío; las antiguas no cambian).
- Corregido: la capa «Oscuro» ya no usa CARTO (pedía clave desde el 25/09/2026).

### Límites conocidos de Running

- Una app web no cuenta con la pantalla bloqueada.
- La estimación de un tramo sin señal puede pasarse (600 m reales → unos 960–1040 m).
- Falta probar en teléfonos reales (Android e iPhone) con la base real.

## Lo que falta

1. Dar los datos de contacto y los precios de indumentaria, y corregir los pendientes de `SEGURIDAD_LOCAL.md` (solo en la PC del proyecto).
2. Comprobar con una cuenta de prueba que el administrador puede restablecer la contraseña.
3. Revisar plan y copias de seguridad de Supabase (recomendado Pro; ver `LIMITES.md`).
4. En Súper Admin: subir el QR de la app y confirmar sus fechas.
5. Pago con tarjeta (hoy «Próximamente»).
6. Monitoreo de errores en producción.
7. Mejoras: dividir `plyo/ui.js` y `running/ui.js`; limpiar estilos que se pisan.
8. Limpieza de servicios viejos y de la cuenta de prueba; revisar el correo de contacto de privacidad.

## Otros documentos

| Archivo | Para qué | Estado |
|---|---|---|
| `ARQUITECTURA.md` | Dónde va cada cosa | Vigente; su lista «Pendiente» está atrasada |
| `diseño.md` | Skill de diseño | Terminada; algunas rutas de archivos son antiguas |
| `LIMITES.md` | Límites gratis, consumo estimado y señales de alarma | Vigente (30/11/2026) |
| `rangos.md` | Logros y rangos | Cita `src/app/ranks.js` (hoy `core/ranks.js`) |
| `supabase/AUTH_SETUP.md` | Configurar el acceso | Parcial |
| `PROGRESS.md`, `AUDITORIA_PLATAFORMA.md`, `PROMPT_*.md` | Historial | Antiguos: no usarlos como estado actual |
