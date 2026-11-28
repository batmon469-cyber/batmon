// Navegación entre funciones: una función no importa a otra, le pide a la app que abra su pantalla.
// app.js registra las pantallas; cualquier función las abre por nombre.
const screens = {};
export const registerScreens = (map) => Object.assign(screens, map);
export const openScreen = (name, ...args) => screens[name](...args);

/** Perfil de otro socio (página #perfil/<id>). */
export const openPublicProfile = (personId, from = '') => { try { sessionStorage.setItem('batmon_profile_from', from || (location.hash.slice(1).split('/')[0] || 'club')); } catch { /* sin almacenamiento */ } location.hash = `#perfil/${personId}`; };
