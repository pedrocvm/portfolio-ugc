import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { contactUrl, safePublicUrl } from '@/modules/studio/domain';
import { listStudioBrands } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader, StudioPanel } from '@/components/dashboard/studio/Studio';
import { BrandForm } from '@/components/dashboard/studio/StudioForms';

export const dynamic = 'force-dynamic';
const root = '/dashboard/brands';
const statuses: Record<string, string> = { active: 'Ativa', nurture: 'Para prospectar', archived: 'Arquivada', blocked: 'Evitar contato' };

export default async function BrandsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; new?: string; edit?: string }>;
}) {
  await requireUser();
  const [params, brands] = await Promise.all([searchParams, listStudioBrands()]);
  const q = (typeof params.q === 'string' ? params.q : '').trim().toLocaleLowerCase();
  const status = params.status && Object.hasOwn(statuses, params.status) ? params.status : '';
  const shown = brands.filter((brand) => (!status || brand.status === status) &&
    (!q || [brand.name, brand.category_primary, brand.instagram, brand.contact, brand.country_code].some((value) => value?.toLocaleLowerCase().includes(q))));
  const editing = brands.find((brand) => brand.id === params.edit);

  return <div className="stPage">
    <StudioHeader title="Marcas" text="Contatos e observações para encontrar a marca certa na hora de abordar."
      action={<Link className="stButton" href={`${root}?new=1`}>+ Nova marca</Link>} />
    {(params.new || editing) && <StudioPanel title={editing ? 'Editar marca' : 'Nova marca'} action={<Link className="stTextLink" href={root}>Fechar</Link>}>
      <BrandForm key={editing?.id ?? 'new'} id={editing?.id ?? randomUUID()} brand={editing} />
    </StudioPanel>}
    <form className="stSearch" action={root}>
      <label>Buscar marca<input name="q" defaultValue={q} type="search" maxLength={120} /></label>
      <label>Situação<select name="status" defaultValue={status}><option value="">Todas</option>
        {Object.entries(statuses).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <button className="stButton stSecondary">Filtrar</button>
    </form>
    {shown.length ? <ul className="stCards">{shown.map((brand) => {
      const instagram = contactUrl(brand, 'instagram');
      const website = brand.website_url && safePublicUrl(brand.website_url);
      return <li className="stPanel" key={brand.id}>
        <p className="stKicker">{[brand.category_primary, brand.country_code].filter(Boolean).join(' · ') || 'Marca'}</p>
        <h2>{brand.name}</h2><p>{statuses[brand.status] ?? brand.status}</p>
        {brand.contact && <small>{brand.contact}</small>}
        {brand.people.map((person, i) => <small key={i}>{[person.name, person.email].filter(Boolean).join(' · ')}</small>)}
        {brand.notes && <p className="stExcerpt">{brand.notes}</p>}
        <div className="stActions">
          <Link className="stTextLink" href={`${root}?edit=${brand.id}`}>Editar</Link>
          {brand.status !== 'blocked' && <Link className="stTextLink" href={`/dashboard/prospects?new=1&brand=${brand.id}`}>Criar oportunidade</Link>}
          {instagram && <a className="stTextLink" href={instagram} target="_blank" rel="noreferrer">Instagram ↗</a>}
          {website && <a className="stTextLink" href={website} target="_blank" rel="noreferrer">Site ↗</a>}
        </div>
      </li>;
    })}</ul> : <StudioEmpty>Nenhuma marca encontrada.</StudioEmpty>}
  </div>;
}
