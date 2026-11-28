export const MOD = { running: 'Running', cycling: 'Ciclismo', swimming: 'Natación', plyo: 'Pliometría', training: 'Gym' };
export const LOOKS = [['orig', 'Original'], ['bn', 'B/N'], ['calido', 'Cálido'], ['suave', 'Suave'], ['contraste', 'Contraste']];
export const enabledModules = (ctx) => Object.keys(MOD).filter((k) => ctx.modules?.[k]);
