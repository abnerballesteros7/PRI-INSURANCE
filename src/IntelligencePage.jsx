import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Activity, AlertTriangle, ShieldCheck, Wallet, Clock3, TrendingUp, RefreshCw, FileWarning, CalendarClock, Target, CheckCircle2 } from "lucide-react";

const CLOSED=new Set(["settled","closed","rejected"]);
const money=(v,c="USD")=>new Intl.NumberFormat("es-PA",{style:"currency",currency:(c||"USD").trim(),maximumFractionDigits:0}).format(Number(v||0));
const dateLabel=v=>v?new Date(v+"T12:00:00").toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}):"—";
const daysUntil=v=>Math.ceil((new Date(v+"T12:00:00").getTime()-new Date(new Date().toDateString()).getTime())/86400000);
const personName=h=>h?(h.party_type==="company"?h.legal_name:[h.first_name,h.last_name].filter(Boolean).join(" ")||h.legal_name):"Asegurado no vinculado";
const statusLabel=s=>({active:"Activa",draft:"Borrador",expired:"Vencida",cancelled:"Cancelada",suspended:"Suspendida",reported:"Reportado",under_review:"En revisión",investigating:"En investigación",documents_pending:"Documentación pendiente",approved:"Aprobado",partially_approved:"Aprobado parcialmente",rejected:"Rechazado",settled:"Indemnizado",closed:"Cerrado",received:"Recibida",quoted:"Cotizada",withdrawn:"Retirada",open:"Abierto",mitigating:"En mitigación",accepted:"Aceptado"}[s]||s||"—");

function InsightCard({icon:Icon,label,value,detail}){return <div className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={18}/></span></div><div className="metric-value">{value}</div><div className="metric-foot">{detail}</div></div>}
function Panel({title,subtitle,icon:Icon,children}){return <section className="panel intelligence-panel"><div className="panel-heading"><div><h3>{title}</h3><p>{subtitle}</p></div>{Icon&&<Icon size={18}/>}</div>{children}</section>}
function Empty({children="No hay registros para mostrar."}){return <div className="policies-empty">{children}</div>}

export default function IntelligencePage({organizationId,onNavigate}){
 const [policies,setPolicies]=useState([]),[claims,setClaims]=useState([]),[applications,setApplications]=useState([]),[risks,setRisks]=useState([]),[assets,setAssets]=useState([]),[holders,setHolders]=useState([]),[products,setProducts]=useState([]);
 const [currency,setCurrency]=useState("USD"),[loading,setLoading]=useState(true),[error,setError]=useState(""),[updated,setUpdated]=useState(null);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}
  setLoading(true);setError("");
  const [o,p,c,a,r,as,h,pr]=await Promise.all([
   supabase.from("organizations").select("currency_code").eq("id",organizationId).maybeSingle(),
   supabase.from("policies").select("id,product_id,policyholder_id,policy_number,status,premium_amount,insured_value,currency_code,start_date,end_date,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("claims").select("id,claim_number,policy_id,policyholder_id,claim_type,status,priority,claimed_amount,reserved_amount,approved_amount,currency_code,incident_date,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_applications").select("id,request_number,applicant_name,status,estimated_premium,insured_value,currency_code,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_risk_assessments").select("id,assessment_number,risk_category,risk_score,risk_level,status,assessment_date,next_review_date,asset_id,hazard_description").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_assets").select("id,asset_code,asset_name,asset_type,status,insured_value,currency_code,policy_id,policyholder_id").eq("organization_id",organizationId),
   supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name").eq("organization_id",organizationId),
   supabase.from("insurance_products").select("id,name,line_of_business").eq("organization_id",organizationId)
  ]);
  const failures=[o,p,c,a,r,as,h,pr].filter(x=>x.error);
  if(failures.length)setError(failures.map(x=>x.error.message).join(" · "));
  if(o.data?.currency_code)setCurrency(o.data.currency_code.trim());
  setPolicies(p.data||[]);setClaims(c.data||[]);setApplications(a.data||[]);setRisks(r.data||[]);setAssets(as.data||[]);setHolders(h.data||[]);setProducts(pr.data||[]);
  setUpdated(new Date());setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const active=policies.filter(x=>x.status==="active");
 const openClaims=claims.filter(x=>!CLOSED.has(x.status));
 const priorityClaims=openClaims.filter(x=>["high","urgent"].includes(x.priority));
 const upcoming=policies.filter(x=>x.status==="active"&&x.end_date&&daysUntil(x.end_date)>=0&&daysUntil(x.end_date)<=30).sort((a,b)=>a.end_date.localeCompare(b.end_date));
 const highRisks=risks.filter(x=>["critical","high"].includes(x.risk_level)&&!["closed","accepted"].includes(x.status));
 const overdueRisks=risks.filter(x=>x.next_review_date&&daysUntil(x.next_review_date)<0&&!["closed"].includes(x.status));
 const pendingApps=applications.filter(x=>["received","under_review"].includes(x.status));
 const premium=active.filter(x=>(x.currency_code||"USD").trim()===currency).reduce((s,x)=>s+Number(x.premium_amount||0),0);
 const claimed=claims.filter(x=>(x.currency_code||"USD").trim()===currency).reduce((s,x)=>s+Number(x.claimed_amount||0),0);
 const reserve=claims.filter(x=>(x.currency_code||"USD").trim()===currency).reduce((s,x)=>s+Number(x.reserved_amount||0),0);
 const holderMap=useMemo(()=>new Map(holders.map(h=>[h.id,personName(h)])),[holders]);
 const productMap=useMemo(()=>new Map(products.map(p=>[p.id,p.line_of_business||p.name||"Sin clasificar"])),[products]);
 const claimTypes=useMemo(()=>{const m=new Map();openClaims.forEach(c=>m.set(c.claim_type||"Sin clasificar",(m.get(c.claim_type||"Sin clasificar")||0)+1));return [...m.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,5);},[openClaims]);
 const portfolio=useMemo(()=>{const m=new Map();active.forEach(p=>{const k=productMap.get(p.product_id)||"Sin clasificar";m.set(k,(m.get(k)||0)+1);});return [...m.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count).slice(0,6);},[active,productMap]);
 const attention=useMemo(()=>{
  const items=[];
  priorityClaims.slice(0,5).forEach(c=>items.push({key:"c"+c.id,level:c.priority==="urgent"?"critical":"high",title:c.claim_number+" · "+(c.claim_type||"Siniestro"),detail:(holderMap.get(c.policyholder_id)||"Asegurado no vinculado")+" · "+statusLabel(c.status),action:"Siniestros"}));
  highRisks.slice(0,5).forEach(r=>items.push({key:"r"+r.id,level:r.risk_level==="critical"?"critical":"high",title:r.assessment_number+" · Riesgo "+r.risk_level,detail:r.hazard_description||"Evaluación requiere seguimiento",action:"Riesgos y activos"}));
  overdueRisks.slice(0,4).forEach(r=>items.push({key:"o"+r.id,level:"warning",title:r.assessment_number+" · Revisión vencida",detail:"Fecha prevista: "+dateLabel(r.next_review_date),action:"Riesgos y activos"}));
  upcoming.slice(0,4).forEach(p=>items.push({key:"p"+p.id,level:"warning",title:"Vencimiento · "+p.policy_number,detail:"Vence "+dateLabel(p.end_date)+" · "+(holderMap.get(p.policyholder_id)||"Asegurado no vinculado"),action:"Pólizas"}));
  return items.slice(0,12);
 },[priorityClaims,highRisks,overdueRisks,upcoming,holderMap]);
 const totalInsuredAssets=assets.filter(x=>x.status==="active"&&(x.currency_code||"USD").trim()===currency).reduce((s,x)=>s+Number(x.insured_value||0),0);
 return <section className="policies-page intelligence-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><Activity size={14}/> INTELIGENCIA ASEGURADORA</span><h2>Centro de inteligencia</h2><p>Análisis de cartera, exposición, siniestros y riesgos a partir de los datos de tu organización.</p></div><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/> Actualizar</button></div>
  <div className="intelligence-meta"><span><i/> Análisis en tiempo real</span><span>{updated?"Actualizado "+updated.toLocaleTimeString("es-PA",{hour:"2-digit",minute:"2-digit"}):" "}</span></div>
  {error&&<div className="policies-error">{error}</div>}
  {loading?<div className="policies-empty">Analizando la información de tu organización…</div>:<>
   <div className="demo-banner"><div className="demo-banner-icon"><ShieldCheck size={16}/></div><span><b>Inteligencia conectada a datos reales</b> · Las cifras monetarias se presentan en {currency}; no se convierten otras monedas.</span></div>
   <div className="metrics-grid intelligence-metrics">
    <InsightCard icon={ShieldCheck} label="Pólizas activas" value={active.length} detail={policies.length+" pólizas registradas"}/>
    <InsightCard icon={Wallet} label={"Primas activas · "+currency} value={money(premium,currency)} detail="Solo pólizas activas en la moneda indicada"/>
    <InsightCard icon={AlertTriangle} label="Siniestros abiertos" value={openClaims.length} detail={priorityClaims.length+" con prioridad alta o urgente"}/>
    <InsightCard icon={Target} label="Riesgos altos / críticos" value={highRisks.length} detail={overdueRisks.length+" evaluaciones con revisión vencida"}/>
   </div>
   <div className="intelligence-grid">
    <Panel title="Alertas y puntos de atención" subtitle="Elementos que requieren seguimiento operativo" icon={FileWarning}>
     {attention.length?<div className="intelligence-alert-list">{attention.map(item=><button className="intelligence-alert" key={item.key} onClick={()=>onNavigate(item.action)}><span className={"intelligence-severity "+item.level}/><span className="intelligence-alert-copy"><b>{item.title}</b><small>{item.detail}</small></span><span className="intelligence-action">{item.action}</span></button>)}</div>:<Empty>No se detectaron alertas con los criterios actuales.</Empty>}
    </Panel>
    <Panel title="Exposición y obligaciones" subtitle={"Importes calculados en "+currency} icon={Wallet}>
     <div className="intelligence-kpi-line"><span>Monto reclamado registrado</span><b>{money(claimed,currency)}</b></div>
     <div className="intelligence-kpi-line"><span>Reservas de siniestros</span><b>{money(reserve,currency)}</b></div>
     <div className="intelligence-kpi-line"><span>Valor de activos registrados</span><b>{money(totalInsuredAssets,currency)}</b></div>
     <div className="intelligence-kpi-line"><span>Solicitudes pendientes</span><b>{pendingApps.length}</b></div>
     <p className="policies-footnote">No son estimaciones actuariales ni reservas recomendadas. Reflejan únicamente importes capturados.</p>
    </Panel>
    <Panel title="Cartera activa por ramo" subtitle="Distribución por cantidad de pólizas" icon={TrendingUp}>
     {portfolio.length?<div className="intelligence-rank-list">{portfolio.map((x,i)=><div className="intelligence-rank" key={x.name}><span className="intelligence-rank-num">{i+1}</span><span>{x.name}</span><b>{x.count}</b><small>{active.length?Math.round(x.count/active.length*100):0}%</small></div>)}</div>:<Empty>No hay pólizas activas para clasificar.</Empty>}
    </Panel>
    <Panel title="Siniestros abiertos por tipo" subtitle="Volumen de casos sin cerrar" icon={AlertTriangle}>
     {claimTypes.length?<div className="intelligence-rank-list">{claimTypes.map((x,i)=><div className="intelligence-rank" key={x.name}><span className="intelligence-rank-num">{i+1}</span><span>{x.name}</span><b>{x.count}</b><small>{openClaims.length?Math.round(x.count/openClaims.length*100):0}%</small></div>)}</div>:<Empty>No hay siniestros abiertos.</Empty>}
    </Panel>
   </div>
   <div className="policies-table-panel"><div className="policies-table-title"><div><b>Próximos vencimientos</b><small>Pólizas activas que vencen dentro de los próximos 30 días</small></div><CalendarClock size={18}/></div>
    {upcoming.length?<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>PÓLIZA</th><th>ASEGURADO</th><th>VENCIMIENTO</th><th>DÍAS RESTANTES</th><th>PRIMA</th></tr></thead><tbody>{upcoming.slice(0,10).map(p=><tr key={p.id}><td><b>{p.policy_number}</b></td><td>{holderMap.get(p.policyholder_id)||"—"}</td><td>{dateLabel(p.end_date)}</td><td><b>{daysUntil(p.end_date)} días</b></td><td>{money(p.premium_amount,(p.currency_code||"USD").trim())}</td></tr>)}</tbody></table></div>:<Empty>No hay vencimientos próximos registrados.</Empty>}
   </div>
   <div className="policies-table-panel"><div className="policies-table-title"><div><b>Evaluaciones de riesgo</b><small>Riesgos que requieren actualización o seguimiento</small></div><Clock3 size={18}/></div>
    {risks.length?<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>EVALUACIÓN</th><th>CATEGORÍA</th><th>NIVEL</th><th>PUNTUACIÓN</th><th>ESTADO</th><th>PRÓXIMA REVISIÓN</th></tr></thead><tbody>{risks.slice(0,10).map(r=><tr key={r.id}><td><b>{r.assessment_number}</b></td><td>{r.risk_category}</td><td><span className={"policy-status "+(["critical","high"].includes(r.risk_level)?"status-cancelled":"status-quoted")}>{r.risk_level}</span></td><td><b>{r.risk_score}/25</b></td><td>{statusLabel(r.status)}</td><td>{dateLabel(r.next_review_date)}</td></tr>)}</tbody></table></div>:<Empty>No hay evaluaciones de riesgo registradas.</Empty>}
   </div>
   <p className="policies-footnote">Alcance: análisis descriptivo y alertas basadas en fechas, estados y prioridades registrados. No sustituye evaluación actuarial, suscripción técnica ni criterio profesional. Los montos de distintas monedas no se suman entre sí.</p>
  </>}
 </section>;
}
