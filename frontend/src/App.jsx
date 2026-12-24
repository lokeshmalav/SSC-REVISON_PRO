import React, { useState, useEffect } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const show = (s) => (s ? toDate(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—');
const idOf = (t) => t._id || t.id;

const SUBJECTS = {
  'Quantitative Aptitude': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  English: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'General Awareness': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  Reasoning: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
};
const STAGES = [['day7', 'Day 7'], ['day21', 'Day 21']];

const card = 'bg-slate-900 border border-slate-800 rounded-2xl';
const input = 'w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm';
const btn = 'px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-60';

const Badge = ({ subject }) => (
  <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SUBJECTS[subject]}`}>{subject}</span>
);
const SubjectSelect = ({ value, onChange }) => (
  <select className={input} value={value} onChange={onChange}>
    {Object.keys(SUBJECTS).map((s) => <option key={s}>{s}</option>)}
  </select>
);
const Stat = ({ label, value, note }) => (
  <div className={`${card} p-4`}>
    <p className="text-xs text-slate-400">{label}</p>
    <p className="text-2xl font-bold mt-1">{value}</p>
    {note && <p className="text-xs text-slate-400">{note}</p>}
  </div>
);

function StatsView({ topics, today }) {
  const [mode, setMode] = useState('week');
  const t = toDate(today);
  const y = t.getFullYear(), m = t.getMonth(), d = t.getDate();
  const weekday = (t.getDay() + 6) % 7;
  const week = mode === 'week';
  const current = week ? [addDays(today, -weekday), today] : [iso(new Date(y, m, 1)), today];
  const previous = week
    ? [addDays(today, -weekday - 7), addDays(today, -7)]
    : [iso(new Date(y, m - 1, 1)), iso(new Date(y, m - 1, Math.min(d, new Date(y, m, 0).getDate())))];

  const stats = ([from, to]) => {
    const within = (x) => x && x >= from && x <= to;
    const studied = topics.filter((p) => within(p.dateStudied));
    const revisions = topics.flatMap((p) => STAGES.filter(([k]) => within(p[`${k}Date`])).map(([k]) => p[`${k}Done`]));
    const done = revisions.filter(Boolean).length;
    return {
      studied, done, due: revisions.length,
      hours: studied.reduce((s, p) => s + Number(p.hours || 0), 0),
      rate: revisions.length ? Math.round((done / revisions.length) * 100) : null,
    };
  };
  const now = stats(current), before = stats(previous);
  const pct = (r) => (r === null ? '—' : `${r}%`);

  return (
    <div className="space-y-5">
      <h2 className="text-2xl font-bold">Statistics</h2>
      <div className="flex gap-2">
        {[['week', 'Weekly'], ['month', 'Monthly']].map(([id, label]) => (
          <button key={id} onClick={() => setMode(id)} className={`px-4 py-2 rounded-xl text-sm font-semibold ${mode === id ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Stat label="Topics studied" value={now.studied.length} note={`Last ${mode}: ${before.studied.length}`} />
        <Stat label="Study hours" value={now.hours} note={`Last ${mode}: ${before.hours}`} />
        <Stat label="Success rate" value={pct(now.rate)} note={`Last ${mode}: ${pct(before.rate)}`} />
      </div>
      <p className="text-sm text-slate-400">Revisions done: {now.done} of {now.due} due</p>
      <div className={`${card} p-4 space-y-2`}>
        <h3 className="font-bold text-sm">Topics by subject</h3>
        {Object.keys(SUBJECTS).map((s) => (
          <div key={s} className="flex justify-between text-sm">
            <span>{s}</span><span>{now.studied.filter((p) => p.subject === s).length}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const today = iso(new Date());
  const [token, setToken] = useState(() => localStorage.getItem('ssc_jwt_token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ssc_jwt_user') || 'null'); } catch { return null; }
  });
  const [authMode, setAuthMode] = useState('login');
  const [auth, setAuth] = useState({ name: '', email: '', password: '', examTarget: 'SSC CGL 2027' });
  const [authError, setAuthError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('dashboard');
  const [topics, setTopics] = useState([]);
  const [plan, setPlan] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(false);
  const [topicForm, setTopicForm] = useState({ subject: 'Quantitative Aptitude', title: '', dateStudied: today, hours: 2 });
  const [planForm, setPlanForm] = useState({ subject: 'Quantitative Aptitude', topic: '', timeBlock: '06:00 - 08:30', hours: 2 });

  const notify = (msg, type) => { setToast({ msg, type }); setTimeout(() => setToast(null), 3200); };

  const logout = () => {
    localStorage.removeItem('ssc_jwt_token');
    localStorage.removeItem('ssc_jwt_user');
    setToken(''); setUser(null); setTopics([]); setPlan([]);
  };

  const api = async (path, method = 'GET', body) => {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401 && token) logout();
      throw new Error(data.error || 'Request failed');
    }
    return data;
  };

  const run = async (fn) => { try { await fn(); } catch (e) { notify(e.message, 'error'); } };

  useEffect(() => {
    if (!token || !user) return;
    setLoading(true);
    run(async () => {
      const data = await api('/api/data');
      setTopics(data.topics || []);
      setPlan(data.tomorrowPlan || []);
    }).finally(() => setLoading(false));
  }, [token, user]);

  const submitAuth = async (e) => {
    e.preventDefault();
    setAuthError(''); setBusy(true);
    try {
      const data = await api(`/api/auth/${authMode}`, 'POST', auth);
      localStorage.setItem('ssc_jwt_token', data.token);
      localStorage.setItem('ssc_jwt_user', JSON.stringify(data.user));
      setToken(data.token); setUser(data.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const createTopic = async (title, subject, dateStudied, hours) => {
    const created = await api('/api/topics', 'POST', {
      title, subject, dateStudied, hours: parseFloat(hours) || 2,
      day7Date: addDays(dateStudied, 6), day21Date: addDays(dateStudied, 20),
    });
    setTopics((prev) => [created, ...prev]);
  };

  const markDone = (t, stage) => run(async () => {
    const updated = await api(`/api/topics/${idOf(t)}/done`, 'PATCH', { stage });
    setTopics((prev) => prev.map((x) => (idOf(x) === idOf(t) ? updated : x)));
    notify('Revision marked done');
  });

  const addTopic = (e) => {
    e.preventDefault();
    const { title, subject, dateStudied, hours } = topicForm;
    if (!title.trim()) return;
    run(async () => {
      await createTopic(title.trim(), subject, dateStudied, hours);
      setTopicForm({ ...topicForm, title: '' });
      setModal(false);
      notify('Topic saved');
    });
  };

  const deleteTopic = (id) => run(async () => {
    await api(`/api/topics/${id}`, 'DELETE');
    setTopics((prev) => prev.filter((t) => idOf(t) !== id));
  });

  const addPlan = (e) => {
    e.preventDefault();
    if (!planForm.topic.trim()) return;
    run(async () => {
      const created = await api('/api/tomorrow', 'POST', {
        ...planForm, topic: planForm.topic.trim(),
        timeBlock: planForm.timeBlock.trim() || 'Flexible', hours: parseFloat(planForm.hours) || 2,
      });
      setPlan((prev) => [...prev, created]);
      setPlanForm({ ...planForm, topic: '' });
    });
  };

  const removePlan = async (id) => {
    await api(`/api/tomorrow/${id}`, 'DELETE');
    setPlan((prev) => prev.filter((p) => idOf(p) !== id));
  };

  const studied = (p) => run(async () => {
    await createTopic(p.topic, p.subject, today, p.hours);
    await removePlan(idOf(p));
    notify('Added to your 1-7-21 cycle');
  });

  const field = (form, set, key) => ({ value: form[key], onChange: (e) => set({ ...form, [key]: e.target.value }) });

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className={`${card} w-full max-w-md p-8 space-y-4`}>
          <h1 className="text-xl font-bold">SSC RevisionOS</h1>
          <div className="flex gap-2">
            {[['login', 'Student Login'], ['register', 'Create Account']].map(([id, label]) => (
              <button key={id} onClick={() => { setAuthMode(id); setAuthError(''); }} className={`flex-1 py-2 text-xs font-semibold rounded-lg ${authMode === id ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>{label}</button>
            ))}
          </div>
          <form onSubmit={submitAuth} className="space-y-3">
            {authMode === 'register' && <input className={input} required placeholder="Full name" {...field(auth, setAuth, 'name')} />}
            <input className={input} type="email" required placeholder="Email" {...field(auth, setAuth, 'email')} />
            <input className={input} type="password" required placeholder="Password" {...field(auth, setAuth, 'password')} />
            {authMode === 'register' && (
              <select className={input} {...field(auth, setAuth, 'examTarget')}>
                <option>SSC CGL 2027</option><option>SSC CHSL 2027</option><option>SSC CPO / MTS</option>
              </select>
            )}
            {authError && <p className="text-xs text-rose-400">{authError}</p>}
            <button className={`${btn} w-full py-3`} disabled={busy}>{busy ? 'Please wait...' : authMode === 'login' ? 'Sign In' : 'Register'}</button>
          </form>
        </div>
      </div>
    );
  }

  const due = (k) => topics.filter((t) => !t[`${k}Done`] && t[`${k}Date`] && t[`${k}Date`] <= today);
  const dueCount = due('day7').length + due('day21').length;
  const planHours = plan.reduce((s, p) => s + Number(p.hours || 0), 0);

  const dates = new Set();
  topics.forEach((t) => {
    dates.add(t.dateStudied);
    STAGES.forEach(([k]) => t[`${k}Done`] && dates.add(t[`${k}Date`]));
  });
  let streak = 0;
  for (let day = dates.has(today) ? today : addDays(today, -1); dates.has(day); day = addDays(day, -1)) streak++;

  const tabs = [
    ['dashboard', "Today's Revision", dueCount],
    ['tomorrow', "Tomorrow's Plan", `${planHours}h`],
    ['matrix', 'All Topics (1-7-21)'],
    ['stats', 'Statistics'],
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      <aside className="w-full lg:w-72 bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-800 p-5 space-y-4">
        <h1 className="font-bold">SSC RevisionOS</h1>
        <div className="bg-slate-800/60 rounded-2xl p-3 text-xs">
          <p className="font-bold">{user.name}</p>
          <p className="text-slate-400">{user.email}</p>
          <p className="text-indigo-400">{user.examTarget}</p>
          <p className="text-orange-400">{streak} day streak</p>
        </div>
        <nav className="space-y-1">
          {tabs.map(([id, label, badge]) => (
            <button key={id} onClick={() => setTab(id)} className={`w-full flex justify-between px-4 py-2.5 rounded-xl text-sm ${tab === id ? 'bg-indigo-500/20 text-indigo-300' : 'text-slate-400'}`}>
              <span>{label}</span><span>{badge}</span>
            </button>
          ))}
        </nav>
        <button className={`${btn} w-full`} onClick={() => setModal(true)}>+ Add Topic Studied Today</button>
        <button className="w-full py-2 rounded-xl bg-slate-800 text-xs" onClick={logout}>Sign Out</button>
      </aside>

      <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto space-y-5">
        {loading ? <p className="text-center text-slate-400">Loading your study plan...</p> : tab === 'stats' ? (
          <StatsView topics={topics} today={today} />
        ) : tab === 'dashboard' ? (
          <>
            <h2 className="text-2xl font-bold">Today's Revision <span className="text-sm text-slate-400">{show(today)}</span></h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Stat label="Due Today" value={dueCount} />
              <Stat label="Studied Today" value={topics.filter((t) => t.dateStudied === today).length} />
              <Stat label="Active Streak" value={`${streak}d`} />
              <Stat label="Completed Cycle" value={topics.filter((t) => t.day7Done && t.day21Done).length} />
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {STAGES.map(([k, label]) => (
                <div key={k} className="space-y-3">
                  <h3 className="font-bold text-indigo-400">{label} Revision ({due(k).length} due)</h3>
                  {due(k).length === 0 && <p className={`${card} p-5 text-xs text-emerald-400`}>No {label} revisions due today!</p>}
                  {due(k).map((t) => (
                    <div key={idOf(t)} className={`${card} p-4 flex items-center justify-between gap-3`}>
                      <div>
                        <Badge subject={t.subject} />
                        <h4 className="text-sm font-bold">{t.title}</h4>
                        <p className="text-xs text-slate-400">Due: {show(t[`${k}Date`])}</p>
                      </div>
                      <button className={btn} onClick={() => markDone(t, k)}>Mark Done</button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        ) : tab === 'tomorrow' ? (
          <>
            <h2 className="text-xl font-bold">Tomorrow's Plan</h2>
            <p className="text-xs text-slate-400">{show(addDays(today, 1))}: {planHours}h planned of 10h</p>
            <div className="h-2 bg-slate-800 rounded-full">
              <div className="h-2 bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, planHours * 10)}%` }} />
            </div>
            <form onSubmit={addPlan} className={`${card} p-4 grid gap-3 sm:grid-cols-5`}>
              <SubjectSelect {...field(planForm, setPlanForm, 'subject')} />
              <input className={input} required placeholder="Topic" {...field(planForm, setPlanForm, 'topic')} />
              <input className={input} placeholder="Time slot" {...field(planForm, setPlanForm, 'timeBlock')} />
              <input className={input} type="number" step="0.5" min="0.5" {...field(planForm, setPlanForm, 'hours')} />
              <button className={btn}>+ Add</button>
            </form>
            {plan.map((p) => (
              <div key={idOf(p)} className={`${card} p-4 flex items-center justify-between gap-3`}>
                <div>
                  <Badge subject={p.subject} />
                  <h4 className="text-sm font-semibold">{p.topic}</h4>
                  <p className="text-xs text-slate-400">{p.timeBlock} ({p.hours}h)</p>
                </div>
                <div className="flex gap-2">
                  <button className={btn} onClick={() => studied(p)}>Mark Studied</button>
                  <button className="text-slate-400" aria-label="Remove" onClick={() => run(() => removePlan(idOf(p)))}>✕</button>
                </div>
              </div>
            ))}
          </>
        ) : (
          <div className={`${card} overflow-x-auto`}>
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-800/70 text-xs text-slate-400">
                <tr>{['Subject & Topic', 'Day 1', 'Day 7', 'Day 21', 'Action'].map((h) => <th key={h} className="p-3">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {topics.map((t) => (
                  <tr key={idOf(t)}>
                    <td className="p-3"><p className="font-semibold">{t.title}</p><Badge subject={t.subject} /></td>
                    <td className="p-3 text-xs">{show(t.dateStudied)}</td>
                    {STAGES.map(([k]) => (
                      <td key={k} className="p-3 text-xs">
                        {t[`${k}Done`] ? <span className="text-emerald-400">Done</span>
                          : t[`${k}Date`] && t[`${k}Date`] <= today
                            ? <button className="text-indigo-400 underline" onClick={() => markDone(t, k)}>{show(t[`${k}Date`])}: Mark Done</button>
                            : <span className="text-slate-500">{show(t[`${k}Date`])}: Upcoming</span>}
                      </td>
                    ))}
                    <td className="p-3"><button className="text-xs text-slate-400 hover:text-rose-400" onClick={() => deleteTopic(idOf(t))}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <form onSubmit={addTopic} className={`${card} w-full max-w-md p-6 space-y-3`}>
            <h3 className="font-bold">Add Topic Studied</h3>
            <SubjectSelect {...field(topicForm, setTopicForm, 'subject')} />
            <input className={input} required placeholder="Topic title" {...field(topicForm, setTopicForm, 'title')} />
            <input className={input} type="date" required {...field(topicForm, setTopicForm, 'dateStudied')} />
            <input className={input} type="number" step="0.5" min="0.5" {...field(topicForm, setTopicForm, 'hours')} />
            <div className="flex justify-end gap-2">
              <button type="button" className="px-4 py-2 rounded-xl bg-slate-800 text-xs" onClick={() => setModal(false)}>Cancel</button>
              <button className={btn}>Save Topic</button>
            </div>
          </form>
        </div>
      )}

      {toast && (
        <div className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl text-xs ${toast.type === 'error' ? 'bg-rose-950 text-rose-300' : 'bg-slate-800 text-indigo-300'}`}>{toast.msg}</div>
      )}
    </div>
  );
}
