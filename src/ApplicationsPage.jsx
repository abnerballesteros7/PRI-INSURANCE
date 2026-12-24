import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { BriefcaseBusiness, Plus, Search, RefreshCw, X, CheckCircle2, AlertCircle, Clock3, FileText, ChevronRight } from "lucide-react";

const STATES = [
  ["received","Recibida"],["under_review","En revisión"],["quoted","Cotizada"],
  ["approved","Aprobada"],["rejected","Rechazada"],["withdrawn","Retirada"]
];
const EMPTY = { product_id:"", policyholder_id:"", applicant_name:"", applicant_identification:"",
  applicant_email:"", applicant_phone:"", requested_start_date:"", requested_coverage:"",
  insured_value:"", estimated_premium:"", currency_code:"USD", notes:"" };
const money = (v,c="USD") => new Intl.NumberFormat("es-PA",{style:"currency",currency:c}).format(Number(v||0));
const dateLabel = v => v ? new Date(v+"T12:00:00").toLocaleDateString("es-PA") : "—";

export default function ApplicationsPage({organizationId,userId,role}) {
 const [rows,setRows]=useState([]),[products,setProducts]=useState([]),[holders,setHolders]=useState([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [search,setSearch]=useState(""),[filter,setFilter]=useState("all"),[modal,setModal]=useState(false),[detail,setDetail]=useState(null);
 const [form,setForm]=useState(EMPTY),[decision,setDecision]=useState({status:"under_review",decision_notes:""});
 const canManage=["owner","manager","employee"].includes(role);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}setLoading(true);setError("");
  const [a,p,h]=await Promise.all([
   supabase.from("insurance_applications").select("id,organization_id,request_number,product_id,policyholder_id,applicant_name,applicant_identification,applicant_email,applicant_phone,requested_start_date,requested_coverage,insured_value,estimated_premium,currency_code,status,notes,decision_notes,created_at,reviewed_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_products").select("id,code,name,line_of_business,status").eq("organization_id",organizationId).order("name"),
   supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name,identification_number,email,phone").eq("organization_id",organizationId).order("created_at",{ascending:false})
  ]);
  if(a.error)setError(a.error.message);else setRows(a.data||[]);
  if(p.error)setError(p.error.message);else setProducts(p.data||[]);
  if(h.error)setError(h.error.message);else setHolders(h.data||[]);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visible=useMemo(()=>rows.filter(r=>(filter==="all"||r.status===filter)&&[r.request_number,r.applicant_name,r.applicant_identification,r.applicant_email].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,filter,search]);
 const counts=useMemo(()=>({total:rows.length,open:rows.filter(r=>["received","under_review"].includes(r.status)).length,quoted:rows.filter(r=>r.status==="quoted").length,approved:rows.filter(r=>r.status==="approved").length}),[rows]);
 const holderName=h=>h?(h.party_type==="company"?h.legal_name:[h.first_name,h.last_name].filter(Boolean).join(" ")||h.legal_name):"";
 const openNew=()=>{setForm({...EMPTY});setError("");setNotice("");setModal(true);};
 const selectHolder=id=>{
  const h=holders.find(x=>x.id===id);setForm(f=>({...f,policyholder_id:id,applicant_name:h?holderName(h):f.applicant_name,applicant_identification:h?.identification_number||f.applicant_identification,applicant_email:h?.email||f.applicant_email,applicant_phone:h?.phone||f.applicant_phone}));
 };
 const save=async e=>{
  e.preventDefault();if(!canManage)return;
  if(!products.some(p=>p.id===form.product_id&&p.status==="active")){setError("Selecciona un producto activo.");return;}
  setBusy(true);setError("");
  const stamp=Date.now().toString().slice(-8);
  const payload={organization_id:organizationId,request_number:"SOL-"+new Date().getFullYear()+"-"+stamp,
   product_id:form.product_id,policyholder_id:form.policyholder_id||null,
   applicant_name:form.applicant_name.trim(),applicant_identification:form.applicant_identification.trim()||null,
   applicant_email:form.applicant_email.trim()||null,applicant_phone:form.applicant_phone.trim()||null,
   requested_start_date:form.requested_start_date||null,requested_coverage:form.requested_coverage.trim()||null,
   insured_value:Number(form.insured_value||0),estimated_premium:Number(form.estimated_premium||0),
   currency_code:form.currency_code,notes:form.notes.trim()||null,created_by:userId||null};
  const result=await supabase.from("insurance_applications").insert(payload).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  setBusy(false);setModal(false);setNotice("Solicitud registrada correctamente.");await load();
 };
 const openDetail=r=>{setDetail(r);setDecision({status:r.status,decision_notes:r.decision_notes||""});setError("");};
 const updateStatus=async e=>{
  e.preventDefault();if(!detail||!canManage)return;
  setBusy(true);setError("");
  const terminal=["approved","rejected","withdrawn"].includes(decision.status);
  const result=await supabase.from("insurance_applications").update({status:decision.status,decision_notes:decision.decision_notes.trim()||null,reviewed_by:userId||null,reviewed_at:terminal||decision.status==="quoted"?new Date().toISOString():null}).eq("id",detail.id).eq("organization_id",organizationId).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  setBusy(false);setDetail(null);setNotice("Estado de la solicitud actualizado.");await load();
 };
 const stateLabel=s=>STATES.find(x=>x[0]===s)?.[1]||s;
 return <section className="policies-page applications-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><BriefcaseBusiness size={14}/> SUSCRIPCIÓN Y NUEVOS NEGOCIOS</span><h2>Solicitudes de seguro</h2><p>Registra solicitudes, consulta el expediente y gestiona su evaluación hasta la decisión.</p></div>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={16}/> Nueva solicitud</button>}</div>
  <div className="policies-stats">
   <div><span><BriefcaseBusiness size={17}/></span><small>Total de solicitudes</small><strong>{counts.total}</strong></div>
   <div><span><Clock3 size={17}/></span><small>Pendientes de revisión</small><strong>{counts.open}</strong></div>
   <div><span><FileText size={17}/></span><small>Cotizadas</small><strong>{counts.quoted}</strong></div>
   <div><span><CheckCircle2 size={17}/></span><small>Aprobadas</small><strong>{counts.approved}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por número, solicitante o identificación…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Registro de solicitudes</b><small>{visible.length} registros encontrados</small></div><span><CheckCircle2 size={14}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando solicitudes…</div>:!visible.length?<div className="policies-empty"><BriefcaseBusiness size={26}/><b>{rows.length?"No hay resultados":"Aún no hay solicitudes registradas"}</b><p>{rows.length?"Prueba con otro término o filtro.":"Registra una solicitud para iniciar el proceso de evaluación."}</p>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={15}/> Crear primera solicitud</button>}</div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>NÚMERO</th><th>SOLICITANTE</th><th>PRODUCTO</th><th>FECHA</th><th>VALOR ASEGURADO</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=>{const p=products.find(x=>x.id===r.product_id);return <tr key={r.id}><td><b>{r.request_number}</b></td><td>{r.applicant_name}<small style={{display:"block",color:"#8795a8"}}>{r.applicant_identification||r.applicant_email||""}</small></td><td>{p?.name||"Producto no disponible"}</td><td>{dateLabel(r.created_at?.slice(0,10))}</td><td className="amount">{money(r.insured_value,r.currency_code)}</td><td><span className={"policy-status status-"+(r.status==="approved"?"active":["rejected","withdrawn"].includes(r.status)?"cancelled":"pending")}>{stateLabel(r.status)}</span></td><td><button className="policy-row-action" title="Abrir expediente" onClick={()=>openDetail(r)}><ChevronRight size={16}/></button></td></tr>})}</tbody></table></div>}
  </div>
  <div className="policies-footnote">Las solicitudes no emiten pólizas automáticamente. La aprobación registra la decisión; la emisión se realiza posteriormente desde Pólizas.</div>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · NUEVO NEGOCIO</span><h3>Nueva solicitud de seguro</h3></div><button type="button" onClick={()=>setModal(false)}><X size={18}/></button></div>
   <form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <label className="policy-form-wide">Producto de seguro<select required value={form.product_id} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Selecciona un producto activo</option>{products.filter(p=>p.status==="active").map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></label>
    <label className="policy-form-wide">Vincular asegurado existente (opcional)<select value={form.policyholder_id} onChange={e=>selectHolder(e.target.value)}><option value="">Solicitante nuevo / no vinculado</option>{holders.map(h=><option key={h.id} value={h.id}>{holderName(h)}{h.identification_number?" · "+h.identification_number:""}</option>)}</select></label>
    <label className="policy-form-wide">Nombre del solicitante<input required minLength="2" maxLength="200" value={form.applicant_name} onChange={e=>setForm({...form,applicant_name:e.target.value})}/></label>
    <label>Identificación<input maxLength="80" value={form.applicant_identification} onChange={e=>setForm({...form,applicant_identification:e.target.value})}/></label>
    <label>Teléfono<input maxLength="40" value={form.applicant_phone} onChange={e=>setForm({...form,applicant_phone:e.target.value})}/></label>
    <label className="policy-form-wide">Correo electrónico<input type="email" maxLength="254" value={form.applicant_email} onChange={e=>setForm({...form,applicant_email:e.target.value})}/></label>
    <label>Inicio solicitado<input type="date" value={form.requested_start_date} onChange={e=>setForm({...form,requested_start_date:e.target.value})}/></label>
    <label>Moneda<select value={form.currency_code} onChange={e=>setForm({...form,currency_code:e.target.value})}><option value="USD">USD</option><option value="PAB">PAB</option></select></label>
    <label>Valor asegurado<input type="number" min="0" step="0.01" value={form.insured_value} onChange={e=>setForm({...form,insured_value:e.target.value})}/></label>
    <label>Prima estimada<input type="number" min="0" step="0.01" value={form.estimated_premium} onChange={e=>setForm({...form,estimated_premium:e.target.value})}/></label>
    <label className="policy-form-wide">Cobertura solicitada<input maxLength="1000" value={form.requested_coverage} onChange={e=>setForm({...form,requested_coverage:e.target.value})} placeholder="Describe brevemente la cobertura requerida"/></label>
    <label className="policy-form-wide">Observaciones<textarea rows="3" maxLength="3000" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}/></label>
   </div>{error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}
   <div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal(false)}>Cancelar</button><button className="policies-primary" disabled={busy||!products.some(p=>p.status==="active")}>{busy?"Guardando…":"Registrar solicitud"}</button></div></form>
  </div></div>}
  {detail&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setDetail(null);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>EXPEDIENTE · {detail.request_number}</span><h3>{detail.applicant_name}</h3></div><button type="button" onClick={()=>setDetail(null)}><X size={18}/></button></div>
   <div className="application-detail-grid">
    <div><small>PRODUCTO</small><b>{products.find(p=>p.id===detail.product_id)?.name||"—"}</b></div>
    <div><small>ASEGURADO VINCULADO</small><b>{holderName(holders.find(h=>h.id===detail.policyholder_id))||"Sin vincular"}</b></div>
    <div><small>IDENTIFICACIÓN</small><b>{detail.applicant_identification||"—"}</b></div>
    <div><small>CONTACTO</small><b>{detail.applicant_email||detail.applicant_phone||"—"}</b></div>
    <div><small>VALOR ASEGURADO</small><b>{money(detail.insured_value,detail.currency_code)}</b></div>
    <div><small>PRIMA ESTIMADA</small><b>{money(detail.estimated_premium,detail.currency_code)}</b></div>
    <div><small>INICIO SOLICITADO</small><b>{dateLabel(detail.requested_start_date)}</b></div>
    <div><small>FECHA DE REGISTRO</small><b>{new Date(detail.created_at).toLocaleString("es-PA")}</b></div>
    <div className="application-detail-wide"><small>COBERTURA</small><b>{detail.requested_coverage||"—"}</b></div>
    <div className="application-detail-wide"><small>OBSERVACIONES</small><b>{detail.notes||"—"}</b></div>
   </div>
   {canManage?<form className="policy-form" onSubmit={updateStatus}><div className="policy-form-grid">
    <label>Estado de la solicitud<select value={decision.status} onChange={e=>setDecision({...decision,status:e.target.value})}>{STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="policy-form-wide">Notas de evaluación / decisión<textarea rows="3" maxLength="3000" value={decision.decision_notes} onChange={e=>setDecision({...decision,decision_notes:e.target.value})}/></label>
   </div>{error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}<div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setDetail(null)}>Cerrar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":"Guardar evaluación"}</button></div></form>:<div className="policy-modal-actions"><button className="policy-secondary" onClick={()=>setDetail(null)}>Cerrar</button></div>}
  </div></div>}
 </section>;
}
