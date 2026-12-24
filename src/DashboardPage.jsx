import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, PieChart, Pie, Cell } from "recharts";
import { ShieldCheck, Wallet, AlertTriangle, CheckCircle2, Clock3, FileText, RefreshCw, ChevronRight, Activity } from "lucide-react";

const COLORS=["#55C5B4","#6F8FE8","#B18BEA","#D6A66C","#75B8D8","#D9829B"];
const money=(value,currency="USD")=>new Intl.NumberFormat("es-PA",{style:"currency",currency,maximumFractionDigits:2}).format(Number(value||0));
const monthKey=date=>{const d=new Date(date);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");};
const monthLabel=key=>new Date(key+"-15T12:00:00").toLocaleDateString("es-PA",{month:"short"});
const policyActive=p=>p.status==="active";
const claimClosed=c=>["settled","closed","rejected"].includes(c.status);

function Metric({label,value,note,icon:Icon,color}) {
 return <div className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon" style={{color}}><Icon size={18}/></span></div><div className="metric-value">{value}</div><div className="metric-foot"><span>{note}</span></div></div>;
}

export default function DashboardPage({organizationId,onNavigate}) {
 const [policies,setPolicies]=useState([]),[claims,setClaims]=useState([]),[products,setProducts]=useState([]),[holders,setHolders]=useState([]);
 const [currency,setCurrency]=useState("USD"),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}
  setLoading(true);setError("");
  const [o,p,c,pr,h]=await Promise.all([
   supabase.from("organizations").select("currency_code").eq("id",organizationId).maybeSingle(),
   supabase.from("policies").select("id,product_id,policyholder_id,policy_number,status,premium_amount,insured_value,currency_code,start_date,end_date,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("claims").select("id,claim_number,policyholder_id,claim_type,incident_date,claimed_amount,currency_code,status,priority,created_at").eq("organization_id",organizationId).order("created_at",{ascending:false}),
   supabase.from("insurance_products").select("id,name,line_of_business").eq("organization_id",organizationId),
   supabase.from("policyholders").select("id,party_type,first_name,last_name,legal_name").eq("organization_id",organizationId)
  ]);
  const failures=[o,p,c,pr,h].filter(x=>x.error);
  if(failures.length){setError(failures.map(x=>x.error.message).join(" · "));}
  if(o.data?.currency_code)setCurrency(o.data.currency_code.trim());
  if(p.data)setPolicies(p.data);
  if(c.data)setClaims(c.data);
  if(pr.data)setProducts(pr.data);
  if(h.data)setHolders(h.data);
  setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const activePolicies=policies.filter(policyActive);
 const openClaims=claims.filter(c=>!claimClosed(c));
 const resolved=claims.filter(claimClosed).length;
 const resolution=claims.length?Math.round(resolved/claims.length*1000)/10:0;
 const premium=activePolicies.filter(p=>(p.currency_code||"USD").trim()===currency).reduce((sum,p)=>sum+Number(p.premium_amount||0),0);
 const trend=useMemo(()=>{
  const months=[];const now=new Date();
  for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);months.push({key:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),month:d.toLocaleDateString("es-PA",{month:"short"}),reported:0,resolved:0});}
  const byKey=new Map(months.map(m=>[m.key,m]));
  claims.forEach(c=>{const m=byKey.get(monthKey(c.created_at));if(m){m.reported++;if(claimClosed(c))m.resolved++;}});
  return months;
 },[claims]);
 const portfolio=useMemo(()=>{
  const byId=new Map(products.map(p=>[p.id,p]));
  const sums=new Map();
  activePolicies.forEach(p=>{const product=byId.get(p.product_id);const name=product?.line_of_business||product?.name||"Sin clasificar";sums.set(name,(sums.get(name)||0)+1);});
  const total=activePolicies.length;
  return [...sums.entries()].map(([name,value],i)=>({name,value:total?Math.round(value/total*1000)/10:0,color:COLORS[i%COLORS.length]})).sort((a,b)=>b.value-a.value).slice(0,6);
 },[activePolicies,products]);
 const recent=claims.slice(0,5);
 const holderName=id=>{const h=holders.find(x=>x.id===id);return h?(h.party_type==="company"?h.legal_name:[h.first_name,h.last_name].filter(Boolean).join(" ")||h.legal_name):"Asegurado no vinculado";};
 const dateLabel=v=>v?new Date(v+"T12:00:00").toLocaleDateString("es-PA"):"—";
 return <>
  {error&&<div className="policies-error"><AlertTriangle size={16}/>{error}</div>}
  <div className="demo-banner"><div className="demo-banner-icon"><Activity size={16}/></div><span><b>Panel conectado a datos reales</b> · Indicadores calculados con los registros de esta organización.</span><button type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={14} className={loading ? "spin" : ""}/> Actualizar</button></div>
  {loading?<section className="module-placeholder"><div className="placeholder-icon"><RefreshCw size={22}/></div><h2>Cargando indicadores</h2><p>Consultando pólizas, siniestros y productos de la organización.</p></section>:<>
   <section className="metrics-grid">
    <Metric label="Pólizas activas" value={activePolicies.length.toLocaleString("es-PA")} note={policies.length+" pólizas registradas en total"} icon={ShieldCheck} color="#55C5B4"/>
    <Metric label="Primas activas" value={money(premium,currency)} note={"Solo pólizas activas en "+currency} icon={Wallet} color="#82A4F5"/>
    <Metric label="Siniestros abiertos" value={openClaims.length.toLocaleString("es-PA")} note={claims.length+" siniestros registrados"} icon={AlertTriangle} color="#E8B46C"/>
    <Metric label="Tasa de resolución" value={resolution.toLocaleString("es-PA")+"%"} note={resolved+" siniestros resueltos o cerrados"} icon={CheckCircle2} color="#A88AE6"/>
   </section>
   <section className="charts-grid">
    <div className="panel trend-panel"><div className="panel-heading"><div><h3>Actividad de siniestros</h3><p>Ingresados y resueltos por mes · últimos 6 meses</p></div></div>
     <div className="legend"><span><i className="legend-dot teal"/>Ingresados</span><span><i className="legend-dot blue"/>Resueltos</span></div>
     <div className="chart">{claims.length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{top:8,right:8,left:-22,bottom:0}}><CartesianGrid stroke="#233348" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill:"#718198",fontSize:11}} dy={10}/><YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{fill:"#718198",fontSize:11}}/><Tooltip contentStyle={{background:"#142338",border:"1px solid #2A3B50",borderRadius:10,color:"#E8EEF7"}}/><Area type="monotone" dataKey="reported" name="Ingresados" stroke="#55C5B4" strokeWidth={2.4} fill="#55C5B4" fillOpacity={0.12}/><Area type="monotone" dataKey="resolved" name="Resueltos" stroke="#7897E9" strokeWidth={2.2} fill="#7897E9" fillOpacity={0.1}/></AreaChart></ResponsiveContainer>:<div className="policies-empty">Aún no hay siniestros para construir la tendencia.</div>}</div>
    </div>
    <div className="panel portfolio-panel"><div className="panel-heading"><div><h3>Composición de cartera</h3><p>Distribución de pólizas activas por ramo</p></div></div>
     {portfolio.length?<><div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={portfolio} dataKey="value" nameKey="name" innerRadius={65} outerRadius={88} paddingAngle={3} stroke="none">{portfolio.map(p=><Cell key={p.name} fill={p.color}/>)}</Pie><Tooltip contentStyle={{background:"#142338",border:"1px solid #2A3B50",borderRadius:10}} formatter={v=>[v+"%","Cartera"]}/></PieChart></ResponsiveContainer><div className="donut-center"><strong>100%</strong><span>Activas</span></div></div><div className="portfolio-legend">{portfolio.map(p=><div key={p.name}><span><i style={{background:p.color}}/>{p.name}</span><b>{p.value}%</b></div>)}</div></>:<div className="policies-empty">No hay pólizas activas para clasificar.</div>}
    </div>
   </section>
   <section className="bottom-grid">
    <div className="panel claims-panel"><div className="panel-heading"><div><h3>Siniestros recientes</h3><p>Últimos registros de la organización</p></div><button className="text-link" onClick={()=>onNavigate("Siniestros")}>Ver todos <ChevronRight size={14}/></button></div>
     {recent.length?<div className="table-wrap"><table><thead><tr><th>CASO / ASEGURADO</th><th>TIPO</th><th>FECHA</th><th>MONTO</th><th>ESTADO</th></tr></thead><tbody>{recent.map(c=><tr key={c.id}><td><b>{c.claim_number}</b><span>{holderName(c.policyholder_id)}</span></td><td>{c.claim_type}</td><td>{dateLabel(c.incident_date)}</td><td className="amount">{money(c.claimed_amount,(c.currency_code||"USD").trim())}</td><td><span className={"status "+(claimClosed(c)?"green":c.priority==="urgent"||c.priority==="high"?"amber":"blue")}>{({reported:"Reportado",under_review:"En revisión",investigating:"En investigación",documents_pending:"Documentación",approved:"Aprobado",partially_approved:"Aprobación parcial",rejected:"Rechazado",settled:"Liquidado",closed:"Cerrado"})[c.status]||c.status}</span></td></tr>)}</tbody></table></div>:<div className="policies-empty">Todavía no hay siniestros registrados.</div>}
    </div>
    <div className="panel alerts-panel"><div className="panel-heading"><div><h3>Atención prioritaria</h3><p>Elementos que requieren seguimiento</p></div><span className="alert-count">{claims.filter(c=>["high","urgent"].includes(c.priority)&&!claimClosed(c)).length}</span></div>
     {claims.filter(c=>["high","urgent"].includes(c.priority)&&!claimClosed(c)).slice(0,4).map(c=><div className="alert-item" key={c.id}><div className="alert-symbol amber"><AlertTriangle size={17}/></div><div><b>{c.claim_number} · Prioridad {c.priority==="urgent"?"urgente":"alta"}</b><p>{c.claim_type} · {holderName(c.policyholder_id)}</p><small>{dateLabel(c.incident_date)}</small></div></div>)}
     {policies.filter(p=>p.status==="active"&&p.end_date&&new Date(p.end_date+"T12:00:00")>=new Date()&&new Date(p.end_date+"T12:00:00")<=new Date(Date.now()+30*86400000)).slice(0,3).map(p=><div className="alert-item" key={p.id}><div className="alert-symbol blue"><Clock3 size={17}/></div><div><b>Renovación próxima · {p.policy_number}</b><p>Vence el {dateLabel(p.end_date)}</p></div></div>)}
     {!claims.some(c=>["high","urgent"].includes(c.priority)&&!claimClosed(c))&&!policies.some(p=>p.status==="active"&&p.end_date&&new Date(p.end_date+"T12:00:00")>=new Date()&&new Date(p.end_date+"T12:00:00")<=new Date(Date.now()+30*86400000))&&<div className="policies-empty">No hay alertas prioritarias con los datos actuales.</div>}
     <button className="all-alerts" onClick={()=>onNavigate("SLA y rendimiento")}>Ver centro de seguimiento <ChevronRight size={14}/></button>
    </div>
   </section>
   <footer className="footer"><span>PRI INSURANCE <i/> Plataforma de inteligencia y operaciones</span><span>Indicadores de la organización · Actualizados al consultar</span></footer>
  </>}
 </>;
}
