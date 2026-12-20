import { useEffect, useRef, useState } from 'react';
import api from './api';
import { Ic, SP } from './icons';
import { fmt } from './util';

export default function Messages({ user, room, setRoom }) {
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let stopped = false,
      timer;
    async function load() {
      try {
        const all = [];
        let page;
        do {
          page = (await api.get('/matches/rooms', { params: { before: all.at(-1)?._id } })).data;
          if (stopped) return;
          all.push(...page);
        } while (page.length === 100);
        setRooms(all);
        setError(false);
      } catch {
        if (!stopped) setError(true);
      }
      if (!stopped) timer = setTimeout(load, 20000);
    }
    load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);
  if (error) return <p role="status">Game chats unavailable. Retrying…</p>;
  if (!rooms) return <p role="status">Loading game chats…</p>;
  const cur = rooms.find((m) => m._id === room) || (room === 'groups' && rooms[0]);
  if (!cur && rooms.length)
    return (
      <button className="btn" onClick={() => setRoom('groups')}>
        Chat unavailable. Show my games
      </button>
    );
  return <GameChat key={cur?._id} {...{ user, rooms, cur, setRoom }} />;
}

function GameChat({ user, rooms, cur, setRoom }) {
  const [msgs, setMsgs] = useState([]);
  const [txt, setTxt] = useState('');
  const [status, setStatus] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef();
  const end = useRef();

  useEffect(() => {
    active.current = cur?._id;
    setTxt('');
    setFailed(false);
    setStatus('Loading chat…');
    if (!cur) return;
    let on = true;
    const load = () =>
      api
        .get(`/matches/${cur._id}/messages`)
        .then((r) => {
          if (on) {
            setMsgs(r.data);
            setStatus('');
          }
        })
        .catch((e) => {
          if (!on) return;
          if ([403, 404].includes(e.response?.status)) {
            setMsgs([]);
            active.current = null;
            setStatus('No longer a participant.');
          } else setStatus('Chat unavailable. Retrying…');
        });
    setMsgs([]);
    load();
    const i = setInterval(load, 4000);
    return () => {
      on = false;
      clearInterval(i);
    };
  }, [cur?._id]);

  useEffect(() => {
    if (end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [msgs]);

  const send = async () => {
    const text = txt.trim();
    if (!text || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const { data } = await api.post('/matches/' + cur._id + '/messages', { text });
      if (active.current === cur._id) {
        setTxt('');
        setMsgs((list) => (list.some((m) => m._id === data._id) ? list : [...list, data]));
      }
    } catch {
      if (active.current === cur._id) setFailed(true);
    } finally {
      setSending(false);
    }
  };

  if (!cur) return <div className="empty glass">Join or host a match to unlock its group chat.</div>;
  return (
    <div className="chat">
      <div className="glass rooms">
        {rooms.map((r) => (
          <button
            type="button"
            key={r._id}
            className={'room' + (r._id === cur._id ? ' on' : '')}
            onClick={() => setRoom(r._id)}
          >
            <Ic n={SP[r.sport] || 'target'} s={16} /> <b>{r.title}</b>
            <div className="meta">
              {r.count} {r.count === 1 ? 'player' : 'players'}
            </div>
          </button>
        ))}
      </div>
      <div className="glass pane">
        <div className="row" style={{ padding: 12, borderBottom: '1px solid var(--bd)' }}>
          <b>
            <Ic n={SP[cur.sport] || 'target'} s={16} /> {cur.title}
          </b>
          <span className="meta">{fmt(cur.time)}</span>
        </div>
        <div className="msgs" ref={end}>
          {msgs.map((x) => (
            <div key={x._id} className={'m' + (x.user._id === user.id ? ' me' : '')}>
              <small>{x.user.name}</small>
              {x.text}
            </div>
          ))}
          {status && <p role="status">{status}</p>}
          {!status && !msgs.length && <div className="empty">Say hi to your teammates.</div>}
        </div>
        {failed && <p role="alert">Message not sent. Try again.</p>}
        <div className="send">
          <input
            disabled={sending || status === 'No longer a participant.'}
            aria-label="Message"
            maxLength={1000}
            value={txt}
            onChange={(e) => setTxt(e.target.value)}
            placeholder="Type a message…"
            onKeyDown={(e) => e.key === 'Enter' && send()}
          />
          <button className="btn" disabled={sending || status === 'No longer a participant.'} onClick={send}>
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
