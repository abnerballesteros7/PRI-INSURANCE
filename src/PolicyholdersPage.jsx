import { useCallback, useEffect, useMemo, useState } from "react";
import { Users, Plus, Search, RefreshCw, Pencil, Trash2, X, CheckCircle2, AlertCircle, Mail, Phone, ShieldCheck, Building2, UserRound } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const STATUSES=[["active","Activo"],["inactive","Inactivo"],["blocked","Bloqueado"]];
const personName=p=>p?.party_type==="company"?p.legal_name:[p?.first_name,p?.last_name].filter(Boolean).join(" ");
const dateInput=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const dateLabel=v=>{if(!v)return "—";const [y,m,d]=v.slice(0,10).split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"});};

const EMPTY={party_type:"person",first_name:"",last_name:"",legal_name:"",identification_type:"cedula",identification_number:"",birth_date:"",email:"",phone:"",address:"",city:"",province:"",country_code:"PA",status:"active"};

export default function PolicyholdersPage({organizationId}){
 const [rows,setRows]=useState([]),[policyCounts,setPolicyCounts]=useState({});
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [search,setSearch]=useState(""),[filter,setFilter]=useState("all");
 const [modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState(EMPTY);

 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}
  setLoading(true);setError("");
  const [h,p]=await Promise.all([
   supabase.from("policyholders").select("id,organization_id,party_type,first_name,last_name,legal_name,identification_type,identification_number,birth_date,email,phone,address,city,province,country_code,status,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("policies").select("id,policyholder_id").eq("organization_id",organizationId)
  ]);
  if(h.error)setError(h.error.message);else setRows(h.data||[]);
  if(p.error)setError(current=>current||p.error.message);
  else setPolicyCounts((p.data||[]).reduce((acc,item)=>{acc[item.policyholder_id]=(acc[item.policyholder_id]||0)+1;return acc;},{}));
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);

 const visible=useMemo(()=>rows.filter(r=>{
  const text=[personName(r),r.identification_number,r.email,r.phone,r.city,r.province].join(" ").toLowerCase();
  return (filter==="all"||r.status===filter)&&text.includes(search.toLowerCase());
 }),[rows,filter,search]);
 const openNew=()=>{setEditing(null);setForm({...EMPTY});setError("");setNotice("");setModal(true);};
 const openEdit=r=>{setEditing(r);setForm({...EMPTY,...r,birth_date:r.birth_date||""});setError("");setNotice("");setModal(true);};
 const save=async e=>{
  e.preventDefault();setBusy(true);setError("");
  const payload={
   organization_id:organizationId,party_type:form.party_type,
   first_name:form.party_type==="person"?(form.first_name||"").trim()||null:null,
   last_name:form.party_type==="person"?(form.last_name||"").trim()||null:null,
   legal_name:form.party_type==="company"?(form.legal_name||"").trim()||null:null,
   identification_type:(form.identification_type||"").trim()||null,
   identification_number:(form.identification_number||"").trim()||null,
   birth_date:form.party_type==="person"?(form.birth_date||null):null,
   email:(form.email||"").trim()||null,phone:(form.phone||"").trim()||null,
   address:(form.address||"").trim()||null,city:(form.city||"").trim()||null,
   province:(form.province||"").trim()||null,country_code:(form.country_code||"PA").trim().toUpperCase()||"PA",
   status:form.status
  };
  const result=editing
   ?await supabase.from("policyholders").update(payload).eq("id",editing.id).eq("organization_id",organizationId).select("id").single()
   :await supabase.from("policyholders").insert(payload).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  setBusy(false);setModal(false);setNotice(editing?"Asegurado actualizado correctamente.":"Asegurado registrado correctamente.");await load();
 };
 const remove=async r=>{
  if(!window.confirm("¿Eliminar a "+personName(r)+"? Si tiene pólizas asociadas, primero habrá que resolver esas relaciones."))return;
  setBusy(true);const result=await supabase.from("policyholders").delete().eq("id",r.id).eq("organization_id",organizationId);
  if(result.error)setError(result.error.message);else{setNotice("Asegurado eliminado.");await load();}
  setBusy(false);
 };
 const active=rows.filter(r=>r.status==="active").length;
 const people=rows.filter(r=>r.party_type==="person").length;
 const companies=rows.filter(r=>r.party_type==="company").length;
 const withPolicies=Object.keys(policyCounts).length;

 return <section className="policies-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><Users size={14}/> CARTERA DE CLIENTES</span><h2>Gestión de asegurados</h2><p>Administra personas y empresas, sus datos de contacto e identificación.</p></div><button className="policies-primary" onClick={openNew}><Plus size={16}/> Nuevo asegurado</button></div>
  <div className="policies-stats">
   <div><span><Users size={17}/></span><small>Total de asegurados</small><strong>{rows.length}</strong></div>
   <div><span><ShieldCheck size={17}/></span><small>Asegurados activos</small><strong>{active}</strong></div>
   <div><span><UserRound size={17}/></span><small>Personas</small><strong>{people}</strong></div>
   <div><span><Building2 size={17}/></span><small>Empresas</small><strong>{companies}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nombre, identificación, correo o teléfono…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Registro de asegurados</b><small>{visible.length} registros encontrados</small></div><span><CheckCircle2 size={14}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando asegurados…</div>:!visible.length?<div className="policies-empty"><Users size={26}/><b>{rows.length?"No hay resultados":"Aún no hay asegurados registrados"}</b><p>{rows.length?"Prueba con otro término o filtro.":"Registra personas y empresas para asociarlas a las pólizas."}</p><button className="policies-primary" onClick={openNew}><Plus size={15}/> Crear primer asegurado</button></div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>ASEGURADO</th><th>IDENTIFICACIÓN</th><th>CONTACTO</th><th>UBICACIÓN</th><th>PÓLIZAS</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><b>{personName(r)||"—"}</b><small>{r.party_type==="company"?"Empresa":"Persona"}</small></td><td>{r.identification_number||"—"}<small>{r.identification_type||"Tipo no indicado"}</small></td><td>{r.email?<span><Mail size={12}/> {r.email}</span>:"—"}<small>{r.phone?<><Phone size={12}/> {r.phone}</>:""}</small></td><td>{[r.city,r.province].filter(Boolean).join(", ")||"—"}<small>{r.country_code||"PA"}</small></td><td>{policyCounts[r.id]||0}</td><td><span className={"policy-status status-"+(r.status==="active"?"active":r.status==="blocked"?"cancelled":"pending")}>{STATUSES.find(s=>s[0]===r.status)?.[1]||r.status}</span></td><td><div className="policy-row-actions"><button title="Editar" onClick={()=>openEdit(r)}><Pencil size={14}/></button><button title="Eliminar" onClick={()=>remove(r)} disabled={!!policyCounts[r.id]}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>}
  </div>
  <div className="policies-footnote">Los asegurados pertenecen exclusivamente a esta organización. Los registros con pólizas asociadas no se pueden eliminar desde esta pantalla.</div>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · CARTERA</span><h3>{editing?"Editar asegurado":"Nuevo asegurado"}</h3></div><button onClick={()=>setModal(false)}><X size={18}/></button></div>
   <form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <label>Tipo de asegurado<select value={form.party_type} onChange={e=>setForm({...form,party_type:e.target.value})}><option value="person">Persona</option><option value="company">Empresa</option></select></label>
    {form.party_type==="person"?<><label>Nombre<input required maxLength="120" value={form.first_name||""} onChange={e=>setForm({...form,first_name:e.target.value})}/></label><label>Apellido<input required maxLength="120" value={form.last_name||""} onChange={e=>setForm({...form,last_name:e.target.value})}/></label><label>Fecha de nacimiento<input type="date" value={form.birth_date||""} onChange={e=>setForm({...form,birth_date:e.target.value})}/></label></>:<label className="policy-form-wide">Razón social<input required maxLength="180" value={form.legal_name||""} onChange={e=>setForm({...form,legal_name:e.target.value})}/></label>}
    <label>Tipo de identificación<input maxLength="40" value={form.identification_type||""} onChange={e=>setForm({...form,identification_type:e.target.value})} placeholder="Cédula / RUC / Pasaporte"/></label>
    <label>Número de identificación<input maxLength="80" value={form.identification_number||""} onChange={e=>setForm({...form,identification_number:e.target.value})}/></label>
    <label>Correo electrónico<input type="email" maxLength="180" value={form.email||""} onChange={e=>setForm({...form,email:e.target.value})}/></label>
    <label>Teléfono<input maxLength="50" value={form.phone||""} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label>País<input maxLength="2" value={form.country_code||"PA"} onChange={e=>setForm({...form,country_code:e.target.value.toUpperCase()})}/></label>
    <label className="policy-form-wide">Dirección<input maxLength="240" value={form.address||""} onChange={e=>setForm({...form,address:e.target.value})}/></label>
    <label>Ciudad<input maxLength="100" value={form.city||""} onChange={e=>setForm({...form,city:e.target.value})}/></label>
    <label>Provincia<input maxLength="100" value={form.province||""} onChange={e=>setForm({...form,province:e.target.value})}/></label>
   </div>
   {error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}
   <div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal(false)}>Cancelar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":editing?"Guardar cambios":"Registrar asegurado"}</button></div>
   </form>
  </div></div>}
 </section>;
}
