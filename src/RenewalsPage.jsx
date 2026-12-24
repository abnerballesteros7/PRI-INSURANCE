import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarClock, RefreshCw, Search, FileText, AlertTriangle, CheckCircle2, Download } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const dayStart = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const daysBetween = value => Math.ceil((new Date(value + "T12:00:00").getTime() - dayStart().getTime()) / 86400000);
const dateLabel = value => value ? new Date(value + "T12:00:00").toLocaleDateString("es-PA",{day:"2-digit",month:"short",year:"numeric"}) : "—";
const holderName = p => !p ? "—" : p.party_type === "company" ? p.legal_name || "Empresa" : [p.first_name,p.last_name].filter(Boolean).join(" ") || "Asegurado";
const csv = value => '"' + String(value ?? "").replace(/"/g,'""') + '"';

export default function RenewalsPage({ organizationId, onNavigate }) {
  const [rows,setRows] = useState([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [windowDays,setWindowDays] = useState("30");
  const [filter,setFilter] = useState("all");
  const [search,setSearch] = useState("");
  const [updated,setUpdated] = useState(null);

  const load = useCallback(async () => {
    if (!organizationId) { setRows([]); setLoading(false); return; }
    setLoading(true); setError("");
    const { data, error: queryError } = await supabase
      .from("policies")
      .select("id,policy_number,status,start_date,end_date,premium_amount,insured_value,currency_code,insurance_products(name,line_of_business),policyholders(party_type,first_name,last_name,legal_name)")
      .eq("organization_id",organizationId)
      .not("end_date","is",null)
      .order("end_date",{ascending:true})
      .limit(1000);
    if (queryError) setError("No se pudieron consultar las renovaciones: " + queryError.message);
    else setRows(data || []);
    setUpdated(new Date());
    setLoading(false);
  },[organizationId]);

  useEffect(()=>{load();},[load]);

  const classified = useMemo(()=>rows.map(row=>({...row,days:daysBetween(row.end_date)})).filter(row=>row.status === "active" || row.status === "expired"),[rows]);
  const upcoming = classified.filter(row=>row.status === "active" && row.days >= 0 && row.days <= Number(windowDays));
  const overdue = classified.filter(row=>row.status === "active" && row.days < 0);
  const filtered = useMemo(()=>classified.filter(row=>{
    const term=search.trim().toLowerCase();
    const matchesSearch=!term || [row.policy_number,row.insurance_products?.name,holderName(row.policyholders)].join(" ").toLowerCase().includes(term);
    const matchesFilter=filter==="all" || (filter==="upcoming" && row.status==="active" && row.days>=0 && row.days<=Number(windowDays)) || (filter==="overdue" && row.status==="active" && row.days<0) || (filter==="expired" && row.status==="expired");
    return matchesSearch && matchesFilter;
  }),[classified,search,filter,windowDays]);

  const exportCsv=()=>{
    const data=[["Póliza","Asegurado","Producto","Estado","Vencimiento","Días al vencimiento","Prima","Moneda"],
      ...filtered.map(row=>[row.policy_number,holderName(row.policyholders),row.insurance_products?.name || "",row.status,dateLabel(row.end_date),row.days,row.premium_amount,row.currency_code || "USD"])];
    const blob=new Blob(["\uFEFF"+data.map(line=>line.map(csv).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob); const a=document.createElement("a"); a.href=url; a.download="pri-insurance-renovaciones.csv"; a.click(); URL.revokeObjectURL(url);
  };

  return <section className="renewals-page">
    <div className="policies-heading">
      <div><div className="documents-eyebrow"><CalendarClock size={15}/> CICLO DE PÓLIZAS</div><h2>Renovaciones</h2><p>Seguimiento de pólizas activas próximas a vencer y vencimientos pendientes.</p></div>
      <div className="audit-actions">
        <button className="policies-secondary" onClick={exportCsv} disabled={!filtered.length}><Download size={15}/> Exportar CSV</button>
        <button className="policies-refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading?"spin":""}/> Actualizar</button>
        <button className="policies-primary" onClick={()=>onNavigate?.("Pólizas")}><FileText size={15}/> Ir a pólizas</button>
      </div>
    </div>
    {error && <div className="policies-error"><AlertTriangle size={16}/>{error}</div>}
    <div className="policies-stats renewals-stats">
      <div><span><CalendarClock size={17}/></span><small>Por vencer en {windowDays} días</small><strong>{upcoming.length}</strong></div>
      <div><span><AlertTriangle size={17}/></span><small>Vencimiento superado</small><strong>{overdue.length}</strong></div>
      <div><span><CheckCircle2 size={17}/></span><small>Vencidas registradas</small><strong>{classified.filter(row=>row.status==="expired").length}</strong></div>
      <div><span><FileText size={17}/></span><small>Registros consultados</small><strong>{rows.length}</strong></div>
    </div>
    <div className="policies-toolbar renewals-toolbar">
      <label className="policies-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar póliza, asegurado o producto..."/></label>
      <select value={windowDays} onChange={e=>setWindowDays(e.target.value)} aria-label="Ventana de vencimiento"><option value="30">Próximos 30 días</option><option value="60">Próximos 60 días</option><option value="90">Próximos 90 días</option></select>
      <select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filtrar renovaciones"><option value="all">Todos los registros</option><option value="upcoming">Próximas a vencer</option><option value="overdue">Vencimiento superado</option><option value="expired">Marcadas vencidas</option></select>
    </div>
    <div className="policies-table-panel">
      <div className="policies-table-title"><div><b>Seguimiento de vencimientos</b><small>{filtered.length} registros · consulta limitada a tu organización</small></div><span><CheckCircle2 size={14}/> Datos reales</span></div>
      <div className="policies-table-scroll"><table className="policies-table"><thead><tr><th>PÓLIZA</th><th>ASEGURADO</th><th>PRODUCTO</th><th>VENCIMIENTO</th><th>SEGUIMIENTO</th><th>ESTADO</th></tr></thead>
        <tbody>{filtered.map(row=><tr key={row.id}><td><b>{row.policy_number}</b><small>{row.currency_code || "USD"} {Number(row.premium_amount || 0).toLocaleString("es-PA",{minimumFractionDigits:2})} prima</small></td><td>{holderName(row.policyholders)}</td><td>{row.insurance_products?.name || "—"}</td><td>{dateLabel(row.end_date)}</td><td>{row.status==="expired" ? "Marcada vencida" : row.days<0 ? Math.abs(row.days)+" días de atraso" : row.days===0 ? "Vence hoy" : "En "+row.days+" días"}</td><td><span className={"policy-status "+(row.status==="expired"?"status-expired":row.days<0?"status-pending":"status-active")}>{row.status==="expired"?"Vencida":row.days<0?"Requiere seguimiento":"Por vencer"}</span></td></tr>)}</tbody>
      </table></div>
      {!loading && !filtered.length && <div className="policies-empty"><CalendarClock size={25}/><b>No hay vencimientos en esta vista</b><p>Prueba otro periodo o revisa los filtros.</p></div>}
      {loading && <div className="policies-empty"><RefreshCw size={22} className="spin"/><p>Consultando vencimientos...</p></div>}
    </div>
    <p className="policies-footnote">Esta vista no renueva ni modifica pólizas. Las renovaciones deben gestionarse desde Pólizas después de revisar las condiciones y la autorización correspondiente.{updated ? " Última actualización: "+updated.toLocaleTimeString("es-PA",{hour:"2-digit",minute:"2-digit"}) : ""}</p>
  </section>;
}
