// Cada pantalla se descarga la primera vez que se abre, así la app arranca con mucho menos peso.
// Uso: lazy(cargarModulo, 'nombreDeLaPantalla'), donde cargarModulo hace el import() del archivo.
export const lazy = (load, name) => async (...args) => {
  const asked = location.hash;
  const screen = (await load())[name];
  if (location.hash === asked) return screen(...args); // si ya pasaste a otra pantalla, no se dibuja encima
};
