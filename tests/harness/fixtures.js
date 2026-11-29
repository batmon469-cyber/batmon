// Datos falsos y fijos para el arnés (relativos a hoy).
const iso = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const at = (n) => `${iso(n)}T12:00:00.000Z`;

export const user = { id: 'u1', email: 'prueba@x.test', user_metadata: {} };
export const session = { user, access_token: 'x' };

const me = { id: 'u1', full_name: 'Persona Prueba', username: 'prueba', role: 'admin', created_at: at(90), phone: '70000000', carnet_number: '1234567', recovery_phone: '70000000', birth_date: '1998-01-01', ci: '1234567', national_id: '1234567', staff_permissions: {}, email: 'prueba@x.test' };
const event = (i) => ({ id: `e${i}`, title: 'Fondo de running 15K Batmon', description: 'Salida del club', starts_at: `${iso(-i - 1)}T07:00:00`, event_date: iso(-i - 1), event_time: '07:00', location: 'Parque Bolívar', place: 'Parque Bolívar', discipline: 'running', published: true, status: 'published', created_at: at(5), image_path: null });
const period = `${iso(0).slice(0, 7)}-01`;

export const fixtures = {
  profiles: [me, { ...me, id: 'u2', full_name: 'Otra Persona', username: 'otra', role: 'member' }],
  activities: [0, 1, 2, 3].map((i) => ({ id: `a${i}`, user_id: 'u1', discipline: 'running', performed_on: iso(i), created_at: at(i), distance_km: 5 + i, duration_min: 30 + i, activity_name: 'Rodaje', tracking_source: 'manual' })),
  workouts: [{ id: 'w1', user_id: 'u1', kind: 'plyo', performed_on: iso(1), duration_min: 40 }],
  memberships: [
    { id: 'm1', user_id: 'u2', status: 'pending', period, payment_method: 'cash', created_at: at(1) },
    { id: 'm2', user_id: 'u1', status: 'approved', period, payment_method: 'qr', created_at: at(9), approved_at: at(9) },
  ],
  events: [event(1), event(2)],
  club_challenges: [{ id: 'c1', title: '400 minutos', description: 'Suma minutos', discipline: 'running', metric: 'sessions', goal_value: 10, reward_logros: 50, badge: '400', starts_on: iso(5), ends_on: iso(-20), published: true }],
  user_notifications: [{ id: 'n1', title: 'Aviso', body: 'Novedad del club', is_read: false, created_at: at(0), type: 'info' }, { id: 'n2', title: 'Otro', body: 'Leído', is_read: true, created_at: at(2) }],
  exercises: [{ id: 'x1', name: 'Salto al cajón', name_es: 'Salto al cajón', category: 'plyometrics', level: 'beginner', images: [], active: true }],
  plyo_plans: [{ id: 'p1', user_id: 'u1', name: 'Plan base', days: [], created_at: at(3), active: true }],
  plyo_routines: [{ id: 'r1', user_id: 'u1', name: 'Rutina A', items: [], created_at: at(3) }],
  profile_modules: [],
  app_modules: [],
  site_settings: [{ theme_policy: 'choice' }],
  app_plans: [[1, '1 mes', 200], [2, '2 meses', 400], [3, '3 meses', 550], [6, '6 meses', 1050], [12, '1 año', 1900], [24, '2 años', 3500]].map(([months, name, price]) => ({ id: `pl${months}`, months, name, price, active: true, special: false, note: null, valid_until: null })),
  app_payments: [
    { id: 'ap2', plan_name: '1 mes', months: 1, amount: 200, method: 'cash', status: 'approved', payer_name: 'Persona Prueba', created_at: at(28), due_before: iso(31), period_from: iso(30), period_to: iso(-2) },
    { id: 'ap1', plan_name: '3 meses', months: 3, amount: 550, method: 'qr', status: 'approved', payer_name: 'Persona Prueba', proof_path: 'u1/x.png', created_at: at(125), due_before: iso(121), period_from: iso(120), period_to: iso(31) },
  ],
  app_qrs: [{ id: 'q1', image_path: 'qr.png', valid_from: iso(20), expires_on: iso(-4), animation: 'scan', animation_on: true, active: true }],
};

// Respuestas de las funciones de la base de datos (se pueden cambiar desde la consola).
export const rpcs = {
  app_status: { mode: 'open', manual: 'auto', paid_until: iso(-2), grace_days: 10, warn_days: 7, today: iso(0), pending: false, extended_until: null },
  save_app_payment: 'ap3',
  is_super_admin: true,
};
