import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { listStudioMaterials } from '@/modules/studio/service';
import { StudioHeader, StudioPanel, StudioTabs } from '@/components/dashboard/studio/Studio';
import { MaterialForm } from '@/components/dashboard/studio/StudioForms';
import { MaterialShelf } from '@/components/dashboard/studio/MaterialShelf';

export const dynamic = 'force-dynamic';
const root = '/dashboard/help';

export default async function HelpPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; edit?: string; new?: string }>;
}) {
  await requireUser();
  const params = await searchParams;
  const support = params.tab === 'support';
  const kind = support ? 'help' : 'resource';
  const route = support ? root + '?tab=support' : root;
  const materials = await listStudioMaterials([kind]);
  const editing = materials.find((item) => item.id === params.edit);
  return <div className="stPage">
    <StudioHeader title="Recursos e ajuda" text="Biblioteca privada e pendências compartilhadas com quem tem acesso ao Carol OS."
      action={<Link className="stButton" href={route + (support ? '&' : '?') + 'new=1'}>{support ? '+ Registrar pedido' : '+ Salvar referência'}</Link>} />
    <StudioTabs label="Recursos e ajuda" tabs={[
      { label: 'Biblioteca de recursos', href: root, active: !support },
      { label: 'Pedidos de ajuda', href: root + '?tab=support', active: support },
    ]} />
    {(params.new || editing) && <StudioPanel title={support ? 'Pedido de ajuda' : 'Referência'} action={<Link className="stTextLink" href={route}>Fechar</Link>}>
      <MaterialForm key={editing?.id ?? kind} id={editing?.id ?? randomUUID()} kind={kind} item={editing} />
    </StudioPanel>}
    <MaterialShelf title={support ? 'Pedidos registrados' : 'Referências salvas'} materials={materials} route={route} />
    <StudioPanel title="Onde fazer cada coisa">
      <ul className="stRows">
        <li><Link className="stRow" href="/dashboard/tasks"><span><strong>Organizar o dia</strong><small>Registrar tarefas e acompanhar prazos</small></span>→</Link></li>
        <li><Link className="stRow" href="/dashboard/prospects"><span><strong>Retomar uma negociação</strong><small>Ver oportunidades e datas de retorno</small></span>→</Link></li>
        <li><Link className="stRow" href="/dashboard/campaigns/finance"><span><strong>Conferir pagamentos</strong><small>Consultar vencimentos, valores e recebimentos</small></span>→</Link></li>
      </ul>
    </StudioPanel>
  </div>;
}
