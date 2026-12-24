import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Plus, Search, RefreshCw, ShieldCheck, FileText, Users, Wallet, X, ChevronDown, Eye, Pencil, Trash2, AlertCircle, CheckCircle2 } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const STATUS = [
  ["draft", "Borrador"], ["quoted", "Cotizada"], ["pending", "Pendiente"],
  ["active", "Activa"], ["suspended", "Suspendida"], ["expired", "Vencida"],
  ["cancelled", "Cancelada"], ["declined", "Rechazada"]
];
const FREQUENCIES = [["single","Único"],["monthly","Mensual"],["quarterly","Trimestral"],["semiannual","Semestral"],["annual","Anual"]];
const LINES = [["auto","Automóvil"],["life","Vida"],["health","Salud"],["property","Patrimoniales"],["liability","Responsabilidad civil"],["travel","Viaje"],["marine","Marítimo"],["agriculture","Agropecuario"],["other","Otros"]];
const money = (value, currency="USD") => new Intl.NumberFormat("es-PA",{style:"currency",currency,maximumFractionDigits:2}).format(Number(value||0));
const localDateInput = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"); };
const dateLabel = value => value ? new Date(value+"T12:00:00").toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const nameOf = p => p.party_type === "company" ? p.legal_name : [p.first_name,p.last_name].filter(Boolean).join(" ");

export default function PoliciesPage({ organizationId, userId }) {
  const [policies,setPolicies] = useState([]);
  const [products,setProducts] = useState([]);
  const [holders,setHolders] = useState([]);
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const [search,setSearch] = useState("");
  const [statusFilter,setStatusFilter] = useState("all");
  const [modal,setModal] = useState("");
  const [editing,setEditing] = useState(null);
  const [form,setForm] = useState({policy_number:"",product_id:"",policyholder_id:"",status:"draft",start_date:"",end_date:"",issue_date:localDateInput(),currency_code:"USD",premium_amount:"0",insured_value:"0",payment_frequency:"annual",notes:""});
  const [productForm,setProductForm] = useState({code:"",name:"",line_of_business:"auto",description:""});
  const [holderForm,setHolderForm] = useState({party_type:"person",first_name:"",last_name:"",legal_name:"",identification_type:"cedula",identification_number:"",email:"",phone:""});

  const load = useCallback(async () => {
    if (!organizationId) { setLoading(false); return; }
    setLoading(true); setError("");
    const [p,pr,h] = await Promise.all([
      supabase.from("policies").select("id,organization_id,product_id,policyholder_id,policy_number,status,start_date,end_date,issue_date,currency_code,premium_amount,insured_value,payment_frequency,notes,created_at,insurance_products(name,code,line_of_business),policyholders(party_type,first_name,last_name,legal_name,identification_number)").eq("organization_id",organizationId).order("created_at",{ascending:false}),
      supabase.from("insurance_products").select("id,code,name,line_of_business,status").eq("organization_id",organizationId).eq("status","active").order("name"),
      supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name,identification_number,status").eq("organization_id",organizationId).eq("status","active").order("created_at",{ascending:false})
    ]);
    if (p.error) setError(p.error.message);
    else setPolicies(p.data||[]);
    if (pr.error) setError(current=>current || pr.error.message); else setProducts(pr.data||[]);
    if (h.error) setError(current=>current || h.error.message); else setHolders(h.data||[]);
    setLoading(false);
  },[organizationId]);

  useEffect(()=>{load();},[load]);
  const filtered = useMemo(()=>policies.filter(p=>{
    const hay=[p.policy_number,p.insurance_products?.name,nameOf(p.policyholders||{}),p.policyholders?.identification_number].join(" ").toLowerCase();
    return (statusFilter==="all" || p.status===statusFilter) && hay.includes(search.toLowerCase());
  }),[policies,statusFilter,search]);
  const activeCount=policies.filter(p=>p.status==="active").length;
  const premiumTotal=policies.filter(p=>p.status==="active").reduce((sum,p)=>sum+Number(p.premium_amount||0),0);

  function openNew(){setEditing(null);setForm({policy_number:"",product_id:products[0]?.id||"",policyholder_id:holders[0]?.id||"",status:"draft",start_date:"",end_date:"",issue_date:localDateInput(),currency_code:"USD",premium_amount:"0",insured_value:"0",payment_frequency:"annual",notes:""});setModal("policy");setError("");setNotice("");}
  function openEdit(p){setEditing(p);setForm({policy_number:p.policy_number,product_id:p.product_id,policyholder_id:p.policyholder_id,status:p.status,start_date:p.start_date||"",end_date:p.end_date||"",issue_date:p.issue_date||"",currency_code:p.currency_code||"USD",premium_amount:String(p.premium_amount||0),insured_value:String(p.insured_value||0),payment_frequency:p.payment_frequency||"annual",notes:p.notes||""});setModal("policy");setError("");}
  async function savePolicy(e){
    e.preventDefault();setBusy(true);setError("");setNotice("");
    const payload={...form,organization_id:organizationId,premium_amount:Number(form.premium_amount||0),insured_value:Number(form.insured_value||0)};
    if(!payload.start_date)payload.start_date=null;if(!payload.end_date)payload.end_date=null;if(!payload.issue_date)payload.issue_date=null;if(!payload.payment_frequency)payload.payment_frequency=null;
    if(payload.start_date&&payload.end_date&&payload.end_date<payload.start_date){setError("La fecha de fin de vigencia no puede ser anterior al inicio.");setBusy(false);return;}
    const result=editing
      ? await supabase.from("policies").update(payload).eq("id",editing.id).eq("organization_id",organizationId)
      : await supabase.from("policies").insert({...payload,created_by:userId});
    if(result.error){setError(result.error.message);setBusy(false);return;}
    setBusy(false);setModal("");setNotice(editing?"Póliza actualizada correctamente.":"Póliza registrada correctamente.");await load();
  }
  async function saveProduct(e){
    e.preventDefault();setBusy(true);setError("");
    const result=await supabase.from("insurance_products").insert({...productForm,organization_id:organizationId,status:"active"}).select("id,code,name,line_of_business,status").single();
    if(result.error){setError(result.error.message);setBusy(false);return;}
    setProducts(current=>[...current,result.data].sort((a,b)=>a.name.localeCompare(b.name)));setForm(current=>({...current,product_id:result.data.id}));setBusy(false);setModal("policy");
  }
  async function saveHolder(e){
    e.preventDefault();setBusy(true);setError("");
    const payload={...holderForm,organization_id:organizationId,status:"active"};
    if(payload.party_type==="person")payload.legal_name=null;else{payload.first_name=null;payload.last_name=null;}
    const result=await supabase.from("policyholders").insert(payload).select("id,party_type,first_name,last_name,legal_name,identification_number,status").single();
    if(result.error){setError(result.error.message);setBusy(false);return;}
    setHolders(current=>[result.data,...current]);setForm(current=>({...current,policyholder_id:result.data.id}));setBusy(false);setModal("policy");
  }
  async function removePolicy(p){
    if(!window.confirm("¿Eliminar la póliza "+p.policy_number+"? Esta acción no se puede deshacer."))return;
    setBusy(true);const result=await supabase.from("policies").delete().eq("id",p.id).eq("organization_id",organizationId);
    if(result.error)setError(result.error.message);else{setNotice("Póliza eliminada.");await load();}setBusy(false);
  }

  return <section className="policies-page">
    <div className="policies-heading"><div><span className="policies-eyebrow"><ShieldCheck size={14}/> ADMINISTRACIÓN DE CARTERA</span><h2>Gestión de pólizas</h2><p>Registra, consulta y administra las pólizas de tu aseguradora.</p></div><button className="policies-primary" onClick={openNew}><Plus size={16}/> Nueva póliza</button></div>
    <div className="policies-stats">
      <div><span><FileText size={17}/></span><small>Total de pólizas</small><strong>{policies.length}</strong></div>
      <div><span><ShieldCheck size={17}/></span><small>Pólizas activas</small><strong>{activeCount}</strong></div>
      <div><span><Wallet size={17}/></span><small>Prima anual registrada</small><strong>{money(premiumTotal)}</strong></div>
      <div><span><Users size={17}/></span><small>Asegurados disponibles</small><strong>{holders.length}</strong></div>
    </div>
    {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
    {error&&<div className="policies-error"><AlertCircle size={16}/>{error}</div>}
    <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por número, producto o asegurado..."/></div><select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Todos los estados</option>{STATUS.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading} aria-label="Actualizar datos" title="Actualizar datos"><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button></div>
    <div className="policies-table-panel"><div className="policies-table-title"><div><b>Registro de pólizas</b><small>{filtered.length} registros encontrados</small></div><span><Activity size={14}/> Datos en tiempo real</span></div>
      {loading?<div className="policies-empty"><RefreshCw className="spin" size={22}/>Cargando pólizas…</div>:filtered.length===0?<div className="policies-empty"><FileText size={26}/><b>{policies.length===0?"Aún no hay pólizas registradas":"No hay resultados"}</b><p>{policies.length===0?"Crea los primeros productos y asegurados desde el formulario de nueva póliza.":"Prueba con otro término o filtro."}</p>{policies.length===0&&<button className="policies-primary" onClick={openNew}><Plus size={15}/> Crear primera póliza</button>}</div>:
      <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>NÚMERO</th><th>PRODUCTO</th><th>ASEGURADO</th><th>VIGENCIA</th><th>PRIMA</th><th>ESTADO</th><th></th></tr></thead><tbody>{filtered.map(p=><tr key={p.id}><td><b>{p.policy_number}</b><small>Emitida {dateLabel(p.issue_date)}</small></td><td><b>{p.insurance_products?.name||"—"}</b><small>{p.insurance_products?.code||""}</small></td><td><b>{nameOf(p.policyholders||{})||"—"}</b><small>{p.policyholders?.identification_number||"Asegurado"}</small></td><td>{dateLabel(p.start_date)}<small>hasta {dateLabel(p.end_date)}</small></td><td className="policy-amount">{money(p.premium_amount,p.currency_code)}</td><td><span className={"policy-status status-"+p.status}>{STATUS.find(s=>s[0]===p.status)?.[1]||p.status}</span></td><td><div className="policy-row-actions"><button title="Editar" onClick={()=>openEdit(p)}><Pencil size={14}/></button><button title="Eliminar" onClick={()=>removePolicy(p)}><Trash2 size={14}/></button></div></td></tr>)}</tbody></table></div>}
    </div>
    <div className="policies-footnote">Los registros pertenecen exclusivamente al espacio de trabajo <b> {""} </b> y se protegen según los permisos de tu organización.</div>
    {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal("");}}><div className="policy-modal"><div className="policy-modal-head"><div><span>PRI INSURANCE · OPERACIONES</span><h3>{modal==="policy"?(editing?"Editar póliza":"Nueva póliza"):modal==="product"?"Nuevo producto de seguro":"Nuevo asegurado"}</h3></div><button onClick={()=>setModal("")}><X size={18}/></button></div>
      {modal==="policy"&&<form onSubmit={savePolicy} className="policy-form">
        <div className="policy-form-grid"><label>Número de póliza<input required maxLength={80} value={form.policy_number} onChange={e=>setForm({...form,policy_number:e.target.value})} placeholder="Ej. AN-2026-00001"/></label><label>Estado<select value={form.status} onChange={e=>setForm({...form,status:e.target.value})}>{STATUS.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
        <label className="policy-form-wide">Producto de seguro<div className="policy-inline-select"><select required value={form.product_id} onChange={e=>setForm({...form,product_id:e.target.value})}><option value="">Seleccionar producto</option>{products.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select><button type="button" onClick={()=>{setError("");setModal("product");}}><Plus size={14}/> Nuevo</button></div></label>
        <label className="policy-form-wide">Asegurado<div className="policy-inline-select"><select required value={form.policyholder_id} onChange={e=>setForm({...form,policyholder_id:e.target.value})}><option value="">Seleccionar asegurado</option>{holders.map(h=><option key={h.id} value={h.id}>{nameOf(h)}{h.identification_number?" · "+h.identification_number:""}</option>)}</select><button type="button" onClick={()=>{setError("");setModal("holder");}}><Plus size={14}/> Nuevo</button></div></label>
        <label>Fecha de emisión<input type="date" value={form.issue_date} onChange={e=>setForm({...form,issue_date:e.target.value})}/></label><label>Inicio de vigencia<input type="date" value={form.start_date} onChange={e=>setForm({...form,start_date:e.target.value})}/></label><label>Fin de vigencia<input type="date" value={form.end_date} onChange={e=>setForm({...form,end_date:e.target.value})}/></label><label>Frecuencia de pago<select value={form.payment_frequency} onChange={e=>setForm({...form,payment_frequency:e.target.value})}>{FREQUENCIES.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label>Prima<input type="number" min="0" step="0.01" required value={form.premium_amount} onChange={e=>setForm({...form,premium_amount:e.target.value})}/></label><label>Valor asegurado<input type="number" min="0" step="0.01" value={form.insured_value} onChange={e=>setForm({...form,insured_value:e.target.value})}/></label><label>Moneda<select value={form.currency_code} onChange={e=>setForm({...form,currency_code:e.target.value})}><option value="USD">USD · Dólar</option><option value="PAB">PAB · Balboa</option></select></label><label className="policy-form-wide">Notas<textarea rows="3" value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} placeholder="Observaciones internas…"/></label></div>
        {error&&<div className="policies-error"><AlertCircle size={15}/>{error}</div>}<div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal("")}>Cancelar</button><button className="policies-primary" disabled={busy||!products.length||!holders.length}>{busy?"Guardando…":editing?"Guardar cambios":"Registrar póliza"}</button></div>
        {(!products.length||!holders.length)&&<p className="policy-hint">Para registrar una póliza necesitas al menos un producto y un asegurado. Puedes crearlos con los botones “Nuevo”.</p>}
      </form>}
      {modal==="product"&&<form onSubmit={saveProduct} className="policy-form"><div className="policy-form-grid"><label>Código<input required maxLength="40" value={productForm.code} onChange={e=>setProductForm({...productForm,code:e.target.value.toUpperCase()})} placeholder="AUTO-001"/></label><label>Ramo<select value={productForm.line_of_business} onChange={e=>setProductForm({...productForm,line_of_business:e.target.value})}>{LINES.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label><label className="policy-form-wide">Nombre del producto<input required value={productForm.name} onChange={e=>setProductForm({...productForm,name:e.target.value})} placeholder="Seguro de automóvil completo"/></label><label className="policy-form-wide">Descripción<textarea rows="3" value={productForm.description} onChange={e=>setProductForm({...productForm,description:e.target.value})}/></label></div>{error&&<div className="policies-error">{error}</div>}<div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal("policy")}>Volver</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":"Crear producto"}</button></div></form>}
      {modal==="holder"&&<form onSubmit={saveHolder} className="policy-form"><div className="policy-form-grid"><label>Tipo de asegurado<select value={holderForm.party_type} onChange={e=>setHolderForm({...holderForm,party_type:e.target.value})}><option value="person">Persona</option><option value="company">Empresa</option></select></label>{holderForm.party_type==="person"?<><label>Nombre<input required value={holderForm.first_name} onChange={e=>setHolderForm({...holderForm,first_name:e.target.value})}/></label><label>Apellido<input required value={holderForm.last_name} onChange={e=>setHolderForm({...holderForm,last_name:e.target.value})}/></label></>:<label className="policy-form-wide">Razón social<input required value={holderForm.legal_name} onChange={e=>setHolderForm({...holderForm,legal_name:e.target.value})}/></label>}<label>Tipo de identificación<input value={holderForm.identification_type} onChange={e=>setHolderForm({...holderForm,identification_type:e.target.value})} placeholder="Cédula / RUC"/></label><label>Número de identificación<input value={holderForm.identification_number} onChange={e=>setHolderForm({...holderForm,identification_number:e.target.value})}/></label><label>Correo electrónico<input type="email" value={holderForm.email} onChange={e=>setHolderForm({...holderForm,email:e.target.value})}/></label><label>Teléfono<input value={holderForm.phone} onChange={e=>setHolderForm({...holderForm,phone:e.target.value})}/></label></div>{error&&<div className="policies-error">{error}</div>}<div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal("policy")}>Volver</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":"Crear asegurado"}</button></div></form>}
    </div></div>}
  </section>;
}
