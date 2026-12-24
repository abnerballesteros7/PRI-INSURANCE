import { useState } from "react";
import { ArrowUp, BrainCircuit, CheckCircle2, Clock3, LockKeyhole, MessageSquare, RotateCcw, Sparkles, UserRound } from "lucide-react";
import { supabase } from "./lib/supabase.js";

const suggestions = [
  "Dame un resumen ejecutivo de la cartera de pólizas.",
  "¿Qué siniestros requieren mayor atención por prioridad?",
  "Resume los riesgos altos y críticos registrados.",
  "¿Cuántas pólizas vencen en los próximos 30 días?"
];

export default function PriAIPage({ organizationId }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastMeta, setLastMeta] = useState(null);

  const send = async (value = draft) => {
    const question = String(value || "").trim();
    if (!question || loading || !organizationId) return;
    setError("");
    setLoading(true);
    const prior = messages.slice(-8);
    setMessages(current => [...current, { role: "user", content: question }]);
    setDraft("");
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (sessionError || !token) throw new Error("Tu sesión no está disponible. Vuelve a iniciar sesión.");
      const response = await fetch("/api/pri-ai", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ organizationId, question, history: prior })
      });
      const responseText = await response.text();
      let result = {};
      try { result = responseText ? JSON.parse(responseText) : {}; } catch { result = {}; }
      if (!response.ok) {
        const detail = result.error || result.message || result.errors?.[0]?.message;
        const safeDetail = typeof detail === "string" ? detail.slice(0, 280) : "";
        throw new Error(safeDetail || `El servidor respondió con error HTTP ${response.status}. Revisa los registros de Pages Functions.`);
      }
      if (!result.reply) throw new Error("El servidor respondió, pero no devolvió una respuesta de PRI AI. Revisa los registros de Pages Functions.");
      setMessages(current => [...current, { role: "assistant", content: result.reply }]);
      setLastMeta({ model: result.model, sources: result.sources || [], scope: result.scope || "Solo lectura" });
    } catch (err) {
      setError(err.message || "Ocurrió un error al consultar PRI AI.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { if (!loading) { setMessages([]); setError(""); setLastMeta(null); } };

  return <section className="pri-ai-page">
    <div className="pri-ai-heading">
      <div><div className="pri-ai-eyebrow"><span className="pri-ai-live"/> PRI NEURAL CORE · INSURANCE</div><h2>PRI AI</h2><p>Asistente analítico conectado a los datos autorizados de tu aseguradora.</p></div>
      <div className="pri-ai-status"><span><LockKeyhole size={14}/> Solo lectura</span><button type="button" onClick={reset} disabled={loading}><RotateCcw size={14}/> Nueva conversación</button></div>
    </div>
    <div className="pri-ai-workspace">
      <div className="pri-ai-chat">
        <div className="pri-ai-chat-top"><div className="pri-ai-avatar"><BrainCircuit size={19}/></div><div><b>PRI AI Insurance</b><small><span/> Análisis organizacional habilitado</small></div><div className="pri-ai-chat-top-right"><LockKeyhole size={14}/> Datos protegidos por organización</div></div>
        <div className="pri-ai-messages">
          {!messages.length && <div className="pri-ai-empty"><div className="pri-ai-orb"><Sparkles size={25}/></div><h3>Inteligencia para tus operaciones de seguros.</h3><p>Consulta indicadores de pólizas, siniestros, solicitudes, activos y riesgos. PRI AI responde usando datos agregados de tu organización.</p><div className="pri-ai-suggestions">{suggestions.map(item=><button type="button" key={item} onClick={()=>send(item)} disabled={loading}><MessageSquare size={15}/>{item}<ArrowUp size={14}/></button>)}</div></div>}
          {messages.map((item,index)=><div className={"pri-ai-message "+(item.role==="user"?"user":"assistant")} key={index}><div className="pri-ai-message-icon">{item.role==="user"?<UserRound size={15}/>:<BrainCircuit size={16}/>}</div><div className="pri-ai-message-content"><small>{item.role==="user"?"TÚ":"PRI AI"}</small><p>{item.content}</p></div></div>)}
          {loading && <div className="pri-ai-message assistant"><div className="pri-ai-message-icon"><BrainCircuit size={16}/></div><div className="pri-ai-message-content"><small>PRI AI</small><p className="pri-ai-thinking"><i/><i/><i/> Analizando datos autorizados...</p></div></div>}
          {error && <div className="pri-ai-error">{error}</div>}
        </div>
        <form className="pri-ai-composer" onSubmit={event=>{event.preventDefault();send();}}>
          <textarea value={draft} onChange={event=>setDraft(event.target.value)} onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();send();}}} placeholder="Pregunta sobre pólizas, siniestros, riesgos o rendimiento..." rows={2} maxLength={1600} disabled={loading}/>
          <div className="pri-ai-composer-footer"><span>Enter para enviar · Shift + Enter para nueva línea</span><button type="submit" disabled={loading||!draft.trim()} aria-label="Enviar consulta"><ArrowUp size={18}/></button></div>
        </form>
      </div>
      <aside className="pri-ai-side">
        <div className="pri-ai-side-card"><div className="pri-ai-side-icon"><CheckCircle2 size={17}/></div><b>Conectado a datos reales</b><p>Consultas de lectura bajo los permisos de tu sesión y organización activa.</p></div>
        <div className="pri-ai-side-card"><div className="pri-ai-side-icon"><LockKeyhole size={17}/></div><b>Privacidad y control</b><p>No se envían nombres, identificaciones, teléfonos, correos ni documentos al modelo. No se ejecutan cambios.</p></div>
        <div className="pri-ai-side-card"><div className="pri-ai-side-icon"><Clock3 size={17}/></div><b>Alcance de consulta</b><p>Resumen agregado de hasta 1,000 registros por módulo. Los importes permanecen separados por moneda.</p></div>
        {lastMeta && <div className="pri-ai-meta"><small>ÚLTIMA CONSULTA</small><span>{lastMeta.model}</span><span>{lastMeta.scope}</span><span>{lastMeta.sources.join(" · ")}</span></div>}
      </aside>
    </div>
    <p className="pri-ai-disclaimer">PRI AI es una herramienta de apoyo analítico. No determina coberturas, indemnizaciones, precios ni decisiones de suscripción; toda decisión corresponde al personal autorizado.</p>
  </section>;
}
