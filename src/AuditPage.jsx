import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, Download, History, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const ACTIONS = { insert: "Creación", update: "Actualización", delete: "Eliminación" };
const ENTITIES = {
  organizations: "Organización", organization_memberships: "Miembros", branches: "Sucursales",
  policyholders: "Asegurados", insurance_products: "Productos", policies: "Pólizas",
  claims: "Siniestros", claim_events: "Eventos de siniestro", documents: "Documentos",
  insurance_applications: "Solicitudes", insurance_assets: "Activos",
  insurance_risk_assessments: "Evaluaciones de riesgo"
};
const dateTime = value => value ? new Date(value).toLocaleString("es-PA", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Panama" }) : "—";
const csv = value => '"' + String(value ?? "").replace(/"/g, '""') + '"';

export default function AuditPage({ organizationId }) {
  const [entries, setEntries] = useState([]);
  const [actorNames, setActorNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [action, setAction] = useState("all");
  const [period, setPeriod] = useState("30");
  const [updated, setUpdated] = useState(null);

  const load = useCallback(async () => {
    if (!organizationId) { setEntries([]); setLoading(false); return; }
    setLoading(true); setError("");
    let request = supabase.from("audit_logs")
      .select("id,actor_user_id,action,entity_type,entity_id,details,created_at")
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (period !== "all") {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - Number(period));
      request = request.gte("created_at", cutoff.toISOString());
    }
    const { data, error: queryError } = await request;
    if (queryError) setError("No se pudo consultar la bitácora: " + queryError.message);
    const rows = data || [];
    setEntries(rows);
    const actorIds = [...new Set(rows.map(row => row.actor_user_id).filter(Boolean))];
    if (actorIds.length) {
      const { data: profiles } = await supabase.from("profiles").select("id,full_name").in("id", actorIds);
      setActorNames(Object.fromEntries((profiles || []).filter(profile => profile.full_name).map(profile => [profile.id, profile.full_name])));
    } else {
      setActorNames({});
    }
    setUpdated(new Date());
    setLoading(false);
  }, [organizationId, period]);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return entries.filter(row => {
      if (action !== "all" && row.action !== action) return false;
      if (!term) return true;
      const fields = Array.isArray(row.details?.changed_fields) ? row.details.changed_fields.join(" ") : "";
      return [actorNames[row.actor_user_id], row.actor_user_id, row.entity_id, row.entity_type, row.action, fields].some(x => String(x || "").toLowerCase().includes(term));
    });
  }, [entries, actorNames, action, search]);

  const exportCsv = () => {
    const rows = [
      ["Fecha", "Usuario", "ID de usuario", "Acción", "Módulo", "Registro", "Campos modificados"],
      ...filtered.map(row => [dateTime(row.created_at), actorNames[row.actor_user_id] || (row.actor_user_id ? "Usuario sin nombre visible" : "Sistema"), row.actor_user_id || "", ACTIONS[row.action] || row.action,
        ENTITIES[row.entity_type] || row.entity_type, row.entity_id || "", (row.details?.changed_fields || []).join(", ")])
    ];
    const blob = new Blob(["\uFEFF" + rows.map(row => row.map(csv).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "PRI-Insurance-Auditoria.csv"; link.click();
    URL.revokeObjectURL(url);
  };

  return <section className="policies-page">
    <div className="policies-heading">
      <div><span className="policies-eyebrow"><History size={14}/> CONTROL Y CUMPLIMIENTO</span><h2>Auditoría y actividad</h2>
        <p>Historial de cambios realizados en los registros de tu organización.</p></div>
      <div className="audit-actions">
        <button type="button" className="policies-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/> Actualizar</button>
        <button type="button" className="policies-primary" onClick={exportCsv} disabled={loading || !filtered.length}><Download size={16}/> Exportar CSV</button>
      </div>
    </div>
    <div className="policies-toolbar audit-toolbar">
      <label className="audit-search"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por usuario, módulo o registro"/></label>
      <select value={action} onChange={e => setAction(e.target.value)}><option value="all">Todas las acciones</option><option value="insert">Creaciones</option><option value="update">Actualizaciones</option><option value="delete">Eliminaciones</option></select>
      <select value={period} onChange={e => setPeriod(e.target.value)}><option value="7">Últimos 7 días</option><option value="30">Últimos 30 días</option><option value="90">Últimos 90 días</option><option value="365">Últimos 12 meses</option><option value="all">Todo el historial</option></select>
    </div>
    <div className="policies-stats audit-stats">
      <div><span><Activity size={17}/></span><small>Eventos encontrados</small><strong>{filtered.length}</strong></div>
      <div><span><ShieldCheck size={17}/></span><small>Registros consultados</small><strong>{entries.length}</strong></div>
      <div><span><History size={17}/></span><small>Última actualización</small><strong>{updated ? updated.toLocaleTimeString("es-PA", { hour: "2-digit", minute: "2-digit" }) : "—"}</strong></div>
    </div>
    {error && <div className="policies-error">{error}</div>}
    {loading ? <div className="policies-empty">Consultando la bitácora de actividad…</div> :
      !filtered.length ? <div className="policies-empty"><History size={22}/><b>No hay eventos para mostrar</b><span>Los nuevos cambios quedarán registrados automáticamente.</span></div> :
      <div className="policies-table-panel"><div className="policies-table-scroll"><table className="policies-table audit-table">
        <thead><tr><th>FECHA Y HORA</th><th>USUARIO</th><th>ACCIÓN</th><th>MÓDULO</th><th>REGISTRO</th><th>CAMPOS AFECTADOS</th></tr></thead>
        <tbody>{filtered.map(row => <tr key={row.id}>
          <td>{dateTime(row.created_at)}</td>
          <td><span className="audit-actor">{row.actor_user_id ? (actorNames[row.actor_user_id] || "Usuario sin nombre visible") : "Sistema"}</span></td>
          <td><span className={"audit-action audit-" + row.action}>{ACTIONS[row.action] || row.action}</span></td>
          <td>{ENTITIES[row.entity_type] || row.entity_type}</td>
          <td><span className="audit-id">{row.entity_id ? row.entity_id.slice(0, 8) + "…" : "—"}</span></td>
          <td>{Array.isArray(row.details?.changed_fields) && row.details.changed_fields.length ? row.details.changed_fields.join(", ") : "—"}</td>
        </tr>)}</tbody>
      </table></div></div>}
    <p className="policies-footnote">La bitácora registra acciones y nombres de campos modificados; no almacena los valores anteriores o nuevos ni el contenido de documentos. Se muestran hasta 500 eventos por consulta.</p>
  </section>;
}
