import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  Activity, Bell, Building2, CalendarDays, Check, ChevronDown, Download, Ellipsis,
  Filter, LayoutGrid, Menu, Plus, Search, Settings2, ShieldCheck, Sparkles,
  Users, X, RefreshCw, Trash2, Pencil
} from "lucide-react";
import { api } from "./api";
import type { Employee } from "./types";

const getInitials = (name: string) => 
  name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

const PALETTE = ["mint", "lilac", "peach", "blue", "yellow"];
const DATE_FORMATTER = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });

function App() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All teams");
  const [modal, setModal] = useState<"create" | "edit" | null>(null);
  const [selected, setSelected] = useState<Employee | null>(null);
  const [mobileNav, setMobileNav] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await api.employees();
      setEmployees(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach the API");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadEmployees(); }, [loadEmployees]);

  const teams = useMemo(() => 
    ["All teams", ...Array.from(new Set(employees.map(e => e.department).filter(Boolean) as string[])).sort()], 
    [employees]
  );

  const filtered = useMemo(() => 
    employees.filter((employee) => {
      const fullName = `${employee.firstName} ${employee.lastName}`.toLowerCase();
      const searchString = `${fullName} ${employee.email} ${employee.position || ""} ${employee.department || ""}`.toLowerCase();
      const matchesQuery = searchString.includes(query.toLowerCase());
      const matchesDept = department === "All teams" || employee.department === department;
      return matchesQuery && matchesDept;
    }), 
    [employees, query, department]
  );

  const departmentCount = new Set(employees.map(e => e.department).filter(Boolean)).size;
  
  const recentCount = employees.filter(e => {
    if (!e.hireDate) return false;
    const hired = new Date(e.hireDate);
    return Date.now() - hired.getTime() < 1000 * 60 * 60 * 24 * 30;
  }).length;

  async function saveEmployee(data: Partial<Employee>) {
    setSaving(true);
    try {
      if (modal === "edit" && selected) await api.updateEmployee(selected.id, data);
      else await api.createEmployee(data);
      setModal(null);
      setSelected(null);
      setNotice(modal === "edit" ? "Profile updated successfully." : "New teammate added.");
      await loadEmployees();
      window.setTimeout(() => setNotice(""), 3200);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save employee");
    } finally { 
      setSaving(false); 
    }
  }

  async function removeEmployee(employee: Employee) {
    if (!window.confirm(`Remove ${employee.firstName} ${employee.lastName} from the directory?`)) return;
    try {
      await api.deleteEmployee(employee.id);
      setNotice("Employee removed.");
      await loadEmployees();
      window.setTimeout(() => setNotice(""), 3200);
    } catch (err) { 
      setError(err instanceof Error ? err.message : "Unable to remove employee"); 
    }
  }

  function exportCsv() {
    const headers = ["ID", "First name", "Last name", "Email", "Position", "Department", "Hire date"];
    const rows = filtered.map(e => [e.id, e.firstName, e.lastName, e.email, e.position || "", e.department || "", e.hireDate || ""]);
    const csv = [headers, ...rows].map(row => row.map(v => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = "beacon-people-directory.csv";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><span /></div>
          <span>beacon</span>
          <span className="brand-beta">WORKSPACE</span>
        </div>
        
        <div className="workspace-switch">
          <div className="workspace-avatar">IC</div>
          <div><strong>Beacon Confection</strong><small>Workspace</small></div>
          <ChevronDown size={15} />
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav className="nav-list">
          <a className="nav-item active" href="#directory">
            <Users size={17}/><span>People directory</span><span className="nav-count">{employees.length}</span>
          </a>
          <a className="nav-item" href="#teams">
            <Building2 size={17}/><span>Teams & departments</span>
          </a>
          <a className="nav-item" href="#activity">
            <Activity size={17}/><span>Activity</span><span className="nav-dot" />
          </a>
        </nav>

        <div className="nav-label nav-label-spaced">MANAGE</div>
        <nav className="nav-list">
          <a className="nav-item" href="#insights">
            <LayoutGrid size={17}/><span>Insights</span>
          </a>
          <a className="nav-item" href="#settings">
            <Settings2 size={17}/><span>Settings</span>
          </a>
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><Sparkles size={16}/></div>
            <strong>A little help?</strong>
            <p>Find your way around Beacon and make the most of your workspace.</p>
            <a href="mailto:support@beacon.example">Visit help centre <span>↗</span></a>
          </div>
          <div className="profile">
            <div className="profile-avatar">AD</div>
            <div className="profile-copy">
              <strong>Admin</strong><small>Workspace owner</small>
            </div>
            <Ellipsis size={19}/>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle navigation">
            <Menu size={19}/>
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span><span className="crumb-slash">/</span><strong>People directory</strong>
          </div>
          <div className="top-actions">
            <div className="search-global"><Search size={15}/><span>Quick search</span><kbd>⌘ K</kbd></div>
            <button className="icon-button" aria-label="Notifications"><Bell size={18}/><i /></button>
            <div className="top-avatar">AD</div>
          </div>
        </header>

        <div className="content">
          <div className="eyebrow">
            <span className="eyebrow-line" /> PEOPLE & CULTURE <span className="eyebrow-muted">/ OVERVIEW</span>
          </div>
          
          <section className="page-heading">
            <div>
              <h1>People, <em>at a glance.</em></h1>
              <p>A little more connected. A little more human. Your team, all in one place.</p>
            </div>
            <div className="heading-actions">
              <button className="button button-quiet" onClick={exportCsv}>
                <Download size={16}/> Export
              </button>
              <button className="button button-primary" onClick={() => {setSelected(null);setModal("create");}}>
                <Plus size={17}/> Add teammate
              </button>
            </div>
          </section>

          {error && (
            <div className="alert">
              <span>{error}</span>
              <button onClick={loadEmployees}>Try again</button>
              <button className="alert-close" onClick={() => setError("")}><X size={15}/></button>
            </div>
          )}
          
          {notice && <div className="toast"><Check size={16}/>{notice}</div>}

          <section className="welcome-banner">
            <div className="welcome-copy">
              <div className="welcome-kicker"><Sparkles size={14}/> YOUR WORKSPACE, IN SYNC</div>
              <h2>Good things happen<br/>when people <em>connect.</em></h2>
              <p>Keep the details close, so your team can focus on the work that matters.</p>
            </div>
            <div className="banner-art" aria-hidden="true">
              <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
              <div className="art-sun"/>
              <div className="art-card art-card-back"><span className="art-dot"/><span/><span/></div>
              <div className="art-card art-card-front">
                <div className="art-people"><i/><i/><i/><i/></div>
                <strong>Better, together.</strong>
                <small>Every person makes a difference.</small>
              </div>
              <div className="art-star star-one">✳</div><div className="art-star star-two">✳</div>
            </div>
            <div className="banner-index">01 <span>/</span> 03</div>
          </section>

          <section className="stats-grid">
            <StatCard icon={<Users size={17}/>} label="Total teammates" value={loading ? "—" : employees.length.toString()} detail="Across your workspace" tone="sage" />
            <StatCard icon={<Building2 size={17}/>} label="Active departments" value={loading ? "—" : departmentCount.toString()} detail="Teams represented" tone="lavender" />
            <StatCard icon={<CalendarDays size={17}/>} label="New this month" value={loading ? "—" : recentCount.toString()} detail="Based on hire date" tone="peach" />
            <StatCard icon={<ShieldCheck size={17}/>} label="Directory status" value={error ? "Offline" : loading ? "Checking" : "Connected"} detail={error ? "API unavailable" : "Live data connection"} tone="blue" status={!error && !loading} />
          </section>

          <section className="directory-section" id="directory">
            <div className="section-heading">
              <div>
                <div className="section-overline">THE PEOPLE BEHIND THE WORK</div>
                <h2>Your people <span>directory</span></h2>
                <p>Get to know the people who make it all happen.</p>
              </div>
              <div className="updated-label">
                <span className={`live-indicator ${error ? "offline" : ""}`}/>
                {error ? "Connection unavailable" : "Live directory"} 
                <span className="updated-divider">·</span> 
                <button onClick={loadEmployees} aria-label="Refresh directory"><RefreshCw size={13}/></button>
              </div>
            </div>

            <div className="table-toolbar">
              <div className="table-search">
                <Search size={16}/>
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search people, roles, teams..." />
              </div>
              <div className="toolbar-right">
                <label className="filter-select">
                  <Filter size={15}/>
                  <select value={department} onChange={e => setDepartment(e.target.value)}>
                    {teams.map(team => <option key={team}>{team}</option>)}
                  </select>
                  <ChevronDown size={14}/>
                </label>
                <button className="button button-outline" onClick={() => {setSelected(null);setModal("create");}}>
                  <Plus size={15}/> Add person
                </button>
              </div>
            </div>

            <div className="people-table-wrap">
              <table className="people-table">
                <thead>
                  <tr>
                    <th>TEAMMATE</th><th>ROLE</th><th>DEPARTMENT</th><th>START DATE</th><th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} className="table-state"><span className="spinner"/> Loading your people...</td></tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="table-state">
                        <div className="empty-icon"><Users size={21}/></div>
                        <strong>{error ? "We couldn't load your directory" : employees.length === 0 ? "Your directory is ready" : "No people found"}</strong>
                        <span>{error ? "Check that the API and database are running." : employees.length === 0 ? "Add your first teammate to start building your workspace." : "Try a different search or department filter."}</span>
                        {!error && employees.length === 0 && (
                          <button className="button button-primary empty-cta" onClick={() => setModal("create")}>
                            <Plus size={15}/> Add first teammate
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filtered.map((employee, index) => (
                      <tr key={employee.id}>
                        <td>
                          <div className="person-cell">
                            <div className={`person-avatar ${PALETTE[index % PALETTE.length]}`}>
                              {getInitials(`${employee.firstName} ${employee.lastName}`)}
                            </div>
                            <div>
                              <strong>{employee.firstName} {employee.lastName}</strong>
                              <span>{employee.email}</span>
                            </div>
                          </div>
                        </td>
                        <td><span className="role-text">{employee.position || "—"}</span></td>
                        <td>{employee.department ? <span className="department-pill">{employee.department}</span> : <span className="muted-dash">—</span>}</td>
                        <td><span className="date-cell">{employee.hireDate ? DATE_FORMATTER.format(new Date(employee.hireDate)) : "—"}</span></td>
                        <td>
                          <div className="row-actions">
                            <button title="Edit teammate" onClick={() => {setSelected(employee);setModal("edit");}}><Pencil size={14}/></button>
                            <button title="Remove teammate" onClick={() => void removeEmployee(employee)}><Trash2 size={14}/></button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            
            <div className="table-footer">
              <span>Showing <strong>{filtered.length}</strong> of <strong>{employees.length}</strong> teammates</span>
              <span>Made for the people who make it happen <span className="footer-heart">♥</span></span>
            </div>
          </section>

          <footer className="page-footer">
            <span>© 2026 Beacon Workspace</span>
            <span>
              <a href="#privacy">Privacy</a>
              <a href="#status">System status <i className="footer-status"/></a>
              <a href="#docs">Documentation <span>↗</span></a>
            </span>
          </footer>
        </div>
      </main>
      
      {mobileNav && <button className="mobile-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
      
      {modal && (
        <EmployeeModal 
          mode={modal} 
          employee={selected} 
          saving={saving} 
          onClose={() => setModal(null)} 
          onSave={saveEmployee}
        />
      )}
    </div>
  );
}

function StatCard({icon,label,value,detail,tone,status}:{icon:ReactNode;label:string;value:string;detail:string;tone:string;status?:boolean}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <div className={`stat-icon ${tone}`}>{icon}</div>
        {status !== undefined && (
          <span className={`status-chip ${status ? "status-ok" : "status-wait"}`}>
            <i/>{status ? "Operational" : "Pending"}
          </span>
        )}
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </div>
  );
}

function EmployeeModal({mode,employee,saving,onClose,onSave}:{mode:"create"|"edit";employee:Employee|null;saving:boolean;onClose:()=>void;onSave:(data:Partial<Employee>)=>void}) {
  const [form, setForm] = useState({
    firstName: employee?.firstName || "",
    lastName: employee?.lastName || "",
    email: employee?.email || "",
    position: employee?.position || "",
    department: employee?.department || "",
    hireDate: employee?.hireDate?.slice(0, 10) || ""
  });
  const [formError, setFormError] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) {
      setFormError("Name and email are required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setFormError("Enter a valid email address.");
      return;
    }
    setFormError("");
    onSave({
      ...form,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      position: form.position || null,
      department: form.department || null,
      hireDate: form.hireDate || null
    });
  }

  return (
    <div className="modal-backdrop" onMouseDown={e => {if(e.target===e.currentTarget)onClose();}}>
      <div className="modal">
        <div className="modal-head">
          <div>
            <div className="modal-kicker">{mode==="edit"?"PROFILE DETAILS":"GROW YOUR TEAM"}</div>
            <h2>{mode==="edit"?"Edit teammate":"Add a teammate"}</h2>
            <p>{mode==="edit"?"Keep their information up to date.":"A new face, a new perspective. Add someone to your directory."}</p>
          </div>
          <button className="icon-button" onClick={onClose}><X size={18}/></button>
        </div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <label>First name<input autoFocus value={form.firstName} onChange={e=>setForm({...form,firstName:e.target.value})} placeholder="e.g. Yuki" /></label>
            <label>Last name<input value={form.lastName} onChange={e=>setForm({...form,lastName:e.target.value})} placeholder="e.g. Tanaka" /></label>
            <label className="form-full">Work email<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} placeholder="yuki@company.com" /></label>
            <label>Job title<input value={form.position} onChange={e=>setForm({...form,position:e.target.value})} placeholder="e.g. Product designer" /></label>
            <label>Department<input value={form.department} onChange={e=>setForm({...form,department:e.target.value})} placeholder="e.g. Design" /></label>
            <label className="form-full">Start date<input type="date" value={form.hireDate} onChange={e=>setForm({...form,hireDate:e.target.value})} /></label>
          </div>
          
          {formError && <div className="form-error">{formError}</div>}
          
          <div className="modal-actions">
            <button type="button" className="button button-quiet" onClick={onClose}>Cancel</button>
            <button className="button button-primary" disabled={saving}>
              {saving?"Saving...":mode==="edit"?"Save changes":"Add teammate"} <span>→</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default App;