import { useCallback, useEffect, useMemo, useState } from "react";
import { Package, Plus, Search, RefreshCw, Pencil, Trash2, X, CheckCircle2, AlertCircle, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const LINES=[["auto","Automóvil"],["life","Vida"],["health","Salud"],["property","Patrimoniales"],["liability","Responsabilidad civil"],["travel","Viaje"],["marine","Marítimo"],["agriculture","Agropecuario"],["other","Otros"]];
const STATUSES=[["active","Activo"],["inactive","Inactivo"]];
const EMPTY={code:"",name:"",line_of_business:"auto",description:"",status:"active"};

export default function ProductsPage({organizationId,role}){
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[search,setSearch]=useState(""),[filter,setFilter]=useState("all");
 const [modal,setModal]=useState(false),[editing,setEditing]=useState(null),[form,setForm]=useState(EMPTY);
 const canManage=["owner","manager"].includes(role);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}setLoading(true);setError("");
  const result=await supabase.from("insurance_products").select("id,organization_id,code,name,line_of_business,description,status,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false});
  if(result.error)setError(result.error.message);else setRows(result.data||[]);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visible=useMemo(()=>rows.filter(r=>(filter==="all"||r.status===filter)&&[r.code,r.name,r.line_of_business,r.description].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,filter,search]);
 const active=rows.filter(r=>r.status==="active").length;
 const openNew=()=>{setEditing(null);setForm({...EMPTY});setError("");setNotice("");setModal(true);};
 const openEdit=r=>{setEditing(r);setForm({code:r.code,name:r.name,line_of_business:r.line_of_business,description:r.description||"",status:r.status});setError("");setNotice("");setModal(true);};
 const save=async e=>{
  e.preventDefault();setBusy(true);setError("");
  const payload={code:form.code.trim().toUpperCase(),name:form.name.trim(),line_of_business:form.line_of_business,description:form.description.trim()||null,status:form.status,organization_id:organizationId};
  const result=editing
   ?await supabase.from("insurance_products").update({code:payload.code,name:payload.name,line_of_business:payload.line_of_business,description:payload.description,status:payload.status}).eq("id",editing.id).eq("organization_id",organizationId).select("id").single()
   :await supabase.from("insurance_products").insert(payload).select("id").single();
  if(result.error){setError(result.error.message);setBusy(false);return;}
  setBusy(false);setModal(false);setNotice(editing?"Producto actualizado correctamente.":"Producto registrado correctamente.");await load();
 };
 const remove=async r=>{
  if(!window.confirm("¿Eliminar el producto "+r.code+"? Si tiene pólizas asociadas, la base de datos impedirá eliminarlo."))return;
  setBusy(true);const result=await supabase.from("insurance_products").delete().eq("id",r.id).eq("organization_id",organizationId);
  if(result.error)setError(result.error.message);else{setNotice("Producto eliminado.");await load();}
  setBusy(false);
 };
 return <section className="policies-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><Package size={14}/> CATÁLOGO ASEGURADOR</span><h2>Productos de seguro</h2><p>Administra los productos, códigos y ramos disponibles para emitir pólizas.</p></div>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={16}/> Nuevo producto</button>}</div>
  <div className="policies-stats">
   <div><span><Package size={17}/></span><small>Total de productos</small><strong>{rows.length}</strong></div>
   <div><span><ShieldCheck size={17}/></span><small>Productos activos</small><strong>{active}</strong></div>
   <div><span><CheckCircle2 size={17}/></span><small>Ramos disponibles</small><strong>{new Set(rows.map(r=>r.line_of_business)).size}</strong></div>
   <div><span><Package size={17}/></span><small>Inactivos</small><strong>{rows.length-active}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por código, nombre o ramo…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todos los estados</option>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>Catálogo de productos</b><small>{visible.length} registros encontrados</small></div><span><CheckCircle2 size={14}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando productos…</div>:!visible.length?<div className="policies-empty"><Package size={26}/><b>{rows.length?"No hay resultados":"Aún no hay productos registrados"}</b><p>{rows.length?"Prueba con otro término o filtro.":"Crea productos para asociarlos a las pólizas de tu organización."}</p>{canManage&&<button className="policies-primary" onClick={openNew}><Plus size={15}/> Crear primer producto</button>}</div>:
   <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>CÓDIGO</th><th>PRODUCTO</th><th>RAMO</th><th>DESCRIPCIÓN</th><th>ESTADO</th><th></th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td><b>{r.code}</b></td><td>{r.name}</td><td>{LINES.find(x=>x[0]===r.line_of_business)?.[1]||r.line_of_business}</td><td>{r.description||"—"}</td><td><span className={"policy-status status-"+(r.status==="active"?"active":"pending")}>{STATUSES.find(x=>x[0]===r.status)?.[1]||r.status}</span></td><td><div className="policy-row-actions">{canManage&&<><button title="Editar" onClick={()=>openEdit(r)}><Pencil size={14}/></button><button title="Eliminar" onClick={()=>remove(r)}><Trash2 size={14}/></button></>}</div></td></tr>)}</tbody></table></div>}
  </div>
  <div className="policies-footnote">Los productos pertenecen exclusivamente a esta organización. Los permisos de administración se aplican también en la base de datos.</div>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · CATÁLOGO</span><h3>{editing?"Editar producto":"Nuevo producto de seguro"}</h3></div><button onClick={()=>setModal(false)}><X size={18}/></button></div>
   <form className="policy-form" onSubmit={save}><div className="policy-form-grid">
    <label>Código<input required maxLength="40" value={form.code} onChange={e=>setForm({...form,code:e.target.value.toUpperCase()})} placeholder="AUTO-001"/></label>
    <label>Ramo<select value={form.line_of_business} onChange={e=>setForm({...form,line_of_business:e.target.value})}>{LINES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="policy-form-wide">Nombre del producto<input required maxLength="160" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} placeholder="Seguro de automóvil completo"/></label>
    <label className="policy-form-wide">Descripción<textarea rows="3" maxLength="1000" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
    <label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATUSES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   </div>{error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}
   <div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal(false)}>Cancelar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":editing?"Guardar cambios":"Registrar producto"}</button></div></form>
  </div></div>}
 </section>;
}
