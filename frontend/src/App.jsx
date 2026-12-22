import { useState, useEffect } from 'react';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, '');
const SUBJECTS = ['Quantitative Aptitude', 'English', 'General Awareness', 'Reasoning'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const add = (s, n) => { const d = new Date(`${s}T00:00`); d.setDate(d.getDate() + n); return iso(d); };
const show = (s) => new Date(`${s}T00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const input = 'w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm';
const btn = 'rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold disabled:opacity-60';
const card = 'bg-slate-900 border border-slate-800 rounded-2xl p-4';
const stored = () => { try { return JSON.parse(localStorage.getItem('ssc_session')); } catch { return null; } };

function Form({ fields, label, onSubmit }) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.name, f.value ?? f.options?.[0] ?? '']));
  const [v, setV] = useState(blank);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    if (await onSubmit(v)) setV(blank());
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="grid sm:grid-cols-2 gap-3">
      {fields.map(({ name, title, options, value, ...rest }) => {
        const props = { className: input, value: v[name], onChange: (e) => setV({ ...v, [name]: e.target.value }) };
        return (
          <label key={name} className="text-xs text-slate-400">{title}
            {options ? <select {...props}>{options.map((o) => <option key={o}>{o}</option>)}</select>
              : <input required {...rest} {...props} />}
          </label>
        );
      })}
      <button className={`${btn} sm:col-span-2`} disabled={busy}>{busy ? 'Please wait…' : label}</button>
    </form>
  );
}

export default function App() {
  const [session, setSession] = useState(stored);
  const [register, setRegister] = useState(false);
  const [tab, setTab] = useState('Today');
  const [topics, setTopics] = useState([]);
  const [plan, setPlan] = useState([]);
  const [msg, setMsg] = useState('');
  const today = iso(new Date());

  const logout = () => { localStorage.removeItem('ssc_session'); setSession(null); setTopics([]); setPlan([]); };
  const api = async (path, method = 'GET', body) => {
    const res = await fetch(API + path, {
      method, body: body && JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', ...(session && { Authorization: `Bearer ${session.token}` }) },
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && session) logout();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  };
  const run = async (fn) => {
    setMsg('');
    try { await fn(); return true; } catch (e) { setMsg(e.message); return false; }
  };
  const load = () => run(async () => {
    const d = await api('/api/data'); setTopics(d.topics); setPlan(d.tomorrowPlan);
  });
  useEffect(() => { if (session) load(); }, [session]);

  const addTopic = (t) => run(async () => {
    const saved = await api('/api/topics', 'POST', { ...t, day7Date: add(t.dateStudied, 6), day21Date: add(t.dateStudied, 20) });
    setTopics((l) => [saved, ...l]);
  });
  const done = (t, stage) => run(async () => {
    const saved = await api(`/api/topics/${t._id}/done`, 'PATCH', { stage });
    setTopics((l) => l.map((x) => (x._id === saved._id ? saved : x)));
  });
  const remove = (path, set, id) => run(async () => {
    await api(`/api/${path}/${id}`, 'DELETE'); set((l) => l.filter((x) => x._id !== id));
  });
  const studied = async (p) => {
    if (await addTopic({ title: p.topic, subject: p.subject, hours: p.hours, dateStudied: today }))
      await remove('tomorrow', setPlan, p._id);
  };

  const shell = 'min-h-screen bg-slate-950 text-slate-100 p-4';
  const alert = msg && <p role="alert" className="text-sm text-rose-400">{msg}</p>;

  if (!session) return (
    <main className={shell}>
      <div className={`${card} max-w-md mx-auto mt-10 space-y-4`}>
        <h1 className="text-xl font-bold">SSC RevisionOS</h1>
        <Form key={String(register)} label={register ? 'Create account' : 'Sign in'}
          fields={[
            ...(register ? [{ name: 'name', title: 'Full name' }, { name: 'examTarget', title: 'Target exam', options: ['SSC CGL 2027', 'SSC CHSL 2027', 'SSC CPO / MTS'] }] : []),
            { name: 'email', title: 'Email', type: 'email' },
            { name: 'password', title: register ? 'Password (8+ characters)' : 'Password', type: 'password', minLength: register ? 8 : undefined },
          ]}
          onSubmit={(v) => run(async () => {
            const s = await api(`/api/auth/${register ? 'register' : 'login'}`, 'POST', v);
            localStorage.setItem('ssc_session', JSON.stringify(s)); setSession(s);
          })} />
        {alert}
        <button className="text-sm text-indigo-400" onClick={() => { setRegister(!register); setMsg(''); }}>
          {register ? 'I already have an account' : 'Create a new account'}
        </button>
      </div>
    </main>
  );

  const due = [7, 21].flatMap((n) => topics.filter((t) => !t[`day${n}Done`] && t[`day${n}Date`] <= today).map((t) => ({ t, n })));
  const dates = new Set(topics.flatMap((t) => [t.dateStudied, t.day7Done && t.day7Date, t.day21Done && t.day21Date]));
  let streak = 0;
  for (let d = dates.has(today) ? today : add(today, -1); dates.has(d); d = add(d, -1)) streak++;
  const hours = plan.reduce((s, p) => s + Number(p.hours || 0), 0);
  const topicFields = [
    { name: 'subject', title: 'Subject', options: SUBJECTS },
    { name: 'title', title: 'Topic studied' },
    { name: 'dateStudied', title: 'Date studied', type: 'date', value: today, max: today },
    { name: 'hours', title: 'Hours', type: 'number', min: 0.5, step: 0.5, value: 2 },
  ];

  return (
    <main className={shell}>
      <div className="max-w-3xl mx-auto space-y-4">
        <header className="flex justify-between items-center gap-3">
          <div>
            <h1 className="text-xl font-bold">SSC RevisionOS</h1>
            <p className="text-xs text-slate-400">{session.user.name}, {session.user.examTarget}. Streak: {streak} days</p>
          </div>
          <button className="text-sm text-slate-400" onClick={logout}>Sign out</button>
        </header>
        <nav className="flex gap-2">
          {['Today', 'Tomorrow', 'All topics'].map((x) => (
            <button key={x} onClick={() => setTab(x)} className={tab === x ? btn : 'px-4 py-2 text-sm text-slate-400'}>{x}</button>
          ))}
        </nav>
        {alert}

        {tab === 'Today' && <>
          <div className={card}><Form label="Save topic" fields={topicFields} onSubmit={addTopic} /></div>
          <h2 className="font-bold">Due for revision ({due.length})</h2>
          {due.length === 0 && <p className="text-sm text-slate-400">Nothing is due today.</p>}
          {due.map(({ t, n }) => (
            <div key={t._id + n} className={`${card} flex justify-between items-center gap-3`}>
              <div><b>{t.title}</b><p className="text-xs text-slate-400">{t.subject}. Day {n}, due {show(t[`day${n}Date`])}</p></div>
              <button className={btn} onClick={() => done(t, `day${n}`)}>Mark done</button>
            </div>
          ))}
        </>}

        {tab === 'Tomorrow' && <>
          <p className="text-sm text-slate-400">{hours} of 10 hours planned for {show(add(today, 1))}</p>
          <div className={card}>
            <Form label="Add to plan" fields={[
              { name: 'subject', title: 'Subject', options: SUBJECTS },
              { name: 'topic', title: 'Topic' },
              { name: 'timeBlock', title: 'Time slot', value: '06:00 - 08:30' },
              { name: 'hours', title: 'Hours', type: 'number', min: 0.5, step: 0.5, value: 2 },
            ]} onSubmit={(v) => run(async () => { const p = await api('/api/tomorrow', 'POST', v); setPlan((l) => [...l, p]); })} />
          </div>
          {plan.map((p) => (
            <div key={p._id} className={`${card} flex flex-wrap justify-between items-center gap-3`}>
              <div><b>{p.topic}</b><p className="text-xs text-slate-400">{p.subject}, {p.timeBlock}, {p.hours}h</p></div>
              <div className="flex gap-3">
                <button className={btn} onClick={() => studied(p)}>Mark studied</button>
                <button className="text-sm text-slate-400" onClick={() => remove('tomorrow', setPlan, p._id)}>Delete</button>
              </div>
            </div>
          ))}
        </>}

        {tab === 'All topics' && topics.map((t) => (
          <div key={t._id} className={`${card} flex justify-between gap-3`}>
            <div>
              <b>{t.title}</b>
              <p className="text-xs text-slate-400">{t.subject}, studied {show(t.dateStudied)}</p>
              <p className="text-xs">Day 7: {t.day7Done ? 'done' : show(t.day7Date)}. Day 21: {t.day21Done ? 'done' : show(t.day21Date)}</p>
            </div>
            <button className="text-sm text-slate-400" onClick={() => remove('topics', setTopics, t._id)}>Delete</button>
          </div>
        ))}
      </div>
    </main>
  );
}
