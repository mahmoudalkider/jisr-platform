import { useEffect, useMemo, useState } from "react";
import {
  Search, BriefcaseBusiness, GraduationCap, MapPin, Clock3, ExternalLink,
  Bookmark, BookmarkCheck, Menu, X, LogIn, LogOut, UserRound, ShieldCheck,
  RefreshCw, Globe2, Laptop, Building2, SlidersHorizontal, ArrowLeft,
  CheckCircle2, AlertCircle
} from "lucide-react";
import { supabase, hasSupabase } from "./lib/supabase";
import { demoOpportunities } from "./data/demo";
import type { Opportunity } from "./types";

type Profile = { id: string; full_name: string | null; role: string };

const modeLabel: Record<string, string> = {
  remote: "عن بُعد", onsite: "حضوري", hybrid: "هجين", unspecified: "غير محدد"
};

function App() {
  const [items, setItems] = useState<Opportunity[]>(demoOpportunities);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [mode, setMode] = useState("all");
  const [country, setCountry] = useState("all");
  const [saved, setSaved] = useState<string[]>([]);
  const [user, setUser] = useState<any>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "saved">("all");
  const [adminForm, setAdminForm] = useState({
    title: "", organization: "", opportunity_type: "job", work_mode: "remote",
    country: "السودان", description: "", source_url: "", apply_url: ""
  });
  const [adminMessage, setAdminMessage] = useState("");

  async function loadOpportunities() {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase.from("opportunities")
      .select("*").eq("status", "published")
      .order("published_at", { ascending: false }).limit(200);
    if (!error && data) setItems(data as Opportunity[]);
    setLoading(false);
  }

  async function loadProfile(currentUser: any) {
    if (!supabase || !currentUser) { setProfile(null); return; }
    const { data } = await supabase.from("profiles").select("id,full_name,role")
      .eq("id", currentUser.id).maybeSingle();
    setProfile(data as Profile | null);
  }

  useEffect(() => {
    loadOpportunities();
    if (!supabase) return;
    supabase.auth.getSession().then(async ({ data }) => {
      setUser(data.session?.user ?? null);
      await loadProfile(data.session?.user);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setTimeout(() => loadProfile(session?.user), 0);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  const countries = useMemo(() => {
    return [...new Set(items.map(x => x.country).filter(Boolean) as string[])].sort();
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter(item => {
      const text = `${item.title} ${item.organization} ${item.description ?? ""} ${item.country ?? ""}`.toLowerCase();
      const matchesQuery = text.includes(query.toLowerCase());
      const matchesType = type === "all" || item.opportunity_type === type;
      const matchesMode = mode === "all" || item.work_mode === mode;
      const matchesCountry = country === "all" || item.country === country;
      const matchesSaved = activeTab !== "saved" || saved.includes(item.id);
      return matchesQuery && matchesType && matchesMode && matchesCountry && matchesSaved;
    });
  }, [items, query, type, mode, country, activeTab, saved]);

  async function toggleSaved(id: string) {
    if (!user || !supabase) {
      setAuthMessage("سجّل الدخول لحفظ الفرص في حسابك.");
      setAuthOpen(true);
      return;
    }
    const exists = saved.includes(id);
    if (exists) {
      await supabase.from("saved_opportunities").delete().eq("user_id", user.id).eq("opportunity_id", id);
      setSaved(prev => prev.filter(x => x !== id));
    } else {
      const { error } = await supabase.from("saved_opportunities").insert({ user_id: user.id, opportunity_id: id });
      if (!error) setSaved(prev => [...prev, id]);
    }
  }

  useEffect(() => {
    if (!user || !supabase) { setSaved([]); return; }
    supabase.from("saved_opportunities").select("opportunity_id").eq("user_id", user.id)
      .then(({ data }) => setSaved((data ?? []).map((x: any) => x.opportunity_id)));
  }, [user]);

  async function submitAuth(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) { setAuthMessage("أضف إعدادات Supabase في ملف .env.local أولاً."); return; }
    setAuthMessage("جارٍ التنفيذ...");
    if (authMode === "signup") {
      const { error } = await supabase.auth.signUp({
        email, password, options: { data: { full_name: fullName } }
      });
      setAuthMessage(error ? error.message : "تم إنشاء الحساب. تحقق من بريدك إذا كان تأكيد البريد مفعلاً.");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setAuthMessage(error ? error.message : "تم تسجيل الدخول.");
      if (!error) setAuthOpen(false);
    }
  }

  async function addOpportunity(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !isAdmin) return;
    setAdminMessage("جارٍ حفظ الإعلان...");
    const payload = {
      ...adminForm,
      source_name: "إضافة إدارية",
      published_at: new Date().toISOString(),
      status: "published",
      verified_at: new Date().toISOString(),
      verification_note: "أضيف يدوياً بواسطة مشرف المنصة؛ يجب التأكد من صحة المصدر قبل النشر."
    };
    const { error } = await supabase.from("opportunities").insert(payload);
    if (error) setAdminMessage("تعذر الحفظ: " + error.message);
    else {
      setAdminMessage("تمت إضافة الفرصة. تأكد من أن الإعلان حقيقي والرابط رسمي.");
      setAdminForm({ title: "", organization: "", opportunity_type: "job", work_mode: "remote", country: "السودان", description: "", source_url: "", apply_url: "" });
      loadOpportunities();
    }
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
  }

  const isAdmin = profile?.role === "admin";

  return (
    <div className="min-h-screen">
      <header className="topbar">
        <div className="container nav-wrap">
          <a className="brand" href="#"><span className="brand-mark">ج</span><span>جِسر<small>JISR</small></span></a>
          <nav className={mobileMenu ? "nav-links open" : "nav-links"}>
            <a href="#opportunities" onClick={() => setMobileMenu(false)}>استكشف الفرص</a>
            <a href="#how" onClick={() => setMobileMenu(false)}>كيف تعمل المنصة؟</a>
            <a href="#about" onClick={() => setMobileMenu(false)}>عن جسر</a>
          </nav>
          <div className="nav-actions">
            {user ? <>
              <span className="user-chip"><UserRound size={16}/>{profile?.full_name || user.email}</span>
              {isAdmin && <span className="admin-chip"><ShieldCheck size={14}/> مشرف</span>}
              <button className="btn btn-outline btn-small" onClick={signOut}><LogOut size={15}/> خروج</button>
            </> : <button className="btn btn-primary btn-small" onClick={() => {setAuthOpen(true); setAuthMode("login");}}><LogIn size={16}/> دخول / حساب جديد</button>}
            <button className="mobile-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="القائمة">{mobileMenu ? <X/> : <Menu/>}</button>
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="hero-glow"></div>
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow"><span className="pulse"></span> فرص مهنية من مصادر متعددة</div>
              <h1>خطوتك القادمة<br/><em>تبدأ من جِسر</em></h1>
              <p>اكتشف فرص العمل والتدريب في السودان وحول العالم. ابحث، قارن، وتواصل مع الجهة المعلنة من مكان واحد.</p>
              <div className="hero-buttons">
                <a href="#opportunities" className="btn btn-accent">اكتشف الفرص <ArrowLeft size={17}/></a>
                <a href="#how" className="btn btn-ghost">كيف تعمل جسر؟</a>
              </div>
              <div className="hero-note"><ShieldCheck size={16}/> روابط التقديم تقود إلى المصدر الأصلي للإعلان</div>
            </div>
            <div className="hero-visual">
              <div className="orbit orbit-one"></div><div className="orbit orbit-two"></div>
              <div className="hero-card main-float">
                <div className="mini-head"><span className="mini-dot"></span> فرص مناسبة لك <span className="live-tag">مباشر</span></div>
                <div className="mini-opportunity"><div className="mini-icon blue"><Laptop/></div><div><b>تدريب تطوير ويب</b><small>عن بُعد · تدريب</small></div><span className="mini-match">مطابقة</span></div>
                <div className="mini-opportunity"><div className="mini-icon green"><Building2/></div><div><b>مساعد دعم تقني</b><small>حضوري · السودان</small></div></div>
                <div className="mini-footer"><span>مصادر متعددة</span><span><CheckCircle2 size={14}/> روابط أصلية</span></div>
              </div>
              <div className="floating-badge badge-top"><Globe2/> فرص محلية ودولية</div>
              <div className="floating-badge badge-bottom"><RefreshCw/> تحديث دوري للفرص</div>
            </div>
          </div>
        </section>

        <section className="stats container">
          <div><strong>{items.length}</strong><span>فرصة معروضة</span></div>
          <div><strong>2</strong><span>نوع من الفرص</span></div>
          <div><strong>3</strong><span>أنماط عمل</span></div>
          <div><strong>24/7</strong><span>استكشاف المنصة</span></div>
        </section>

        <section id="opportunities" className="section container">
          <div className="section-heading">
            <div><span className="section-kicker">اكتشف مستقبلك</span><h2>الفرص المتاحة</h2><p>ابحث عن وظيفة أو تدريب يناسب مهاراتك وطموحك.</p></div>
            <button className="btn btn-outline" onClick={loadOpportunities} disabled={loading}><RefreshCw size={16} className={loading ? "spin" : ""}/> تحديث القائمة</button>
          </div>
          {!hasSupabase && <div className="notice"><AlertCircle size={18}/> أنت تشاهد بيانات توضيحية. اربط Supabase لعرض الفرص الحقيقية وتفعيل الحسابات.</div>}
          {isAdmin && <div className="admin-panel">
            <h3><ShieldCheck size={18}/> لوحة المشرف: إضافة فرصة</h3>
            <form onSubmit={addOpportunity} className="admin-form">
              <input required placeholder="عنوان الفرصة" value={adminForm.title} onChange={e => setAdminForm({...adminForm,title:e.target.value})}/>
              <input required placeholder="اسم الشركة أو الجهة" value={adminForm.organization} onChange={e => setAdminForm({...adminForm,organization:e.target.value})}/>
              <select value={adminForm.opportunity_type} onChange={e => setAdminForm({...adminForm,opportunity_type:e.target.value})}><option value="job">وظيفة</option><option value="internship">تدريب</option></select>
              <select value={adminForm.work_mode} onChange={e => setAdminForm({...adminForm,work_mode:e.target.value})}><option value="remote">عن بُعد</option><option value="onsite">حضوري</option><option value="hybrid">هجين</option><option value="unspecified">غير محدد</option></select>
              <input placeholder="الدولة / المدينة" value={adminForm.country} onChange={e => setAdminForm({...adminForm,country:e.target.value})}/>
              <input required type="url" placeholder="رابط الإعلان الأصلي" value={adminForm.source_url} onChange={e => setAdminForm({...adminForm,source_url:e.target.value})}/>
              <input type="url" placeholder="رابط التقديم (اختياري)" value={adminForm.apply_url} onChange={e => setAdminForm({...adminForm,apply_url:e.target.value})}/>
              <textarea placeholder="وصف مختصر" value={adminForm.description} onChange={e => setAdminForm({...adminForm,description:e.target.value})}/>
              <button className="btn btn-primary" type="submit">إضافة الفرصة</button>
            </form>
            {adminMessage && <p className="admin-message">{adminMessage}</p>}
            <p className="admin-warning">لا تضف إعلاناً إلا بعد مراجعة المصدر والرابط والشروط. الإضافة اليدوية تسجل كمضافة بواسطة المشرف.</p>
          </div>}
          <div className="filters">
            <div className="search-box"><Search size={19}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="ابحث بالمسمى أو الشركة أو المهارة..."/></div>
            <select value={type} onChange={e => setType(e.target.value)}><option value="all">كل الفرص</option><option value="job">وظائف</option><option value="internship">تدريب</option></select>
            <select value={mode} onChange={e => setMode(e.target.value)}><option value="all">كل أنماط العمل</option><option value="remote">عن بُعد</option><option value="onsite">حضوري</option><option value="hybrid">هجين</option></select>
            <select value={country} onChange={e => setCountry(e.target.value)}><option value="all">كل الدول</option>{countries.map(c => <option key={c}>{c}</option>)}</select>
          </div>
          <div className="tabs"><button className={activeTab === "all" ? "active" : ""} onClick={() => setActiveTab("all")}>كل الفرص</button><button className={activeTab === "saved" ? "active" : ""} onClick={() => setActiveTab("saved")}>المحفوظة ({saved.length})</button><span><SlidersHorizontal size={15}/> {filtered.length} نتيجة</span></div>
          <div className="opportunity-grid">
            {filtered.map(item => <OpportunityCard key={item.id} item={item} saved={saved.includes(item.id)} onSave={() => toggleSaved(item.id)}/>)}
          </div>
          {filtered.length === 0 && <div className="empty"><BriefcaseBusiness size={34}/><b>لا توجد فرص مطابقة</b><span>جرّب تغيير كلمات البحث أو الفلاتر.</span></div>}
          <p className="source-disclaimer">يتم توجيه المتقدم إلى رابط الجهة أو المصدر الأصلي. يجب مراجعة الشروط والأهلية قبل إرسال أي بيانات شخصية.</p>
        </section>

        <section id="how" className="how-section">
          <div className="container">
            <div className="section-heading centered"><div><span className="section-kicker">بخطوات بسيطة</span><h2>كيف تعمل جِسر؟</h2><p>من اكتشاف الفرصة إلى الوصول إلى الجهة المعلنة.</p></div></div>
            <div className="steps">
              <div className="step"><span>01</span><Search/><h3>ابحث واكتشف</h3><p>استخدم الفلاتر للعثور على وظائف وتدريبات تناسبك.</p></div>
              <div className="step"><span>02</span><ShieldCheck/><h3>تحقق من التفاصيل</h3><p>راجع المصدر والشروط والموقع وآخر موعد للتقديم.</p></div>
              <div className="step"><span>03</span><ExternalLink/><h3>تواصل وقدّم</h3><p>انتقل إلى الموقع الرسمي أو وسيلة التواصل المنشورة.</p></div>
            </div>
          </div>
        </section>

        <section id="about" className="about-section container">
          <div><span className="section-kicker">لماذا جسر؟</span><h2>فرص أكثر، بحث أسهل،<br/><em>وصول أوضح.</em></h2><p>تجمع جسر إعلانات الوظائف والتدريب من مصادر متعددة في واجهة واحدة، مع الاحتفاظ بروابط الجهات الأصلية وتوضيح نوع الفرصة ومكانها.</p></div>
          <div className="about-points"><div><CheckCircle2/> تجميع الفرص من مصادر متعددة</div><div><CheckCircle2/> فلاتر للبلد ونمط العمل ونوع الفرصة</div><div><CheckCircle2/> روابط تقديم مباشرة للمصدر</div><div><CheckCircle2/> حفظ الفرص ومتابعتها بحسابك</div></div>
        </section>
      </main>

      <footer><div className="container footer-inner"><a className="brand footer-brand" href="#"><span className="brand-mark">ج</span><span>جِسر<small>JISR</small></span></a><span>© {new Date().getFullYear()} جسر – منصة الفرص المهنية.</span><span>تحقق دائماً من الإعلان قبل التقديم.</span></div></footer>

      {authOpen && <div className="modal-backdrop" onClick={() => setAuthOpen(false)}><div className="modal" onClick={e => e.stopPropagation()}>
        <button className="modal-close" onClick={() => setAuthOpen(false)}><X/></button>
        <div className="modal-logo">ج</div><h2>{authMode === "login" ? "مرحباً بعودتك" : "أنشئ حسابك في جسر"}</h2><p>احفظ الفرص وتابع ما يهمك.</p>
        <form onSubmit={submitAuth}>
          {authMode === "signup" && <label>الاسم الكامل<input required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="اسمك"/></label>}
          <label>البريد الإلكتروني<input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com"/></label>
          <label>كلمة المرور<input required minLength={6} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="6 أحرف على الأقل"/></label>
          <button className="btn btn-primary full" type="submit">{authMode === "login" ? "تسجيل الدخول" : "إنشاء الحساب"}</button>
        </form>
        {authMessage && <div className="auth-message">{authMessage}</div>}
        <button className="switch-auth" onClick={() => {setAuthMode(authMode === "login" ? "signup" : "login");setAuthMessage("");}}>{authMode === "login" ? "ليس لديك حساب؟ أنشئ حساباً" : "لديك حساب؟ سجّل الدخول"}</button>
      </div></div>}
    </div>
  );
}

function OpportunityCard({ item, saved, onSave }: { item: Opportunity; saved: boolean; onSave: () => void }) {
  const isDemo = item.id.startsWith("demo-");
  return <article className="op-card">
    <div className="card-top"><span className={item.opportunity_type === "job" ? "type-pill job" : "type-pill internship"}>{item.opportunity_type === "job" ? "وظيفة" : "تدريب"}</span><button className="save-btn" onClick={onSave} title="حفظ الفرصة">{saved ? <BookmarkCheck/> : <Bookmark/>}</button></div>
    <h3>{item.title}</h3><div className="org"><Building2 size={15}/>{item.organization}</div>
    <p className="description">{item.description || "راجع تفاصيل الفرصة لدى الجهة المعلنة."}</p>
    <div className="meta">
      <span><Globe2 size={14}/>{item.country || "الدولة غير محددة"}</span>
      <span><Laptop size={14}/>{modeLabel[item.work_mode] || "غير محدد"}</span>
      {item.experience_level && <span><GraduationCap size={14}/>{item.experience_level}</span>}
    </div>
    <div className="card-bottom"><span className="source"><ShieldCheck size={14}/>{isDemo ? "بيانات توضيحية" : item.source_name}</span>
      {isDemo ? <span className="demo-label">مثال فقط</span> : <a className="apply-link" href={item.apply_url || item.source_url} target="_blank" rel="noopener noreferrer">تفاصيل / تقديم <ExternalLink size={14}/></a>}
    </div>
  </article>;
}

export default App;
