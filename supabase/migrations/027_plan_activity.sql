-- Migration 027 : journal des invitations et des réponses (cloche « Activité »)
--
-- Le journal est écrit par un trigger, donc quel que soit le chemin emprunté : tableau de bord,
-- lien reçu par e-mail, page d'un invité externe, désistement… Les noms sont copiés au moment de
-- l'événement : la ligne reste lisible même si la personne est ensuite retirée du service.
--
-- L'historique commence à l'application de cette migration (la base n'enregistrait pas les dates
-- de réponse auparavant).
--
-- Accès : aucune policy, donc aucune lecture directe depuis le navigateur. Le serveur filtre
-- selon les droits (admin : son église ; responsable : ses équipes) dans lib/activity.server.ts.
--
-- À exécuter UNE fois dans le SQL Editor Supabase (idempotent).

create table if not exists public.plan_activity (
  id            uuid primary key default gen_random_uuid(),
  church_id     uuid not null,
  plan_id       uuid not null references public.plans(id) on delete cascade,
  team_id       uuid references public.teams(id) on delete cascade,
  -- Sans clé étrangère : le journal survit au retrait de la personne.
  assignment_id uuid not null,
  user_id       uuid,
  kind          text not null check (kind in ('invited', 'confirmed', 'declined')),
  person_name   text not null,
  position_name text,
  created_at    timestamptz not null default now()
);
create index if not exists plan_activity_church_date on public.plan_activity (church_id, created_at desc);

-- Lignes déjà lues, par personne. `item_key` désigne une ligne du journal (« a:<id> ») ou une
-- alerte « sans réponse » (« w:<affectation>:<date d'envoi> »).
create table if not exists public.plan_activity_reads (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  item_key text not null,
  read_at  timestamptz not null default now(),
  primary key (user_id, item_key)
);

alter table public.plan_activity       enable row level security;
alter table public.plan_activity_reads enable row level security;
revoke all on public.plan_activity, public.plan_activity_reads from anon, authenticated;
grant select, insert, update, delete on public.plan_activity, public.plan_activity_reads to service_role;

create or replace function public.log_plan_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_church   uuid;
  v_team     uuid;
  v_position text;
  v_name     text;
begin
  select pl.church_id into v_church from public.plans pl where pl.id = new.plan_id;
  if v_church is null then
    return null;
  end if;

  select po.name, po.team_id into v_position, v_team from public.positions po where po.id = new.position_id;

  v_name := nullif(trim(new.external_name), '');
  if v_name is null then
    select nullif(trim(concat_ws(' ', p.first_name, p.last_name)), '') into v_name
      from public.profiles p where p.id = new.user_id;
  end if;

  if new.invitation_sent_at is not null and new.invitation_sent_at is distinct from old.invitation_sent_at then
    insert into public.plan_activity (church_id, plan_id, team_id, assignment_id, user_id, kind, person_name, position_name)
    values (v_church, new.plan_id, coalesce(new.team_id, v_team), new.id, new.user_id, 'invited', coalesce(v_name, 'Un·e bénévole'), v_position);
  end if;

  if new.status is distinct from old.status and new.status in ('confirmed', 'declined') then
    insert into public.plan_activity (church_id, plan_id, team_id, assignment_id, user_id, kind, person_name, position_name)
    values (v_church, new.plan_id, coalesce(new.team_id, v_team), new.id, new.user_id, new.status, coalesce(v_name, 'Un·e bénévole'), v_position);
  end if;

  return null;
exception when others then
  -- Le journal est secondaire : il ne doit jamais empêcher un bénévole de répondre.
  raise warning 'log_plan_activity: %', sqlerrm;
  return null;
end;
$$;
revoke all on function public.log_plan_activity() from public, anon, authenticated;

drop trigger if exists plan_assignments_log_activity on public.plan_assignments;
create trigger plan_assignments_log_activity
  after update of status, invitation_sent_at on public.plan_assignments
  for each row execute function public.log_plan_activity();
