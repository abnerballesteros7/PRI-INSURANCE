import { useEffect, useRef, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { FileText, Upload, Download, Trash2, RefreshCw, ShieldCheck, AlertCircle } from "lucide-react";

const TYPES = [
  ["policy", "Póliza"], ["claim", "Siniestro"], ["identity", "Identificación"],
  ["invoice", "Factura"], ["medical", "Documento médico"], ["report", "Informe"], ["other", "Otro"]
];
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx";

function formatSize(bytes) {
  if (bytes == null) return "—";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
function safeName(name) {
  return name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").slice(-120);
}
export default function DocumentsPage({ organizationId, userId, role }) {
  const [rows, setRows] = useState([]);
  const [file, setFile] = useState(null);
  const [type, setType] = useState("other");
  const [linkType, setLinkType] = useState("claim");
  const [linkId, setLinkId] = useState("");
  const [links, setLinks] = useState({ claim: [], policy: [], policyholder: [] });
  const [linkType, setLinkType] = useState("claim");
  const [linkId, setLinkId] = useState("");
  const [links, setLinks] = useState({ claim: [], policy: [], policyholder: [] });
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inputRef = useRef(null);
  const canUpload = ["owner", "manager", "employee"].includes(role);
  const canDelete = ["owner", "manager"].includes(role);

  async function load() {
    if (!organizationId) return;
    setLoading(true); setError("");
    const { data, error: e } = await supabase.from("documents")
      .select("id,organization_id,storage_bucket,storage_path,file_name,mime_type,file_size_bytes,document_type,uploaded_by,created_at")
      .eq("organization_id", organizationId).order("created_at", { ascending: false });
    if (e) setError(e.message);
    else setRows(data || []);
    const [claims, policies, holders] = await Promise.all([
      supabase.from("claims").select("id,claim_number").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("policies").select("id,policy_number").eq("organization_id", organizationId).order("created_at", { ascending: false }),
      supabase.from("policyholders").select("id,first_name,last_name,legal_name,identification_number").eq("organization_id", organizationId).order("created_at", { ascending: false })
    ]);
    setLinks({ claim: claims.data || [], policy: policies.data || [], policyholder: holders.data || [] });
    setLoading(false);
  }
  useEffect(() => { load(); }, [organizationId]);

  async function upload() {
    if (!file || !organizationId || !userId || !linkId) { setError("Selecciona el expediente al que pertenece el documento."); return; }
    if (file.size > MAX_BYTES) { setError("El archivo supera el límite de 20 MB."); return; }
    setBusy(true); setError(""); setNotice("");
    const path = organizationId + "/" + type + "/" + crypto.randomUUID() + "-" + safeName(file.name);
    const { error: uploadError } = await supabase.storage.from("insurance-private").upload(path, file, {
      contentType: file.type || "application/octet-stream", upsert: false
    });
    if (uploadError) { setError("No se pudo cargar el archivo: " + uploadError.message); setBusy(false); return; }
    const { error: insertError } = await supabase.from("documents").insert({
      organization_id: organizationId, storage_bucket: "insurance-private", storage_path: path,
      file_name: file.name, mime_type: file.type || null, file_size_bytes: file.size,
      document_type: type, uploaded_by: userId, [linkType + "_id"]: linkId
    });
    if (insertError) {
      await supabase.storage.from("insurance-private").remove([path]);
      setError("El archivo se cargó, pero no se pudo registrar: " + insertError.message);
    } else {
      setNotice("Documento cargado correctamente."); setFile(null); if (inputRef.current) inputRef.current.value = "";
      await load();
    }
    setBusy(false);
  }

  async function download(row) {
    setError("");
    const { data, error: e } = await supabase.storage.from(row.storage_bucket).createSignedUrl(row.storage_path, 60);
    if (e) { setError("No se pudo generar el acceso al documento: " + e.message); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }
  async function remove(row) {
    if (!canDelete || !window.confirm("¿Eliminar este documento de forma permanente?")) return;
    setBusy(true); setError(""); setNotice("");
    const { error: storageError } = await supabase.storage.from(row.storage_bucket).remove([row.storage_path]);
    if (storageError) { setError("No se pudo eliminar el archivo: " + storageError.message); setBusy(false); return; }
    const { error: dbError } = await supabase.from("documents").delete().eq("id", row.id).eq("organization_id", organizationId);
    if (dbError) setError("El archivo se eliminó, pero no se pudo eliminar su ficha: " + dbError.message);
    else { setNotice("Documento eliminado."); await load(); }
    setBusy(false);
  }

  return <section className="documents-page">
    <div className="documents-intro"><div><span className="documents-eyebrow"><ShieldCheck size={14}/> ARCHIVO CONFIDENCIAL</span><h2>Documentos de la aseguradora</h2><p>Archivos privados asociados a la organización. El acceso se controla por membresía y rol.</p></div><div className="documents-count"><FileText size={18}/><b>{rows.length}</b><span>documentos</span></div></div>
    {error && <div className="documents-message error"><AlertCircle size={16}/>{error}</div>}
    {notice && <div className="documents-message success"><ShieldCheck size={16}/>{notice}</div>}
    {canUpload && <div className="documents-upload">
      <div className="documents-upload-title"><div><b>Cargar documento</b><small>PDF, JPG, PNG, WEBP, DOCX o XLSX · máximo 20 MB</small></div><Upload size={20}/></div>
      <div className="documents-upload-controls">
        <select value={linkType} onChange={e=>{setLinkType(e.target.value);setLinkId("");}}><option value="claim">Vincular a siniestro</option><option value="policy">Vincular a póliza</option><option value="policyholder">Vincular a asegurado</option></select>
        <select value={linkId} onChange={e=>setLinkId(e.target.value)}><option value="">Seleccionar expediente...</option>{links[linkType].map(item=><option key={item.id} value={item.id}>{linkType === "claim" ? item.claim_number : linkType === "policy" ? item.policy_number : (item.legal_name || [item.first_name,item.last_name].filter(Boolean).join(" ") || item.identification_number)}</option>)}</select>
        <label className="documents-file"><input ref={inputRef} type="file" accept={ACCEPT} onChange={e=>setFile(e.target.files?.[0] || null)}/><FileText size={17}/><span>{file ? file.name : "Seleccionar archivo"}</span></label>
        <select value={type} onChange={e=>setType(e.target.value)}>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select>
        <button className="policies-primary" disabled={!file || busy} onClick={upload}>{busy ? "Procesando..." : <><Upload size={15}/> Cargar archivo</>}</button>
      </div>
      {file && <small className="documents-selected">{formatSize(file.size)} · {file.type || "Tipo no identificado"}</small>}
    </div>}
    <div className="policies-table-panel documents-list">
      <div className="policies-table-title"><div><b>Repositorio documental</b><small>Los enlaces de descarga son temporales y privados.</small></div><button className="policies-refresh" onClick={load} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/></button></div>
      {loading ? <div className="policies-empty">Cargando documentos...</div> : rows.length === 0 ? <div className="policies-empty"><FileText size={28}/><b>Aún no hay documentos</b><p>Los archivos que cargues aparecerán aquí.</p></div> :
      <div className="policies-table-scroll"><table className="policies-table documents-table"><thead><tr><th>ARCHIVO</th><th>TIPO</th><th>TAMAÑO</th><th>FECHA DE CARGA</th><th>ACCIONES</th></tr></thead><tbody>
        {rows.map(row=><tr key={row.id}><td><b>{row.file_name}</b><small>{row.mime_type || "Archivo"}</small></td><td>{TYPES.find(x=>x[0]===row.document_type)?.[1] || "Otro"}</td><td>{formatSize(row.file_size_bytes)}</td><td>{new Date(row.created_at).toLocaleString("es-PA", {dateStyle:"medium",timeStyle:"short"})}</td><td><div className="policy-row-actions"><button title="Descargar" onClick={()=>download(row)}><Download size={14}/></button>{canDelete && <button title="Eliminar" disabled={busy} onClick={()=>remove(row)}><Trash2 size={14}/></button>}</div></td></tr>)}
      </tbody></table></div>}
    </div>
    <p className="documents-footnote">Almacenamiento privado · Acceso mediante URL firmada de 60 segundos · No se publican enlaces permanentes.</p>
  </section>;
}
