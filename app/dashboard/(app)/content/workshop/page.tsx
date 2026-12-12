import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { listCampaigns } from '@/modules/campaigns/service';
import { listStudioMaterials } from '@/modules/studio/service';
import { StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { MaterialForm } from '@/components/dashboard/studio/StudioForms';
import { MaterialShelf } from '@/components/dashboard/studio/MaterialShelf';

export const dynamic = 'force-dynamic';
const root = '/dashboard/content/workshop';

export default async function WorkshopPage({ searchParams }: {
  searchParams: Promise<{ type?: string; campaign?: string; edit?: string }>;
}) {
  await requireUser();
  const [params, campaigns, materials] = await Promise.all([searchParams, listCampaigns(), listStudioMaterials(['script'])]);
  const editing = materials.find((item) => item.id === params.edit);
  const brandMode = params.type === 'campaign' || Boolean(editing?.collaboration_id) || Boolean(params.campaign);
  const campaign = campaigns.find((row) => row.id === (editing?.collaboration_id ?? params.campaign));
  const drafts = brandMode
    ? `Trabalho: ${campaign?.title ?? '[nome da campanha]'}\nObjetivo da marca: [ação que o público deve tomar]\n\n1. Abertura (0–3s) — mostre [a situação que o público reconhece].\n2. Gravação de tela — demonstre [o fluxo no app em três passos].\n3. Antes e depois — mostre [o resultado que dá para ver].\n4. Fechamento — convide a pessoa a [ação combinada com a marca].\n\nCapturas e materiais necessários: [listar].`
    : 'Tema do perfil: [uma tarefa prática no app]\n\n1. Abertura (0–3s) — mostre o resultado que dá vontade de testar.\n2. Situação — explique para quem serve.\n3. Tela — grave o passo a passo e use o Canvas para destacar as ações.\n4. Fechamento — diga quando vale usar e convide a pessoa a salvar ou testar.\n\nRecortes de tela e textos: [listar].';
  return <div className="stPage">
    <StudioHeader title="Roteiros Tech Canvas" text="Estruture a demonstração do app, da abertura à captura de tela."
      action={<Link className="stButton stSecondary" href={campaign ? `/dashboard/content?campaign=${campaign.id}` : '/dashboard/content'}>Calendário editorial</Link>} />
    <StudioTabs label="Tipo de roteiro" tabs={[
      { label: 'Perfil da Carol', href: root, active: !brandMode },
      { label: 'Campanha', href: root + '?type=campaign', active: brandMode },
    ]} />
    <StudioPanel title={editing ? 'Editar roteiro' : 'Novo roteiro'} action={editing && <Link className="stTextLink" href={root + (brandMode ? '?type=campaign' : '')}>Novo roteiro</Link>}>
      <MaterialForm key={editing?.id ?? (campaign?.id || String(brandMode))} id={editing?.id ?? randomUUID()} kind="script" item={editing}
        campaign={campaign?.id} campaigns={brandMode ? campaigns : []} draft={drafts} />
    </StudioPanel>
    <MaterialShelf title="Histórico de roteiros" materials={materials} route={root} />
  </div>;
}
