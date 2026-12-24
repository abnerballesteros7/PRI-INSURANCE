import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, ClipboardCheck, Plus, Search, RefreshCw, X, Pencil, Trash2, CheckCircle2, ShieldCheck, MapPin, CalendarDays } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const ASSET_TYPES = [["property","Inmueble"],["vehicle","Vehículo"],["equipment","Equipo"],["inventory","Inventario"],["infrastructure","Infraestructura"],["person","Persona"],["other","Otro"]];
const RISK_TYPES = [["operational","Operacional"],["financial","Financiero"],["physical","Físico"],["natural","Natural"],["cyber","Cibernético"],["legal","Legal"],["third_party","Terceros"],["other","Otro"]];
const RISK_STATES = [["open","Abierto"],["mitigating","En mitigación"],["accepted","Aceptado"],["closed","Cerrado"]];
const ASSET_STATES = [["active","Activo"],["inactive","Inactivo"],["retired","Retirado"]];
const label = (items,value) => items.find(x=>x[0]===value)?.[1] || value || "—";
const money = (v,c="USD") => new Intl.NumberFormat("es-PA",{style:"currency",currency:(c||"USD").trim(),maximumFractionDigits:2}).format(Number(v||0));
const localDate = () => { const d=new Date(); return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-"); };
const dateLabel = v => { if(!v)return "—"; const [y,m,d]=v.slice(0,10).split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}); };
const riskTone = level => ({critical:"risk-critical",high:"risk-high",moderate:"risk-moderate",low:"risk-low"}[level]||"");
const scoreLabel = score => score>=20?"Crítico":score>=12?"Alto":score>=6?"Moderado":"Bajo";
const personName = p => p?.party_type==="company"?p.legal_name:[p?.first_name,p?.last_name].filter(Boolean).join(" ");

export default function RisksAssetsPage({organizationId,userId,role}) {
 const [tab,setTab]=useState("assets"),[assets,setAssets]=useState([]),[risks,setRisks]=useState([]),[policies,setPolicies]=useState([]),[holders,setHolders]=useState([]),[branches,setBranches]=useState([]);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [search,setSearch]=useState(""),[filter,setFilter]=useState("all"),[modal,setModal]=useState(""),[editing,setEditing]=useState(null);
 const emptyAsset={asset_code:"",asset_name:"",asset_type:"property",description:"",policyholder_id:"",policy_id:"",branch_id:"",location:"",insured_value:"0",currency_code:"USD",status:"active",notes:""};
 const emptyRisk={asset_id:"",assessment_number:"",risk_category:"operational",hazard_description:"",likelihood:"3",impact:"3",mitigation_plan:"",assessment_date:localDate(),next_review_date:"",status:"open",notes:""};
 const [assetForm,setAssetForm]=useState(emptyAsset),[riskForm,setRiskForm]=useState(emptyRisk);
 const canManage=["owner","manager","employee"].includes(role);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}
  setLoading(true);setError("");
  const [a,r,p,h,b]=await Promise.all([
   supabase.from("insurance_assets").select("id,asset_code,asset_name,asset_type,description,policyholder_id,policy_id,branch_id,location,insured_value,currency_code,status,notes,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_risk_assessments").select("id,asset_id,assessment_number,risk_category,hazard_description,likelihood,impact,risk_score,risk_level,mitigation_plan,assessment_date,next_review_date,status,notes,created_at,insurance_assets(asset_code,asset_name)").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("policies").select("id,policy_number,currency_code").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name,identification_number").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("branches").select("id,code,name").eq("organization_id",organizationId).order("name")
  ]);
  for(const x of [a,r,p,h,b])if(x.error)setError(v=>v||x.error.message);
  setAssets(a.data||[]);setRisks(r.data||[]);setPolicies(p.data||[]);setHolders(h.data||[]);setBranches(b.data||[]);setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const visibleAssets=useMemo(()=>assets.filter(x=>(filter==="all"||x.status===filter)&&[x.asset_code,x.asset_name,x.location,x.description].join(" ").toLowerCase().includes(search.toLowerCase())),[assets,filter,search]);
 const visibleRisks=useMemo(()=>risks.filter(x=>(filter==="all"||x.risk_level===filter)&&[x.assessment_number,x.hazard_description,x.insurance_assets?.asset_code,x.insurance_assets?.asset_name].join(" ").toLowerCase().includes(search.toLowerCase())),[risks,filter,search]);
 const openAsset=(row=null)=>{setEditing(row);setAssetForm(row?{...emptyAsset,...row,insured_value:String(row.insured_value??0),policyholder_id:row.policyholder_id||"",policy_id:row.policy_id||"",branch_id:row.branch_id||""}:{...emptyAsset,currency_code:"USD"});setError("");setModal("asset");};
 const openRisk=(row=null)=>{setEditing(row);setRiskForm(row?{...emptyRisk,...row,likelihood:String(row.likelihood),impact:String(row.impact),next_review_date:row.next_review_date||""}:{...emptyRisk,assessment_number:"RSK-"+new Date().getFullYear()+"-"+String(Date.now()).slice(-6),asset_id:assets[0]?.id||""});setError("");setModal("risk");};
 const saveAsset=async e=>{e.preventDefault();setBusy(true);setError("");const payload={...assetForm,organization_id:organizationId,policyholder_id:assetForm.policyholder_id||null,policy_id:assetForm.policy_id||null,branch_id:assetForm.branch_id||null,insured_value:Number(assetForm.insured_value||0),created_by:userId};const q=editing?supabase.from("insurance_assets").update({...payload,created_by:undefined,updated_at:new Date().toISOString()}).eq("id",editing.id).eq("organization_id",organizationId):supabase.from("insurance_assets").insert(payload);const result=await q;if(result.error){setError(result.error.message);setBusy(false);return;}setBusy(false);setModal("");setNotice(editing?"Activo actualizado.":"Activo registrado correctamente.");await load();};
 const saveRisk=async e=>{e.preventDefault();setBusy(true);setError("");const payload={...riskForm,organization_id:organizationId,likelihood:Number(riskForm.likelihood),impact:Number(riskForm.impact),owner_user_id:userId,assessed_by:userId,next_review_date:riskForm.next_review_date||null};const q=editing?supabase.from("insurance_risk_assessments").update({...payload,owner_user_id:undefined,assessed_by:undefined,updated_at:new Date().toISOString()}).eq("id",editing.id).eq("organization_id",organizationId):supabase.from("insurance_risk_assessments").insert(payload);const result=await q;if(result.error){setError(result.error.message);setBusy(false);return;}setBusy(false);setModal("");setNotice(editing?"Evaluación actualizada.":"Evaluación de riesgo registrada.");await load();};
 const remove=async(row,kind)=>{const noun=kind==="asset"?"activo":"evaluación";if(!window.confirm("¿Eliminar este "+noun+"? Esta acción no se puede deshacer."))return;setBusy(true);const table=kind==="asset"?"insurance_assets":"insurance_risk_assessments";const r=await supabase.from(table).delete().eq("id",row.id).eq("organization_id",organizationId);if(r.error)setError(r.error.message);else{setNotice(kind==="asset"?"Activo eliminado.":"Evaluación eliminada.");await load();}setBusy(false);};
 const critical=risks.filter(r=>r.risk_level==="critical"&&r.status!=="closed").length,high=risks.filter(r=>r.risk_level==="high"&&r.status!=="closed").length;
 const score=Number(riskForm.likelihood)*Number(riskForm.impact);
 return <section className="claims-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><ShieldCheck size={14}/> CONTROL DE EXPOSICIÓN</span><h2>Riesgos y activos</h2><p>Inventario de activos vinculados a la cartera y evaluación de sus riesgos operativos.</p></div>{canManage&&<button className="policies-primary" onClick={()=>tab==="assets"?openAsset():openRisk()}><Plus size={16}/>{tab==="assets"?"Registrar activo":"Evaluar riesgo"}</button>}</div>
  <div className="policies-stats">
   <div><span><Building2 size={17}/></span><small>Activos registrados</small><strong>{assets.length}</strong></div>
   <div><span><ClipboardCheck size={17}/></span><small>Evaluaciones</small><strong>{risks.length}</strong></div>
   <div><span><AlertTriangle size={17}/></span><small>Riesgos críticos abiertos</small><strong>{critical}</strong></div>
   <div><span><ShieldCheck size={17}/></span><small>Riesgos altos abiertos</small><strong>{high}</strong></div>
  </div>
  {notice&&<div className="policies-notice"><CheckCircle2 size={16}/>{notice}<button onClick={()=>setNotice("")}><X size={14}/></button></div>}
  {error&&<div className="policies-error">{error}</div>}
  <div className="policies-toolbar"><div className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por código, activo o descripción…"/></div><select value={filter} onChange={e=>setFilter(e.target.value)}>{(tab==="assets"?[["all","Todos los estados"],...ASSET_STATES]:[["all","Todos los niveles"],["critical","Crítico"],["high","Alto"],["moderate","Moderado"],["low","Bajo"]]).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button className="policies-refresh" onClick={load} title="Actualizar"><RefreshCw size={16}/></button></div>
  <div className="policies-tabs"><button className={tab==="assets"?"active":""} onClick={()=>{setTab("assets");setFilter("all");}}>Activos ({assets.length})</button><button className={tab==="risks"?"active":""} onClick={()=>{setTab("risks");setFilter("all");}}>Evaluaciones de riesgo ({risks.length})</button></div>
  <div className="policies-table-panel"><div className="policies-table-title"><div><b>{tab==="assets"?"Registro de activos":"Matriz de riesgos"}</b><small>{tab==="assets"?visibleAssets.length:visibleRisks.length} registros encontrados</small></div><span><ShieldCheck size={13}/> Datos en tiempo real</span></div>
   {loading?<div className="policies-empty">Cargando información…</div>:tab==="assets"?!visibleAssets.length?<div className="policies-empty"><Building2 size={25}/><b>No hay activos registrados</b><p>Registra activos para asociarlos a pólizas y evaluar su exposición.</p></div>:<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>CÓDIGO / ACTIVO</th><th>TIPO</th><th>ASEGURADO</th><th>PÓLIZA</th><th>VALOR ASEGURADO</th><th>ESTADO</th><th/></tr></thead><tbody>{visibleAssets.map(a=><tr key={a.id}><td><b>{a.asset_code}</b><small>{a.asset_name}</small></td><td>{label(ASSET_TYPES,a.asset_type)}</td><td>{personName(holders.find(h=>h.id===a.policyholder_id))||"—"}</td><td>{policies.find(p=>p.id===a.policy_id)?.policy_number||"—"}</td><td>{money(a.insured_value,a.currency_code)}</td><td><span className="policy-status status-active">{label(ASSET_STATES,a.status)}</span></td><td>{canManage&&<div className="row-actions"><button onClick={()=>openAsset(a)} title="Editar"><Pencil size={14}/></button>{["owner","manager"].includes(role)&&<button onClick={()=>remove(a,"asset")} title="Eliminar"><Trash2 size={14}/></button>}</div>}</td></tr>)}</tbody></table></div>:!visibleRisks.length?<div className="policies-empty"><AlertTriangle size={25}/><b>No hay evaluaciones registradas</b><p>Selecciona un activo y registra probabilidad, impacto y tratamiento.</p></div>:<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>EVALUACIÓN</th><th>ACTIVO</th><th>CATEGORÍA</th><th>PROB. × IMPACTO</th><th>NIVEL</th><th>ESTADO</th><th>PRÓXIMA REVISIÓN</th><th/></tr></thead><tbody>{visibleRisks.map(r=><tr key={r.id}><td><b>{r.assessment_number}</b><small>{dateLabel(r.assessment_date)}</small></td><td><b>{r.insurance_assets?.asset_code||"—"}</b><small>{r.insurance_assets?.asset_name||"Activo"}</small></td><td>{label(RISK_TYPES,r.risk_category)}</td><td>{r.likelihood} × {r.impact} = <b>{r.risk_score}</b></td><td><span className={"risk-pill "+riskTone(r.risk_level)}>{label([["critical","Crítico"],["high","Alto"],["moderate","Moderado"],["low","Bajo"]],r.risk_level)}</span></td><td>{label(RISK_STATES,r.status)}</td><td>{dateLabel(r.next_review_date)}</td><td>{canManage&&<div className="row-actions"><button onClick={()=>openRisk(r)} title="Editar"><Pencil size={14}/></button>{["owner","manager"].includes(role)&&<button onClick={()=>remove(r,"risk")} title="Eliminar"><Trash2 size={14}/></button>}</div>}</td></tr>)}</tbody></table></div>}
  </div>
  <p className="policies-footnote">El nivel se calcula automáticamente multiplicando probabilidad e impacto (escala de 1 a 5). Crítico: 20–25; alto: 12–19; moderado: 6–11; bajo: 1–5. La clasificación es una herramienta de priorización, no una decisión automática de cobertura o indemnización.</p>
  {modal&&<div className="policy-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal("");}}><form className="policy-modal" onSubmit={modal==="asset"?saveAsset:saveRisk}><div className="policy-modal-head"><div><span>{modal==="asset"?"INVENTARIO DE ACTIVOS":"ANÁLISIS DE RIESGO"}</span><h3>{editing?"Editar":"Registrar"} {modal==="asset"?"activo":"evaluación"}</h3></div><button type="button" className="policy-close" onClick={()=>setModal("")}><X size={18}/></button></div>
   <div className="policy-form"><div className="policy-form-grid">
    {modal==="asset"?<>
     <label>Código del activo<input required maxLength={60} value={assetForm.asset_code} onChange={e=>setAssetForm({...assetForm,asset_code:e.target.value})} placeholder="ACT-2026-001"/></label>
     <label>Nombre del activo<input required minLength={2} maxLength={180} value={assetForm.asset_name} onChange={e=>setAssetForm({...assetForm,asset_name:e.target.value})} placeholder="Edificio, vehículo, equipo…"/></label>
     <label>Tipo<select value={assetForm.asset_type} onChange={e=>setAssetForm({...assetForm,asset_type:e.target.value})}>{ASSET_TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label>Estado<select value={assetForm.status} onChange={e=>setAssetForm({...assetForm,status:e.target.value})}>{ASSET_STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label>Asegurado<select value={assetForm.policyholder_id} onChange={e=>setAssetForm({...assetForm,policyholder_id:e.target.value})}><option value="">Sin vincular</option>{holders.map(h=><option key={h.id} value={h.id}>{personName(h)||h.identification_number}</option>)}</select></label>
     <label>Póliza<select value={assetForm.policy_id} onChange={e=>setAssetForm({...assetForm,policy_id:e.target.value})}><option value="">Sin vincular</option>{policies.map(p=><option key={p.id} value={p.id}>{p.policy_number}</option>)}</select></label>
     <label>Sucursal<select value={assetForm.branch_id} onChange={e=>setAssetForm({...assetForm,branch_id:e.target.value})}><option value="">Sin sucursal</option>{branches.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
     <label>Ubicación<input value={assetForm.location} onChange={e=>setAssetForm({...assetForm,location:e.target.value})} placeholder="Dirección o ubicación"/></label>
     <label>Valor asegurado<input type="number" min="0" step="0.01" value={assetForm.insured_value} onChange={e=>setAssetForm({...assetForm,insured_value:e.target.value})}/></label>
     <label>Moneda<select value={assetForm.currency_code} onChange={e=>setAssetForm({...assetForm,currency_code:e.target.value})}><option>USD</option><option>PAB</option><option>EUR</option></select></label>
     <label className="policy-form-wide">Descripción<textarea rows="2" value={assetForm.description} onChange={e=>setAssetForm({...assetForm,description:e.target.value})}/></label>
     <label className="policy-form-wide">Notas<textarea rows="2" value={assetForm.notes} onChange={e=>setAssetForm({...assetForm,notes:e.target.value})}/></label>
    </>:<>
     <label>Activo vinculado<select required value={riskForm.asset_id} onChange={e=>setRiskForm({...riskForm,asset_id:e.target.value})}><option value="">Seleccionar activo</option>{assets.filter(a=>a.status==="active").map(a=><option key={a.id} value={a.id}>{a.asset_code} — {a.asset_name}</option>)}</select></label>
     <label>Número de evaluación<input required value={riskForm.assessment_number} onChange={e=>setRiskForm({...riskForm,assessment_number:e.target.value})}/></label>
     <label>Categoría<select value={riskForm.risk_category} onChange={e=>setRiskForm({...riskForm,risk_category:e.target.value})}>{RISK_TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label>Estado<select value={riskForm.status} onChange={e=>setRiskForm({...riskForm,status:e.target.value})}>{RISK_STATES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
     <label>Probabilidad (1–5)<select value={riskForm.likelihood} onChange={e=>setRiskForm({...riskForm,likelihood:e.target.value})}>{[1,2,3,4,5].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
     <label>Impacto (1–5)<select value={riskForm.impact} onChange={e=>setRiskForm({...riskForm,impact:e.target.value})}>{[1,2,3,4,5].map(v=><option key={v} value={v}>{v}</option>)}</select></label>
     <div className="risk-score-preview"><small>NIVEL CALCULADO</small><b>{score} / 25 · {scoreLabel(score)}</b></div>
     <label>Fecha de evaluación<input type="date" required value={riskForm.assessment_date} onChange={e=>setRiskForm({...riskForm,assessment_date:e.target.value})}/></label>
     <label>Próxima revisión<input type="date" value={riskForm.next_review_date} onChange={e=>setRiskForm({...riskForm,next_review_date:e.target.value})}/></label>
     <label className="policy-form-wide">Descripción del riesgo<textarea required minLength={3} maxLength={2000} rows="3" value={riskForm.hazard_description} onChange={e=>setRiskForm({...riskForm,hazard_description:e.target.value})} placeholder="Describe el evento, causa y posible consecuencia…"/></label>
     <label className="policy-form-wide">Plan de mitigación<textarea rows="3" value={riskForm.mitigation_plan} onChange={e=>setRiskForm({...riskForm,mitigation_plan:e.target.value})} placeholder="Acciones preventivas, responsables y controles…"/></label>
     <label className="policy-form-wide">Notas<textarea rows="2" value={riskForm.notes} onChange={e=>setRiskForm({...riskForm,notes:e.target.value})}/></label>
    </>}
   </div></div><div className="policy-modal-actions"><button type="button" className="policy-secondary" onClick={()=>setModal("")}>Cancelar</button><button className="policies-primary" disabled={busy}>{busy?"Guardando…":"Guardar"}</button></div>
  </form></div>}
 </section>;
}
