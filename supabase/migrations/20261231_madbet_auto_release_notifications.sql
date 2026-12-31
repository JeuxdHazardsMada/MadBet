-- Publication automatique des versions par GitHub Actions.
-- Après application de cette migration, ajouter les secrets SUPABASE_URL
-- et SUPABASE_SERVICE_ROLE_KEY dans GitHub > Settings > Secrets and variables > Actions.
alter table public.madbet_app_releases alter column published_by drop not null;

create or replace function public.madbet_publish_release_from_ci(
  p_version text,
  p_notes text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Publication réservée au service de déploiement.';
  end if;
  if p_version is null or p_version !~ '^[0-9]+\.[0-9]+\.[0-9]+$' then
    raise exception 'Format de version invalide.';
  end if;
  if length(coalesce(p_notes,'')) > 1200 then
    raise exception 'Les notes ne doivent pas dépasser 1200 caractères.';
  end if;
  insert into public.madbet_app_releases(version, notes, published_by)
  values (p_version, coalesce(p_notes,''), null)
  on conflict (version) do nothing;
  return jsonb_build_object('success', true, 'version', p_version);
end;
$$;
revoke all on function public.madbet_publish_release_from_ci(text,text) from public, anon, authenticated;
grant execute on function public.madbet_publish_release_from_ci(text,text) to service_role;
