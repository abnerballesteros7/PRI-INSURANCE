import { useEffect, useState } from "react";
import { supabase } from "./lib/supabase.js";
import { activatePriCoreModule, connectPriCoreRealtime } from "./core/pri-core.js";
import PoliciesPage from "./PoliciesPage.jsx";
import ClaimsPage from "./ClaimsPage.jsx";
import PolicyholdersPage from "./PolicyholdersPage.jsx";
import ProductsPage from "./ProductsPage.jsx";
import ReclamationsPage from "./ReclamationsPage.jsx";
import DocumentsPage from "./DocumentsPage.jsx";
import ApplicationsPage from "./ApplicationsPage.jsx";
import DashboardPage from "./DashboardPage.jsx";
import ReportsPage from "./ReportsPage.jsx";
import RisksAssetsPage from "./RisksAssetsPage.jsx";
import SlaPerformancePage from "./SlaPerformancePage.jsx";
import IntelligencePage from "./IntelligencePage.jsx";
import BranchesPage from "./BranchesPage.jsx";
import AuditPage from "./AuditPage.jsx";
import RenewalsPage from "./RenewalsPage.jsx";
import PriAIPage from "./PriAIPage.jsx";
import PremiumBillingPage from "./PremiumBillingPage.jsx";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, BrainCircuit, BriefcaseBusiness, History,
  Building2, CalendarClock, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleHelp,
  ClipboardList, Clock3, FileBarChart2, FileText, LayoutDashboard, LifeBuoy,
  Menu, MoreHorizontal, Package, Search, Shield, ShieldCheck, Sparkles, Users, Wallet,
  X, Zap, LogOut
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  PieChart, Pie, Cell
} from "recharts";

const CORE_MODULE_IDS = {
  "Panel principal":"dashboard","Inteligencia":"intelligence","PRI AI":"pri_ai","Pólizas":"policies","Productos":"products","Siniestros":"claims","Reclamaciones":"reclamations","Documentos":"documents","Solicitudes":"applications","Renovaciones":"renewals","Cobros y pagos":"premium_billing","Asegurados":"policyholders","Riesgos y activos":"risks_assets","Sucursales":"branches","SLA y rendimiento":"sla","Reportes":"reports","Auditoría":"audit"
};

const nav = [
  { label: "GENERAL", items: [
    ["Panel principal", LayoutDashboard], ["Inteligencia", Sparkles], ["PRI AI", BrainCircuit]
  ]},
  { label: "OPERACIONES", items: [
    ["Pólizas", FileText], ["Productos", Package], ["Siniestros", Shield], ["Reclamaciones", ClipboardList], ["Documentos", FileText],
    ["Solicitudes", BriefcaseBusiness], ["Renovaciones", CalendarClock], ["Cobros y pagos", Wallet], ["Asegurados", Users], ["Riesgos y activos", Building2], ["Sucursales", Building2]
  ]},
  { label: "CONTROL", items: [
    ["SLA y rendimiento", Activity], ["Reportes", FileBarChart2], ["Auditoría", History]
  ]}
];

const trend = [
  { month: "Jul", claims: 118, settled: 82 }, { month: "Ago", claims: 132, settled: 91 },
  { month: "Sep", claims: 126, settled: 96 }, { month: "Oct", claims: 154, settled: 108 },
  { month: "Nov", claims: 147, settled: 119 }, { month: "Dic", claims: 168, settled: 132 }
];
const portfolio = [
  { name: "Autos", value: 42, color: "#55C5B4" },
  { name: "Salud", value: 28, color: "#6F8FE8" },
  { name: "Vida", value: 18, color: "#B18BEA" },
  { name: "Patrimoniales", value: 12, color: "#D6A66C" }
];
const claims = [
  { id: "CL-2026-0842", client: "Comercial del Istmo", type: "Daños materiales", date: "23 Dic, 2026", amount: "$12,850", status: "En evaluación", tone: "amber" },
  { id: "CL-2026-0839", client: "María Fernández", type: "Salud", date: "22 Dic, 2026", amount: "$2,430", status: "Documentación", tone: "blue" },
  { id: "CL-2026-0831", client: "Transportes Unidos", type: "Automóvil", date: "22 Dic, 2026", amount: "$8,700", status: "Aprobado", tone: "green" },
  { id: "CL-2026-0827", client: "Inversiones del Pacífico", type: "Incendio", date: "21 Dic, 2026", amount: "$34,200", status: "En evaluación", tone: "amber" }
];

function Metric({ label, value, change, icon: Icon, color, note }) {
  return <div className="metric-card">
    <div className="metric-top"><span>{label}</span><span className="metric-icon" style={{color}}><Icon size={18}/></span></div>
    <div className="metric-value">{value}</div>
    <div className="metric-foot"><span className="positive"><ArrowUpRight size={14}/>{change}</span><span>{note}</span></div>
  </div>;
}

export default function App({ organization, session }) {
  const [active, setActive] = useState("Panel principal");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("Últimos 6 meses");
  const [notifications, setNotifications] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [registeredUser, setRegisteredUser] = useState(null);
  const [panamaClock, setPanamaClock] = useState(Date.now());
  const normalizedRole = String(organization?.role || "").trim().toLowerCase();
  const canViewAudit = ["owner", "manager", "analyst", "propietario", "gerente", "analista"].includes(normalizedRole);
  useEffect(() => { const timer = window.setInterval(() => setPanamaClock(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { activatePriCoreModule(CORE_MODULE_IDS[active], { organizationId: organization?.id, userId: session?.user?.id, role: organization?.role }); }, [active, organization?.id, organization?.role, session?.user?.id]);
  useEffect(() => connectPriCoreRealtime(supabase, organization?.id), [organization?.id]);
  useEffect(() => {
    let active = true;
    const loadRegisteredUser = async () => {
      const user = session?.user;
      if (!user?.id) { setRegisteredUser(null); return; }
      const { data } = await supabase.from("profiles").select("full_name,avatar_url").eq("id", user.id).maybeSingle();
      if (!active) return;
      const metadata = user.user_metadata || {};
      const fullName = data?.full_name || metadata.full_name || metadata.name || metadata.display_name || user.email?.split("@")[0] || "Usuario";
      setRegisteredUser({ name: fullName, email: user.email || "", avatar: data?.avatar_url || metadata.avatar_url || "", role: organization?.role || "employee" });
    };
    loadRegisteredUser();
    return () => { active = false; };
  }, [session?.user?.id, session?.user?.email, organization?.role]);
  const registeredName = registeredUser?.name || session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || session?.user?.email?.split("@")[0] || "Usuario";
  const panamaHour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Panama", hour: "2-digit", hourCycle: "h23" }).format(new Date(panamaClock)));
  const greeting = panamaHour >= 5 && panamaHour < 12 ? "Buenos días" : panamaHour >= 12 && panamaHour < 19 ? "Buenas tardes" : "Buenas noches";
  const registeredInitials = registeredName.split(/\s+/).filter(Boolean).slice(0,2).map(part => part[0]?.toUpperCase()).join("") || "U";
  const firstName = registeredName.trim().split(/\s+/)[0] || "Usuario";
  const longPanamaDate = new Intl.DateTimeFormat("es-PA", { timeZone: "America/Panama", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(panamaClock));
  const panamaDateTime = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Panama", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(panamaClock));
  const roleLabels = { owner: "Propietario", manager: "Gerente", analyst: "Analista", employee: "Colaborador" };
  const dashboard = active === "Panel principal";
  const handleSignOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) window.alert(`No se pudo cerrar la sesión: ${error.message}`);
  };
  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
      <div className="brand">
        <div className="brand-mark"><ShieldCheck size={23}/></div>
        <div><strong>PRI<span> INSURANCE</span></strong><small>INTELLIGENCE PLATFORM</small></div>
        <button className="mobile-close" onClick={() => setSidebarOpen(false)}><X size={18}/></button>
      </div>
      <div className="workspace"><div className="workspace-icon"><Building2 size={17}/></div><div><b>{organization?.name || "PRI Insurance"}</b><small>Espacio de trabajo</small></div><ChevronDown size={15}/></div>
      <nav className="nav">
        {nav.map(group => <div className="nav-group" key={group.label}>
          <div className="nav-label">{group.label}</div>
          {group.items.filter(([label]) => label !== "Auditoría" || canViewAudit).map(([label, Icon]) => <button key={label} className={`nav-item ${active === label ? "active" : ""}`} onClick={() => {setActive(label);setSidebarOpen(false);}}>
            <Icon size={17}/><span>{label}</span>{label === "Siniestros" && <i className="nav-count">12</i>}
          </button>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="nav-item"><CircleHelp size={17}/><span>Centro de ayuda</span></button>
        <div className="user-card"><div className="avatar">{registeredInitials}</div><div className="user-identity"><b>{registeredName}</b><small>{roleLabels[registeredUser?.role || organization?.role] || "Miembro"}</small></div><button className="user-menu-trigger" type="button" aria-label="Abrir menú de usuario" aria-expanded={userMenuOpen} onClick={() => setUserMenuOpen(open => !open)}><MoreHorizontal size={19}/></button>{userMenuOpen && <div className="user-menu"><div className="user-menu-heading">{registeredName}<small>{registeredUser?.email || session?.user?.email || ""}</small></div><button type="button" className="user-menu-signout" onClick={handleSignOut}><LogOut size={16}/> Cerrar sesión</button></div>}</div>
      </div>
    </aside>
    {sidebarOpen && <button className="scrim" onClick={() => setSidebarOpen(false)} aria-label="Cerrar menú"/>}
    <main className="main">
      <header className="topbar">
        <button className="menu-toggle" onClick={() => setSidebarOpen(true)}><Menu size={20}/></button>
        <div className="breadcrumbs"><span>PRI Insurance</span><ChevronRight size={14}/><b>{active}</b></div>
        <div className="top-actions">
          <div className="search-box"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar en la plataforma..."/><kbd>⌘ K</kbd></div>
          <button className="icon-button" onClick={()=>setNotifications(!notifications)}><Bell size={18}/><i/></button>
          <div className="top-avatar" title={registeredName}>{registeredInitials}</div>
        </div>
      </header>
      {notifications && <div className="notification-pop"><b>Notificaciones</b><p>No tienes notificaciones nuevas.</p></div>}
      <div className="content" data-pri-core-module={CORE_MODULE_IDS[active] || "unregistered"} data-pri-core-status="connected">
        <div className="welcome-row">
          <div><div className="eyebrow"><span className="live-dot"/> CENTRO DE CONTROL · PRI INSURANCE</div><h1>{greeting}, <span>{firstName}</span>.</h1><p>{dashboard ? "Visión general del rendimiento y las operaciones de tu aseguradora." : active === "Pólizas" ? "Gestión operativa de pólizas, productos y asegurados de tu organización." : active === "Productos" ? "Administración del catálogo de productos y ramos de seguros." : active === "Reclamaciones" ? "Evaluación, seguimiento y resolución de reclamaciones." : active === "Documentos" ? "Repositorio privado de expedientes y archivos de la aseguradora." : active === "Siniestros" ? "Registro, evaluación y seguimiento de siniestros de tu organización." : active === "Solicitudes" ? "Recepción, evaluación y seguimiento de solicitudes de seguros." : active === "Reportes" ? "Informes operativos basados en los registros reales de tu organización." : active === "Riesgos y activos" ? "Inventario de activos y evaluación de riesgos de tu organización." : active === "SLA y rendimiento" ? "Seguimiento de antigüedad, carga de trabajo y tiempos de resolución." : active === "Inteligencia" ? "Análisis de cartera, exposición, siniestros y riesgos de tu organización." : active === "Sucursales" ? "Administración de oficinas y puntos de operación de tu aseguradora." : active === "Auditoría" ? "Trazabilidad de las acciones realizadas en tu organización." : active === "Renovaciones" ? "Seguimiento de pólizas próximas a vencer y vencimientos pendientes." : active === "Cobros y pagos" ? "Control de primas por cobrar, vencimientos y pagos recibidos." : active === "PRI AI" ? "Asistente analítico de seguros conectado a los datos autorizados de tu organización." : `Vista de ${active.toLowerCase()} · módulo en preparación.`}</p></div>
          <div className="welcome-actions"><time className="date-button" dateTime={panamaDateTime}><CalendarDays size={16}/> {longPanamaDate}</time><button className="primary-button" onClick={()=>setActive("Reportes")}><FileBarChart2 size={16}/> Generar reporte</button></div>
        </div>
        {active === "Pólizas" ? <PoliciesPage organizationId={organization?.id} userId={session?.user?.id} /> : active === "Productos" ? <ProductsPage organizationId={organization?.id} role={organization?.role} /> : active === "Reclamaciones" ? <ReclamationsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "Documentos" ? <DocumentsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "Siniestros" ? <ClaimsPage organizationId={organization?.id} userId={session?.user?.id} /> : active === "Asegurados" ? <PolicyholdersPage organizationId={organization?.id} /> : active === "Solicitudes" ? <ApplicationsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "Reportes" ? <ReportsPage organizationId={organization?.id} /> : active === "Riesgos y activos" ? <RisksAssetsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "SLA y rendimiento" ? <SlaPerformancePage organizationId={organization?.id} /> : active === "Inteligencia" ? <IntelligencePage organizationId={organization?.id} onNavigate={setActive} /> : active === "Sucursales" ? <BranchesPage organizationId={organization?.id} role={organization?.role} /> : active === "Auditoría" && canViewAudit ? <AuditPage organizationId={organization?.id} /> : active === "Renovaciones" ? <RenewalsPage organizationId={organization?.id} onNavigate={setActive} /> : active === "Cobros y pagos" ? <PremiumBillingPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "PRI AI" ? <PriAIPage organizationId={organization?.id} /> : !dashboard ? <section className="module-placeholder">
          <div className="placeholder-icon"><LifeBuoy size={25}/></div><h2>{active}</h2><p>La sección está creada dentro de PRI Insurance. La funcionalidad operativa y las conexiones con datos reales se incorporarán de forma independiente.</p><span className="demo-tag">MÓDULO EN PREPARACIÓN</span>
        </section> : <DashboardPage organizationId={organization?.id} onNavigate={setActive} /> }
      </div>
    </main>
  </div>;
}