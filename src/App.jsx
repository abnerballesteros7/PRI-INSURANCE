import { useState } from "react";
import PoliciesPage from "./PoliciesPage.jsx";
import ClaimsPage from "./ClaimsPage.jsx";
import PolicyholdersPage from "./PolicyholdersPage.jsx";
import ProductsPage from "./ProductsPage.jsx";
import ReclamationsPage from "./ReclamationsPage.jsx";
import DocumentsPage from "./DocumentsPage.jsx";
import ApplicationsPage from "./ApplicationsPage.jsx";
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, BriefcaseBusiness,
  Building2, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, CircleHelp,
  ClipboardList, Clock3, FileBarChart2, FileText, LayoutDashboard, LifeBuoy,
  Menu, MoreHorizontal, Package, Search, Shield, ShieldCheck, Sparkles, Users, Wallet,
  X, Zap
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  PieChart, Pie, Cell
} from "recharts";

const nav = [
  { label: "GENERAL", items: [
    ["Panel principal", LayoutDashboard], ["Inteligencia", Sparkles]
  ]},
  { label: "OPERACIONES", items: [
    ["Pólizas", FileText], ["Productos", Package], ["Siniestros", Shield], ["Reclamaciones", ClipboardList], ["Documentos", FileText],
    ["Solicitudes", BriefcaseBusiness], ["Asegurados", Users], ["Riesgos y activos", Building2]
  ]},
  { label: "CONTROL", items: [
    ["SLA y rendimiento", Activity], ["Reportes", FileBarChart2]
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
  const dashboard = active === "Panel principal";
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
          {group.items.map(([label, Icon]) => <button key={label} className={`nav-item ${active === label ? "active" : ""}`} onClick={() => {setActive(label);setSidebarOpen(false);}}>
            <Icon size={17}/><span>{label}</span>{label === "Siniestros" && <i className="nav-count">12</i>}
          </button>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <button className="nav-item"><CircleHelp size={17}/><span>Centro de ayuda</span></button>
        <div className="user-card"><div className="avatar">AD</div><div><b>Administrador</b><small>{organization?.role === "owner" ? "Propietario" : organization?.role || "Miembro"}</small></div><MoreHorizontal size={18}/></div>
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
          <div className="top-avatar">AD</div>
        </div>
      </header>
      {notifications && <div className="notification-pop"><b>Notificaciones</b><p>No tienes notificaciones nuevas.</p></div>}
      <div className="content">
        <div className="welcome-row">
          <div><div className="eyebrow"><span className="live-dot"/> CENTRO DE CONTROL</div><h1>{dashboard ? "Panel principal" : active}</h1><p>{dashboard ? "Visión general del rendimiento y las operaciones de tu aseguradora." : active === "Pólizas" ? "Gestión operativa de pólizas, productos y asegurados de tu organización." : active === "Productos" ? "Administración del catálogo de productos y ramos de seguros." : active === "Reclamaciones" ? "Evaluación, seguimiento y resolución de reclamaciones." : active === "Documentos" ? "Repositorio privado de expedientes y archivos de la aseguradora." : active === "Siniestros" ? "Registro, evaluación y seguimiento de siniestros de tu organización." : active === "Solicitudes" ? "Recepción, evaluación y seguimiento de solicitudes de seguros." : `Vista de ${active.toLowerCase()} · módulo en preparación.`}</p></div>
          <div className="welcome-actions"><button className="date-button"><CalendarDays size={16}/> 23 dic, 2026 <ChevronDown size={14}/></button><button className="primary-button" onClick={()=>setActive("Reportes")}><FileBarChart2 size={16}/> Generar reporte</button></div>
        </div>
        {active === "Pólizas" ? <PoliciesPage organizationId={organization?.id} userId={session?.user?.id} /> : active === "Productos" ? <ProductsPage organizationId={organization?.id} role={organization?.role} /> : active === "Reclamaciones" ? <ReclamationsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "Documentos" ? <DocumentsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : active === "Siniestros" ? <ClaimsPage organizationId={organization?.id} userId={session?.user?.id} /> : active === "Asegurados" ? <PolicyholdersPage organizationId={organization?.id} /> : active === "Solicitudes" ? <ApplicationsPage organizationId={organization?.id} userId={session?.user?.id} role={organization?.role} /> : !dashboard ? <section className="module-placeholder">
          <div className="placeholder-icon"><LifeBuoy size={25}/></div><h2>{active}</h2><p>La sección está creada dentro de PRI Insurance. La funcionalidad operativa y las conexiones con datos reales se incorporarán de forma independiente.</p><span className="demo-tag">MÓDULO EN PREPARACIÓN</span>
        </section> : <>
          <div className="demo-banner"><div className="demo-banner-icon"><Zap size={16}/></div><span><b>Entorno de demostración</b> · Las cifras y registros mostrados son ilustrativos, no corresponden a operaciones reales.</span><button onClick={()=>setActive("Inteligencia")}>Explorar inteligencia <ChevronRight size={14}/></button></div>
          <section className="metrics-grid">
            <Metric label="Pólizas activas" value="8,492" change="+8.2%" note="vs. periodo anterior" icon={ShieldCheck} color="#55C5B4"/>
            <Metric label="Primas emitidas" value="$2.84M" change="+12.6%" note="vs. periodo anterior" icon={Wallet} color="#82A4F5"/>
            <Metric label="Siniestros abiertos" value="184" change="+3.1%" note="vs. periodo anterior" icon={AlertTriangle} color="#E8B46C"/>
            <Metric label="Tasa de resolución" value="87.4%" change="+4.8%" note="vs. periodo anterior" icon={CheckCircle2} color="#A88AE6"/>
          </section>
          <section className="charts-grid">
            <div className="panel trend-panel">
              <div className="panel-heading"><div><h3>Actividad de siniestros</h3><p>Ingresados frente a resueltos</p></div><select value={period} onChange={e=>setPeriod(e.target.value)}><option>Últimos 6 meses</option><option>Últimos 12 meses</option></select></div>
              <div className="legend"><span><i className="legend-dot teal"/>Ingresados</span><span><i className="legend-dot blue"/>Resueltos</span></div>
              <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trend} margin={{top:8,right:8,left:-22,bottom:0}}><defs><linearGradient id="claimsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#55C5B4" stopOpacity={0.22}/><stop offset="95%" stopColor="#55C5B4" stopOpacity={0}/></linearGradient><linearGradient id="settledFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7897E9" stopOpacity={0.16}/><stop offset="95%" stopColor="#7897E9" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#233348" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="month" axisLine={false} tickLine={false} tick={{fill:"#718198",fontSize:11}} dy={10}/><YAxis axisLine={false} tickLine={false} tick={{fill:"#718198",fontSize:11}}/><Tooltip contentStyle={{background:"#142338",border:"1px solid #2A3B50",borderRadius:10,color:"#E8EEF7"}}/><Area type="monotone" dataKey="claims" name="Ingresados" stroke="#55C5B4" strokeWidth={2.4} fill="url(#claimsFill)"/><Area type="monotone" dataKey="settled" name="Resueltos" stroke="#7897E9" strokeWidth={2.2} fill="url(#settledFill)"/></AreaChart></ResponsiveContainer></div>
            </div>
            <div className="panel portfolio-panel">
              <div className="panel-heading"><div><h3>Composición de cartera</h3><p>Distribución por ramo</p></div><button className="more-button"><MoreHorizontal size={19}/></button></div>
              <div className="donut-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={portfolio} dataKey="value" nameKey="name" innerRadius={65} outerRadius={88} paddingAngle={3} stroke="none">{portfolio.map(p=><Cell key={p.name} fill={p.color}/>)}</Pie><Tooltip contentStyle={{background:"#142338",border:"1px solid #2A3B50",borderRadius:10}} formatter={v=>[`${v}%`,"Cartera"]}/></PieChart></ResponsiveContainer><div className="donut-center"><strong>100%</strong><span>Total cartera</span></div></div>
              <div className="portfolio-legend">{portfolio.map(p=><div key={p.name}><span><i style={{background:p.color}}/>{p.name}</span><b>{p.value}%</b></div>)}</div>
            </div>
          </section>
          <section className="bottom-grid">
            <div className="panel claims-panel">
              <div className="panel-heading"><div><h3>Siniestros recientes</h3><p>Seguimiento de los últimos casos registrados</p></div><button className="text-link" onClick={()=>setActive("Siniestros")}>Ver todos <ChevronRight size={14}/></button></div>
              <div className="table-wrap"><table><thead><tr><th>CASO / ASEGURADO</th><th>TIPO</th><th>FECHA</th><th>MONTO</th><th>ESTADO</th></tr></thead><tbody>{claims.map(c=><tr key={c.id}><td><b>{c.id}</b><span>{c.client}</span></td><td>{c.type}</td><td>{c.date}</td><td className="amount">{c.amount}</td><td><span className={`status ${c.tone}`}>{c.status}</span></td></tr>)}</tbody></table></div>
            </div>
            <div className="panel alerts-panel">
              <div className="panel-heading"><div><h3>Atención prioritaria</h3><p>Elementos que requieren seguimiento</p></div><span className="alert-count">3</span></div>
              <div className="alert-item"><div className="alert-symbol amber"><Clock3 size={17}/></div><div><b>Vencimiento de SLA</b><p>5 casos próximos a superar el tiempo objetivo.</p><small>Hace 18 min</small></div><ChevronRight size={16}/></div>
              <div className="alert-item"><div className="alert-symbol red"><AlertTriangle size={17}/></div><div><b>Documentación pendiente</b><p>8 expedientes requieren documentos adicionales.</p><small>Hace 42 min</small></div><ChevronRight size={16}/></div>
              <div className="alert-item"><div className="alert-symbol blue"><FileText size={17}/></div><div><b>Renovaciones próximas</b><p>24 pólizas vencen durante los próximos 15 días.</p><small>Hace 1 h</small></div><ChevronRight size={16}/></div>
              <button className="all-alerts" onClick={()=>setActive("SLA y rendimiento")}>Ver centro de seguimiento <ChevronRight size={14}/></button>
            </div>
          </section>
          <footer className="footer"><span>PRI INSURANCE <i/> Plataforma de inteligencia y operaciones</span><span>Versión inicial · Datos ilustrativos</span></footer>
        </>}
      </div>
    </main>
  </div>;
}