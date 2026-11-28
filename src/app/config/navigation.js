// Menú de la app. Una pestaña o disciplina nueva se agrega aquí (y su pantalla en app.js).


export const TABS = [
  ['inicio', 'Inicio', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/></svg>'],
  ['club', 'Club', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>'],
  ['training', 'Entrenamiento', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12"/><path d="M9 8v8m6-8v8"/></svg>'],
  ['perfil', 'Perfil', '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>'],
];

export const TRAINING_MODULES = [
  { route: 'running', key: 'running', title: 'Running', detail: 'Registra tus carreras, revisa métricas y consulta tu historial.', icon: '<circle cx="16.5" cy="4.5" r="2"/><path d="m13 8 3 2 2 4-4 2-2 5m4-11-4 3-4 1-3 4m8-8-3-3-4 1"/>' },
  { route: 'plyo', key: 'plyo', title: 'Pliometría', detail: 'Explora ejercicios, registra sesiones y sigue tu progreso.', icon: '<path d="M7 19h10M9 19l1.2-5.1 2.4-2.4 2.1 2.1L17 19M11 7.5a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4ZM12 9l-1.2 3.4-3.3 1.8M12 9l3.2 1.2 1.5 2.3M4 19h3M17 19h3"/>' },
    { route: 'swimming', key: 'swimming', title: 'Natación', detail: 'Registra sesiones y distancia, y revisa tus marcas.', icon: '<path d="M3 16c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 3-2M3 20c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2 2-2 3-2M12 4l-3 6h4l-2 4"/>' },
    { route: 'gym', key: 'training', title: 'Entrenamiento físico', detail: 'Organiza rutinas, ejercicios y sesiones de fuerza.', icon: '<path d="M3 10v4m3-7v10m12-10v10m3-7v4M6 12h12"/><path d="M9 8v8m6-8v8"/>' },
    { route: 'cycling', key: 'cycling', title: 'Ciclismo', detail: 'Guarda tus recorridos, distancia y evolución sobre la bici.', icon: '<circle cx="6" cy="17" r="4"/><circle cx="18" cy="17" r="4"/><path d="m6 17 4-8 4 8H6m4-8h4m-1-3h3"/>' },
];
