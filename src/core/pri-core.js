/**
 * PRI CORE · Insurance module registry and coordination layer.
 * Every screen is registered here; shared business domains describe how modules connect.
 * Runtime state is intentionally in-memory and scoped to the active browser session.
 */
const MODULES = [
  { id:"dashboard", label:"Panel principal", group:"general", reads:["organizations","policies","claims","insurance_products","policyholders"], domains:["portfolio","customers","products","policies","claims"], capabilities:["read"] },
  { id:"intelligence", label:"Inteligencia", group:"general", reads:["policies","claims","insurance_applications","insurance_risk_assessments","insurance_assets","policyholders","insurance_products"], domains:["portfolio","customers","products","policies","claims","applications","risks","assets"], capabilities:["read","analyze"] },
  { id:"pri_ai", label:"PRI AI", group:"general", reads:["policies","claims","insurance_applications","insurance_assets","insurance_risk_assessments","insurance_premium_receivables","insurance_premium_payments"], domains:["portfolio","policies","claims","applications","risks","assets","billing"], capabilities:["read","analyze"] },
  { id:"policies", label:"Pólizas", group:"operations", reads:["policies","insurance_products","policyholders"], writes:["policies"], domains:["policies","products","customers"], capabilities:["read","create","update","delete"] },
  { id:"products", label:"Productos", group:"operations", reads:["insurance_products"], writes:["insurance_products"], domains:["products"], capabilities:["read","create","update","delete"] },
  { id:"claims", label:"Siniestros", group:"operations", reads:["claims","policies","policyholders","claim_events"], writes:["claims","claim_events"], domains:["claims","policies","customers","documents"], capabilities:["read","create","update","delete"] },
  { id:"reclamations", label:"Reclamaciones", group:"operations", reads:["claims","claim_events"], writes:["claims","claim_events"], domains:["claims","reclamations"], capabilities:["read","review"] },
  { id:"documents", label:"Documentos", group:"operations", reads:["documents","claims","policies","policyholders","insurance-private"], writes:["documents","insurance-private"], domains:["documents","policies","claims","customers"], capabilities:["read","upload","delete"] },
  { id:"applications", label:"Solicitudes", group:"operations", reads:["insurance_applications","insurance_products","policyholders"], writes:["insurance_applications"], domains:["applications","products","customers","policies"], capabilities:["read","create","review"] },
  { id:"renewals", label:"Renovaciones", group:"operations", reads:["policies"], domains:["policies","billing"], capabilities:["read","track"] },
  { id:"premium_billing", label:"Cobros y pagos", group:"operations", reads:["insurance_premium_receivables","insurance_premium_payments","policies"], writes:["insurance_premium_receivables","insurance_premium_payments"], domains:["billing","policies","customers"], capabilities:["read","create","update","record_payment"] },
  { id:"policyholders", label:"Asegurados", group:"operations", reads:["policyholders","policies"], writes:["policyholders"], domains:["customers","policies","claims","documents"], capabilities:["read","create","update","delete"] },
  { id:"risks_assets", label:"Riesgos y activos", group:"operations", reads:["insurance_assets","insurance_risk_assessments","policies","policyholders","branches"], writes:["insurance_assets","insurance_risk_assessments"], domains:["assets","risks","policies","customers","branches"], capabilities:["read","create","update","delete","assess"] },
  { id:"branches", label:"Sucursales", group:"operations", reads:["branches"], writes:["branches"], domains:["branches","organization"], capabilities:["read","create","update","delete"] },
  { id:"sla", label:"SLA y rendimiento", group:"control", reads:["claims","insurance_applications"], domains:["claims","applications","operations"], capabilities:["read","measure"] },
  { id:"reports", label:"Reportes", group:"control", reads:["policies","claims","insurance_applications","policyholders"], domains:["portfolio","policies","claims","applications","customers","billing"], capabilities:["read","export"] },
  { id:"audit", label:"Auditoría", group:"control", reads:["audit_logs","profiles"], domains:["governance","all"], capabilities:["read","export"] }
];

const DOMAIN_LINKS = [
  { domain:"customers", tables:["policyholders"], connected:["policies","applications","claims","documents","billing","assets"] },
  { domain:"products", tables:["insurance_products"], connected:["applications","policies","dashboard","intelligence"] },
  { domain:"policies", tables:["policies"], connected:["customers","products","claims","documents","renewals","billing","assets","reports","intelligence"] },
  { domain:"claims", tables:["claims","claim_events"], connected:["policies","customers","documents","reclamations","sla","reports","intelligence"] },
  { domain:"applications", tables:["insurance_applications"], connected:["customers","products","policies","sla","reports","intelligence"] },
  { domain:"billing", tables:["insurance_premium_receivables","insurance_premium_payments"], connected:["policies","customers","renewals","reports","intelligence","pri_ai"] },
  { domain:"assets", tables:["insurance_assets"], connected:["policies","customers","risks","intelligence"] },
  { domain:"risks", tables:["insurance_risk_assessments"], connected:["assets","policies","intelligence","pri_ai"] },
  { domain:"branches", tables:["branches"], connected:["assets","organization"] },
  { domain:"documents", tables:["documents","insurance-private"], connected:["policies","claims","customers"] },
  { domain:"governance", tables:["audit_logs","organization_memberships","profiles"], connected:["all"] }
];

const listeners = new Set();
const recentEvents = [];
const visited = new Map();
let activeContext = { moduleId:null, organizationId:null, userId:null, role:null, activatedAt:null };

function emitPriCoreEvent(type, payload = {}) {
  const event = Object.freeze({ type, payload, organizationId:activeContext.organizationId, moduleId:activeContext.moduleId, at:new Date().toISOString() });
  recentEvents.push(event);
  if (recentEvents.length > 100) recentEvents.shift();
  listeners.forEach(listener => { try { listener(event); } catch (error) { console.error("PRI_CORE_LISTENER_ERROR", error); } });
  return event;
}

export function subscribePriCore(listener) {
  if (typeof listener !== "function") return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function activatePriCoreModule(moduleId, context = {}) {
  const module = MODULES.find(item => item.id === moduleId);
  if (!module) return null;
  activeContext = {
    moduleId,
    organizationId:context.organizationId || null,
    userId:context.userId || null,
    role:context.role || null,
    activatedAt:new Date().toISOString()
  };
  const key = activeContext.organizationId || "session";
  const history = visited.get(key) || [];
  visited.set(key, [moduleId, ...history.filter(id => id !== moduleId)].slice(0, MODULES.length));
  emitPriCoreEvent("core.module.activated", { moduleId, label:module.label, domains:module.domains });
  return module;
}

export function publishPriCoreChange(domain, action, entity = {}) {
  const knownDomain = DOMAIN_LINKS.some(item => item.domain === domain);
  if (!knownDomain) throw new Error("Dominio no registrado en PRI Core: " + domain);
  return emitPriCoreEvent("core.data.changed", { domain, action, entity });
}

const TABLE_DOMAINS = {
  policies:"policies", claims:"claims", claim_events:"claims",
  insurance_applications:"applications", insurance_products:"products",
  policyholders:"customers", insurance_assets:"assets",
  insurance_risk_assessments:"risks", branches:"branches",
  documents:"documents", insurance_premium_receivables:"billing",
  insurance_premium_payments:"billing", audit_logs:"governance"
};

export function connectPriCoreRealtime(supabase, organizationId) {
  if (!supabase || !organizationId || typeof supabase.channel !== "function") return () => {};
  const channel = supabase.channel("pri-core-org-" + organizationId);
  for (const [table,domain] of Object.entries(TABLE_DOMAINS)) {
    channel.on("postgres_changes", {
      event:"*", schema:"public", table,
      filter:"organization_id=eq." + organizationId
    }, payload => {
      const action = String(payload.eventType || "change").toLowerCase();
      const record = payload.new || payload.old || {};
      emitPriCoreEvent("core.data.changed", {
        domain, action, table,
        entity: { id:record.id || null },
        changedAt:new Date().toISOString()
      });
    });
  }
  channel.subscribe(status => {
    emitPriCoreEvent("core.realtime.status", { status });
  });
  return () => { try { supabase.removeChannel(channel); } catch {} };
}

export function getPriCoreContext() {
  return {
    active:{...activeContext},
    visitedModuleIds:[...(visited.get(activeContext.organizationId || "session") || [])],
    recentEvents:recentEvents.slice(-20)
  };
}

export function getPriCoreModule(moduleId) {
  return MODULES.find(item => item.id === moduleId) || null;
}

export function getPriCoreModules() {
  return MODULES.map(item => ({ ...item, reads:[...item.reads], writes:[...(item.writes || [])], domains:[...item.domains], capabilities:[...item.capabilities] }));
}

export function getPriCoreConnections(domain) {
  return DOMAIN_LINKS.filter(item => !domain || item.domain === domain).map(item => ({ ...item, tables:[...item.tables], connected:[...item.connected] }));
}

export function getPriCoreSnapshot() {
  const key = activeContext.organizationId || "session";
  return {
    active: { ...activeContext },
    modules: getPriCoreModules(),
    connections: getPriCoreConnections(),
    visitedModuleIds: [...(visited.get(key) || [])],
    recentEvents: recentEvents.slice(-20)
  };
}
