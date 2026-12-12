import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { contactUrl, STUDIO_CHANNELS } from '@/modules/studio/domain';
import { listStudioBrands, listStudioLeads } from '@/modules/studio/service';
import { StudioEmpty, StudioHeader } from '@/components/dashboard/studio/Studio';

export const dynamic = 'force-dynamic';
const root = '/dashboard/outreach';
const channels = ['email', 'instagram', 'form'] as const;

export default async function OutreachPage({ searchParams }: {
  searchParams: Promise<{ region?: string; channel?: string; niche?: string; state?: string }>;
}) {
  await requireUser();
  const [params, brands, leads] = await Promise.all([searchParams, listStudioBrands(), listStudioLeads(true)]);
  const available = brands.filter((brand) => brand.status === 'active' || brand.status === 'nurture');
  const contacted = new Set(leads.filter((lead) => lead.first_contact_on || ['outreach','replied','commercial_qualification','proposal','negotiation','won'].includes(lead.stage)).map((lead) => lead.brand_id));
  const options = (values: Array<string | null>) => [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) => a.localeCompare(b));
  const countries = options(available.map((brand) => brand.country_code));
  const niches = options(available.map((brand) => brand.category_primary));
  const selected = channels.find((channel) => channel === params.channel);
  const rows = available.filter((brand) => (!params.region || brand.country_code === params.region) &&
    (!params.niche || brand.category_primary === params.niche) &&
    (!selected || contactUrl(brand, selected)) &&
    (!params.state || (params.state === 'sent' ? contacted.has(brand.id) : !contacted.has(brand.id))));
  const countryName = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
  return <div className="stPage">
    <StudioHeader title="Abordagem" text="Escolha uma marca da sua base, prepare o pitch e registre o contato."
      action={<Link className="stButton" href="/dashboard/brands?new=1">+ Cadastrar marca</Link>} />
    <form className="stSearch" action={root}>
      <label>País<select name="region" defaultValue={params.region ?? ''}><option value="">Todos</option>
        {countries.map((country) => <option key={country} value={country}>{/^[A-Z]{2}$/.test(country) ? countryName.of(country) : country}</option>)}</select></label>
      <label>Nicho<select name="niche" defaultValue={params.niche ?? ''}><option value="">Todos</option>
        {niches.map((niche) => <option key={niche}>{niche}</option>)}</select></label>
      <label>Canal<select name="channel" defaultValue={selected ?? ''}><option value="">Todos</option>
        {channels.map((channel) => <option key={channel} value={channel}>{STUDIO_CHANNELS[channel]}</option>)}</select></label>
      <label>Visão<select name="state" defaultValue={params.state ?? ''}><option value="">Todas</option><option value="new">Por abordar</option><option value="sent">Já contatadas</option></select></label>
      <button className="stButton stSecondary">Filtrar</button>
    </form>
    {rows.length ? <ul className="stCards">{rows.map((brand) => <li className="stPanel" key={brand.id}>
      <p className="stKicker">{brand.category_primary || 'Marca'}{brand.country_code && ' · ' + brand.country_code}</p>
      <h2>{brand.name}</h2>
      <p>{contacted.has(brand.id) ? 'Contato registrado' : 'Por abordar'}</p>
      <div className="stActions">{(selected ? [selected] : channels).map((channel) => {
        const href = contactUrl(brand, channel);
        return href && <a className="stTextLink" key={channel} href={href} target="_blank" rel="noreferrer">{STUDIO_CHANNELS[channel]} ↗</a>;
      })}</div>
      <div className="stActions">
        <Link className="stButton stSecondary" href={`/dashboard/prospects/tools?tab=pitch&brand=${brand.id}`}>Preparar pitch</Link>
        <Link className="stTextLink" href={`/dashboard/prospects?new=1&brand=${brand.id}${selected ? '&channel=' + selected : ''}`}>Registrar oportunidade</Link>
      </div>
    </li>)}</ul> : <StudioEmpty>Cadastre uma marca ou ajuste os filtros para encontrar um contato.</StudioEmpty>}
  </div>;
}
