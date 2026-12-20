// Isolated PostgreSQL only. No hosted queries, Auth sessions or provider writes.
import assert from 'node:assert/strict';import{readFile}from'node:fs/promises';
const{PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');const db=new PGlite();
const migration=await readFile(new URL('../supabase/migrations/20261220000600_adigunoscilloscope_private_workspace.sql',import.meta.url),'utf8');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),[a,b,a1,a2,b1,p1,p2]=[1,2,3,4,5,6,7].map(uuid),proof='a'.repeat(72),exp=Math.floor(Date.now()/1000)+1800;
let assertions=0;const check=(actual,expected)=>{assert.deepEqual(actual,expected);assertions++};const scalar=async(q,args=[])=>(await db.query('select '+q+' as value',args)).rows[0].value;
const claims=async(fields={})=>{await db.exec('reset role');await scalar("set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:a,session_id:a1,exp,...fields})]);await db.exec('set role authenticated')};
const denied=async(fn,pattern=/permission denied|Verified product session required|42501/i)=>{await assert.rejects(fn,pattern);assertions++};
const doc=(id,name)=>({product:'AdigunOscilloscope',schemaVersion:1,id,name,settings:{shape:'sine'},record:{samples:[0,1,-1,0,1,-1,0,1]}});
const save=(id,name,revision=null,body=doc(id,name),key=proof)=>scalar('public.adigunoscilloscope_save_project($1,$2,$3,$4::jsonb,$5)',[key,id,name,JSON.stringify(body),revision]);
const list=(key=proof)=>scalar('public.adigunoscilloscope_list_projects($1)',[key]);const get=id=>scalar('public.adigunoscilloscope_get_project($1,$2)',[proof,id]);const remove=(id,key=proof,revision=1)=>scalar('public.adigunoscilloscope_delete_project($1,$2,$3)',[key,id,revision]);
const profile=()=>scalar('public.adigunoscilloscope_get_profile($1)',[proof]);const setProfile=(name,bio,avatar=null)=>scalar('public.adigunoscilloscope_save_profile($1,$2,$3,$4)',[proof,name,bio,avatar]);
const info=()=>scalar('public.adigunoscilloscope_session_info()');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select(auth.jwt()->>'sub')::uuid$$;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,is_anonymous boolean default false);
 create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
 create schema adigunoscilloscope_private;grant usage on schema adigunoscilloscope_private to authenticated;
 create table adigunoscilloscope_private.verified_sessions(session_id uuid primary key,user_id uuid,expires_at timestamptz);
 create function adigunoscilloscope_private.has_verified_session() returns boolean language sql stable security definer as $$select false$$;
 revoke all on function adigunoscilloscope_private.has_verified_session() from public;grant execute on function adigunoscilloscope_private.has_verified_session() to authenticated;
 create function adigunoscilloscope_private.worker_is_authorized(worker_proof text) returns boolean language sql stable as $$select worker_proof=repeat('a',72)$$;
 revoke all on function adigunoscilloscope_private.worker_is_authorized(text) from public,anon,authenticated;
 `);
 for(const id of[a,b])await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[id]);
 for(const[sid,uid]of[[a1,a],[a2,a],[b1,b]]){await db.query('insert into auth.sessions values($1,$2,null)',[sid,uid]);await db.query("insert into adigunoscilloscope_private.verified_sessions values($1,$2,now()+interval '1 hour')",[sid,uid])}
 await db.exec(migration);await claims();check((await info()).userId,a);check((await info()).sessionEpoch,a1);check((await info()).expiresAt,exp*1000);
 const first=await save(p1,'A capture');check(first.revision,1);const second=await save(p2,'A second capture');check((await list()).length,2);check((await get(p1)).name,'A capture');check(second.id,p2);
 const renamed=await save(p1,'A renamed',1);check(renamed.id,p1);check(renamed.revision,2);
 await denied(()=>save(p1,'Old external copy',null),/Cloud project changed/);await denied(()=>save(p1,'Stale',1),/Cloud project changed/);check((await get(p1)).name,'A renamed');await denied(()=>remove(p1,proof,1),/Cloud project changed/);await denied(()=>remove(p1,proof,null),/Cloud project changed/);check((await get(p1)).name,'A renamed');
 await denied(()=>save(p2,'Wrong native ID',1,doc(p1,'Wrong native ID')),/Invalid native project/);
 await denied(()=>save(p2,'Bad samples',1,{...doc(p2,'Bad samples'),record:{samples:['not a voltage']}}),/Invalid native samples/);
 await denied(()=>save(p2,'Oversized',1,{...doc(p2,'Oversized'),extra:'X'.repeat(1048576)}),/Invalid native project/);
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
 const pa=await setProfile('A profile','Private A biography',png);check(pa.displayName,'A profile');check(pa.avatarPng,png);await denied(()=>setProfile('X'.repeat(81),'bio'),/Invalid profile/);await denied(()=>setProfile('A','bio','data:image/svg+xml;base64,PHN2Zy8+'),/PNG avatar required/);
 const oversized=Buffer.from(png.split(',')[1],'base64');oversized.writeUInt32BE(257,16);await denied(()=>setProfile('A','bio','data:image/png;base64,'+oversized.toString('base64')),/Avatar exceeds/);
 for(const table of['projects','profiles']){for(const sql of[`select * from adigunoscilloscope_private.${table}`,`truncate adigunoscilloscope_private.${table}`])await denied(()=>db.exec(sql));check(await scalar("has_table_privilege('authenticated',$1,'SELECT')",['adigunoscilloscope_private.'+table]),false);}
 await claims({sub:b,session_id:b1});check(await list(),[]);check(await get(p1),null);check(await remove(p1),false);check((await profile()).displayName,'');const ownB=await save(p1,'B same native ID');check(ownB.name,'B same native ID');await setProfile('B profile','B biography');
 await claims();check((await get(p1)).name,'A renamed');check((await profile()).displayName,'A profile');
 for(const fields of[{exp:0},{exp:undefined},{exp:'wrong'},{session_id:b1},{is_anonymous:true},{sub:b}]){await claims(fields);check(await info(),null);await denied(()=>list());await denied(()=>save(p1,'Denied',2));await denied(()=>profile());await denied(()=>remove(p2));}
 await claims();await denied(()=>list(null));await denied(()=>remove(p2,null));await denied(()=>list('b'.repeat(72)));await denied(()=>remove(p2,'b'.repeat(72)));
 await db.exec('set role anon');await denied(()=>list());await denied(()=>info());
 await claims({sub:b,session_id:b1});check(await remove(p1),true);check(await list(),[]);await claims();check((await list()).length,2);
 check(await scalar('public.adigunoscilloscope_revoke_product_session()'),true);check(await scalar('public.adigunoscilloscope_revoke_product_session()'),false);check(await info(),null);await denied(()=>list());await claims({session_id:a2});check((await info()).userId,a);check((await list()).length,2);
 for(const[change,restore]of[["update auth.users set is_anonymous=true where id='"+a+"'","update auth.users set is_anonymous=false where id='"+a+"'"],["update auth.sessions set not_after=now() where id='"+a2+"'","update auth.sessions set not_after=null where id='"+a2+"'"],["update auth.users set email_confirmed_at=null where id='"+a+"'","update auth.users set email_confirmed_at=now() where id='"+a+"'"],["update adigunoscilloscope_private.verified_sessions set expires_at=now() where session_id='"+a2+"'","update adigunoscilloscope_private.verified_sessions set expires_at=now()+interval '1 hour' where session_id='"+a2+"'"]]){await db.exec('reset role;'+change+';set role authenticated');check(await info(),null);await denied(()=>list());await db.exec('reset role;'+restore+';set role authenticated');check((await info()).userId,a);}
 // Controlled phase cut-point: expire the real fixture session immediately after
 // its first successful authority check. The unmodified production write functions
 // must recheck after locks and roll back, rather than commit under stale authority.
 // PGlite is single-connection: this is not a two-connection lock-scheduling claim.
 await claims({session_id:a2});
 await db.exec(`reset role;
 alter function adigunoscilloscope_private.require_workspace_session(text) rename to fixture_original_require;
 create function adigunoscilloscope_private.require_workspace_session(worker_proof text) returns uuid language plpgsql volatile security definer set search_path='' as $$
 declare subject uuid;
 begin
   subject:=adigunoscilloscope_private.fixture_original_require(worker_proof);
   update adigunoscilloscope_private.verified_sessions set expires_at=clock_timestamp()-interval '1 second' where user_id=subject and session_id::text=auth.jwt()->>'session_id';
   return subject;
 end;$$;
 revoke all on function adigunoscilloscope_private.require_workspace_session(text) from public,anon,authenticated;
 set role authenticated;`);
 await denied(()=>save(p1,'Expired during lock',2));
 await denied(()=>remove(p1,proof,2));
 await denied(()=>setProfile('Expired during lock','No write'));
 await db.exec('reset role');
 check((await db.query('select name from adigunoscilloscope_private.projects where user_id=$1 and id=$2',[a,p1])).rows[0].name,'A renamed');
 check((await db.query('select display_name from adigunoscilloscope_private.profiles where user_id=$1',[a])).rows[0].display_name,'A profile');
 console.log(JSON.stringify({passed:true,assertions,engine:'isolated PGlite/PostgreSQL',hostedQueries:0,providerChanges:0,limits:'Auth identities, worker proof and provider sessions are controlled local fixtures; not real two-account certification.'}));
}finally{await db.close()}
