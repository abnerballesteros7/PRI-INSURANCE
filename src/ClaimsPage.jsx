import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Search, RefreshCw, X, Pencil, Trash2, CheckCircle2, Clock3, FileText, Wallet, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const STATES = [["reported","Reportado"],["under_review","En revisión"],["investigating","En investigación"],["documents_pending","Documentación pendiente"],["approved","Aprobado"],["partially_approved","Aprobado parcialmente"],["rejected","Rechazado"],["settled","Indemnizado"],["closed","Cerrado"]];
const PRIORITIES = [["low","Baja"],["normal","Normal"],["high","Alta"],["urgent","Urgente"]];
const TYPES = ["Automóvil","Salud","Vida","Daños materiales","Responsabilidad civil","Incendio","Robo","Otro"];
const parseMoneyInput = value => {
 const raw=String(value??"").trim().replace(/\s/g,"");
 if(!raw)return 0;
 if(raw.includes(",")&&raw.includes("."))return Number(raw.lastIndexOf(",")>raw.lastIndexOf(".")?raw.replace(/\./g,"").replace(",","."):raw.replace(/,/g,""));
 if(raw.includes(","))return Number(raw.replace(",","."));
 if(/^\d{1,3}(\.\d{3})+$/.test(raw))return Number(raw.replace(/\./g,""));
 return Number(raw);
};
const money = (v,c="USD") => new Intl.NumberFormat("es-PA",{style:"currency",currency:c,maximumFractionDigits:2}).format(Number(v||0));
const localDateInput = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"); };
const dateLabel = v => { if(!v)return "—"; const [y,m,d]=v.slice(0,10).split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}); };
const personName = p => p?.party_type==="company" ? p.legal_name : [p?.first_name,p?.last_name].filter(Boolean).join(" ");

export default function ClaimsPage({organizationId,userId}) {
 const [rows,setRows]=useState([]),[policies,setPolicies]=useState([]),[holders,setHolders]=useState([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [search,setSearch]=useState(""),[filter,setFilter]=useState("all"),[modal,setModal]=useState(false),[editing,setEditing]=useState(null),[events,setEvents]=useState([]);
 const empty={claim_number:"",policy_id:"",policyholder_id:"",incident_date:localDateInput(),claim_type:"Automóvil",description:"",status:"reported",priority:"normal",claimed_amount:"0",reserved_amount:"0",approved_amount:"0",currency_code:"USD"};
 const [form,setForm]=useState(empty);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}setLoading(true);setError("");
  const [c,p,h]=await Promise.all([
   supabase.from("claims").select("id,organization_id,policy_id,policyholder_id,claim_number,incident_date,reported_at,claim_type,description,status,priority,claimed_amount,reserved_amount,approved_amount,currency_code,created_at,policies(policy_number),policyholders(party_type,first_name,last_name,legal_name,identification_number)").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("policies").select("id,policy_number,policyholder_id,currency_code").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name,identification_number").eq("organization_id",organizationId).eq("status","active").order("created_at",{ascending:false})
  ]);
  if(c.error)setError(c.error.message);else setRows(c.data||[]);
  if(p.error)setError(x=>x||p.error.message);else setPolicies(p.data||[]);
  if(h.error)setError(x=>x||h.error.message);else setHolders(h.data||[]);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visible=useMemo(()=>rows.filter(r=>(filter==="all"||r.status===filter)&&[r.claim_number,r.claim_type,r.description,personName(r.policyholders),r.policies?.policy_number].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,filter,search]);
 const openNew=()=>{setEditing(null);setForm({...empty,claim_number:"SIN-"+new Date().getFullYear()+"-"+String(Date.now()).slice(-6),incident_date:localDateInput()});setEvents([]);setError("");setModal(true);};
 const openEdit=async r=>{setEditing(r);setForm({claim_number:r.claim_number,policy_id:r.policy_id,policyholder_id:r.policyholder_id,incident_date:r.incident_date,claim_type:r.claim_type,description:r.description,status:r.status,priority:r.priority,claimed_amount:String(r.claimed_amount),reserved_amount:String(r.reserved_amount),approved_amount:String(r.approved_amount),currency_code:r.currency_code||"USD"});setError("");setModal(true);const e=await supabase.from("claim_events").select("id,event_type,description,previous_status,new_status,occurred_at").eq("organization_id",organizationId).eq("claim_id",r.id).order("occurred_at",{ascending:false});setEvents(e.data||[]);};
 const save=async e=>{
  e.preventDefault();setBusy(true);setError("");
  const payload={...form,organization_id:organizationId,incident_date:form.incident_date,claimed_amount:parseMoneyInput(form.claimed_amount),reserved_amount:parseMoneyInput(form.reserved_amount),approved_amount:parseMoneyInput(form.approved_amount),created_by:userId};
  const result=editing?await supabase.from("claims").update({...payload,created_by:undefined}).eq("id",editing.id).eq("organization_id",organizationId).select("id,claimed_amount,reserved_amount,approved_amount,updated_at").single():await supabase.from("claims").insert(payload).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  const claimId=editing?editing.id:result.data.id;
  const statusChanged=editing&&editing.status!==form.status;
  const ev=await supabase.from("claim_events").insert({organization_id:organizationId,claim_id:claimId,event_type:editing?(statusChanged?"status_changed":"updated"):"created",description:editing?(statusChanged?"Estado actualizado a "+(STATES.find(s=>s[0]===form.status)?.[1]||form.status):"Datos del siniestro actualizados"):"Siniestro registrado",previous_status:editing?editing.status:null,new_status:form.status,performed_by:userId});
  setBusy(false);
  if(ev.error){setNotice("Siniestro guardado, pero no se pudo registrar el evento de seguimiento: "+ev.error.message);}else setNotice(editing?"Siniestro actualizado.":"Siniestro registrado correctamente.");
  setModal(false);await load();
 };
 const remove=async r=>{if(!window.confirm("¿Eliminar el siniestro "+r.claim_number+"? Esta acción no se puede deshacer."))return;setBusy(true);const x=await supabase.from("claims").delete().eq("id",r.id).eq("organization_id",organizationId);if(x.error)setError(x.error.message);else{setNotice("Siniestro eliminado.");await load();}setBusy(false);};
 const openCount=rows.filter(r=>!["settled","closed","rejected"].includes(r.status)).length;
 const reserve=rows.reduce((s,r)=>s+Number(r.reserved_amount||0),0);
 return <section className="claims-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><AlertTriangle size={14}/> GESTIÓN DE SINIESTROS</span><h2>Administración de siniestros</h2><p>Registra, evalúa y da seguimiento a los casos de tu aseguradora.</p></div><button className="policies-primary" onClick={openNew}><Plus size={16}/> Nuevo siniestro</button></div>
  <div className="policies-stats">
   <div><span><FileText size={17}/></span><small>Total de siniestros</small><strong>{rows.length}</strong></div>
   <div><span><Clock3 size={17}/></span><small>Casos abiertos</small><strong>{openCount}</strong></div>
   <div><span><Wallet size={17}/></span><small>Reservas registradas</small><strong>{money(reserve)}</strong></div>
   <div><span><ShieldCheck size={17}/></span><small>Casos cerrados</small><strong>{rows.filter(r=>["settled","closed"].includes(r.status)).length}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error">{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por número, póliza o asegurado..."/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Registro de siniestros</b><small>{visible.length} registros encontrados</small></div><span><ActivityIcon/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando siniestros…</div>:!visible.length?<div className="policies-empty"><AlertTriangle size={26}/><b>{rows.length?"No hay resultados":"Aún no hay siniestros registrados"}</b><p>{rows.length?"Prueba con otro término o filtro.":"Registra el primer siniestro asociado a una póliza."}</p><button className="policies-primary" onClick={openNew}><Plus size={15}/> Registrar siniestro</button></div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>NÚMERO</th><th>PÓLIZA</th><th>ASEGURADO</th><th>FECHA DEL EVENTO</th><th>MONTO RECLAMADO</th><th>RESERVA</th><th>PRIORIDAD</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><b>{r.claim_number}</b><small>{r.claim_type}</small></td><td>{r.policies?.policy_number||"—"}</td><td><b>{personName(r.policyholders)||"—"}</b><small>{r.policyholders?.identification_number||""}</small></td><td>{dateLabel(r.incident_date)}</td><td className="policy-amount">{money(r.claimed_amount,r.currency_code)}</td><td className="policy-amount">{money(r.reserved_amount,r.currency_code)}</td><td>{PRIORITIES.find(p=>p[0]===r.priority)?.[1]||r.priority}</td><td><span className={"policy-status status-"+(r.status==="reported"?"pending":r.status==="settled"||r.status==="closed"?"active":r.status==="rejected"?"cancelled":"quoted")}>{STATES.find(s=>s[0]===r.status)?.[1]||r.status}</span></td><td><div className="policy-row-actions"><button title="Editar y ver seguimiento" onClick={()=>openEdit(r)}><Pencil size={14}/></button><button title="Eliminar" onClick={()=>remove(r)}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>}
  </div>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · OPERACIONES</span><h3>{editing?"Editar siniestro":"Nuevo siniestro"}</h3></div><button onClick={()=>setModal(false)}><X size={18}/></button></div>
   <form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <label>Número de siniestro<input required maxLength="80" value={form.claim_number} onChange={e=>setForm({...form,claim_number:e.target.value.toUpperCase()})}/></label>
    <label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="policy-form-wide">Póliza asociada<select required value={form.policy_id} onChange={e=>{const p=policies.find(x=>x.id===e.target.value);setForm({...form,policy_id:e.target.value,policyholder_id:p?.policyholder_id||form.policyholder_id,currency_code:p?.currency_code||form.currency_code});}}><option value="">Seleccionar póliza</option>{policies.map(p=><option key={p.id} value={p.id}>{p.policy_number}</option>)}</select></label>
    <label className="policy-form-wide">Asegurado<select required value={form.policyholder_id} onChange={e=>setForm({...form,policyholder_id:e.target.value})}><option value="">Seleccionar asegurado</option>{holders.map(h=><option key={h.id} value={h.id}>{personName(h)}{h.identification_number?" · "+h.identification_number:""}</option>)}</select></label>
    <label>Fecha del evento<input type="date" required value={form.incident_date} onChange={e=>setForm({...form,incident_date:e.target.value})}/></label>
    <label>Tipo de siniestro<select value={form.claim_type} onChange={e=>setForm({...form,claim_type:e.target.value})}>{TYPES.map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Prioridad<select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}>{PRIORITIES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label>Monto reclamado<input type="text" inputMode="decimal" required value={form.claimed_amount} onChange={e=>setForm({...form,claimed_amount:e.target.value})}/><small>Puedes escribir 1.500 o 1500.00; se interpretará como mil quinientos.</small></label>
    <label>Reserva<input type="text" inputMode="decimal" value={form.reserved_amount} onChange={e=>setForm({...form,reserved_amount:e.target.value})}/><small>Ejemplo: 1500.00</small></label>
    <label>Monto aprobado<input type="text" inputMode="decimal" value={form.approved_amount} onChange={e=>setForm({...form,approved_amount:e.target.value})}/></label>
    <label>Moneda<select value={form.currency_code} onChange={e=>setForm({...form,currency_code:e.target.value})}><option value="USD">USD · Dólar</option><option value="PAB">PAB · Balboa</option></select></label>
    <label className="policy-form-wide">Descripción del evento<textarea required rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Describe lo ocurrido y los daños reportados…"/></label>
   </div>
   {error&&<div className="policies-error">{error}</div>}
   <div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal(false)}>Cancelar</button><button className="policies-primary" disabled={busy||!policies.length||!holders.length}>{busy?"Guardando…":editing?"Guardar cambios":"Registrar siniestro"}</button></div>
   {(!policies.length||!holders.length)&&<p className="policy-hint">Necesitas una póliza y un asegurado activos. Regístralos primero en el módulo Pólizas.</p>}
   </form>
   {editing&&<div className="claim-timeline"><b>Historial de seguimiento</b>{events.length?events.map(ev=><div key={ev.id}><i/><span><strong>{ev.description}</strong><small>{new Date(ev.occurred_at).toLocaleString("es-PA")}</small></span></div>):<p>Sin eventos de seguimiento registrados.</p>}</div>}
  </div></div>}
 </section>;
}
function ActivityIcon(){return <span style={{display:"inline-flex",alignItems:"center"}}><CheckCircle2 size={14}/></span>}
