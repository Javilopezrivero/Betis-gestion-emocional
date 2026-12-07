import { useEffect,useMemo,useState } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Profile={id:string;first_name:string;last_name:string;email:string;phone:string;status:string;role:string};
type Slot={id:string;team_id:string;professional_id:string;starts_at:string;ends_at:string;is_booked:boolean};
type Booking={id:string;slot_id:string;player_id:string;team_id:string;professional_id:string;created_at:string};
type Team={id:string;name:string};
type Professional={id:string;display_name:string};

const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
const db:SupabaseClient|null=url&&key?createClient(url,key):null;
const fmt=(v:string)=>new Date(v).toLocaleString('es-ES',{weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const startOfWeek=(value:string)=>{const d=new Date(value+'T00:00:00');d.setDate(d.getDate()-((d.getDay()+6)%7));d.setHours(0,0,0,0);return d;};

export default function App(){
 const [session,setSession]=useState<any>(null),[profile,setProfile]=useState<Profile|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[first,setFirst]=useState(''),[last,setLast]=useState(''),[phone,setPhone]=useState('');
 const [register,setRegister]=useState(false),[team,setTeam]=useState(''),[teams,setTeams]=useState<Team[]>([]);
 const [slots,setSlots]=useState<Slot[]>([]),[bookings,setBookings]=useState<Booking[]>([]),[people,setPeople]=useState<Record<string,Profile>>({});
 const [pending,setPending]=useState<Profile[]>([]),[professionals,setProfessionals]=useState<Professional[]>([]);
 const [notice,setNotice]=useState(''),[week,setWeek]=useState(()=>startOfWeek(new Date().toISOString().slice(0,10)).toISOString().slice(0,10));
 const [adminView,setAdminView]=useState(false),[newSlot,setNewSlot]=useState(''),[professional,setProfessional]=useState('');

 const msg=(s:string)=>setNotice(s);
 const refresh=async()=>{
  if(!db||!session?.user)return;
  const p=await db.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
  if(p.error){msg(p.error.message);return;} setProfile(p.data);
  if(!p.data||p.data.status!=='approved')return;
  const t=await db.from('teams').select('id,name').eq('active',true).order('name');
  setTeams(t.data||[]);
  const selected=team||t.data?.[0]?.id||''; if(!team&&selected)setTeam(selected);
  if(!selected)return;
  const start=startOfWeek(week),end=new Date(start);end.setDate(end.getDate()+7);
  const [s,b,tp]=await Promise.all([
   db.rpc('get_availability',{p_team_id:selected,p_from:start.toISOString(),p_to:end.toISOString()}),
   db.from('bookings').select('*').eq('team_id',selected),
   db.from('team_professionals').select('professional_id,professionals(id,display_name)').eq('team_id',selected)
  ]);
  if(s.error)msg(s.error.message);else setSlots(s.data||[]);
  if(b.error)msg(b.error.message);else setBookings(b.data||[]);
  const profs=(tp.data||[]).map((x:any)=>x.professionals).filter(Boolean) as Professional[];
  setProfessionals(profs);if(!profs.some(x=>x.id===professional))setProfessional(profs[0]?.id||'');
  const ids=[...new Set((b.data||[]).map((x:Booking)=>x.player_id))];
  if(ids.length){const ps=await db.from('profiles').select('*').in('id',ids);if(!ps.error){const map:Record<string,Profile>={};(ps.data||[]).forEach((x:Profile)=>map[x.id]=x);setPeople(map);}}
  if(p.data.role==='super_admin'){const q=await db.from('profiles').select('*').eq('status','pending').order('created_at');if(!q.error)setPending(q.data||[]);}
 };
 useEffect(()=>{if(!db)return;db.auth.getSession().then(({data})=>setSession(data.session));const {data}=db.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>data.subscription.unsubscribe()},[]);
 useEffect(()=>{refresh()},[session,week,team]);
 const mine=useMemo(()=>new Set(bookings.filter(b=>b.player_id===session?.user?.id).map(b=>b.slot_id)),[bookings,session]);
 if(!db)return <main className="setup"><h1>Betis Emocional</h1><p>Falta conectar el proyecto de Supabase.</p><p>Configura las variables <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>.</p></main>;

 async function auth(e:React.FormEvent){e.preventDefault();if(register){const {error}=await db!.auth.signUp({email,password,options:{data:{first_name:first,last_name:last,phone}}});msg(error?.message||'Solicitud enviada. Tu cuenta quedará pendiente de aprobación.');}else{const {error}=await db!.auth.signInWithPassword({email,password});if(error)msg(error.message);}}
 async function book(s:Slot){const {error}=await db!.rpc('book_slot',{p_slot_id:s.id});msg(error?.message||'Reserva confirmada.');await refresh();}
 async function cancel(b:Booking){const {error}=await db!.rpc('cancel_booking',{p_booking_id:b.id});msg(error?.message||'Reserva cancelada.');await refresh();}
 async function addSlot(e:React.FormEvent){e.preventDefault();if(!team||!newSlot||!professional)return;const start=new Date(newSlot);const {error}=await db!.from('availability_slots').insert({team_id:team,professional_id:professional,starts_at:start.toISOString(),ends_at:new Date(start.getTime()+15*60000).toISOString(),published:true,created_by:session.user.id});msg(error?.message||'Franja publicada.');setNewSlot('');await refresh();}
 async function approve(p:Profile,status:'approved'|'rejected'){const {error}=await db!.from('profiles').update({status}).eq('id',p.id);msg(error?.message||(status==='approved'?'Cuenta aprobada.':'Solicitud rechazada.'));await refresh();}
 if(!session)return <main className="auth"><section className="brand"><div className="crest">RB</div><h1>REAL BETIS ACADEMY</h1><p>SECCIÓN FEMENINA · PRIMER EQUIPO</p></section><form className="panel" onSubmit={auth}><h2>{register?'Solicitar acceso':'Acceso de jugadoras'}</h2>{register&&<><input required placeholder="Nombre" value={first} onChange={e=>setFirst(e.target.value)}/><input required placeholder="Apellidos" value={last} onChange={e=>setLast(e.target.value)}/><input required placeholder="Teléfono" value={phone} onChange={e=>setPhone(e.target.value)}/></>}<input type="email" required placeholder="Correo electrónico" value={email} onChange={e=>setEmail(e.target.value)}/><input type="password" required minLength={8} placeholder="Contraseña (mínimo 8 caracteres)" value={password} onChange={e=>setPassword(e.target.value)}/><button>{register?'Enviar solicitud':'Entrar'}</button><button type="button" className="link" onClick={()=>setRegister(!register)}>{register?'Ya tengo cuenta':'Solicitar alta'}</button>{notice&&<p className="notice">{notice}</p>}</form></main>;
 if(!profile)return <main className="setup">Cargando perfil…</main>;
 if(profile.status!=='approved')return <main className="setup"><h1>Solicitud recibida</h1><p>Tu cuenta está pendiente de aprobación por la administración.</p><button onClick={()=>db!.auth.signOut()}>Cerrar sesión</button></main>;
 const admin=profile.role==='super_admin'||profile.role==='team_admin';
 const isSuper=profile.role==='super_admin';
 return <main className="app">
  <header><div><b>REAL BETIS ACADEMY</b><span>SECCIÓN FEMENINA · GESTIÓN EMOCIONAL</span></div><button className="out" onClick={()=>db!.auth.signOut()}>Salir</button></header>
  <section className="welcome"><h1>Hola, {profile.first_name}</h1><p>Reserva tu espacio de acompañamiento.</p></section>
  {notice&&<p className="notice">{notice}</p>}
  {admin&&<button className="secondary" onClick={()=>setAdminView(!adminView)}>{adminView?'Volver a mi agenda':'Administración'}</button>}
  {admin&&adminView?<section className="admin-area">
   {isSuper&&<section className="slots"><h2>Solicitudes pendientes ({pending.length})</h2>{pending.length===0?<p>No hay solicitudes pendientes.</p>:pending.map(p=><article className="slot" key={p.id}><div><b>{p.first_name} {p.last_name}</b><small>{p.email} · {p.phone}</small></div><button onClick={()=>approve(p,'approved')}>Aprobar</button><button className="cancel" onClick={()=>approve(p,'rejected')}>Rechazar</button></article>)}</section>}
   <section className="slots"><h2>Reservas del equipo</h2><select value={team} onChange={e=>setTeam(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>{bookings.length===0?<p>No hay reservas en esta semana.</p>:bookings.map(b=><article className="slot" key={b.id}><div><b>{people[b.player_id]?.first_name||'Jugadora'} {people[b.player_id]?.last_name||''}</b><small>{people[b.player_id]?.email||''} · {people[b.player_id]?.phone||''}</small><small>{fmt(slots.find(s=>s.id===b.slot_id)?.starts_at||b.created_at)}</small></div><button className="cancel" onClick={()=>cancel(b)}>Cancelar</button></article>)}</section>
   <form className="panel" onSubmit={addSlot}><h2>Publicar disponibilidad</h2><p>Las sesiones duran 15 minutos. Solo se ofrecen profesionales vinculados al equipo seleccionado.</p><select value={professional} onChange={e=>setProfessional(e.target.value)} required><option value="">Selecciona profesional</option>{professionals.map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}</select><input type="datetime-local" required value={newSlot} onChange={e=>setNewSlot(e.target.value)}/><button disabled={!professionals.length}>Publicar franja</button>{!professionals.length&&<small>Este equipo todavía no tiene profesionales asociados. Deben configurarse en la base de datos.</small>}</form>
  </section>:<><section className="toolbar"><select value={team} onChange={e=>setTeam(e.target.value)}>{teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select><input type="date" value={week} onChange={e=>setWeek(startOfWeek(e.target.value).toISOString().slice(0,10))}/></section><section className="slots"><h2>Disponibilidad semanal</h2>{slots.length===0&&<p>No hay horas publicadas para esta semana.</p>}{slots.map(s=><article className="slot" key={s.id}><div><b>{fmt(s.starts_at)}</b><small>Sesión individual · 15 minutos</small></div>{s.is_booked?<><span className="busy">Ocupada</span>{mine.has(s.id)&&<button className="cancel" onClick={()=>cancel(bookings.find(b=>b.slot_id===s.id)!)}>Cancelar</button>}</>:<button onClick={()=>book(s)}>Reservar</button>}</article>)}</section><section className="slots"><h2>Mis reservas</h2>{bookings.filter(b=>b.player_id===session.user.id).length===0?<p>No tienes reservas esta semana.</p>:bookings.filter(b=>b.player_id===session.user.id).map(b=><article className="slot" key={b.id}><b>{fmt(slots.find(s=>s.id===b.slot_id)?.starts_at||b.created_at)}</b><button className="cancel" onClick={()=>cancel(b)}>Cancelar</button></article>)}</section></>}
  <footer>La confidencialidad de las sesiones es prioritaria. Esta plataforma solo gestiona citas.</footer>
 </main>;
}