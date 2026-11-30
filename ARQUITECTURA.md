# Arquitectura de BATMON CROWD

Regla general: **cada cosa se define en un solo lugar**. Para cambiarla se toca ese lugar y se actualiza toda la app.

## Mapa

```
src/
  supabase.js              cliente de Supabase (solo lo usan los data.js)
  main.js, *.js, style.css landing (index.html)
  app/
    app.js                 arranque y rutas de la app de socios
    admin.js               arranque y rutas del panel
    app.css                índice de estilos (solo @import, en orden)
    styles/                estilos por zona
      00-tokens.css        VARIABLES ÚNICAS DE DISEÑO
      …                    05-base … 85-running-mobile
      90-back-button.css   componente Volver / Cerrar
      95-card.css          componente card
    config/navigation.js   pestañas y disciplinas de la app
    shell/state.js         pantalla y sesión actuales (ctx)
    core/                  lo compartido sin pantalla: utilidades, reglas y datos comunes
      <área>/data.js       consultas que usan varias features (social, perfil, sesión…)
      router.js            para que una feature abra la pantalla de otra
    ui/                    componentes reutilizables (ventana, Volver/Cerrar, ruta, compartir…)
    features/<área>/       una carpeta por área: home, running, plyo, club, profile, membership…
      data.js              las consultas propias del área
      ui.js, *.js          sus pantallas
    admin/
      sections.js          menú del panel
      state.js, shared.js  perfil de quien administra y piezas comunes
      pages/               una pantalla por sección
tests/
  architecture.test.js     guardas de estas reglas
  harness/                 la app con datos falsos, para comparar antes y después
```

## Capas

```
pantallas (features, admin)  →  ui  →  core  →  data.js  →  supabase.js  →  Supabase
```

1. **Solo un `data.js` importa `supabase.js`.** Una pantalla llama a una función (`listEvents()`), nunca arma la consulta.
2. **Una feature no importa archivos de otra.** Si dos la necesitan, se mueve a `core/` (datos y reglas) o a `ui/` (algo que se ve).
3. `core`, `ui` y el panel no importan features.
4. Para abrir la pantalla de otra área: `openScreen('membership', view)` (`core/router.js`); `app.js` registra las pantallas.

`npm run check` falla si alguna de estas reglas se rompe.

## «Quiero cambiar…»

| Cambio | Dónde |
|---|---|
| Esquinas de todas las cards | `--card-radius` en `styles/00-tokens.css` |
| Sombra de las cards | `--card-shadow-a` / `--card-shadow-b` (claro y oscuro) |
| Color o borde de las cards | `--card-surface` / `--card-border-color` |
| Aire interior y separación de las cards | `--card-pad` / `--card-gap` |
| Tamaño del botón Volver y Cerrar | `--back-height`, `--back-icon`, `--back-font`, `--back-radius` |
| Dibujo o texto del botón Volver / Cerrar | `ui/back-button.js` |
| Esquinas de los botones | `--control-radius` |
| Relieve y color de los botones | `--button-*` (claro y oscuro) |
| Tipografías | `--font-title`, `--font-body` |
| Rojo de los avisos | `--danger`, `--danger-strong` |
| Cómo se abre o cierra una ventana | `ui/sheet.js` |

Los valores base de una card (`padding`, margen) pueden ser ajustados por una pantalla concreta; en ese caso manda la regla de esa pantalla.

## «Quiero agregar…»

**Una consulta:** una función en el `data.js` del área (o en `core/<área>/data.js` si la usan varias):
```js
export const listRaces = (userId) => supabase.from('races').select('*').eq('user_id', userId);
// en la pantalla:  const { data, error } = await listRaces(ctx.user.id);
```

**Una card:** `<article class="card">…</article>`. Ya sale con el estilo correcto en claro y oscuro. No le escribas sombra, borde ni radio.

**Una ventana:**
```js
import { openSheet } from '../../ui/sheet.js';
import { closeButton } from '../../ui/back-button.js';
const m = openSheet(`<div class="sheet-h"><b>Título</b>${closeButton()}</div> …`);
// «Cerrar» y tocar fuera ya funcionan. Para cerrar desde el código: m.remove()
```

**Un botón Volver:** `backButton('Volver', 'id="mi-volver"')`.

**Una sección en el panel:** 1) su pantalla en `admin/pages/`, 2) una línea en `admin/sections.js`, 3) su nombre en `PAGES` de `admin.js`. Si necesita permiso para socios, añádelo a `PERMS` en `admin/pages/personas.js` y a las políticas de la base de datos.

**Una disciplina o pestaña:** `config/navigation.js` y su pantalla en la tabla de rutas de `app.js` (`fn` y `moduleKey`).

**Una pantalla nueva:** carpeta en `features/`, y una línea en la lista `APP` o `ADMIN` de `tests/harness/harness.js`.

## Alquiler de la app (Súper Admin)

- Reglas (avisos, planes, resumen): `core/billing/rules.js`, con pruebas en `tests/billing.test.js`.
- Avisos y recarga al pausar o cortar: `ui/billing-watch.js`. Pantallas: `admin/pages/app-pago.js` y `superadmin*.js`.
- El bloqueo real está en la base de datos (`supabase/migrations/0035_app_billing.sql`). **Una tabla nueva con datos del club debe añadirse a la lista de políticas `app_lock_*`.**
- Pagos que anota o corrige el dueño: `admin/pages/superadmin-pago.js` → función `save_app_payment` (`0036`). `duePreview` en `rules.js` repite la misma regla: **cambiarlas juntas**. Nunca se corta mientras un pago aprobado cubra la fecha. Si se vuelve a ejecutar la `0035`, ejecutar la `0036` después.
- Probar en el arnés: `?club` (administrador que no es dueño), `?dias=-3` (vencimiento), `?prorroga=5`, `?modo=paused|blocked`.

## Producción

- El equipo del club puede leer los datos de todos (RLS): **toda consulta «mía» lleva `.eq('user_id', …)`** y hay una prueba que lo exige.
- Supabase corta en 1000 filas: las listas que crecen usan `core/paging.js`.
- Fotos: se reducen antes de subir (`core/media/shrink.js`) y sus direcciones firmadas se reutilizan (`core/media/signed.js`).
- Pantallas que se descargan al abrirlas: `core/lazy.js` (una pantalla nueva se declara así en `app.js` o `admin.js`).
- Lecturas repetidas de la base de datos: `core/http-cache.js` (30 s; catálogo de ejercicios 10 min; cualquier cambio la vacía). Una función SQL nueva que solo lea se agrega a su lista.
- Arranque, versión nueva y sin internet: `core/resilience.js`.

## Estilos

- El **orden** de los `@import` en `app.css` importa: lo de abajo manda.
- Los estilos nuevos van en el archivo de su zona. No crees «parches» al final.
- Usa las variables; evita `!important`.

## Antes de subir cambios

```
npm run check      # reglas de arquitectura + build
```

Para comprobar que un cambio interno no altera la interfaz (`npm run dev`, abrir `/tests/harness/` y `/tests/harness/?admin`, en la consola):

```js
await snapshot('antes')   // antes de cambiar
await compare('antes')    // después: differences debe ser 0
await smoke()             // las ventanas abren y cierran
```

El arnés usa datos falsos: no prueba Supabase, permisos, GPS ni mapas reales.

## Pendiente (siguientes mejoras)

1. `features/plyo/ui.js` (~1.070 líneas) y `features/running/ui.js` (~850): dividir por pantalla.
2. Las hojas de `styles/` conservan reglas que se pisan entre sí (muchos `!important`): limpiarlas zona por zona usando `compare`.
3. `data.js` devuelve la respuesta de Supabase tal cual: las pantallas aún revisan `error` y dan forma a los datos.
4. `tests/running-tracker.test.js` tiene 2 pruebas que ya fallaban antes de esta reorganización.
