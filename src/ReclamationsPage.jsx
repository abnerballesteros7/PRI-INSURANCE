import { useCallback,useEffect,useMemo,useState } from "react";
import { ClipboardList,Search,RefreshCw,Clock3,CheckCircle2,AlertCircle,Wallet,FileText,X,Eye,Pencil,ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const STATES=[["reported","Reportado"],["under_review","En revisión"],["investigating","En investigación"],["documents_pending","Documentación pendiente"],["approved","Aprobado"],["partially_approved","Aprobado parcialmente"],["rejected","Rechazado"],["settled","Indemnizado"],["closed","Cerrado"]];
const money=(v,c="USD")=>new Intl.NumberFormat("es-PA",{style:"currency",currency:c,maximumFractionDigits:2}).format(Number(v||0));
const dateLabel=v=>{if(!v)return "—";const [y,m,d]=v.slice(0,10).split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"});};
const personName=p=>p?.party_type==="company"?p.legal_name:[p?.first_name,p?.last_name].filter(Boolean).join(" ");

export default function ReclamationsPage({organizationId,userId,role}){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("all");
 const [selected,setSelected]=useState(null),[events,setEvents]=useState([]),[form,setForm]=useState({status:"under_review",reserved_amount:"0",approved_amount:"0",note:""});
 const [detail,setDetail]=useState(false);
 const canManage=["owner","manager","employee"].includes(role);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}setLoading(true);setError("");
  const r=await supabase.from("claims").select("id,organization_id,policy_id,policyholder_id,claim_number,incident_date,claim_type,description,status,priority,claimed_amount,reserved_amount,approved_amount,currency_code,created_at,updated_at,policies(policy_number),policyholders(party_type,first_name,last_name,legal_name,identification_number)").eq("organization_id",organizationId).order("created_at",{ascending:false});
  if(r.error)setError(r.error.message);else setRows(r.data||[]);setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visible=useMemo(()=>rows.filter(r=>(filter==="all"||r.status===filter)&&[r.claim_number,r.claim_type,r.description,personName(r.policyholders),r.policies?.policy_number].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,filter,search]);
 const open=async(r,edit=false)=>{
  setSelected(r);setDetail(!edit);setForm({status:r.status,reserved_amount:String(r.reserved_amount??0),approved_amount:String(r.approved_amount??0),note:""});setError("");
  const e=await supabase.from("claim_events").select("id,event_type,description,previous_status,new_status,occurred_at").eq("organization_id",organizationId).eq("claim_id",r.id).order("occurred_at",{ascending:false});
  if(e.error)setError(e.error.message);else setEvents(e.data||[]);
 };
 const save=async e=>{
  e.preventDefault();if(!selected)return;setBusy(true);setError("");
  const reserved=Number(String(form.reserved_amount).replace(/,/g,"")),approved=Number(String(form.approved_amount).replace(/,/g,""));
  if(!Number.isFinite(reserved)||reserved<0||!Number.isFinite(approved)||approved<0){setError("Introduce importes válidos, iguales o mayores que cero.");setBusy(false);return;}
  if(approved>Number(selected.claimed_amount||0)){setError("El importe aprobado no puede superar el monto reclamado.");setBusy(false);return;}
  const result=await supabase.from("claims").update({status:form.status,reserved_amount:reserved,approved_amount:approved}).eq("id",selected.id).eq("organization_id",organizationId).select("id,status,reserved_amount,approved_amount").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  const label=STATES.find(x=>x[0]===form.status)?.[1]||form.status;
  const event=await supabase.from("claim_events").insert({organization_id:organizationId,claim_id:selected.id,event_type:"reclamation_review",description:form.note.trim()||("Reclamación revisada. Estado: "+label+". Reserva: "+money(reserved,selected.currency_code)+". Aprobado: "+money(approved,selected.currency_code)+"."),previous_status:selected.status,new_status:form.status,performed_by:userId});
  setBusy(false);
  if(event.error)setNotice("Reclamación actualizada, pero el evento de seguimiento no se pudo guardar: "+event.error.message);
  else setNotice("Reclamación actualizada y seguimiento registrado.");
  setSelected(null);await load();
 };
 const pending=rows.filter(r=>!["settled","closed","rejected"].includes(r.status));
 const approved=rows.reduce((n,r)=>n+Number(r.approved_amount||0),0);
 const reserves=rows.reduce((n,r)=>n+Number(r.reserved_amount||0),0);
 return <section className="claims-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><ClipboardList size={14}/> GESTIÓN DE RECLAMACIONES</span><h2>Evaluación de reclamaciones</h2><p>Revisa solicitudes derivadas de siniestros, controla reservas y registra decisiones.</p></div><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-stats">
   <div><span><FileText size={17}/></span><small>Expedientes registrados</small><strong>{rows.length}</strong></div>
   <div><span><Clock3 size={17}/></span><small>En gestión</small><strong>{pending.length}</strong></div>
   <div><span><Wallet size={17}/></span><small>Reservas totales</small><strong>{money(reserves)}</strong></div>
   <div><span><ShieldCheck size={17}/></span><small>Importe aprobado</small><strong>{money(approved)}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por siniestro, póliza o asegurado…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Expedientes de reclamación</b><small>{visible.length} registros encontrados · vinculados a siniestros</small></div><span><CheckCircle2 size={14}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando expedientes…</div>:!visible.length?<div className="policies-empty"><ClipboardList size={26}/><b>{rows.length?"No hay resultados":"Todavía no hay siniestros para evaluar"}</b><p>{rows.length?"Prueba con otro término o estado.":"Cuando registres un siniestro, aparecerá aquí para gestionar su reclamación."}</p></div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>EXPEDIENTE</th><th>ASEGURADO</th><th>PÓLIZA</th><th>FECHA</th><th>RECLAMADO</th><th>RESERVA</th><th>APROBADO</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><b>{r.claim_number}</b><small>{r.claim_type}</small></td><td><b>{personName(r.policyholders)||"—"}</b><small>{r.policyholders?.identification_number||""}</small></td><td>{r.policies?.policy_number||"—"}</td><td>{dateLabel(r.incident_date)}</td><td className="policy-amount">{money(r.claimed_amount,r.currency_code)}</td><td className="policy-amount">{money(r.reserved_amount,r.currency_code)}</td><td className="policy-amount">{money(r.approved_amount,r.currency_code)}</td><td><span className={"policy-status status-"+(["settled","closed"].includes(r.status)?"active":r.status==="rejected"?"cancelled":r.status==="reported"?"pending":"quoted")}>{STATES.find(s=>s[0]===r.status)?.[1]||r.status}</span></td><td><div className="policy-row-actions"><button title="Ver expediente" onClick={()=>open(r,false)}><Eye size={14}/></button>{canManage&&<button title="Evaluar reclamación" onClick={()=>open(r,true)}><Pencil size={14}/></button>}</div></td></tr>)}</tbody></table></div>}
  </div>
  <div className="policies-footnote">Este módulo gestiona la evaluación y resolución económica de los siniestros registrados. Los documentos y pagos se incorporarán al flujo documental y financiero correspondiente.</div>
  {selected&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setSelected(null);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · RECLAMACIONES</span><h3>{detail?"Expediente "+selected.claim_number:"Evaluar reclamación"}</h3></div><button onClick={()=>setSelected(null)}><X size={18}/></button></div>
   {detail?<div className="policy-form"><div className="policy-form-grid"><div><small>Asegurado</small><b>{personName(selected.policyholders)||"—"}</b></div><div><small>Póliza</small><b>{selected.policies?.policy_number||"—"}</b></div><div><small>Monto reclamado</small><b>{money(selected.claimed_amount,selected.currency_code)}</b></div><div><small>Reserva</small><b>{money(selected.reserved_amount,selected.currency_code)}</b></div><div><small>Monto aprobado</small><b>{money(selected.approved_amount,selected.currency_code)}</b></div><div><small>Estado</small><b>{STATES.find(s=>s[0]===selected.status)?.[1]||selected.status}</b></div><div className="policy-form-wide"><small>Descripción del siniestro</small><p>{selected.description||"Sin descripción."}</p></div></div>
    <div className="claim-timeline"><h4>Historial de seguimiento</h4>{events.length?events.map(ev=><div className="claim-event" key={ev.id}><i/><div><b>{ev.description}</b><small>{new Date(ev.occurred_at).toLocaleString("es-PA")}</small></div></div>):<p>Sin eventos registrados.</p>}</div>
    <div className="policy-modal-actions"><button className="policy-secondary" onClick={()=>setSelected(null)}>Cerrar</button>{canManage&&<button className="policies-primary" onClick={()=>{setDetail(false);setForm({status:selected.status,reserved_amount:String(selected.reserved_amount??0),approved_amount:String(selected.approved_amount??0),note:""});}}>Evaluar reclamación</button>}</div>
   </div>:<form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <div><small>Expediente</small><b>{selected.claim_number}</b></div><div><small>Monto reclamado</small><b>{money(selected.claimed_amount,selected.currency_code)}</b></div>
    <label>Estado de reclamación<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATES.filter(s=>s[0]!=="reported").map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label>Reserva ({selected.currency_code})<input required type="number" min="0" step="0.01" value={form.reserved_amount} onChange={e=>setForm({...form,reserved_amount:e.target.value})}/></label>
    <label>Monto aprobado ({selected.currency_code})<input required type="number" min="0" step="0.01" value={form.approved_amount} onChange={e=>setForm({...form,approved_amount:e.target.value})}/></label>
    <label className="policy-form-wide">Nota de evaluación<textarea rows="3" maxLength="2000" value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="Describe la revisión, decisión o documentación requerida…"/></label>
   </div>{error&&<div className="policies-error">{error}</div>}<div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setSelected(null)}>Cancelar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":"Guardar evaluación"}</button></div></form>}
  </div></div>}
 </section>;
}
