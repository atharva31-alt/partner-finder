import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import api from './api';
import { Ic } from './icons';
import { inM } from './util';
import Wallpaper from './Wallpaper';
import Auth from './Auth';
const Dashboard = lazy(() => import('./Dashboard'));
const Discover = lazy(() => import('./Discover'));
const MatchesHub = lazy(() => import('./MatchesHub'));
const Messages = lazy(() => import('./Inbox'));
const ProfilePage = lazy(() => import('./ProfilePage'));
const MatchModal = lazy(() => import('./MatchModal'));
const Bot = lazy(() => import('./Bot'));
import Brand from './Brand';
import Avatar from './Avatar';

// id, icon, label, hash routes that belong to it
const NAV = [
  ['dashboard', 'home', 'Dashboard', ['dashboard']],
  ['discover', 'compass', 'Discover', ['discover']],
  ['joined', 'target', 'Matches', ['matches', 'create', 'hosted', 'joined']],
  ['messages', 'chat', 'Messages', ['messages']],
  ['profile', 'user', 'My Profile', ['profile']],
];

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(() => !sessionStorage.getItem('pf_token'));
  const [matches, setMatches] = useState([]);
  const [view, setView] = useState(() => location.hash.slice(1) || 'dashboard');
  const [openId, setOpenId] = useState(null);
  const [room, setRoom] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [np, setNp] = useState(false);
  const [lead, setLead] = useState(30);
  const [bot, setBot] = useState(false);
  const seen = useRef({});
  const prevMine = useRef(null); // matches I was in at the last refresh
  const quiet = useRef(new Set()); // matches I cancelled myself (no 'cancelled' alert needed)

  const toast = useCallback((m) => {
    const id = Math.random();
    setToasts((t) => [...t, { id, m }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2800);
  }, []);

  const notify = useCallback(
    (title, body, mid) => {
      setNotifs((n) => [{ t: Date.now(), x: `${title} — ${body}`, mid, r: false }, ...n].slice(0, 30));
      toast(`${title} — ${body}`);
      try {
        if (Notification.permission === 'granted') new Notification(title, { body });
      } catch {}
    },
    [toast],
  );

  // restore session
  useEffect(() => {
    if (!sessionStorage.getItem('pf_token')) return setReady(true);
    api
      .get('/auth/me')
      .then((r) => setUser(r.data.user))
      .catch((e) => {
        if ([401, 404].includes(e.response?.status)) sessionStorage.removeItem('pf_token');
      })
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    document.body.classList.toggle('in', !!user);
  }, [user]);
  useEffect(() => {
    const h = () => {
      setView(location.hash.slice(1) || 'dashboard');
      scrollTo({ top: 0 });
    };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
  }, []);

  const [matchStatus, setMatchStatus] = useState('Loading matches…');
  const load = useCallback(async () => {
    try {
      const games = [];
      let page;
      do {
        page = (await api.get('/matches', { params: { before: games.at(-1)?._id, limit: 100 } })).data;
        games.push(...page);
      } while (page.length === 100);
      setMatches(games);
      setMatchStatus('');
    } catch {
      setMatchStatus('Could not refresh matches. Retrying automatically.');
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    load();
    const i = setInterval(load, 20000);
    return () => clearInterval(i);
  }, [user, load]);

  // match reminders
  useEffect(() => {
    if (!user) return;
    const check = () => {
      const n = Date.now();
      matches.forEach((m) => {
        const t = new Date(m.time).getTime(),
          k = m._id + '_' + lead;
        if (inM(m, user) && t > n && t - n <= lead * 60000 && !seen.current[k]) {
          seen.current[k] = 1;
          notify(
            'Match reminder',
            `${m.title} starts in ${Math.max(1, Math.round((t - n) / 6e4))} min at ${m.venue}`,
            m._id,
          );
        }
      });
    };
    check();
    const i = setInterval(check, 15000);
    return () => clearInterval(i);
  }, [matches, user, lead, notify]);

  // Keep notifications in sync with reality: remove reminders for matches that were cancelled,
  // expired, or that I left, and tell me when a host cancels a match I had joined.
  useEffect(() => {
    if (!user) {
      prevMine.current = null;
      return;
    }
    const ids = new Set(matches.map((m) => m._id));
    setNotifs((n) => {
      const keep = n.filter((x) => !x.mid || matches.some((m) => m._id === x.mid && inM(m, user)));
      return keep.length === n.length ? n : keep;
    });
    if (prevMine.current) {
      prevMine.current.forEach((m) => {
        if (!ids.has(m._id) && new Date(m.time) > Date.now() && !quiet.current.has(m._id)) {
          notify('Match cancelled', `${m.title} was cancelled by the host`);
        }
      });
    }
    prevMine.current = matches.filter((m) => inM(m, user));
  }, [matches, user, notify]);

  // close the notification panel when clicking anywhere else, or pressing Escape
  useEffect(() => {
    if (!np) return;
    const outside = (e) => {
      if (!e.target.closest('#np, .bellbtn')) setNp(false);
    };
    const esc = (e) => {
      if (e.key === 'Escape') setNp(false);
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [np]);

  const forget = (id) => {
    setNotifs((n) => n.filter((x) => x.mid !== id));
    Object.keys(seen.current).forEach((k) => {
      if (k.startsWith(id + '_')) delete seen.current[k];
    });
  };

  const act = async (type, id) => {
    if (type === 'delete') quiet.current.add(id);
    try {
      if (type === 'delete') await api.delete('/matches/' + id);
      else await api.post(`/matches/${id}/${type}`);
      if (type !== 'join') forget(id);
      await load();
      toast({ join: 'You joined the match', leave: 'You left the match', delete: 'Match cancelled' }[type]);
      if (type === 'delete') setOpenId(null);
    } catch (e) {
      quiet.current.delete(id);
      toast(e.response?.data?.message || 'Action failed');
    }
  };
  const goChat = (id) => {
    setRoom(id);
    setOpenId(null);
    location.hash = 'messages';
  };
  const onAuth = ({ token, user }) => {
    sessionStorage.setItem('pf_token', token);
    setUser(user);
    location.hash = 'dashboard';
    toast('Welcome, ' + user.name);
  };
  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      toast('Signed out here. Other sessions may still be active.');
    }
    sessionStorage.removeItem('pf_token');
    location.reload();
  };
  const [inbox, setInbox] = useState([]);
  const [inboxError, setInboxError] = useState(false);
  const knownRooms = useRef(null);
  const inboxRequest = useRef(0);
  const forgetPlayer = id => {
    inboxRequest.current++;
    setInbox(list => list.filter(room => room.player !== id));
  };
  const refresh = useCallback(async () => {
    const request = ++inboxRequest.current;
    try {
      const { data } = await api.get('/social/inbox');
      if (request !== inboxRequest.current) return;
      if (knownRooms.current)
        for (const room of data) {
          if (!knownRooms.current.has(room.id)) notify('New connection', room.name + ' can now message you');
        }
      knownRooms.current = new Set(data.map((r) => r.id));
      setInbox(data);
      setInboxError(false);
    } catch {
      if (request === inboxRequest.current) setInboxError(true);
    }
  }, [notify]);
  useEffect(() => {
    if (!user) return;
    refresh();
    const timer = setInterval(refresh, 6000);
    return () => clearInterval(timer);
  }, [user, refresh, view]);
  const save = async (id, saved) => {
    try {
      setUser((await api.post('/social/' + id + '/save', { saved })).data);
      toast(saved ? 'Game saved' : 'Removed from saved games');
    } catch {
      toast('Could not update saved games');
    }
  };
  const askPerm = () => {
    try {
      Notification.requestPermission().then((p) =>
        toast(p === 'granted' ? 'Browser alerts on' : 'Permission not granted'),
      );
    } catch {
      toast('Not supported in this browser');
    }
  };
  const unread = notifs.filter((x) => !x.r).length + inbox.reduce((n, x) => n + (x.unread || 0), 0);
  const toggleNp = () => {
    setNp((o) => !o);
    setNotifs((n) => n.map((x) => ({ ...x, r: true })));
  };
  const home = (e) => {
    e.preventDefault();
    location.hash = 'dashboard';
    scrollTo({ top: 0, behavior: 'smooth' });
  };

  const common = { save, user, matches, act, setOpen: setOpenId, goChat };
  const current = NAV.find((n) => n[3].includes(view)) || NAV[0];
  const route = current[3].includes(view) ? view : 'dashboard';
  const modalMatch = matches.find((m) => m._id === openId);

  return (
    <>
      <Wallpaper />
      {ready && !user && <Auth onAuth={onAuth} />}
      {ready && user && (
        <div className="app">
          <aside className="side">
            <Brand href="#dashboard" onClick={home} />
            {NAV.map(([id, icon, label]) => (
              <a key={id} href={'#' + id} className={'sl' + (id === current[0] ? ' on' : '')}>
                <Ic n={icon} s={20} /> {label}
              </a>
            ))}
            <div className="sp" />
            <a className="uchip" href="#profile">
              <Avatar u={user} size={38} />
              <span>@{user.username}</span>
            </a>
            <button className="btn g" onClick={logout}>
              <Ic n="logout" s={18} /> Logout
            </button>
          </aside>

          <main className="main">
            {matchStatus && <p role="status">{matchStatus}</p>}
            <div className="mtop">
              <Brand href="#dashboard" onClick={home} />
              <span style={{ marginLeft: 'auto' }} />
              <button className="ib" aria-label="Sports guide" onClick={() => setBot(!bot)}>
                <Ic n="bot" />
              </button>
              <button className="ib bellbtn" aria-label="Notifications" onClick={toggleNp}>
                <Ic n="bell" s={19} />
                {unread > 0 && <span className="dot">{unread}</span>}
              </button>
            </div>
            <Suspense fallback={<p role="status">Loading…</p>}>
            {route === 'dashboard' && <Dashboard {...common} inbox={inbox} />}
            {route === 'discover' && <Discover toast={toast} forgetPlayer={forgetPlayer} />}
            {['matches', 'create', 'hosted', 'joined'].includes(route) && (
              <MatchesHub
                tab={route === 'matches' ? 'joined' : route}
                common={common}
                reload={load}
                toast={toast}
              />
            )}
            {inboxError && <p role="status">Inbox unavailable. Retrying…</p>}
            {route === 'messages' && (
              <Messages
                inbox={inbox}
                refresh={refresh}
                user={user}
                matches={matches}
                room={room}
                setRoom={setRoom}
              />
            )}
            {route === 'profile' && (
              <ProfilePage user={user} setUser={setUser} toast={toast} logout={logout} />
            )}
            </Suspense>
          </main>

          <nav className="bnav" aria-label="Main">
            {NAV.map(([id, icon, label]) => (
              <a key={id} href={'#' + id} className={id === current[0] ? 'on' : ''}>
                <Ic n={icon} s={22} />
                {id === 'dashboard' ? 'Home' : id === 'messages' ? 'Chat' : label.replace('My ', '')}
              </a>
            ))}
          </nav>
        </div>
      )}
      {user && np && (
        <div id="np" className={'glass' + (np ? ' open' : '')}>
          <b>Reminders &amp; alerts</b>
          <label>Remind me before match</label>
          <select
            value={lead}
            onChange={(e) => {
              setLead(+e.target.value);
              toast('Reminder set to ' + e.target.value + ' min');
            }}
          >
            {[10, 30, 60, 120].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
          <button className="btn g" style={{ margin: '10px 0', width: '100%' }} onClick={askPerm}>
            Enable browser notifications
          </button>
          {notifs.length > 0 && (
            <button
              className="btn g"
              style={{ marginBottom: 10, width: '100%' }}
              onClick={() => setNotifs([])}
            >
              Clear all
            </button>
          )}
          {inbox
            .filter((x) => x.unread)
            .map((x) => (
              <a
                className="n"
                key={x.id}
                onClick={() => {
                  setRoom(null);
                  setNp(false);
                }}
                href="#messages"
              >
                {x.name} · {x.unread} unread
              </a>
            ))}
          {notifs.map((n, i) => (
            <div className="n" key={i}>
              {n.x}
              <br />
              <small className="meta">{new Date(n.t).toLocaleTimeString()}</small>
            </div>
          ))}
          {!notifs.length && !unread && (
            <p className="meta">No notifications yet. Join a match to get reminders.</p>
          )}
        </div>
      )}
      <div id="toasts" role="status">
        {toasts.map((t) => (
          <div className="t" key={t.id}>
            <Ic n="bell" s={16} /> {t.m}
          </div>
        ))}
      </div>
      {user && (
        <Suspense fallback={null}><MatchModal m={modalMatch} user={user} act={act} close={() => setOpenId(null)} goChat={goChat} /></Suspense>
      )}
      {user && <Suspense fallback={null}><Bot open={bot} setOpen={setBot} user={user} /></Suspense>}
      {import.meta.env.PROD && (import.meta.env.VITE_VERCEL_ENV === 'production' ||
        window.location.hostname === 'partner-finder-chi.vercel.app') && <Analytics />}
    </>
  );
}
