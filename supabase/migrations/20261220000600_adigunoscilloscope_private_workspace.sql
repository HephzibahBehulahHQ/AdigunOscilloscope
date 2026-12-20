-- Account status is derived from the caller's verified provider session only.
begin;
create function public.adigunoscilloscope_session_info()
returns jsonb language sql stable security definer set search_path = ''
as $$
  with caller as (
    select auth.uid() as uid, auth.jwt() as claims, statement_timestamp() as checked_at
  ), verified as (
    select s.user_id, s.session_id, c.checked_at,
      least(s.expires_at, p.not_after, to_timestamp((c.claims->>'exp')::double precision)) as deadline
    from caller c
    join adigunoscilloscope_private.verified_sessions s
      on s.user_id = c.uid and s.session_id::text = c.claims->>'session_id'
    join auth.sessions p on p.id = s.session_id and p.user_id = s.user_id
    join auth.users u on u.id = s.user_id and u.email_confirmed_at is not null and u.is_anonymous is not true
    where c.claims->>'is_anonymous' is distinct from 'true'
      and jsonb_typeof(c.claims->'exp') = 'number'
      and case when c.claims->>'exp' ~ '^[0-9]{1,12}$'
        then (c.claims->>'exp')::bigint > extract(epoch from c.checked_at)
        else false end
      and s.expires_at > c.checked_at
      and (p.not_after is null or p.not_after > c.checked_at)
  )
  select jsonb_build_object(
    'userId', user_id, 'sessionEpoch', session_id,
    'serverNow', floor(extract(epoch from checked_at) * 1000),
    'expiresAt', floor(extract(epoch from deadline) * 1000)
  ) from verified;
$$;

-- Product-local verified session authority; no other product is affected.
create or replace function adigunoscilloscope_private.has_verified_session()
returns boolean language sql stable security definer set search_path = ''
as $$ select public.adigunoscilloscope_session_info() is not null; $$;

create function public.adigunoscilloscope_revoke_product_session()
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from adigunoscilloscope_private.verified_sessions
    where user_id = (select auth.uid())
      and session_id::text = (select auth.jwt()->>'session_id');
  return found;
end;
$$;
revoke all on function public.adigunoscilloscope_session_info(),
  public.adigunoscilloscope_revoke_product_session() from public, anon, authenticated;
grant execute on function public.adigunoscilloscope_session_info(),
  public.adigunoscilloscope_revoke_product_session() to authenticated;


-- Private native captures and profiles are accessed only through authenticated,
-- product-proof-bound RPCs. No user ID is accepted from a request body.
create table adigunoscilloscope_private.projects (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  name text not null check(length(name) between 1 and 120 and name=btrim(name)),
  document jsonb not null check(jsonb_typeof(document)='object' and octet_length(document::text)<=1048576),
  revision integer not null default 1 check(revision>0),
  updated_at timestamptz not null default statement_timestamp(),
  primary key(user_id,id)
);
create table adigunoscilloscope_private.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check(length(display_name)<=80),
  bio text not null default '' check(length(bio)<=600),
  avatar_png text check(avatar_png is null or length(avatar_png)<=350000),
  updated_at timestamptz not null default statement_timestamp()
);
alter table adigunoscilloscope_private.projects enable row level security;
alter table adigunoscilloscope_private.profiles enable row level security;
create policy adigunoscilloscope_project_owner on adigunoscilloscope_private.projects to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy adigunoscilloscope_project_verified on adigunoscilloscope_private.projects as restrictive to authenticated
  using((select adigunoscilloscope_private.has_verified_session())) with check((select adigunoscilloscope_private.has_verified_session()));
create policy adigunoscilloscope_profile_owner on adigunoscilloscope_private.profiles to authenticated
  using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy adigunoscilloscope_profile_verified on adigunoscilloscope_private.profiles as restrictive to authenticated
  using((select adigunoscilloscope_private.has_verified_session())) with check((select adigunoscilloscope_private.has_verified_session()));
revoke all on adigunoscilloscope_private.projects,adigunoscilloscope_private.profiles from public,anon,authenticated,service_role;
grant select,insert,update,delete on adigunoscilloscope_private.projects,adigunoscilloscope_private.profiles to service_role;

create function adigunoscilloscope_private.require_workspace_session(worker_proof text)
returns uuid language plpgsql volatile security definer set search_path=''
as $$
declare authority jsonb;
begin
  authority:=public.adigunoscilloscope_session_info();
  if adigunoscilloscope_private.worker_is_authorized(worker_proof) is not true
     or authority is null
     or (authority->>'expiresAt')::numeric<=extract(epoch from clock_timestamp())*1000 then
    raise exception 'Verified product session required' using errcode='42501';
  end if;
  return auth.uid();
end;
$$;
revoke all on function adigunoscilloscope_private.require_workspace_session(text) from public,anon,authenticated;

create function public.adigunoscilloscope_save_project(worker_proof text,project_id uuid,project_name text,project_document jsonb,expected_revision integer default null)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare subject uuid; saved adigunoscilloscope_private.projects; previous integer;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  if project_id is null or project_name is null or length(btrim(project_name)) not between 1 and 120
    or project_document is null or jsonb_typeof(project_document)<>'object'
    or octet_length(project_document::text)>1048576
    or project_document->>'product' is distinct from 'AdigunOscilloscope'
    or project_document->>'schemaVersion' is distinct from '1'
    or project_document->>'id' is distinct from project_id::text
    or project_document->>'name' is distinct from btrim(project_name)
    or jsonb_typeof(project_document->'settings') is distinct from 'object'
    or jsonb_typeof(project_document->'record') is distinct from 'object'
    or jsonb_typeof(project_document->'record'->'samples') is distinct from 'array' then
    raise exception 'Invalid native project' using errcode='22023';
  end if;
  if jsonb_array_length(project_document->'record'->'samples') not between 8 and 16000
    or exists(select 1 from jsonb_array_elements(project_document->'record'->'samples') sample where jsonb_typeof(sample)<>'number') then
    raise exception 'Invalid native samples' using errcode='22023';
  end if;
  -- Serialize the same owner/native ID without locking another user's project.
  perform pg_advisory_xact_lock(hashtextextended(subject::text||':'||project_id::text,0));
  select revision into previous from adigunoscilloscope_private.projects where user_id=subject and id=project_id for update;
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  if previous is not null then
    if expected_revision is distinct from previous then raise exception 'Cloud project changed; reopen or save a separate copy' using errcode='40001'; end if;
    update adigunoscilloscope_private.projects set name=btrim(project_name),document=project_document,revision=previous+1,updated_at=statement_timestamp()
      where user_id=subject and id=project_id returning * into saved;
  else
    if expected_revision is not null then raise exception 'Cloud project is no longer available' using errcode='40001'; end if;
    insert into adigunoscilloscope_private.projects(user_id,id,name,document) values(subject,project_id,btrim(project_name),project_document) returning * into saved;
  end if;
  return jsonb_build_object('id',saved.id,'name',saved.name,'revision',saved.revision,'updatedAt',saved.updated_at,'document',saved.document);
end;
$$;
create function public.adigunoscilloscope_list_projects(worker_proof text,page_offset integer default 0,page_size integer default 50)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare subject uuid; result jsonb;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  if page_offset is null or page_size is null or page_offset not between 0 and 100000 or page_size not between 1 and 100 then raise exception 'Invalid page' using errcode='22023'; end if;
  select coalesce(jsonb_agg(row_to_json(record)),'[]'::jsonb) into result from (
    select id,name,revision,updated_at as "updatedAt" from adigunoscilloscope_private.projects where user_id=subject order by updated_at desc,id limit page_size offset page_offset
  ) record;
  return result;
end;
$$;
create function public.adigunoscilloscope_get_project(worker_proof text,project_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare subject uuid; result jsonb;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  select jsonb_build_object('id',id,'name',name,'revision',revision,'updatedAt',updated_at,'document',document) into result from adigunoscilloscope_private.projects where user_id=subject and id=project_id;
  return result;
end;
$$;
create function public.adigunoscilloscope_delete_project(worker_proof text,project_id uuid,expected_revision integer)
returns boolean language plpgsql volatile security definer set search_path=''
as $$
declare subject uuid; previous integer;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  perform pg_advisory_xact_lock(hashtextextended(subject::text||':'||project_id::text,0));
  select revision into previous from adigunoscilloscope_private.projects where user_id=subject and id=project_id for update;
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  if previous is null then return false; end if;
  if expected_revision is distinct from previous then raise exception 'Cloud project changed; reopen before deleting' using errcode='40001'; end if;
  delete from adigunoscilloscope_private.projects where user_id=subject and id=project_id and revision=expected_revision;
  return found;
end;
$$;
create function public.adigunoscilloscope_get_profile(worker_proof text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare subject uuid; result jsonb;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  select jsonb_build_object('displayName',display_name,'bio',bio,'avatarPng',avatar_png,'updatedAt',updated_at) into result from adigunoscilloscope_private.profiles where user_id=subject;
  return coalesce(result,jsonb_build_object('displayName','','bio','','avatarPng',null,'updatedAt',null));
end;
$$;
create function public.adigunoscilloscope_save_profile(worker_proof text,display_name text,biography text,avatar_png text default null)
returns jsonb language plpgsql volatile security definer set search_path=''
as $$
declare subject uuid; image bytea; width integer; height integer;
begin
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  if display_name is null or biography is null or length(btrim(display_name))>80 or length(biography)>600 then raise exception 'Invalid profile' using errcode='22023'; end if;
  if avatar_png is not null then
    if length(avatar_png)>350000 or avatar_png !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' then raise exception 'PNG avatar required' using errcode='22023'; end if;
    image:=decode(substr(avatar_png,23),'base64');
    if octet_length(image) not between 33 and 262144 or substring(image from 1 for 8)<>decode('89504e470d0a1a0a','hex') or substring(image from 13 for 4)<>convert_to('IHDR','UTF8') then raise exception 'Invalid PNG avatar' using errcode='22023'; end if;
    width:=get_byte(image,16)*16777216+get_byte(image,17)*65536+get_byte(image,18)*256+get_byte(image,19);
    height:=get_byte(image,20)*16777216+get_byte(image,21)*65536+get_byte(image,22)*256+get_byte(image,23);
    if width not between 1 and 256 or height not between 1 and 256 then raise exception 'Avatar exceeds 256 pixels' using errcode='22023'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(subject::text||':profile',0));
  perform 1 from adigunoscilloscope_private.profiles where user_id=subject for update;
  subject:=adigunoscilloscope_private.require_workspace_session(worker_proof);
  insert into adigunoscilloscope_private.profiles(user_id,display_name,bio,avatar_png) values(subject,btrim(display_name),biography,avatar_png)
    on conflict(user_id) do update set display_name=excluded.display_name,bio=excluded.bio,avatar_png=excluded.avatar_png,updated_at=statement_timestamp();
  return public.adigunoscilloscope_get_profile(worker_proof);
end;
$$;
revoke all on function public.adigunoscilloscope_save_project(text,uuid,text,jsonb,integer),public.adigunoscilloscope_list_projects(text,integer,integer),public.adigunoscilloscope_get_project(text,uuid),public.adigunoscilloscope_delete_project(text,uuid,integer),public.adigunoscilloscope_get_profile(text),public.adigunoscilloscope_save_profile(text,text,text,text) from public,anon,authenticated;
grant execute on function public.adigunoscilloscope_save_project(text,uuid,text,jsonb,integer),public.adigunoscilloscope_list_projects(text,integer,integer),public.adigunoscilloscope_get_project(text,uuid),public.adigunoscilloscope_delete_project(text,uuid,integer),public.adigunoscilloscope_get_profile(text),public.adigunoscilloscope_save_profile(text,text,text,text) to authenticated;
commit;
