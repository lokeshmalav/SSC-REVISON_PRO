import React, { useState, useEffect, useMemo } from 'react';

/**
 * SSC RevisionOS - React Frontend
 * Connected to Node.js + Express + MongoDB (JWT Auth) Backend.
 * Set REACT_APP_API_URL or VITE_API_URL in your environment, or window.__API_URL__
 */
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// --- Date Helpers ---
const formatDateISO = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addDays = (dateStr, days) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatDateISO(dt);
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

const getTodayStr = () => formatDateISO(new Date());
const getTomorrowStr = () => addDays(getTodayStr(), 1);

const SUBJECT_STYLES = {
  'Quantitative Aptitude': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  'English': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  'General Awareness': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  'Reasoning': 'bg-purple-500/15 text-purple-400 border-purple-500/30',
};

const getTopicId = (t) => t._id || t.id;

export default function App() {
  // --- Auth State (JWT persisted in browser) ---
  const [token, setToken] = useState(() => localStorage.getItem('ssc_jwt_token') || '');
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('ssc_jwt_user') || 'null');
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '', examTarget: 'SSC CGL 2027' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // --- App State ---
  const [activeTab, setActiveTab] = useState('dashboard'); // dashboard | tomorrow | matrix
  const [topics, setTopics] = useState([]);
  const [tomorrowPlan, setTomorrowPlan] = useState([]);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [topicForm, setTopicForm] = useState({
    subject: 'Quantitative Aptitude',
    title: '',
    dateStudied: getTodayStr(),
    hours: 2,
  });

  const [planForm, setPlanForm] = useState({
    subject: 'Quantitative Aptitude',
    topic: '',
    timeBlock: '06:00 - 08:30',
    hours: 2,
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3200);
  };

  // Helper for authenticated API calls
  const apiFetch = async (path, options = {}) => {
    const headers = {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    };
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        handleLogout();
      }
      throw new Error(data.error || 'Request failed');
    }
    return data;
  };

  // Load student data from MongoDB when logged in
  useEffect(() => {
    if (!token || !currentUser) return;
    const loadData = async () => {
      setLoadingData(true);
      try {
        const data = await apiFetch('/api/data');
        setTopics(data.topics || []);
        setTomorrowPlan(data.tomorrowPlan || []);
      } catch (err) {
        showToast(err.message || 'Could not load data from server.', 'error');
      } finally {
        setLoadingData(false);
      }
    };
    loadData();
  }, [token, currentUser]);

  // --- Auth Handlers ---
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed');

      localStorage.setItem('ssc_jwt_token', data.token);
      localStorage.setItem('ssc_jwt_user', JSON.stringify(data.user));
      setToken(data.token);
      setCurrentUser(data.user);
      showToast(authMode === 'register' ? `Welcome, ${data.user.name}!` : `Welcome back, ${data.user.name}!`);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('ssc_jwt_token');
    localStorage.removeItem('ssc_jwt_user');
    setToken('');
    setCurrentUser(null);
    setTopics([]);
    setTomorrowPlan([]);
  };

  // --- Core 1-7-21 Logic ---
  const today = getTodayStr();

  const { day7Due, day21Due, day1Today, completedAll, streak } = useMemo(() => {
    const d7 = topics.filter((t) => !t.day7Done && t.day7Date && t.day7Date <= today);
    const d21 = topics.filter((t) => !t.day21Done && t.day21Date && t.day21Date <= today);
    const d1 = topics.filter((t) => t.dateStudied === today);
    const done = topics.filter((t) => t.day7Done && t.day21Done).length;

    const dates = new Set();
    topics.forEach((t) => {
      if (t.dateStudied) dates.add(t.dateStudied);
      if (t.day7Done && t.day7Date) dates.add(t.day7Date);
      if (t.day21Done && t.day21Date) dates.add(t.day21Date);
    });
    let s = 0;
    let check = dates.has(today) ? today : addDays(today, -1);
    while (dates.has(check)) {
      s++;
      check = addDays(check, -1);
    }
    return { day7Due: d7, day21Due: d21, day1Today: d1, completedAll: done, streak: s };
  }, [topics, today]);

  const markRevisionDone = async (id, stage) => {
    const t = topics.find((x) => getTopicId(x) === id);
    if (!t) return;
    const dueDate = stage === 'day7' ? t.day7Date : t.day21Date;
    if (dueDate && dueDate > today) {
      showToast(`Locked until ${formatDisplayDate(dueDate)}.`, 'info');
      return;
    }
    try {
      const updatedTopic = await apiFetch(`/api/topics/${id}/done`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      setTopics((prev) => prev.map((x) => (getTopicId(x) === id ? updatedTopic : x)));
      showToast(`Marked "${t.title}" (${stage === 'day7' ? 'Day 7' : 'Day 21'}) as done!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddTopic = async (e) => {
    e.preventDefault();
    if (!topicForm.title.trim()) return;
    try {
      const payload = {
        title: topicForm.title.trim(),
        subject: topicForm.subject,
        dateStudied: topicForm.dateStudied,
        hours: parseFloat(topicForm.hours) || 2,
        day7Date: addDays(topicForm.dateStudied, 6),
        day21Date: addDays(topicForm.dateStudied, 20),
      };
      const created = await apiFetch('/api/topics', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTopics((prev) => [created, ...prev]);
      setTopicForm({ ...topicForm, title: '' });
      setShowAddModal(false);
      showToast('Topic saved to cloud & scheduled for Day 7 and Day 21!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeleteTopic = async (id) => {
    try {
      await apiFetch(`/api/topics/${id}`, { method: 'DELETE' });
      setTopics((prev) => prev.filter((t) => getTopicId(t) !== id));
      showToast('Topic removed.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleAddPlan = async (e) => {
    e.preventDefault();
    if (!planForm.topic.trim()) return;
    try {
      const created = await apiFetch('/api/tomorrow', {
        method: 'POST',
        body: JSON.stringify({
          subject: planForm.subject,
          topic: planForm.topic.trim(),
          timeBlock: planForm.timeBlock.trim() || 'Flexible',
          hours: parseFloat(planForm.hours) || 2,
        }),
      });
      setTomorrowPlan((prev) => [...prev, created]);
      setPlanForm({ ...planForm, topic: '' });
      showToast("Added to Tomorrow's Plan!");
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDeletePlan = async (id) => {
    try {
      await apiFetch(`/api/tomorrow/${id}`, { method: 'DELETE' });
      setTomorrowPlan((prev) => prev.filter((x) => getTopicId(x) !== id));
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleMarkPlanStudied = async (item) => {
    try {
      const created = await apiFetch('/api/topics', {
        method: 'POST',
        body: JSON.stringify({
          title: item.topic,
          subject: item.subject,
          dateStudied: today,
          hours: item.hours,
          day7Date: addDays(today, 6),
          day21Date: addDays(today, 20),
        }),
      });
      await apiFetch(`/api/tomorrow/${getTopicId(item)}`, { method: 'DELETE' });
      setTopics((prev) => [created, ...prev]);
      setTomorrowPlan((prev) => prev.filter((p) => getTopicId(p) !== getTopicId(item)));
      showToast('Moved to your 1-7-21 cycle!');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // --- LOGIN / REGISTER SCREEN ---
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg shadow-lg shadow-indigo-500/25">
              R
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">SSC RevisionOS</h1>
              <p className="text-xs text-indigo-400 font-medium">Personal 1-7-21 Study Planner</p>
            </div>
          </div>

          <div className="flex bg-slate-800/70 p-1 rounded-xl mb-6">
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setAuthError(''); }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${authMode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Student Login
            </button>
            <button
              type="button"
              onClick={() => { setAuthMode('register'); setAuthError(''); }}
              className={`flex-1 py-2 text-xs font-semibold rounded-lg transition ${authMode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={authForm.name}
                  onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  placeholder="e.g., Rahul Sharma"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
                />
              </div>
            )}
            <div>
              <label className="block text-xs text-slate-400 mb-1">Student Email</label>
              <input
                type="email"
                required
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                placeholder="student@example.com"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Password</label>
              <input
                type="password"
                required
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                placeholder="••••••••"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
              />
            </div>
            {authMode === 'register' && (
              <div>
                <label className="block text-xs text-slate-400 mb-1">Target Exam</label>
                <select
                  value={authForm.examTarget}
                  onChange={(e) => setAuthForm({ ...authForm, examTarget: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-indigo-500"
                >
                  <option>SSC CGL 2027</option>
                  <option>SSC CHSL 2027</option>
                  <option>SSC CPO / MTS</option>
                </select>
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-xl px-3 py-2">{authError}</p>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-semibold text-sm shadow-lg shadow-indigo-500/25 transition disabled:opacity-60"
            >
              {authLoading ? 'Please wait...' : authMode === 'login' ? 'Sign In & Load My Progress' : 'Register & Start 1-7-21 Plan'}
            </button>
          </form>

          <p className="text-[11px] text-slate-500 text-center mt-5">
            Your progress is securely saved to the cloud and synced across all your devices.
          </p>
        </div>
      </div>
    );
  }

  const totalPlanHours = tomorrowPlan.reduce((s, x) => s + Number(x.hours || 0), 0);
  const planPct = Math.min(100, Math.round((totalPlanHours / 10) * 100));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-72 bg-slate-900/90 border-b lg:border-b-0 lg:border-r border-slate-800 p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-lg shadow-indigo-500/25">
              R
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">SSC RevisionOS</h1>
              <p className="text-[11px] text-indigo-400">1-7-21 Study Planner</p>
            </div>
          </div>

          <div className="bg-slate-800/60 border border-slate-700/70 rounded-2xl p-3.5 mb-5">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{currentUser.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{currentUser.email}</p>
              </div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 shrink-0">
                {streak}d streak
              </span>
            </div>
            <p className="text-[10px] text-indigo-400 mt-1.5 font-medium">{currentUser.examTarget}</p>
          </div>

          <nav className="space-y-1">
            {[
              { id: 'dashboard', label: "Today's Revision", badge: day7Due.length + day21Due.length },
              { id: 'tomorrow', label: "Tomorrow's Plan", badge: `${totalPlanHours}h` },
              { id: 'matrix', label: 'All Topics (1-7-21)' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-medium transition ${
                  activeTab === item.id
                    ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200 border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="pt-5 mt-5 border-t border-slate-800 space-y-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold transition"
          >
            + Add Topic Studied Today
          </button>
          <button
            onClick={handleLogout}
            className="w-full py-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 text-xs font-semibold transition"
          >
            Sign Out ({currentUser.name.split(' ')[0]})
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
        {loadingData ? (
          <div className="text-center py-20 text-sm text-slate-400">Loading your study plan...</div>
        ) : activeTab === 'dashboard' ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">Today's Revision</h2>
                <p className="text-xs text-slate-400">Future revisions stay locked until their exact due date.</p>
              </div>
              <span className="text-xs font-mono text-slate-400">{formatDisplayDate(today)}</span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <p className="text-xs text-slate-400">Due Today</p>
                <p className="text-2xl font-bold text-indigo-400 mt-1">{day7Due.length + day21Due.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <p className="text-xs text-slate-400">Studied Today</p>
                <p className="text-2xl font-bold mt-1">{day1Today.length}</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <p className="text-xs text-slate-400">Active Streak</p>
                <p className="text-2xl font-bold text-orange-400 mt-1">{streak}d</p>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <p className="text-xs text-slate-400">Completed Cycle</p>
                <p className="text-2xl font-bold text-emerald-400 mt-1">{completedAll}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-indigo-400 uppercase tracking-wider">Day 7 Revision</h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-400 font-semibold">{day7Due.length} due</span>
                </div>
                {day7Due.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-emerald-400">No Day 7 revisions due today!</div>
                ) : (
                  day7Due.map((t) => (
                    <div key={getTopicId(t)} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SUBJECT_STYLES[t.subject]}`}>{t.subject}</span>
                        <h4 className="text-sm font-bold mt-1 truncate">{t.title}</h4>
                        <p className="text-[11px] text-slate-400">Due: {formatDisplayDate(t.day7Date)}</p>
                      </div>
                      <button
                        onClick={() => markRevisionDone(getTopicId(t), 'day7')}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                      >
                        Mark Done
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-purple-400 uppercase tracking-wider">Day 21 Revision</h3>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-400 font-semibold">{day21Due.length} due</span>
                </div>
                {day21Due.length === 0 ? (
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-emerald-400">No Day 21 revisions due today!</div>
                ) : (
                  day21Due.map((t) => (
                    <div key={getTopicId(t)} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SUBJECT_STYLES[t.subject]}`}>{t.subject}</span>
                        <h4 className="text-sm font-bold mt-1 truncate">{t.title}</h4>
                        <p className="text-[11px] text-slate-400">Due: {formatDisplayDate(t.day21Date)}</p>
                      </div>
                      <button
                        onClick={() => markRevisionDone(getTopicId(t), 'day21')}
                        className="shrink-0 px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
                      >
                        Mark Done
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'tomorrow' ? (
          <div className="space-y-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">Tomorrow's Plan</h2>
                <p className="text-xs text-slate-400">Target Date: {formatDisplayDate(getTomorrowStr())}</p>
              </div>
              <div className="w-full sm:w-56">
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="font-semibold">{totalPlanHours}h planned</span>
                  <span className="text-indigo-400 font-semibold">{planPct}% of 10h</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all" style={{ width: `${planPct}%` }} />
                </div>
              </div>
            </div>

            <form onSubmit={handleAddPlan} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-slate-400 mb-1">Subject</label>
                <select
                  value={planForm.subject}
                  onChange={(e) => setPlanForm({ ...planForm, subject: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                >
                  <option>Quantitative Aptitude</option>
                  <option>English</option>
                  <option>General Awareness</option>
                  <option>Reasoning</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] text-slate-400 mb-1">Topic</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Geometry Theorems"
                  value={planForm.topic}
                  onChange={(e) => setPlanForm({ ...planForm, topic: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 mb-1">Time Slot</label>
                <input
                  type="text"
                  value={planForm.timeBlock}
                  onChange={(e) => setPlanForm({ ...planForm, timeBlock: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-[11px] text-slate-400 mb-1">Hrs</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={planForm.hours}
                  onChange={(e) => setPlanForm({ ...planForm, hours: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <button type="submit" className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold">
                  + Add
                </button>
              </div>
            </form>

            <div className="space-y-3">
              {tomorrowPlan.map((p) => (
                <div key={getTopicId(p)} className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SUBJECT_STYLES[p.subject]}`}>{p.subject}</span>
                    <span className="ml-2 text-xs font-mono text-slate-400">{p.timeBlock} • {p.hours}h</span>
                    <h4 className="text-sm font-semibold mt-1">{p.topic}</h4>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleMarkPlanStudied(p)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                    >
                      Mark Studied
                    </button>
                    <button
                      onClick={() => handleDeletePlan(getTopicId(p))}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 text-xs"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-800/70 text-[11px] uppercase text-slate-400">
                    <th className="py-3 px-4">Subject & Topic</th>
                    <th className="py-3 px-4">Day 1</th>
                    <th className="py-3 px-4">Day 7 Revise</th>
                    <th className="py-3 px-4">Day 21 Revise</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 text-sm">
                  {topics.map((t) => {
                    const tid = getTopicId(t);
                    const d7Open = t.day7Date && t.day7Date <= today;
                    const d21Open = t.day21Date && t.day21Date <= today;
                    return (
                      <tr key={tid} className="hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <div className="font-semibold">{t.title}</div>
                          <span className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SUBJECT_STYLES[t.subject]}`}>{t.subject}</span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono">{formatDisplayDate(t.dateStudied)}</td>
                        <td className="py-3 px-4 text-xs">
                          {t.day7Done ? (
                            <span className="text-emerald-400 font-semibold">Done</span>
                          ) : d7Open ? (
                            <button onClick={() => markRevisionDone(tid, 'day7')} className="text-indigo-400 hover:underline font-mono">
                              {formatDisplayDate(t.day7Date)} • Mark Done
                            </button>
                          ) : (
                            <span className="text-slate-500 font-mono">{formatDisplayDate(t.day7Date)} • Upcoming</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          {t.day21Done ? (
                            <span className="text-emerald-400 font-semibold">Done</span>
                          ) : d21Open ? (
                            <button onClick={() => markRevisionDone(tid, 'day21')} className="text-purple-400 hover:underline font-mono">
                              {formatDisplayDate(t.day21Date)} • Mark Done
                            </button>
                          ) : (
                            <span className="text-slate-500 font-mono">{formatDisplayDate(t.day21Date)} • Upcoming</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button onClick={() => handleDeleteTopic(tid)} className="text-slate-400 hover:text-rose-400 text-xs">Delete</button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* Add Topic Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold">Add Topic Studied Today</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-white">✕</button>
            </div>
            <form onSubmit={handleAddTopic} className="space-y-3">
              <select
                value={topicForm.subject}
                onChange={(e) => setTopicForm({ ...topicForm, subject: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
              >
                <option>Quantitative Aptitude</option>
                <option>English</option>
                <option>General Awareness</option>
                <option>Reasoning</option>
              </select>
              <input
                type="text"
                required
                placeholder="Topic Title (e.g., Mensuration 3D)"
                value={topicForm.title}
                onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={topicForm.dateStudied}
                  onChange={(e) => setTopicForm({ ...topicForm, dateStudied: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  value={topicForm.hours}
                  onChange={(e) => setTopicForm({ ...topicForm, hours: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold">Cancel</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">Save Topic</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 border px-5 py-2.5 rounded-xl shadow-2xl text-xs font-medium ${
          toast.type === 'error'
            ? 'bg-rose-950 border-rose-500/40 text-rose-300'
            : 'bg-slate-900 border-indigo-500/40 text-indigo-300'
        }`}>
          {toast.msg}
        </div>
      )}
    </div>
  );
}
