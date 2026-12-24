import { useEffect, useRef, useState } from "react";
import App from "./App.jsx";
import { supabase, supabaseConfigured } from "./lib/supabase.js";
import "./auth.css";

const rawTurnstileSiteKey = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || "").trim();
const turnstileSiteKey = rawTurnstileSiteKey.startsWith("VITE_TURNSTILE_SITE_KEY=")
  ? rawTurnstileSiteKey.slice("VITE_TURNSTILE_SITE_KEY=".length).trim()
  : rawTurnstileSiteKey;

function SecurityVerification({ siteKey, onToken, resetKey }) {
  const container = useRef(null);
  const [widgetError, setWidgetError] = useState("");
  useEffect(() => {
    if (!siteKey || !container.current) return;
    let widgetId = null;
    let cancelled = false;
    let script = null;
    const render = () => {
      if (cancelled || !container.current || !window.turnstile || widgetId !== null) return;
      try {
        container.current.innerHTML = "";
        widgetId = window.turnstile.render(container.current, {
          sitekey: siteKey,
          theme: "dark",
          size: "normal",
          callback: token => { setWidgetError(""); onToken(token); },
          "expired-callback": () => onToken(""),
          "error-callback": () => {
            onToken("");
            setWidgetError("No se pudo cargar la verificación. Recarga la página e inténtalo de nuevo.");
          },
          "timeout-callback": () => onToken("")
        });
        setWidgetError("");
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error || "Error desconocido");
        setWidgetError("Turnstile no pudo inicializarse: " + detail);
      }
    };
    if (window.turnstile) {
      render();
    } else {
      script = document.querySelector('script[src*="challenges.cloudflare.com/turnstile"]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", render);
      script.addEventListener("error", () => {
        if (!cancelled) setWidgetError("No se pudo conectar con Cloudflare Turnstile. Revisa tu conexión e inténtalo de nuevo.");
      });
      // If another part of the page loaded the API between the initial check and listener registration.
      if (window.turnstile) render();
    }
    return () => {
      cancelled = true;
      if (script) script.removeEventListener("load", render);
      if (widgetId !== null && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey, onToken, resetKey]);
  if (!siteKey) return <div className="insurance-verification-notice">La verificación de seguridad no está configurada para este dominio.</div>;
  return <div className="insurance-verification">
    <p>VERIFICACIÓN DE SEGURIDAD</p>
    <div className="insurance-turnstile-frame" ref={container} aria-live="polite" />
    {widgetError ? <small className="insurance-turnstile-error" role="alert">{widgetError}</small> : <small>Protección de acceso mediante Cloudflare Turnstile.</small>}
  </div>;
}

export default function AuthGate() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [organization, setOrganization] = useState(null);
  const [needsOrganization, setNeedsOrganization] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetKey, setCaptchaResetKey] = useState(0);
  const [organizationStep, setOrganizationStep] = useState("form");

  useEffect(() => {
    if (!supabaseConfigured) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setOrganization(null);
        setNeedsOrganization(false);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setMessage("");
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: session.user.id,
        full_name: session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Usuario"
      }, { onConflict: "id" });
      if (profileError) {
        if (!cancelled) { setMessage("No se pudo preparar el perfil: " + profileError.message); setLoading(false); }
        return;
      }
      const { data, error } = await supabase
        .from("organization_memberships")
        .select("organization_id, role, organizations(id, name, status)")
        .eq("user_id", session.user.id)
        .eq("status", "active")
        .limit(1);
      if (cancelled) return;
      if (error) setMessage("No se pudieron consultar tus organizaciones: " + error.message);
      else if (data?.length && data[0].organizations) {
        setOrganization({ ...data[0].organizations, role: data[0].role });
        setNeedsOrganization(false);
      } else setNeedsOrganization(true);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id]);

  async function submitAuth(event) {
    event.preventDefault();
    if (turnstileSiteKey && !captchaToken) { setMessage("Completa la verificación de seguridad antes de continuar."); return; }
    setBusy(true); setMessage("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: "https://insurance.panamaretail.us.ci",
            ...(captchaToken ? { captchaToken } : {})
          }
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("Cuenta creada. Revisa tu correo y confirma la dirección antes de iniciar sesión.");
        } else {
          setSession(data.session);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: captchaToken ? { captchaToken } : {} });
        if (error) throw error;
        setSession(data.session);
      }
    } catch (error) {
      setMessage(error.message || "No se pudo completar la autenticación.");
    } finally { setBusy(false); setCaptchaToken(""); setCaptchaResetKey(v => v + 1); }
  }

  function reviewOrganization(event) { event.preventDefault(); setMessage(""); setOrganizationStep("verify"); }

  async function createOrganization(event) {
    event.preventDefault();
    setBusy(true); setMessage("");
    try {
      const { data: org, error: orgError } = await supabase
        .from("organizations")
        .insert({ name: organizationName.trim(), created_by: session.user.id })
        .select("id, name, status")
        .single();
      if (orgError) throw orgError;
      const { error: membershipError } = await supabase.from("organization_memberships").insert({
        organization_id: org.id,
        user_id: session.user.id,
        role: "owner",
        status: "active",
        joined_at: new Date().toISOString()
      });
      if (membershipError) throw membershipError;
      setOrganization({ ...org, role: "owner" });
      setNeedsOrganization(false);
      setOrganizationStep("form");
    } catch (error) {
      setMessage(error.message || "No se pudo crear la aseguradora. Puedes volver a intentarlo.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setOrganization(null);
      setNeedsOrganization(false);
      setSession(null);
    } catch (error) {
      setMessage(`No se pudo cerrar la sesión: ${error.message || "Inténtalo de nuevo."}`);
    } finally {
      setBusy(false);
    }
  }

  if (!supabaseConfigured) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-brand-mark">✦</div><p className="insurance-kicker">PRI INSURANCE · CONFIGURACIÓN</p><h1>Conexión pendiente</h1><p>El proyecto ya tiene su cliente de autenticación preparado. Falta configurar las variables de entorno de Cloudflare Pages para conectar este sitio con el proyecto Supabase de PRI Insurance.</p><div className="insurance-config-list"><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div><small>No se requiere una clave secreta ni service_role en el navegador.</small></div></div>;

  if (loading) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-spinner"/><p>Preparando tu espacio seguro…</p></div></div>;

  if (!session) return <div className="insurance-auth-page insurance-login-layout">
    <section className="insurance-login-showcase">
      <div className="insurance-login-brand">
        <span className="insurance-login-brand-mark">PRI<span>·</span></span>
        <span><b>PANAMA</b><small>INSURANCE</small></span>
      </div>
      <div className="insurance-login-copy">
        <p className="insurance-login-eyebrow">INTELIGENCIA PARA EL SECTOR ASEGURADOR</p>
        <h1>Tu aseguradora.<br/><em>Una visión más clara.</em></h1>
        <p>Centraliza tu operación, administra tu cartera y transforma los datos de tu aseguradora en decisiones estratégicas.</p>
      </div>
      <div className="insurance-login-preview">
        <div className="insurance-preview-top"><span><i/> PRI WORKSPACE</span><small>CENTRO DE OPERACIONES</small></div>
        <div className="insurance-preview-heading"><b>Tu operación, conectada.</b><small>Un solo entorno para gestionar tu aseguradora.</small></div>
        <div className="insurance-preview-modules">
          <div><span>▤</span><b>Pólizas</b><small>Gestión de cartera</small></div>
          <div><span>◇</span><b>Siniestros</b><small>Control de reclamaciones</small></div>
          <div><span>▦</span><b>Asegurados</b><small>Relaciones y clientes</small></div>
          <div><span>✧</span><b>PRI Intelligence</b><small>Inteligencia aseguradora</small></div>
        </div>
      </div>
      <div className="insurance-login-bottom"><span>CONTROL ASEGURADOR <i/> DATOS PROTEGIDOS <i/> DECISIONES INFORMADAS</span><small>PRI INSURANCE · PLATAFORMA EMPRESARIAL</small></div>
    </section>
    <section className="insurance-login-panel">
      <div className="insurance-auth-card">
        <div className="insurance-login-card-mark">PRI<span>·</span></div>
        <p className="insurance-kicker">ACCESO A LA PLATAFORMA</p>
        <h2>{mode === "signin" ? "Bienvenido de nuevo" : "Crea tu cuenta"}</h2>
        <p className="insurance-auth-subtitle">{mode === "signin" ? "Ingresa tus credenciales para acceder a tu espacio de trabajo." : "Registra tu cuenta para comenzar a utilizar PRI Insurance."}</p>
        <form className="insurance-auth-form" onSubmit={submitAuth}>
          {mode === "signup" && <label>Nombre completo<input value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" placeholder="Tu nombre completo" required/></label>}
          <label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="nombre@empresa.com" required/></label>
          <label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder="Ingresa tu contraseña" minLength={8} required/></label>
          <SecurityVerification key={captchaResetKey} siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={captchaResetKey}/>
          <button className="insurance-auth-submit" disabled={busy || (Boolean(turnstileSiteKey) && !captchaToken)}>{busy ? "Procesando…" : mode === "signin" ? "Entrar a PRI  →" : "Crear cuenta  →"}</button>
        </form>
        {message && <p className="insurance-auth-message" role="status">{message}</p>}
        <button className="insurance-auth-switch" onClick={()=>{setMode(mode === "signin" ? "signup" : "signin");setMessage("");}}>{mode === "signin" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo una cuenta · Iniciar sesión"}</button>
        <div className="insurance-login-secure"><span>⌑</span> Acceso seguro · Plataforma PRI</div>
      </div>
    </section>
  </div>;

  if (needsOrganization) return <div className="insurance-auth-page"><div className="insurance-auth-card">
    <div className="insurance-brand-mark">✦</div><p className="insurance-kicker">CONFIGURACIÓN INICIAL</p><h1>Registra tu aseguradora</h1>
    <p className="insurance-auth-subtitle">Este espacio será el entorno privado de tu organización. Tu cuenta quedará como Owner.</p>
    {organizationStep === "form" ? <form className="insurance-auth-form" onSubmit={reviewOrganization}>
      <label>Nombre de la aseguradora<input value={organizationName} onChange={e=>setOrganizationName(e.target.value)} placeholder="Ej. Aseguradora Panamá" minLength={2} maxLength={160} required/></label>
      <button className="insurance-auth-submit" disabled={busy || organizationName.trim().length < 2}>Continuar</button>
    </form> : <div className="insurance-organization-review">
      <div className="insurance-verification-mark">✓</div><p className="insurance-kicker">VERIFICACIÓN DE ORGANIZACIÓN</p><h2>Confirma los datos</h2><p>Revisa el nombre antes de crear el espacio privado de tu aseguradora.</p><div className="insurance-review-field"><small>NOMBRE DE LA ASEGURADORA</small><b>{organizationName.trim()}</b></div><div className="insurance-review-actions"><button type="button" className="insurance-auth-switch" onClick={()=>setOrganizationStep("form")}>Volver a editar</button><button type="button" className="insurance-auth-submit" disabled={busy} onClick={createOrganization}>{busy ? "Creando espacio…" : "Confirmar y crear organización"}</button></div>
    </div>}
    {message && <p className="insurance-auth-message" role="status">{message}</p>}
    <button className="insurance-auth-switch" onClick={signOut}>Cerrar sesión</button>
  </div></div>;

  return <div className="insurance-session-shell">
    <div className="insurance-session-bar"><span><b>{organization?.name || "PRI Insurance"}</b><i>{organization?.role || "member"}</i></span><span className="insurance-session-account"><b>{session.user.email}</b><button type="button" className="insurance-session-signout" onClick={signOut} disabled={busy}>Cerrar sesión</button></span></div>
    <App organization={organization} session={session} />
  </div>;
}
