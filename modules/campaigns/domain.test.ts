import assert from 'node:assert/strict';
import test from 'node:test';
import { financeSummary, paymentStatus, type CampaignPayment } from './domain';

const base: CampaignPayment = {
  id: 'line', campaignId: 'campaign', brandName: 'Marca fictícia', status: 'due',
  currency: 'EUR', kind: 'cash', amountCents: 2_500, dueAt: '2026-12-10', paidAt: null,
  invoiceRef: '', notes: '', updatedAt: '2026-12-01T10:00:00Z',
};

test('separa saldos por moeda e não soma permuta ou reembolso à receita', () => {
  const sums = financeSummary([
    base,
    { ...base, currency: 'USD', amountCents: 10_000 },
    { ...base, kind: 'barter' },
    { ...base, kind: 'reimbursement', status: 'paid', paidAt: '2026-12-01' },
    { ...base, kind: 'usage_license', status: 'paid', paidAt: '2026-12-02', dueAt: '2026-11-12' },
  ], '2026-12', '2026-12-12');
  assert.deepEqual(sums, [
    { currency: 'EUR', received: 2_500, dueInMonth: 2_500, overdue: 2_500, open: 2_500, undated: 0, reimbursements: 2_500, barter: 2_500 },
    { currency: 'USD', received: 0, dueInMonth: 10_000, overdue: 10_000, open: 10_000, undated: 0, reimbursements: 0, barter: 0 },
  ]);
});

test('exibe atraso de outro mês e pendência sem vencimento, sem incluir baixa ou recebimentos antigos', () => {
  const sums = financeSummary([
    { ...base, dueAt: null },
    { ...base, dueAt: '2026-11-30' },
    { ...base, status: 'written_off' },
    { ...base, status: 'paid', paidAt: '2026-11-30' },
    { ...base, status: 'paid', paidAt: null },
  ], '2026-12', '2026-12-12');
  assert.deepEqual(sums, [
    { currency: 'EUR', received: 0, dueInMonth: 0, overdue: 2_500, open: 5_000, undated: 2_500, reimbursements: 0, barter: 0 },
  ]);
  assert.equal(paymentStatus(base, '2026-12-10'), 'Vence hoje');
  assert.equal(paymentStatus({ ...base, kind: 'barter' }, '2026-12-12'), 'Permuta em aberto');
});
