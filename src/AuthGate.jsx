import { useEffect, useState } from "react";
import App from "./App.jsx";
import { supabase, supabaseConfigured } from "./lib/supabase.js";
import "./auth.css";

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
    setBusy(true); setMessage("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: "https://insurance.panamaretail.us.ci"
          }
        });
        if (error) throw error;
        if (!data.session) {
          setMessage("Cuenta creada. Revisa tu correo y confirma la dirección antes de iniciar sesión.");
        } else {
          setSession(data.session);
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        setSession(data.session);
      }
    } catch (error) {
      setMessage(error.message || "No se pudo completar la autenticación.");
    } finally { setBusy(false); }
  }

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
    } catch (error) {
      setMessage(error.message || "No se pudo crear la aseguradora. Puedes volver a intentarlo.");
    } finally { setBusy(false); }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setOrganization(null);
    setNeedsOrganization(false);
  }

  if (!supabaseConfigured) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-brand-mark">✦</div><p className="insurance-kicker">PRI INSURANCE · CONFIGURACIÓN</p><h1>Conexión pendiente</h1><p>El proyecto ya tiene su cliente de autenticación preparado. Falta configurar las variables de entorno de Cloudflare Pages para conectar este sitio con el proyecto Supabase de PRI Insurance.</p><div className="insurance-config-list"><code>VITE_SUPABASE_URL</code><code>VITE_SUPABASE_PUBLISHABLE_KEY</code></div><small>No se requiere una clave secreta ni service_role en el navegador.</small></div></div>;

  if (loading) return <div className="insurance-auth-page"><div className="insurance-auth-card"><div className="insurance-spinner"/><p>Preparando tu espacio seguro…</p></div></div>;

  if (!session) return <div className="insurance-auth-page"><div className="insurance-auth-card">
    <div className="insurance-brand-mark">✦</div><p className="insurance-kicker">PRI INSURANCE · INTELLIGENCE PLATFORM</p>
    <h1>{mode === "signin" ? "Bienvenido de nuevo" : "Crea tu cuenta"}</h1>
    <p className="insurance-auth-subtitle">Accede al entorno seguro de operaciones de tu aseguradora.</p>
    <form className="insurance-auth-form" onSubmit={submitAuth}>
      {mode === "signup" && <label>Nombre completo<input value={fullName} onChange={e=>setFullName(e.target.value)} autoComplete="name" required/></label>}
      <label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>
      <label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={8} required/></label>
      <button className="insurance-auth-submit" disabled={busy}>{busy ? "Procesando…" : mode === "signin" ? "Iniciar sesión" : "Crear cuenta"}</button>
    </form>
    {message && <p className="insurance-auth-message" role="status">{message}</p>}
    <button className="insurance-auth-switch" onClick={()=>{setMode(mode === "signin" ? "signup" : "signin");setMessage("");}}>{mode === "signin" ? "¿Primera vez? Crear una cuenta" : "Ya tengo una cuenta · Iniciar sesión"}</button>
  </div></div>;

  if (needsOrganization) return <div className="insurance-auth-page"><div className="insurance-auth-card">
    <div className="insurance-brand-mark">✦</div><p className="insurance-kicker">CONFIGURACIÓN INICIAL</p><h1>Registra tu aseguradora</h1>
    <p className="insurance-auth-subtitle">Este espacio será el entorno privado de tu organización. Tu cuenta quedará como Owner.</p>
    <form className="insurance-auth-form" onSubmit={createOrganization}>
      <label>Nombre de la aseguradora<input value={organizationName} onChange={e=>setOrganizationName(e.target.value)} placeholder="Ej. Aseguradora Panamá" minLength={2} maxLength={160} required/></label>
      <button className="insurance-auth-submit" disabled={busy || organizationName.trim().length < 2}>{busy ? "Creando espacio…" : "Crear espacio de trabajo"}</button>
    </form>
    {message && <p className="insurance-auth-message" role="status">{message}</p>}
    <button className="insurance-auth-switch" onClick={signOut}>Cerrar sesión</button>
  </div></div>;

  return <div className="insurance-session-shell">
    <div className="insurance-session-bar"><span><b>{organization?.name || "PRI Insurance"}</b><i>{organization?.role || "member"}</i></span><span>{session.user.email}<button onClick={signOut}>Salir</button></span></div>
    <App organization={organization} session={session} />
  </div>;
}
