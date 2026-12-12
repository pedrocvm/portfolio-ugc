import type { Currency } from '@/lib/money';
import type { CollaborationStatus } from '@/modules/production/domain';

export const CAMPAIGN_STEPS = {
  accepted: ['Confirmada', 'Organizar a produção'],
  awaiting_terms: ['Aguardando alinhamento', 'Confirmar o combinado'],
  awaiting_product: ['Aguardando acesso ou produto', 'Conferir acesso ou recebimento'],
  awaiting_brief: ['Aguardando briefing', 'Revisar o briefing'],
  production_ready: ['Pronta para produzir', 'Preparar roteiro ou gravação'],
  in_production: ['Em produção', 'Avançar na gravação ou na edição'],
  delivered: ['Entregue', 'Acompanhar a aprovação'],
  in_revision: ['Em revisão', 'Resolver os ajustes'],
  approved: ['Aprovada', 'Conferir os pagamentos'],
  closed: ['Concluída', ''],
  cancelled: ['Cancelada', ''],
} satisfies Record<CollaborationStatus, [label: string, action: string]>;

export const COMPENSATION = {
  paid: 'Remunerada',
  barter: 'Permuta',
  reimbursement: 'Reembolso',
  hybrid: 'Mista',
  unpaid: 'Sem pagamento',
  unclear: 'A definir',
} as const;

export const PAYMENT_KINDS = {
  cash: 'Cachê',
  usage_license: 'Direitos de uso',
  reimbursement: 'Reembolso',
  barter: 'Permuta',
} as const;

export const CAMPAIGN_CURRENCIES = ['EUR', 'USD', 'GBP', 'BRL'] as const satisfies readonly Currency[];

export type PaymentKind = keyof typeof PAYMENT_KINDS;

export const CAMPAIGN_CADENCE = {
  once: 'Pontual', daily: 'Diária', weekly: 'Semanal', monthly: 'Mensal',
} as const;

export type Campaign = {
  id: string;
  brandId: string;
  brandName: string;
  title: string;
  status: CollaborationStatus;
  compensation: keyof typeof COMPENSATION;
  deadline: string | null;
  format?: string;
  cadence?: string;
  bookedThrough?: string;
  deliverables: string;
  nextStep: string;
  notes: string;
  updatedAt: string;
};

export type CampaignPayment = {
  id: string;
  campaignId: string | null;
  brandName: string;
  kind: PaymentKind;
  amountCents: number;
  currency: string;
  status: 'due' | 'invoiced' | 'paid' | 'written_off';
  dueAt: string | null;
  paidAt: string | null;
  invoiceRef: string;
  notes: string;
  updatedAt: string;
};

export function isOpenPayment(row: CampaignPayment) {
  return row.status === 'due' || row.status === 'invoiced';
}

export function isCashRevenue(row: CampaignPayment) {
  return row.kind === 'cash' || row.kind === 'usage_license';
}

export function isOpenCampaign(row: Campaign) {
  return row.status !== 'closed' && row.status !== 'cancelled';
}

export function hasDeliveryDue(row: Campaign) {
  return isOpenCampaign(row) && row.status !== 'delivered' && row.status !== 'approved';
}

/** The calendar month anchors receipts to payment date and open forecasts to
 * their due date. Late and undated balances stay visible across months. */
export function financeSummary(rows: CampaignPayment[], month: string, today: string) {
  const values = new Map<string, {
    currency: string;
    received: number;
    dueInMonth: number;
    overdue: number;
    open: number;
    undated: number;
    reimbursements: number;
    barter: number;
  }>();
  for (const row of rows) {
    if (row.status === 'written_off') continue;
    const entry = values.get(row.currency) ?? {
      currency: row.currency, received: 0, dueInMonth: 0, overdue: 0, open: 0,
      undated: 0, reimbursements: 0, barter: 0,
    };
    if (row.kind === 'barter' && (isOpenPayment(row) || row.paidAt?.startsWith(month))) {
      entry.barter += row.amountCents;
    }
    if (row.kind === 'reimbursement' && (isOpenPayment(row) || row.paidAt?.startsWith(month))) {
      entry.reimbursements += row.amountCents;
    }
    if (isCashRevenue(row)) {
      if (row.status === 'paid' && row.paidAt?.startsWith(month)) entry.received += row.amountCents;
      if (isOpenPayment(row)) {
        entry.open += row.amountCents;
        if (row.dueAt?.startsWith(month)) entry.dueInMonth += row.amountCents;
        if (row.dueAt && row.dueAt < today) entry.overdue += row.amountCents;
        if (!row.dueAt) entry.undated += row.amountCents;
      }
    }
    values.set(row.currency, entry);
  }
  return [...values.values()]
    .filter((entry) => entry.received || entry.open || entry.reimbursements || entry.barter)
    .sort((a, b) => a.currency.localeCompare(b.currency));
}

export function paymentStatus(row: CampaignPayment, today: string) {
  if (row.status === 'paid') return row.kind === 'barter' ? 'Concluída' : 'Recebido';
  if (row.status === 'written_off') return 'Encerrado';
  if (row.kind === 'barter') return 'Permuta em aberto';
  if (!row.dueAt) return 'Sem vencimento';
  if (row.dueAt < today) return 'Atrasado';
  return row.dueAt === today ? 'Vence hoje' : 'A receber';
}

export function campaignMoney(cents: number, currency: string) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency, currencyDisplay: 'code' })
    .format(cents / 100);
}

export function shortDate(value: string) {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(`${value.slice(0, 10)}T12:00:00Z`));
}
