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
  const [organizations, setOrganizations] = useState([]);
  const [needsOrganization, setNeedsOrganization] = useState(false);
  const [accessBlocked, setAccessBlocked] = useState("");
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [resetRequestMode, setResetRequestMode] = useState(false);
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") setRecoveryMode(true);
      setSession(nextSession);
      if (!nextSession) {
        setOrganization(null);
        setOrganizations([]);
        setNeedsOrganization(false);
        setAccessBlocked("");
        setRecoveryMode(false);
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
      const { data: profile, error: profileReadError } = await supabase
        .from("profiles").select("status").eq("id", session.user.id).maybeSingle();
      if (profileReadError) throw profileReadError;
      if (profile && profile.status !== "active") {
        if (!cancelled) { setAccessBlocked("Tu cuenta está deshabilitada. Contacta al administrador de tu aseguradora."); setLoading(false); }
        return;
      }
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: session.user.id,
        full_name: session.user.user_metadata?.full_name || session.user.email?.split("@")[0] || "Usuario"
      }, { onConflict: "id" });
      if (profileError) throw profileError;
      const { data, error } = await supabase
        .from("organization_memberships")
        .select("organization_id, role, status, organizations(id, name, status)")
        .eq("user_id", session.user.id);
      if (cancelled) return;
      if (error) throw error;
      const activeOrganizations = (data || [])
        .filter(item => item.status === "active" && item.organizations?.status === "active")
        .map(item => ({ ...item.organizations, role: item.role }));
      setOrganizations(activeOrganizations);
      if (activeOrganizations.length === 1) {
        setOrganization(activeOrganizations[0]);
        setNeedsOrganization(false);
        setAccessBlocked("");
      } else if (activeOrganizations.length > 1) {
        setOrganization(null);
        setNeedsOrganization(false);
        setAccessBlocked("");
      } else if ((data || []).length > 0) {
        setOrganization(null);
        setNeedsOrganization(false);
        setAccessBlocked("Tu membresía no está activa o tu organización está suspendida. Contacta al administrador.");
      } else {
        setOrganization(null);
        setNeedsOrganization(true);
        setAccessBlocked("");
      }
      setLoading(false);
    })().catch(error => {
      if (!cancelled) {
        setAccessBlocked("No se pudo validar tu acceso: " + (error?.message || "Error de autenticación."));
        setLoading(false);
      }
    });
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

  async function requestPasswordReset(event) {
    event.preventDefault();
    if (turnstileSiteKey && !captchaToken) { setMessage("Completa la verificación de seguridad antes de continuar."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: "https://insurance.panamaretail.us.ci",
        ...(captchaToken ? { captchaToken } : {})
      });
      if (error) throw error;
      setMessage("Si existe una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña.");
    } catch (error) {
      setMessage(error.message || "No se pudo enviar el enlace de recuperación.");
    } finally { setBusy(false); setCaptchaToken(""); setCaptchaResetKey(v => v + 1); }
  }

  async function updateRecoveredPassword(event) {
    event.preventDefault();
    if (password.length < 8) { setMessage("La contraseña debe tener al menos 8 caracteres."); return; }
    setBusy(true); setMessage("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setRecoveryMode(false);
      setPassword("");
      setMessage("Contraseña actualizada correctamente. Ya puedes continuar.");
    } catch (error) {
      setMessage(error.message || "No se pudo actualizar la contraseña.");
    } finally { setBusy(false); }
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

  if (accessBlocked && session) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-brand-mark">✦</div><p className="insurance-kicker">ACCESO RESTRINGIDO</p><h1>No podemos habilitar tu espacio</h1><p className="insurance-auth-subtitle">{accessBlocked}</p><button className="insurance-auth-submit" onClick={signOut} disabled={busy}>Cerrar sesión</button></div></div>;

  if (recoveryMode && session) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-brand-mark">✦</div><p className="insurance-kicker">SEGURIDAD DE LA CUENTA</p><h1>Crear nueva contraseña</h1><p className="insurance-auth-subtitle">Elige una contraseña nueva para tu cuenta PRI Insurance.</p><form className="insurance-auth-form" onSubmit={updateRecoveredPassword}><label>Nueva contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={8} autoComplete="new-password" required/></label><button className="insurance-auth-submit" disabled={busy || password.length < 8}>{busy ? "Actualizando…" : "Actualizar contraseña"}</button></form>{message && <p className="insurance-auth-message" role="status">{message}</p>}</div></div>;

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
        <h2>{resetRequestMode ? "Recupera tu acceso" : mode === "signin" ? "Bienvenido de nuevo" : "Crea tu cuenta"}</h2>
        <p className="insurance-auth-subtitle">{resetRequestMode ? "Te enviaremos un enlace seguro para crear una nueva contraseña." : mode === "signin" ? "Ingresa tus credenciales para acceder a tu espacio de trabajo." : "Registra tu cuenta para comenzar a utilizar PRI Insurance."}</p>
        {resetRequestMode ? <form className="insurance-auth-form" onSubmit={requestPasswordReset}>
          <label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="nombre@empresa.com" required/></label>
          <SecurityVerification key={captchaResetKey} siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={captchaResetKey}/>
          <button className="insurance-auth-submit" disabled={busy || (Boolean(turnstileSiteKey) && !captchaToken)}>{busy ? "Enviando…" : "Enviar enlace de recuperación"}</button>
        </form> : <form className="insurance-auth-form" onSubmit={submitAuth}>
          {mode === "signup" && <label>Nombre completo<input value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" placeholder="Tu nombre completo" required/></label>}
          <label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" placeholder="nombre@empresa.com" required/></label>
          <label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} placeholder="Ingresa tu contraseña" minLength={8} required/></label>
          <SecurityVerification key={captchaResetKey} siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={captchaResetKey}/>
          <button className="insurance-auth-submit" disabled={busy || (Boolean(turnstileSiteKey) && !captchaToken)}>{busy ? "Procesando…" : mode === "signin" ? "Entrar a PRI  →" : "Crear cuenta  →"}</button>
        </form>}
        {message && <p className="insurance-auth-message" role="status">{message}</p>}
        {mode === "signin" && !resetRequestMode && <button type="button" className="insurance-auth-switch" onClick={()=>{setResetRequestMode(true);setMessage("");setCaptchaToken("");setCaptchaResetKey(v=>v+1);}}>¿Olvidaste tu contraseña?</button>}
        <button type="button" className="insurance-auth-switch" onClick={()=>{setResetRequestMode(false);setMode(mode === "signin" ? "signup" : "signin");setMessage("");setCaptchaToken("");setCaptchaResetKey(v=>v+1);}}>{resetRequestMode ? "Volver al inicio de sesión" : mode === "signin" ? "¿Primera vez? Crea tu cuenta" : "Ya tengo una cuenta · Iniciar sesión"}</button>
        <div className="insurance-login-secure"><span>⌑</span> Acceso seguro · Plataforma PRI</div>
      </div>
    </section>
  </div>;

  if (organizations.length > 1 && !organization) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-brand-mark">✦</div><p className="insurance-kicker">ESPACIOS DE TRABAJO</p><h1>Selecciona tu organización</h1><p className="insurance-auth-subtitle">Tu cuenta tiene acceso a más de una organización. Elige dónde deseas trabajar.</p><div className="insurance-auth-form">{organizations.map(item => <button key={item.id} type="button" className="insurance-auth-submit" onClick={()=>setOrganization(item)}>{item.name} · {item.role}</button>)}</div><button className="insurance-auth-switch" onClick={signOut}>Cerrar sesión</button></div></div>;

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
