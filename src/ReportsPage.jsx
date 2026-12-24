import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { FileBarChart2, Download, RefreshCw, FileText, ShieldCheck, Users, BriefcaseBusiness, AlertTriangle } from "lucide-react";

const REPORTS = [
  ["policies", "Pólizas", FileText],
  ["claims", "Siniestros", AlertTriangle],
  ["applications", "Solicitudes", BriefcaseBusiness],
  ["holders", "Asegurados", Users]
];
const money = (v, c = "USD") => new Intl.NumberFormat("es-PA", { style: "currency", currency: (c || "USD").trim(), maximumFractionDigits: 2 }).format(Number(v || 0));
const date = v => v ? new Date(v.length === 10 ? v + "T12:00:00" : v).toLocaleDateString("es-PA") : "—";
const statusLabel = value => ({
  active: "Activa", draft: "Borrador", expired: "Vencida", cancelled: "Cancelada", suspended: "Suspendida",
  reported: "Reportado", under_review: "En revisión", investigating: "En investigación", documents_pending: "Documentación pendiente",
  approved: "Aprobado", partially_approved: "Aprobado parcialmente", rejected: "Rechazado", settled: "Indemnizado", closed: "Cerrado",
  received: "Recibida", quoted: "Cotizada", withdrawn: "Retirada", inactive: "Inactivo"
}[value] || value || "—");
const csvCell = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';
const downloadCsv = (filename, headers, rows) => {
  const csv = "\uFEFF" + [headers, ...rows].map(row => row.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
};

export default function ReportsPage({ organizationId }) {
  const [type, setType] = useState("policies");
  const [period, setPeriod] = useState("all");
  const [data, setData] = useState({ policies: [], claims: [], applications: [], holders: [] });
  const [currency, setCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!organizationId) { setLoading(false); return; }
    setLoading(true); setError("");
    const [org, policies, claims, applications, holders] = await Promise.all([
      supabase.from("organizations").select("currency_code").eq("id", organizationId).maybeSingle(),
      supabase.from("policies").select("id,policy_number,status,premium_amount,insured_value,currency_code,start_date,end_date,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("claims").select("id,claim_number,claim_type,status,priority,claimed_amount,reserved_amount,approved_amount,currency_code,incident_date,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("insurance_applications").select("id,request_number,applicant_name,status,insured_value,estimated_premium,currency_code,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("policyholders").select("id,identification_number,party_type,first_name,last_name,legal_name,email,status,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false })
    ]);
    const failed = [org, policies, claims, applications, holders].filter(x => x.error);
    if (failed.length) setError(failed.map(x => x.error.message).join(" · "));
    if (org.data?.currency_code) setCurrency(org.data.currency_code.trim());
    setData({ policies: policies.data || [], claims: claims.data || [], applications: applications.data || [], holders: holders.data || [] });
    setLoading(false);
  }, [organizationId]);
  useEffect(() => { load(); }, [load]);

  const source = data[type] || [];
  const filtered = useMemo(() => {
    if (period === "all") return source;
    const days = Number(period);
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - days);
    return source.filter(row => new Date(row.created_at) >= cutoff);
  }, [source, period]);
  const rows = useMemo(() => filtered.map(r => {
    if (type === "policies") return { cells: [r.policy_number, statusLabel(r.status), money(r.premium_amount, r.currency_code), money(r.insured_value, r.currency_code), date(r.start_date), date(r.end_date)] };
    if (type === "claims") return { cells: [r.claim_number, r.claim_type, statusLabel(r.status), r.priority, money(r.claimed_amount, r.currency_code), money(r.reserved_amount, r.currency_code), money(r.approved_amount, r.currency_code), date(r.incident_date)] };
    if (type === "applications") return { cells: [r.request_number, r.applicant_name, statusLabel(r.status), money(r.insured_value, r.currency_code), money(r.estimated_premium, r.currency_code), date(r.created_at)] };
    const name = r.party_type === "company" ? r.legal_name : [r.first_name, r.last_name].filter(Boolean).join(" ");
    return { cells: [name || "—", r.identification_number || "—", r.email || "—", statusLabel(r.status), date(r.created_at)] };
  }), [filtered, type]);
  const headers = type === "policies" ? ["Número de póliza","Estado","Prima","Valor asegurado","Inicio","Vencimiento"]
    : type === "claims" ? ["Número de siniestro","Tipo","Estado","Prioridad","Monto reclamado","Reserva","Monto aprobado","Fecha del incidente"]
    : type === "applications" ? ["Solicitud","Solicitante","Estado","Valor asegurado","Prima estimada","Fecha de registro"]
    : ["Asegurado","Identificación","Correo","Estado","Fecha de registro"];
  const total = type === "policies" ? filtered.filter(x => (x.currency_code || "USD").trim() === currency).reduce((s,x) => s + Number(x.premium_amount || 0), 0)
    : type === "claims" ? filtered.filter(x => (x.currency_code || "USD").trim() === currency).reduce((s,x) => s + Number(x.claimed_amount || 0), 0)
    : type === "applications" ? filtered.filter(x => (x.currency_code || "USD").trim() === currency).reduce((s,x) => s + Number(x.estimated_premium || 0), 0) : null;
  const exportReport = () => downloadCsv("PRI-Insurance-" + type + "-" + new Date().toISOString().slice(0,10) + ".csv", headers, rows.map(x => x.cells));

  return <section className="policies-page">
    <div className="policies-heading"><div><span className="policies-eyebrow"><FileBarChart2 size={14}/> INFORMACIÓN OPERATIVA</span><h2>Reportes de la aseguradora</h2><p>Consulta y exporta información real de pólizas, siniestros, solicitudes y asegurados de tu organización.</p></div><button className="policies-primary" onClick={exportReport} disabled={loading || !filtered.length}><Download size={16}/> Exportar CSV</button></div>
    <div className="policies-stats">
      <div><span><FileText size={17}/></span><small>Registros del reporte</small><strong>{filtered.length}</strong></div>
      <div><span><ShieldCheck size={17}/></span><small>{type === "policies" ? "Prima registrada" : type === "claims" ? "Monto reclamado" : type === "applications" ? "Prima estimada" : "Asegurados registrados"}</small><strong>{total === null ? data.holders.length : money(total, currency)}</strong></div>
      <div><span><Users size={17}/></span><small>Total en módulo</small><strong>{source.length}</strong></div>
      <div><span><FileBarChart2 size={17}/></span><small>Origen</small><strong>Datos reales</strong></div>
    </div>
    <div className="policies-toolbar">
      <select value={type} onChange={e => setType(e.target.value)}>{REPORTS.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select>
      <select value={period} onChange={e => setPeriod(e.target.value)}><option value="all">Todo el historial</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="365">Último año</option></select>
      <button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/><span>Actualizar</span></button>
    </div>
    {error && <div className="policies-error">{error}</div>}
    {loading ? <div className="policies-empty">Cargando información de la organización…</div> : !filtered.length ? <div className="policies-empty">No hay registros para este reporte y período.</div> :
      <div className="policies-table-panel"><div className="policies-table-scroll"><table className="policies-table"><thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((row,i) => <tr key={filtered[i].id}>{row.cells.map((cell,j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div></div>}
    <p className="policies-footnote">Los reportes respetan el acceso de tu organización. Los importes se totalizan únicamente en la moneda configurada para el reporte; no se convierten monedas.</p>
  </section>;
}
