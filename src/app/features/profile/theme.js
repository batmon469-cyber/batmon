import { ctx } from '../../shell/state.js';

export function applyTheme(preference) {
  const allowed = ctx?.themePolicy || 'choice';
  const saved = preference || localStorage.getItem(`batmon_theme_${ctx?.user?.id}`) || 'light';
  const theme = allowed === 'choice' ? saved : allowed;
  document.body.dataset.theme = theme;
}
