import { useEffect, useRef, useState } from 'react';
import api from './api';
import { Ic, SP } from './icons';
import { fmt, inM } from './util';

export default function Messages({ user, matches, room, setRoom }) {
  const rooms = matches.filter((m) => inM(m, user));
  const cur = rooms.find((m) => m._id === room) || rooms[0];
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
    const load = () => api.get(`/matches/${cur._id}/messages`).then((r) => { if (on) { setMsgs(r.data); setStatus(''); } }).catch(() => on && setStatus('Chat unavailable. Retrying…'));
    setMsgs([]); load();
    const i = setInterval(load, 4000);
    return () => { on = false; clearInterval(i); };
  }, [cur?._id]);

  useEffect(() => { if (end.current) end.current.scrollTop = end.current.scrollHeight; }, [msgs]);

  const send = async () => {
    const text = txt.trim();
    if (!text || sending) return;
    setSending(true);
    setFailed(false);
    try {
      const { data } = await api.post('/matches/' + cur._id + '/messages', { text });
      if (active.current === cur._id) {
        setTxt('');
        setMsgs(list => list.some(m => m._id === data._id) ? list : [...list, data]);
      }
    } catch {
      if (active.current === cur._id) setFailed(true);
    } finally { setSending(false); }
  };

  if (!cur) return <div className="empty glass">Join or host a match to unlock its group chat.</div>;
  return (
    <div className="chat">
      <div className="glass rooms">
        {rooms.map((r) => (
          <button type="button" key={r._id} className={'room' + (r._id === cur._id ? ' on' : '')} onClick={() => setRoom(r._id)}>
            <Ic n={SP[r.sport] || 'target'} s={16} /> <b>{r.title}</b><div className="meta">{r.players.length} players</div>
          </button>
        ))}
      </div>
      <div className="glass pane">
        <div className="row" style={{ padding: 12, borderBottom: '1px solid var(--bd)' }}>
          <b><Ic n={SP[cur.sport] || 'target'} s={16} /> {cur.title}</b><span className="meta">{fmt(cur.time)}</span>
        </div>
        <div className="msgs" ref={end}>
          {msgs.map((x) => (
            <div key={x._id} className={'m' + (x.user._id === user.id ? ' me' : '')}><small>{x.user.name}</small>{x.text}</div>
          ))}
          {status && <p role="status">{status}</p>}
          {!status && !msgs.length && <div className="empty">Say hi to your teammates.</div>}
        </div>
        {failed && <p role="alert">Message not sent. Try again.</p>}
        <div className="send">
          <input disabled={sending} aria-label="Message" maxLength={1000} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Type a message…" onKeyDown={(e) => e.key === 'Enter' && send()} />
          <button className="btn" disabled={sending} onClick={send}>Send</button>
        </div>
      </div>
    </div>
  );
}
