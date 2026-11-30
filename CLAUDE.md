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
| Mapas | Leaflet; capas OpenStreetMap, CARTO, OpenTopoMap, Esri; rutas `routing.openstreetmap.de`; lugares Nominatim y Photon |
| Landing | three (3D), gsap, cursor de tinta (basado en `tahabakri/fluid-cursor`, ver `NOTICE`) |
| Acceso | usuario o correo + contraseña, y Google |
| Sin conexión | `public/sw.js`, `core/offline.js`, `features/running/run-outbox.js` |
| Publicación | Render (sitio estático, publica solo al subir a `main`): https://batmon-crowd.onrender.com |
| Mantenimiento | `.github/workflows/keepalive.yml` (evita que Supabase gratis se pause) |

Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (`.env`, ver `.env.example`).

```
npm run dev       # desarrollo
npm run check     # pruebas (arquitectura, cobros, GPS) + build
```

- Arnés con datos falsos: `/tests/harness/` y `/tests/harness/?admin`; en consola `snapshot('x')`, `compare('x')`, `smoke()`. Parámetros: `?club`, `?dias=-3`, `?prorroga=5`, `?modo=paused|blocked`.
- El nombre en `package.json` sigue siendo `fluid-cursor`.
- Base de datos: `supabase/schema.sql` + `supabase/migrations/0002…0037`. Desde aquí solo hay clave pública: los cambios de base de datos o del panel de Supabase los ejecuta una persona (o su agente de navegador) con las instrucciones que se le preparen.
- `bat-work/` es el taller del murciélago 3D.

## Roles

| Rol | Quién es |
|---|---|
| `member` | Cliente |
| `socio` | Equipo del club, con permisos por sección: pagos, clientes, módulos, ejercicios, eventos, retos |
| `admin` | Administrador |
| Súper Admin | Dueño de la app: tabla `app_owner` + función `is_super_admin()`; solo se cambia desde el SQL Editor |

Para registrar entrenamientos: app sin pausa y (equipo, o membresía del mes aprobada, o acceso libre vigente). Estados de la app: `open`, `paused`, `blocked`.

## App de socios

Pestañas: **Inicio, Club, Entrenamiento, Perfil**. Rutas: `#inicio #club #training #running #cycling #swimming #plyo #gym #perfil #membresia #evento/<id> #reto/<id> #perfil/<id>`. Arranque y rutas en `src/app/app.js`.

| Área | Qué tiene | Carpeta (`src/app/features/`) |
|---|---|---|
| Inicio | Saludo, cumplimiento del plan semanal, calendario (eventos, retos, planes, campana), avisos de membresía, tarjetas del día, resumen semanal, actividad reciente | `home/` |
| Club · Actividad | Actividades compartidas con fotos y mapa, «me gusta», comentarios; publicaciones con foto o video (≤30 MB) para amigos o mejores amigos | `club/` |
| Club · Eventos | Lista, página con mapa, confirmar asistencia, asistentes, usar la ruta en Running, compartir | `club/` |
| Club · Retos | Filtros, unirse o salir, tabla de posiciones, premio en logros e insignia | `club/` |
| Club · Miembros | Directorio, solicitudes de seguimiento, perfiles | `club/` |
| Entrenamiento | Tarjetas de las disciplinas activas para la persona | `training/hub.js` |
| Running | GPS en vivo, pausa automática, guardado sin conexión, tramos sin señal estimados (línea punteada), rutas, historial, progreso, plan guiado, editar y publicar, imagen para descargar | `running/` |
| Ciclismo y Natación | Solo registro manual e historial | `running/ui.js` |
| Pliometría | Entrenar (sesión con series, descanso y notas), Mi plan (rutinas semanales), Progreso (récords, historial, pruebas CMJ/SJ/Drop Jump), plan guiado de 8 semanas, ejercicios propios | `plyo/`, `core/coach.js`, `ui/coach.js` |
| Gimnasio (módulo `training`) | Mi plan por día, sesión con series y descanso, historial | `training/` |
| Perfil | Foto y rango, notificaciones, pestañas Fotos / Videos / Progreso / Logros, perfil público | `profile/`, `notifications/` |
| Editar perfil | Foto, nombre, usuario; mis fotos y videos; qué ven de mí; mejores amigos | `profile/` |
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
- Límites de actividades: distancia entre 0 y 1000 km, duración < 5000 min, notas ≤1000, 3 fotos, ruta ≤2 MB.
- En el teléfono: carrera en curso `batmon_running_live_<id>`, pendientes de subir `batmon_running_pending_<id>`, arranque sin servidor `batmon_arranque`.

## Revisión de errores — 29/11/2026

Cómo se revisó: lectura del código y arnés con datos falsos (44 pantallas de la app y 54 del panel abren sin errores). **No** se probó contra Supabase real ni en un teléfono. Sin revisar a fondo: animaciones 3D de la landing, editor de la imagen para compartir y selectores de ruta y lugar. **«Comprobado»** = se reprodujo; el resto sale de leer el código. Nada de esta lista está corregido todavía.

### Graves

1. **Pliometría guarda como hechas las series que no marcaste** (comprobado: 1 de 4 marcada → se guardan 4). La rutina trae las repeticiones puestas y `finishSession` cuenta cualquier serie con números (`features/plyo/ui.js`). Infla el progreso.
2. **«Iniciar sesión» borra la sesión de pliometría pendiente sin preguntar** (comprobado).
3. **Gimnasio no revisa membresía ni pausa** (comprobado): se puede registrar sin pagar (`features/training/training.js`).
4. **Membresía muestra una fecha distinta de la real**: la pantalla cuenta 30 días desde la aprobación, pero el acceso es por mes calendario. Quien paga el 25/11 ve que vence el 25/12 y el 1/12 ya está bloqueado. *Falta decidir cuál de las dos reglas vale.*
5. **Admin → Eventos**: un evento entre las 20:00 y las 23:59 se abre para editar con el día siguiente (comprobado) y al guardar se mueve un día (`admin/pages/eventos.js`, usa UTC).
6. **Pliometría puede pisar el plan**: si falla la carga de `plyo_plans`, se ve vacío y el siguiente guardado reemplaza el plan real. Los planes guiados tienen el mismo riesgo (`core/coach.js` ignora el error).

### Medias

7. Fechas en UTC (en Bolivia cambian a las 20:00): fin del acceso libre (`app.js`, `home.js`), mes en la lista de clientes (`admin_member_overview`), unirse a un reto el último día, recordatorios y fecha inicial de un evento nuevo. En la app usar `today()` de `core/common.js`.
8. Borrar una carrera borra sus fotos aunque estén publicadas en el perfil: queda la publicación sin imagen.
9. Borrar una actividad o sesión (socio o admin) no quita su tarjeta compartida del Club; el admin tampoco borra sus fotos.
10. Admin → eliminar cuenta: los archivos en subcarpetas no se borran, y los demás se borran antes de eliminar la cuenta (si eso falla, ya se perdieron).
11. Si una consulta falla, varias pantallas se rompen en vez de avisar (`const { data: x = [] }` no sirve cuando llega `null`): Membresía, Perfil, perfil público, Club, rutinas de pliometría y Admin → Pagos.
12. Calendario de Inicio: en los días 29, 30 y 31 las flechas pueden saltar o repetir meses (comprobado: 31/01 «siguiente» → marzo; 31/12 «anterior» → diciembre).
13. Perfil público: desde el rango Esmeralda III no aparece la insignia (comprobado: `rankByName` busca solo hasta 2000).
14. Gimnasio no tiene botón para descartar una sesión empezada.
15. «Seguir» envía una solicitud pero dice «Ahora sigues a esta persona»; se mezclan seguidores, seguidos y amigos, y no se puede cancelar una solicitud enviada.
16. Al cambiar de usuario, nadie puede registrar el nombre anterior aunque figure libre. Si dos perfiles tienen el mismo correo de contacto, falla el ingreso con ese correo.
17. QR del club vencido: se oculta la imagen pero se puede enviar el comprobante. El precio (200 Bs) está fijo en el código.

### Menores

- Pliometría y Gimnasio: «Antes» / «Última vez» pueden mezclar series de sesiones antiguas.
- Pliometría: la duración cuenta el tiempo con la app cerrada; poner 0 repeticiones da error al guardar (también en Gimnasio); el plan guiado reemplaza al cambiar de semana los pesos y repeticiones cambiados a mano.
- Gimnasio: el temporizador siempre es de 60 s; el aviso de catálogo vacío menciona un botón de importar que no está.
- Topes al acumular historial: progreso y logros 400 actividades y 300 sesiones; pliometría 200; gimnasio 60; detalle de cliente 100.
- Admin → Ejercicios: guardar reemplaza el nombre en inglés; la imagen anterior se borra antes de confirmar el cambio. Eventos: editar con «avisar» vuelve a notificar.
- Admin → Pagos pide la dirección de todos los comprobantes en cada apertura (se hará lento).
- El cambio de contraseña pide mínimo 6; el registro, 8.
- Código muerto: botón de mejor amigo en `community.js`, `void today` / `void monthStart`.
- Diseño: «Eliminar cuenta» usa rojo vivo; `diseño.md` tiene colores que chocan con la regla de colores apagados.
- Landing: el aviso de equipo incompatible está en inglés; sin meta descripción; no enlaza `privacidad.html` (la app tampoco); zoom del teléfono limitado en las 3 páginas; «Contacto» no tiene datos de contacto; los precios de indumentaria son de ejemplo; `public/` tiene PNG grandes sin uso.

### Límites conocidos de Running

- Una app web no cuenta con la pantalla bloqueada.
- La estimación de un tramo sin señal puede pasarse (600 m reales → unos 960–1040 m).
- Falta probar en teléfonos reales (Android e iPhone) con la base real.

## Lo que falta

1. Corregir las fallas de arriba (empezar por las graves) y los pendientes de `SEGURIDAD_LOCAL.md` (solo en la PC del proyecto).
2. Comprobar con una cuenta de prueba que el administrador puede restablecer la contraseña.
3. Revisar plan y copias de seguridad de Supabase (recomendado Pro).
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
| `rangos.md` | Logros y rangos | Cita `src/app/ranks.js` (hoy `core/ranks.js`) |
| `supabase/AUTH_SETUP.md` | Configurar el acceso | Parcial |
| `PROGRESS.md`, `AUDITORIA_PLATAFORMA.md`, `PROMPT_*.md` | Historial | Antiguos: no usarlos como estado actual |
