// Regla de la membresía: 30 días desde la aprobación.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hasFreeAccess, membershipLabel, membershipState } from '../src/app/core/membership/rules.js';

const at = (s) => new Date(`${s}T12:00:00Z`).getTime();
const paid = (approved, extra = {}) => ({ status: 'approved', approved_at: `${approved}T12:00:00Z`, created_at: `${approved}T10:00:00Z`, ...extra });

test('quien paga a fin de mes conserva sus 30 días', () => {
  const rows = [paid('2026-11-25')];
  assert.equal(membershipState(rows, at('2026-12-01')).active, true);
  assert.equal(membershipState(rows, at('2026-12-24')).active, true);
  assert.equal(membershipState(rows, at('2026-12-26')).active, false);
});

test('renovar antes de vencer suma los días; renovar después empieza de nuevo', () => {
  const early = membershipState([paid('2026-11-27'), paid('2026-11-01')], at('2026-11-28'));
  assert.equal(early.until.toISOString().slice(0, 10), '2026-12-31');
  const late = membershipState([paid('2026-09-01'), paid('2026-11-10')], at('2026-11-11'));
  assert.equal(late.until.toISOString().slice(0, 10), '2026-12-10');
});

test('solo se puede pagar sin solicitud pendiente y cerca del vencimiento', () => {
  assert.equal(membershipState([], at('2026-11-30')).canPay, true);
  assert.equal(membershipState([paid('2026-11-20')], at('2026-11-30')).canPay, false);
  assert.equal(membershipState([paid('2026-11-04')], at('2026-11-30')).canPay, true);
  const pending = { status: 'pending', created_at: '2026-11-29T10:00:00Z' };
  assert.equal(membershipState([pending], at('2026-11-30')).canPay, false);
  assert.equal(membershipState([{ ...pending, created_at: '2026-09-01T10:00:00Z' }], at('2026-11-30')).canPay, true);
});

test('la lista de clientes usa la misma regla', () => {
  assert.equal(membershipLabel([paid('2026-11-25')], at('2026-12-01')), 'approved');
  assert.equal(membershipLabel([paid('2026-09-01')], at('2026-12-01')), null);
  assert.equal(membershipLabel([{ status: 'rejected', created_at: '2026-11-30T10:00:00Z' }], at('2026-12-01')), 'rejected');
});

test('el acceso libre vale hasta el último día incluido', () => {
  const profile = { access_override: true, access_until: '2026-11-30' };
  assert.equal(hasFreeAccess(profile, '2026-11-30'), true);
  assert.equal(hasFreeAccess(profile, '2026-12-01'), false);
  assert.equal(hasFreeAccess({ access_override: false }, '2026-11-30'), false);
});
