// Reglas del alquiler de la app: avisos, QR, planes y resumen de cobros.
import test from 'node:test';
import assert from 'node:assert/strict';
import { availablePlans, billingAlert, billingStage, currentQr, money, paymentStats, planInfo, qrState } from '../src/app/core/billing/rules.js';

const status = (today, extra = {}) => ({ paid_until: '2026-11-30', today, warn_days: 7, grace_days: 10, manual: 'auto', ...extra });

test('amarillo antes de vencer, rojo desde el día 30 y corte pasados 10 días', () => {
  assert.equal(billingStage(status('2026-11-20')).stage, 'ok');
  assert.equal(billingAlert(status('2026-11-25')).level, 'warn');
  assert.equal(billingStage(status('2026-11-30')).stage, 'due');
  assert.equal(billingAlert(status('2026-11-30')).level, 'danger');
  assert.equal(billingStage(status('2026-12-01')).stage, 'grace');
  assert.equal(billingStage(status('2026-12-10')).stage, 'grace');
  assert.match(billingAlert(status('2026-12-10')).text, /último día/);
  assert.equal(billingStage(status('2026-12-11')).stage, 'cut');
});

test('sin fecha no se avisa; pausa y corte manual mandan; un pago en revisión no alarma', () => {
  assert.equal(billingAlert(status('2026-12-11', { paid_until: null })), null);
  assert.equal(billingStage(status('2026-11-01', { manual: 'paused' })).stage, 'paused');
  assert.equal(billingStage(status('2026-11-01', { manual: 'blocked' })).stage, 'blocked');
  assert.equal(billingAlert(status('2026-12-02', { pending: true })).quiet, true);
});

test('planes: ahorro respecto al mes de 200', () => {
  assert.deepEqual(planInfo({ months: 12, price: 1900 }, 200), { perMonth: 158, saving: 500, percent: 21, full: 2400 });
  assert.equal(planInfo({ months: 1, price: 200 }, 200).saving, 0);
  assert.equal(money(1050), '1.050 Bs');
  const plans = [{ months: 1, price: 200, active: true }, { months: 3, price: 450, active: true, special: true, valid_until: '2026-11-01' }, { months: 6, price: 900, active: true, special: true }, { months: 2, price: 400, active: false }];
  assert.deepEqual(availablePlans(plans, '2026-11-28').map((p) => p.months), [6, 1]);
});

test('QR: aviso a 7 días y se usa el vigente que más dura', () => {
  const qr = (valid_from, expires_on, active = true) => ({ valid_from, expires_on, active });
  assert.equal(qrState(qr('2026-11-01', '2026-12-30'), '2026-11-28').state, 'ok');
  assert.equal(qrState(qr('2026-11-01', '2026-12-05'), '2026-11-28').state, 'warn');
  assert.equal(qrState(qr('2026-11-01', '2026-11-27'), '2026-11-28').state, 'expired');
  assert.equal(qrState(qr('2026-12-01', '2026-12-30'), '2026-11-28').state, 'soon');
  const list = [qr('2026-11-01', '2026-12-01'), qr('2026-11-01', '2027-01-01', false), qr('2026-11-01', '2026-12-20'), qr('2026-12-05', '2027-02-01')];
  assert.equal(currentQr(list, '2026-11-28').expires_on, '2026-12-20');
});

test('resumen de cobros: total, retrasos y planes', () => {
  const pay = (status, amount, months, created_at, due_before) => ({ status, amount, months, created_at, due_before, plan_name: `${months} m`, method: 'qr' });
  const s = paymentStats([
    pay('approved', 200, 1, '2026-09-28T15:00:00Z', '2026-09-30'),
    pay('approved', 550, 3, '2026-11-04T15:00:00Z', '2026-10-31'),
    pay('pending', 200, 1, '2026-11-27T15:00:00Z', '2027-01-31'),
  ], '2026-11-28');
  assert.deepEqual([s.total, s.count, s.months, s.pending, s.lateCount, s.lateAverage, s.onTimeCount, s.earlyAverage], [750, 2, 4, 1, 1, 4, 1, 2]);
  assert.equal(s.byMonth.at(-1).total, 550);
});
