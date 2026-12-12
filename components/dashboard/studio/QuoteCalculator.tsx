'use client';

import { useState, type FormEvent } from 'react';
import { formatMoney, parseMoneyToCents, type Currency } from '@/lib/money';
import { CAMPAIGN_CURRENCIES } from '@/modules/campaigns/domain';
import { CopyMaterial } from './StudioForms';

const usages = [
  ['organic', 'Orgânico'], ['ads', 'Anúncios'], ['creator', 'Anúncios via perfil da criadora'], ['site', 'Site da marca'],
] as const;

export function QuoteCalculator() {
  const [result, setResult] = useState<{ text?: string; amount?: string; error?: string }>({});
  function calculate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = ['unit', 'rights', 'extra'].map((key) => String(data.get(key) ?? '').trim());
    if (raw.some((value) => value && !/^\d{1,8}(?:[.,]\d{1,2})?$/.test(value))) {
      setResult({ error: 'Use valores como 250,00.' });
      return;
    }
    const [unit, rights, extra] = raw.map((value) => parseMoneyToCents(value) ?? 0);
    const quantity = Number(data.get('quantity'));
    const currency = data.get('currency') as Currency;
    const uso = usages.find(([id]) => id === data.get('usage'))?.[1];
    if (!unit || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 || !CAMPAIGN_CURRENCIES.includes(currency)) {
      setResult({ error: 'Preencha o valor unitário, a moeda e a quantidade (1 a 99).' });
      return;
    }
    const amount = formatMoney(unit * quantity + rights + extra, currency);
    const text = [
      `Produção de ${quantity} ${String(data.get('deliverable')).trim()} · ${formatMoney(unit * quantity, currency)}`,
      `Uso e canal: ${uso}, ${String(data.get('channel')).trim() || 'a combinar'}`,
      String(data.get('days')).trim() && `Licença por ${data.get('days')} dias`,
      rights > 0 && `Licença de uso · ${formatMoney(rights, currency)}`,
      extra > 0 && `Extras · ${formatMoney(extra, currency)}`,
      `Total · ${amount}`,
    ].filter(Boolean).join('\n');
    setResult({ text, amount });
  }
  return <>
    <form className="stForm" onSubmit={calculate} onChange={() => { if (result.text || result.error) setResult({}); }}>
      <label>Entregável<input name="deliverable" defaultValue="vídeo(s) UGC Tech Canvas" required maxLength={100} /></label>
      <label>Quantidade<input name="quantity" type="number" min={1} max={99} defaultValue={1} required /></label>
      <label>Valor unitário<input name="unit" inputMode="decimal" placeholder="0,00" maxLength={12} required /></label>
      <label>Moeda<select name="currency">{CAMPAIGN_CURRENCIES.map((currency) => <option key={currency}>{currency}</option>)}</select></label>
      <label>Uso<select name="usage">{usages.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label>Destino da publicação<input name="channel" placeholder="Ex. Instagram da marca" maxLength={120} /></label>
      <label>Duração da licença (dias)<input name="days" type="number" min={1} max={3650} /></label>
      <label>Valor da licença<input name="rights" inputMode="decimal" maxLength={12} placeholder="0,00" /></label>
      <label>Custos extras<input name="extra" inputMode="decimal" maxLength={12} placeholder="0,00" /></label>
      <div className="stFormEnd"><button className="stButton">Calcular orçamento</button>{result.error && <p className="stLate" role="alert">{result.error}</p>}</div>
    </form>
    {result.text && <div className="stQuote" role="status"><small>Total do orçamento</small><strong>{result.amount}</strong>
      <p>{result.text}</p><CopyMaterial body={result.text} />
    </div>}
  </>;
}
