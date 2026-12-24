import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, Clock3, CheckCircle2, RefreshCw, ClipboardList, Timer, TrendingUp } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const CLOSED = new Set(["settled","closed","rejected"]);
const CLAIM_STATES = { reported:"Reportado", under_review:"En revisión", investigating:"En investigación", documents_pending:"Documentación pendiente", approved:"Aprobado", partially_approved:"Aprobado parcialmente", rejected:"Rechazado", settled:"Indemnizado", closed:"Cerrado" };
const APP_STATES = { received:"Recibida", under_review:"En revisión", quoted:"Cotizada", approved:"Aprobada", rejected:"Rechazada", withdrawn:"Retirada" };
const dayMs = 86400000;
const daysBetween = (a,b=new Date()) => Math.max(0,Math.floor((b.getTime()-new Date(a).getTime())/dayMs));
const dateLabel = value => value ? new Date(value).toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const avg = values => values.length ? values.reduce((a,b)=>a+b,0)/values.length : null;
const fmtDays = value => value === null ? "—" : value.toLocaleString("es-PA",{maximumFractionDigits:1})+" días";

export default function SlaPerformancePage({organizationId}) {
 const [claims,setClaims]=useState([]);
 const [applications,setApplications]=useState([]);
 const [period,setPeriod]=useState("90");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [updated,setUpdated]=useState(null);
 const load=useCallback(async()=>{
  if(!organizationId){setLoading(false);return;}
  setLoading(true);setError("");
  const [c,a]=await Promise.all([
   supabase.from("claims").select("id,claim_number,claim_type,status,priority,created_at,reported_at,closed_at,updated_at,assigned_to").eq("organization_id",organizationId).order("created_at",{ascending:true}),
   supabase.from("insurance_applications").select("id,request_number,applicant_name,status,created_at,updated_at,assigned_to").eq("organization_id",organizationId).order("created_at",{ascending:true})
  ]);
  const errors=[c.error,a.error].filter(Boolean);
  if(errors.length)setError(errors.map(x=>x.message).join(" · "));
  setClaims(c.data||[]);setApplications(a.data||[]);setUpdated(new Date());setLoading(false);
 },[organizationId]);
 useEffect(()=>{load();},[load]);
 const cutoff=useMemo(()=>period==="all"?null:Date.now()-Number(period)*dayMs,[period]);
 const claimRows=useMemo(()=>claims.filter(x=>!cutoff||new Date(x.created_at).getTime()>=cutoff),[claims,cutoff]);
 const appRows=useMemo(()=>applications.filter(x=>!cutoff||new Date(x.created_at).getTime()>=cutoff),[applications,cutoff]);
 const open=claimRows.filter(x=>!CLOSED.has(x.status));
 const resolved=claimRows.filter(x=>CLOSED.has(x.status));
 const resolutionTimes=resolved.filter(x=>x.closed_at).map(x=>daysBetween(x.created_at,new Date(x.closed_at)));
 const aged3=open.filter(x=>daysBetween(x.created_at)>=3);
 const aged7=open.filter(x=>daysBetween(x.created_at)>=7);
 const urgent=open.filter(x=>["urgent","high"].includes(x.priority));
 const pendingApps=appRows.filter(x=>["received","under_review"].includes(x.status));
 const avgOpen=avg(open.map(x=>daysBetween(x.created_at)));
 const avgResolution=avg(resolutionTimes);
 const buckets=[["0–2 días",open.filter(x=>daysBetween(x.created_at)<3).length],["3–6 días",open.filter(x=>daysBetween(x.created_at)>=3&&daysBetween(x.created_at)<7).length],["7+ días",aged7.length]];
 const oldest=[...open].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).slice(0,8);
 const maxBucket=Math.max(1,...buckets.map(x=>x[1]));
 return <section className="policies-page">
  <div className="policies-heading"><div><span className="policies-eyebrow"><Activity size={14}/> CONTROL OPERATIVO</span><h2>SLA y rendimiento</h2><p>Seguimiento de antigüedad, carga de trabajo y tiempos de resolución con datos registrados.</p></div><button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/> Actualizar</button></div>
  <div className="policies-toolbar"><select value={period} onChange={e=>setPeriod(e.target.value)}><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="365">Últimos 12 meses</option><option value="all">Todo el historial</option></select><span className="sla-updated">{updated?"Actualizado "+updated.toLocaleTimeString("es-PA",{hour:"2-digit",minute:"2-digit"}):" "}</span></div>
  {error&&<div className="policies-error">{error}</div>}
  {loading?<div className="policies-empty">Calculando indicadores operativos…</div>:<>
   <div className="policies-stats">
    <div><span><ClipboardList size={17}/></span><small>Siniestros abiertos</small><strong>{open.length}</strong></div>
    <div><span><AlertTriangle size={17}/></span><small>Abiertos ≥ 7 días</small><strong>{aged7.length}</strong></div>
    <div><span><Timer size={17}/></span><small>Antigüedad media abierta</small><strong>{fmtDays(avgOpen)}</strong></div>
    <div><span><CheckCircle2 size={17}/></span><small>Resolución media registrada</small><strong>{fmtDays(avgResolution)}</strong></div>
   </div>
   <div className="sla-grid">
    <div className="policies-table-panel sla-panel"><div className="policies-table-title"><div><b>Antigüedad de siniestros abiertos</b><small>Distribución por días desde su registro</small></div><Clock3 size={18}/></div>
     {buckets.map(([label,value])=><div className="sla-bar-row" key={label}><span>{label}</span><div className="sla-track"><i style={{width:(value/maxBucket*100)+"%"}}/></div><b>{value}</b></div>)}
     <div className="sla-note">Los rangos muestran antigüedad calendario; no representan incumplimientos contractuales.</div>
    </div>
    <div className="policies-table-panel sla-panel"><div className="policies-table-title"><div><b>Carga de trabajo</b><small>Registros dentro del período seleccionado</small></div><TrendingUp size={18}/></div>
     <div className="sla-stat-line"><span>Siniestros con prioridad alta o urgente</span><b>{urgent.length}</b></div>
     <div className="sla-stat-line"><span>Abiertos con 3 días o más</span><b>{aged3.length}</b></div>
     <div className="sla-stat-line"><span>Solicitudes por revisar</span><b>{pendingApps.length}</b></div>
     <div className="sla-stat-line"><span>Siniestros cerrados o rechazados</span><b>{resolved.length}</b></div>
    </div>
   </div>
   <div className="policies-table-panel"><div className="policies-table-title"><div><b>Casos abiertos más antiguos</b><small>{oldest.length} casos · ordenados por fecha de registro</small></div><span className="sla-live">Datos de la organización</span></div>
    {!oldest.length?<div className="policies-empty">No hay siniestros abiertos en este período.</div>:<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>SINIESTRO</th><th>TIPO</th><th>ESTADO</th><th>PRIORIDAD</th><th>REGISTRADO</th><th>ANTIGÜEDAD</th></tr></thead><tbody>{oldest.map(x=><tr key={x.id}><td><b>{x.claim_number}</b></td><td>{x.claim_type||"—"}</td><td>{CLAIM_STATES[x.status]||x.status}</td><td>{x.priority||"—"}</td><td>{dateLabel(x.created_at)}</td><td><b>{daysBetween(x.created_at)} días</b></td></tr>)}</tbody></table></div>}
   </div>
   <div className="policies-table-panel"><div className="policies-table-title"><div><b>Solicitudes pendientes de revisión</b><small>{pendingApps.length} solicitudes recibidas o en revisión</small></div></div>
    {!pendingApps.length?<div className="policies-empty">No hay solicitudes pendientes de revisión.</div>:<div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>SOLICITUD</th><th>SOLICITANTE</th><th>ESTADO</th><th>REGISTRADA</th><th>ANTIGÜEDAD</th></tr></thead><tbody>{pendingApps.slice(0,8).map(x=><tr key={x.id}><td><b>{x.request_number}</b></td><td>{x.applicant_name||"—"}</td><td>{APP_STATES[x.status]||x.status}</td><td>{dateLabel(x.created_at)}</td><td><b>{daysBetween(x.created_at)} días</b></td></tr>)}</tbody></table></div>}
   </div>
   <p className="policies-footnote">La resolución media solo incluye siniestros con fecha de cierre registrada. La antigüedad se calcula desde created_at. Para medir cumplimiento SLA formal habrá que definir objetivos por tipo de trámite, prioridad y calendario laboral.</p>
  </>}
 </section>;
}
