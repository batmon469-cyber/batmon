# Arquitectura de BATMON CROWD

Regla general: **cada cosa se define en un solo lugar**. Para cambiarla se toca ese lugar y se actualiza toda la app.

## Mapa

```
src/
  supabase.js              cliente de Supabase y utilidades $ y esc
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
    core/                  utilidades sin pantalla (fechas, avisos, desplegables)
    ui/                    componentes reutilizables (ventana, Volver/Cerrar, subir archivo…)
    features/<área>/       una carpeta por área: home, running, plyo, club, profile, membership…
    admin/
      sections.js          menú del panel
      state.js, shared.js  perfil de quien administra y piezas comunes
      pages/               una pantalla por sección
tests/
  architecture.test.js     guardas de estas reglas
  harness/                 la app con datos falsos, para comparar antes y después
```

Dependencias permitidas: `features` y `admin` usan `ui` y `core`. Un componente de `ui` no debería conocer pantallas concretas.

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

1. `features/plyo/plyo.js` (~1.080 líneas) y `features/running/running.js` (~860): dividir por pantalla.
2. Las hojas de `styles/` conservan reglas que se pisan entre sí (muchos `!important`): limpiarlas zona por zona usando `compare`.
3. Las consultas a Supabase están dentro de las pantallas: moverlas a un `data.js` por área.
4. `tests/running-tracker.test.js` tiene 2 pruebas que ya fallaban antes de esta reorganización.
