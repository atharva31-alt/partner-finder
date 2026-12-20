import { useEffect, useRef, useState } from 'react';
import api from './api';
import Groups from './Messages';
import { fmt } from './util';

function Thread({ room, user, refresh }) {
  const [rows, setRows] = useState([]),
    [draft, setDraft] = useState(''),
    [status, setStatus] = useState('Loading messages…'),
    [more, setMore] = useState(false);
  const log = useRef(null),
    anchor = useRef(null);
  const path = '/social/' + room.id;
  function merge(batch) {
    setRows((old) => {
      const map = new Map(old.map((m) => [m.nonce + m.sender, m]));
      for (const m of batch) {
        const k = m.nonce + m.sender,
          prior = map.get(k);
        if (prior?._id && (!m._id || prior.read)) continue;
        map.set(k, m);
      }
      return [...map.values()].sort((a, b) => (a.seq ?? Infinity) - (b.seq ?? Infinity));
    });
  }
  useEffect(() => {
    let dead = false,
      timer;
    async function poll() {
      try {
        const { data } = await api.get(path + '/direct');
        if (dead) return;
        merge(data);
        setStatus('');
        if (!anchor.current) {
          setMore(data.length === 30);
          anchor.current = data[0]?._id;
        }
        if (document.visibilityState === 'visible' && data.some((m) => m.recipient === user.id && !m.read)) {
          await api.post(path + '/read', { through: data.at(-1).seq });
          refresh();
        }
      } catch (e) {
        if (dead) return;
        if (e.response?.status === 403) {
          setRows([]);
          refresh();
          setStatus('Conversation closed.');
          return;
        }
        setStatus('Connection interrupted. Retrying…');
      }
      if (!dead) timer = setTimeout(poll, 4000);
    }
    poll();
    return () => {
      dead = true;
      clearTimeout(timer);
    };
  }, [path, user.id, refresh]);
  useEffect(() => {
    log.current.scrollTop = log.current.scrollHeight;
  }, [rows.at(-1)?.nonce]);
  async function older() {
    try {
      const { data } = await api.get(path + '/direct', { params: { before: anchor.current } });
      anchor.current = data[0]?._id;
      setMore(data.length === 30);
      merge(data);
    } catch {
      setStatus('Could not load earlier messages.');
    }
  }
  async function send(m) {
    merge([{ ...m, failed: false }]);
    try {
      const { data } = await api.post(path + '/direct', { nonce: m.nonce, text: m.text });
      merge([data]);
      refresh();
    } catch {
      merge([{ ...m, failed: true }]);
    }
  }
  return (
    <section className="thread">
      <header>
        <strong>{room.name}</strong> · Private chat
      </header>
      <div className="history" ref={log} role="log">
        {more && (
          <button className="chip" onClick={older}>
            Earlier messages
          </button>
        )}
        {status || (!rows.length && 'Start by suggesting a time to play.')}
        {rows.map((m) => (
          <article className={m.sender === user.id ? 'mine' : ''} key={m.sender + m.nonce}>
            {m.text}
            <small>
              {m._id
                ? fmt(m.createdAt) + (m.sender === user.id ? (m.read ? ' · Read' : ' · Sent') : '')
                : m.failed
                  ? 'Not sent'
                  : 'Sending…'}
            </small>
            {m.failed && (
              <button className="chip" onClick={() => send(m)}>
                Retry
              </button>
            )}
          </article>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          send({ text: draft.trim(), nonce: crypto.randomUUID(), sender: user.id });
          setDraft('');
        }}
      >
        <input
          aria-label="Private message"
          placeholder="Suggest a game…"
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button className="btn" disabled={!draft.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}
export default function Inbox({ inbox, refresh, ...props }) {
  const [search, setSearch] = useState('');
  const [selected, select] = useState('');
  const current = inbox.find((x) => x.id === selected);
  const groups = !!props.room;
  return (
    <>
      <h1>Messages</h1>
      <div className="tabs">
        <button className={!groups ? 'on' : ''} onClick={() => props.setRoom(null)}>
          Players
        </button>
        <button className={groups ? 'on' : ''} onClick={() => props.setRoom('groups')}>
          Game chats
        </button>
      </div>
      {groups ? (
        <Groups {...props} />
      ) : (
        <div className="inbox glass">
          <section>
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search players"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="threads">
              {inbox
                .filter((x) => (x.name + ' ' + x.username).toLowerCase().includes(search.toLowerCase()))
                .map((x) => (
                  <button key={x.id} aria-pressed={selected === x.id} onClick={() => select(x.id)}>
                    <strong>{x.name}</strong>
                    {x.unread > 0 && <b> · {x.unread} new</b>}
                    <small>{x.last || 'New connection'}</small>
                  </button>
                ))}
            </div>
            {!inbox.length && (
              <p>
                Mutual likes unlock private chat. <a href="#discover">Find players</a>
              </p>
            )}
          </section>
          {current ? (
            <Thread key={current.id} user={props.user} room={current} refresh={refresh} />
          ) : (
            <p className="meta">Choose a player to open your conversation.</p>
          )}
        </div>
      )}
    </>
  );
}
