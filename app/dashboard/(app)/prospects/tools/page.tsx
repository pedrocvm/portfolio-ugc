import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { listStudioBrands, listStudioMaterials } from '@/modules/studio/service';
import { StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { MaterialForm } from '@/components/dashboard/studio/StudioForms';
import { MaterialShelf, PrintPreview } from '@/components/dashboard/studio/MaterialShelf';
import { QuoteCalculator } from '@/components/dashboard/studio/QuoteCalculator';

export const dynamic = 'force-dynamic';
const root = '/dashboard/prospects/tools';
const tabs = [['pitch', 'Pitch'], ['price', 'Orçamento'], ['contract', 'Minuta']] as const;

export default async function SalesToolsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; brand?: string; edit?: string; draft?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const tab = tabs.find(([id]) => id === params.tab)?.[0] ?? 'pitch';
  const route = `${root}?tab=${tab}`;
  if (tab === 'price') return <div className="stPage">
    <StudioHeader title="Ferramentas de prospecção" />
    <StudioTabs label="Ferramentas" tabs={tabs.map(([id, label]) => ({ label, href: `${root}?tab=${id}`, active: id === tab }))} />
    <StudioPanel title="Calcular um orçamento"><p className="stHint">Preencha seus valores para produção, licença e extras.</p><QuoteCalculator /></StudioPanel>
  </div>;

  const [brands, history] = await Promise.all([listStudioBrands(), listStudioMaterials([tab])]);
  const editing = history.find((item) => item.id === params.edit);
  const brand = brands.find((row) => row.id === (editing?.brand_id ?? params.brand));
  const contact = brand?.name ?? '[nome da marca]';
  const useDraft = !editing && (params.draft === '1' || brand);
  const draft = useDraft && (tab === 'pitch'
    ? `Oi, equipe da ${contact}! Sou a Carol, criadora de UGC Tech Canvas.\n\nVi [funcionalidade] e pensei em mostrar como [público] pode [resolver uma tarefa] com o app. A ideia é abrir com [problema], demonstrar a solução na tela e fechar com [ação].\n\nMeu portfólio está em https://carolqueiroz.pt/. Posso mandar duas ideias de vídeo para vocês avaliarem?`
    : `MINUTA DE COLABORAÇÃO\n\nPartes: Carol Queiroz e ${contact}.\n\nEscopo e entregáveis: [formatos, quantidades e características].\nPrazos: [briefing, acesso, revisão e entrega].\nAprovação: [responsável e rodadas de ajuste].\nRemuneração: [valor, moeda, parcelas e vencimento].\nDireitos de uso: [destinos, formatos, mídia orgânica ou paga e prazo].\nAlterações e cancelamento: [condições combinadas].\n\nAssinaturas e data: [preencher após revisão das partes].`);

  return <div className="stPage">
    <StudioHeader title="Ferramentas de prospecção" />
    <StudioTabs label="Ferramentas" tabs={tabs.map(([id, label]) => ({ label, href: `${root}?tab=${id}`, active: id === tab }))} />
    <StudioPanel title={editing ? 'Editar material' : tab === 'pitch' ? 'Preparar um pitch' : 'Preparar uma minuta'}
      action={<Link className="stTextLink" href={editing ? route : route + '&draft=1'}>{editing ? 'Novo material' : 'Usar modelo'}</Link>}>
      {tab === 'contract' && <p className="stHint">Revise os dados e os termos com as partes antes de usar a minuta.</p>}
      <MaterialForm key={editing?.id ?? String(useDraft) + (brand?.id ?? '')} id={editing?.id ?? randomUUID()} item={editing} kind={tab}
        brand={brand?.id} brands={brands.map(({ id, name }) => ({ id, label: name }))} draft={draft || undefined} />
      {editing && tab === 'contract' && <PrintPreview item={editing} />}
    </StudioPanel>
    <MaterialShelf title={tab === 'pitch' ? 'Pitches salvos' : 'Minutas salvas'} materials={history} route={route} />
  </div>;
}
