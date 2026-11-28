# BATMON CROWD — reglas para trabajar en este proyecto

- Lee `ARQUITECTURA.md` antes de cambiar código: indica dónde vive cada cosa.
- Cada cosa se define una sola vez: variables de diseño en `src/app/styles/00-tokens.css`, ventanas con `src/app/ui/sheet.js`, Volver/Cerrar con `src/app/ui/back-button.js`, cards con `class="card"`.
- Capas: solo los `data.js` importan `supabase.js`; una feature no importa otra (lo compartido va en `core/` o `ui/`).
- Antes de subir cambios: `npm run check` debe pasar.
- Diseño: Soft UI, textura de papel, monocromo, títulos en Anton (ver `diseño.md`). Cualquier color distinto de blanco, negro o gris va oscuro y apagado.
