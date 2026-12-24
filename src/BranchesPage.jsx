import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Plus, Search, RefreshCw, Pencil, Trash2, X, CheckCircle2, AlertCircle, MapPin, Phone, Mail } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const STATUSES=[["active","Activa"],["inactive","Inactiva"]];
const EMPTY={code:"",name:"",address:"",city:"",province:"",phone:"",email:"",status:"active"};

export default function BranchesPage({organizationId,role}){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("all");
 const [modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState(EMPTY);
 const canManage=["owner","manager"].includes(role);
 const load=useCallback(async()=>{
  if(!organizationId){setRows([]);setLoading(false);return;}
  setLoading(true);setError("");
  const result=await supabase.from("branches").select("id,organization_id,code,name,address,city,province,phone,email,status,created_at,updated_at").eq("organization_id",organizationId).order("created_at",{ascending:false});
  if(result.error)setError(result.error.message);else setRows(result.data||[]);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visible=useMemo(()=>rows.filter(r=>(filter==="all"||r.status===filter)&&[r.code,r.name,r.address,r.city,r.province,r.phone,r.email].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,filter,search]);
 const active=rows.filter(r=>r.status==="active").length;
 const openNew=()=>{setEditing(null);setForm({...EMPTY});setError("");setNotice("");setModal(true);};
 const openEdit=r=>{setEditing(r);setForm({code:r.code,name:r.name,address:r.address||"",city:r.city||"",province:r.province||"",phone:r.phone||"",email:r.email||"",status:r.status});setError("");setNotice("");setModal(true);};
 const save=async e=>{
  e.preventDefault();setBusy(true);setError("");
  const payload={code:form.code.trim().toUpperCase(),name:form.name.trim(),address:form.address.trim()||null,city:form.city.trim()||null,province:form.province.trim()||null,phone:form.phone.trim()||null,email:form.email.trim()||null,status:form.status};
  const result=editing
   ?await supabase.from("branches").update(payload).eq("id",editing.id).eq("organization_id",organizationId).select("id").single()
   :await supabase.from("branches").insert({...payload,organization_id:organizationId}).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  setBusy(false);setModal(false);setNotice(editing?"Sucursal actualizada correctamente.":"Sucursal registrada correctamente.");await load();
 };
 const remove=async r=>{
  if(!window.confirm("¿Eliminar la sucursal "+r.name+" ("+r.code+")? Si tiene registros operativos asociados, la base de datos impedirá eliminarla."))return;
  setBusy(true);setError("");
  const result=await supabase.from("branches").delete().eq("id",r.id).eq("organization_id",organizationId);
  if(result.error)setError(result.error.message);else{setNotice("Sucursal eliminada.");await load();}
  setBusy(false);
 };
 return <section className="policies-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><Building2 size={14}/> RED OPERATIVA</span><h2>Gestión de sucursales</h2><p>Administra las oficinas y puntos de operación de tu aseguradora.</p></div>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={16}/> Nueva sucursal</button>}</div>
  <div className="policies-stats">
   <div><span><Building2 size={17}/></span><small>Total de sucursales</small><strong>{rows.length}</strong></div>
   <div><span><CheckCircle2 size={17}/></span><small>Sucursales activas</small><strong>{active}</strong></div>
   <div><span><MapPin size={17}/></span><small>Provincias cubiertas</small><strong>{new Set(rows.filter(r=>r.status==="active"&&r.province).map(r=>r.province.trim().toLowerCase())).size}</strong></div>
   <div><span><Building2 size={17}/></span><small>Inactivas</small><strong>{rows.length-active}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por código, sucursal, ubicación o contacto…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} title="Actualizar"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Directorio de sucursales</b><small>{visible.length} registros encontrados</small></div><span><CheckCircle2 size={14}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando sucursales…</div>:!visible.length?<div className="policies-empty"><Building2 size={26}/><b>{rows.length?"No hay resultados":"Aún no hay sucursales registradas"}</b><p>{rows.length?"Prueba con otro término o filtro.":"Registra las oficinas de tu aseguradora para organizar la operación."}</p>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={15}/> Crear primera sucursal</button>}</div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>CÓDIGO</th><th>SUCURSAL</th><th>UBICACIÓN</th><th>CONTACTO</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><b>{r.code}</b></td><td><b>{r.name}</b><small>{r.address||"Dirección no indicada"}</small></td><td>{[r.city,r.province].filter(Boolean).join(", ")||"—"}</td><td>{r.email?<span><Mail size={12}/> {r.email}</span>:"—"}<small>{r.phone?<><Phone size={12}/> {r.phone}</>:""}</small></td><td><span className={"policy-status status-"+(r.status==="active"?"active":"pending")}>{STATUSES.find(x=>x[0]===r.status)?.[1]||r.status}</span></td><td><div className="policy-row-actions">{canManage&&<><button title="Editar" onClick={()=>openEdit(r)}><Pencil size={14}/></button><button title="Eliminar" onClick={()=>remove(r)} disabled={busy}><Trash2 size={14}/></button></>}</div></td></tr>)}</tbody></table></div>}
  </div>
  <div className="policies-footnote">Las sucursales están aisladas por aseguradora. Solo propietarios y gerentes pueden administrarlas desde esta pantalla; las relaciones operativas existentes se protegen al intentar eliminarlas.</div>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)setModal(false);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · RED OPERATIVA</span><h3>{editing?"Editar sucursal":"Nueva sucursal"}</h3></div><button type="button" onClick={()=>setModal(false)} disabled={busy}><X size={18}/></button></div>
   <form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <label>Código<input required maxLength="40" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})} placeholder="PAN-001"/></label>
    <label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="policy-form-wide">Nombre de la sucursal<input required maxLength="160" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Sucursal principal"/></label>
    <label className="policy-form-wide">Dirección<input maxLength="240" value={form.address} onChange={e=>setForm({...form,address:e.target.value})} placeholder="Dirección física"/></label>
    <label>Ciudad<input maxLength="100" value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label>
    <label>Provincia<input maxLength="100" value={form.province} onChange={e=>setForm({...form,province:e.target.value})}/></label>
    <label>Teléfono<input maxLength="50" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label>
    <label>Correo electrónico<input type="email" maxLength="180" value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/></label>
   </div>
   {error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}
   <div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal(false)} disabled={busy}>Cancelar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":editing?"Guardar cambios":"Registrar sucursal"}</button></div>
   </form>
  </div></div>}
 </section>;
}
