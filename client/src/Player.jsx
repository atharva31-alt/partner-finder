import { useEffect, useRef, useState } from 'react';
import api from './api';
import Avatar from './Avatar';
import { fmt } from './util';

export function Player({ id, toast, own = false }) {
  const ref = useRef(null);
  const [player, setPlayer] = useState(null);
  async function open() {
    try {
      setPlayer((await api.get('/social/' + id + '/player')).data);
      ref.current.showModal();
    } catch {
      toast('Profile unavailable');
    }
  }
  async function report() {
    const reason = prompt('What happened? Include the game or date if relevant.');
    if (!reason) return;
    try {
      await api.post('/social/' + id + '/report', { reason });
      ref.current.close();
      toast('Report recorded');
    } catch {
      alert('Enter a reason between 3 and 400 characters without angle brackets.');
    }
  }
  return (
    <>
      <button className="chip" onClick={open}>
        {own ? 'My game history' : 'View profile'}
      </button>
      <dialog ref={ref} aria-label="Player details">
        {player && (
          <>
            <button className="btn g" style={{ float: 'right' }} onClick={() => ref.current.close()}>
              Close
            </button>
            <Avatar u={player} size={68} />
            <h2>{player.name}</h2>
            <p>
              @{player.username} · {player.locality} · {player.skill}
            </p>
            <p>{player.bio}</p>
            <p>{player.sports.join(' · ')}</p>
            <p>
              {player.days.join(', ')} {player.playTimes.join(', ')}
            </p>
            {!own && <p>Mutual players · {player.mutual.map((x) => x.name).join(', ') || 'None yet'}</p>}
            <h3>Recent games</h3>
            {player.games.map((g) => (
              <p key={g._id}>
                {g.host === id ? 'Hosted' : 'Joined'} · {g.title}
                <br />
                <small>{fmt(g.time)}</small>
              </p>
            ))}
            {!player.games.length && <p>No games yet.</p>}
            {!own && (
              <button className="btn g" onClick={report}>
                Report player
              </button>
            )}
          </>
        )}
      </dialog>
    </>
  );
}

function BlockedPlayers({ toast }) {
  const [list, setList] = useState(null);
  const [failed, setFailed] = useState(false);
  async function load() {
    setFailed(false);
    try {
      setList((await api.get('/users/blocked')).data);
    } catch {
      setFailed(true);
    }
  }
  async function unblock(id) {
    try {
      await api.post('/users/unblock/' + id);
      setList((rows) => rows.filter((u) => u._id !== id));
      toast('Unblocked. New mutual likes are required for private chat.');
    } catch {
      toast('Could not unblock player.');
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>Blocked players</summary>
      {failed ? (
        <button className="chip" onClick={load}>
          Retry
        </button>
      ) : !list ? (
        'Loading…'
      ) : !list.length ? (
        'No blocked players.'
      ) : (
        <>
          <p>Unblocking allows discovery again. Old private messages stay unavailable.</p>
          {list.map((u) => (
            <p key={u._id}>
              @{u.username}{' '}
              <button className="chip" onClick={() => unblock(u._id)}>
                Unblock
              </button>
            </p>
          ))}
        </>
      )}
    </details>
  );
}

export function Settings({ user, setUser, toast }) {
  const [image, setImage] = useState(null),
    [zoom, setZoom] = useState(1);
  const canvas = useRef(null);
  async function choose(e) {
    const file = e.target.files[0];
    setImage(null);
    setZoom(1);
    if (!file) return;
    if (file.size > 3145728 || !['image/jpeg', 'image/png'].includes(file.type))
      return toast('Choose a JPEG or PNG up to 3 MB');
    try {
      const bitmap = await createImageBitmap(file);
      if (bitmap.width * bitmap.height > 16000000) throw Error();
      setImage(bitmap);
    } catch {
      toast('Choose a valid photo up to 16 megapixels');
    }
  }
  useEffect(() => {
    if (!image) return;
    const { width, height } = image;
    const size = Math.min(width, height) / zoom;
    const ctx = canvas.current.getContext('2d');
    ctx.clearRect(0, 0, 320, 320);
    ctx.drawImage(image, (width - size) / 2, (height - size) / 2, size, size, 0, 0, 320, 320);
  }, [image, zoom]);
  function upload() {
    canvas.current.toBlob(
      async (blob) => {
        try {
          setUser(
            (await api.post('/social/avatar', blob, { headers: { 'Content-Type': 'image/jpeg' } })).data,
          );
          setImage(null);
          toast('Photo updated');
        } catch {
          toast('Could not save photo');
        }
      },
      'image/jpeg',
      0.9,
    );
  }
  async function change(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      const { data } = await api.post('/auth/password', Object.fromEntries(new FormData(form)));
      sessionStorage.setItem('pf_token', data.token);
      form.reset();
      toast('Password updated. Other sessions signed out.');
    } catch {
      toast('Check your current password and use 12+ characters, up to 72 bytes.');
    }
  }
  return (
    <div className="settings">
      <BlockedPlayers toast={toast} />
      <Player own id={user.id} toast={toast} />
      <label>
        Change photo
        <input type="file" accept="image/png,image/jpeg" onChange={choose} />
      </label>
      {image && (
        <>
          <canvas ref={canvas} width="320" height="320" style={{ width: '80%', borderRadius: '50%' }} />
          <label>
            Crop zoom
            <input
              type="range"
              min="1"
              max="3"
              step=".05"
              value={zoom}
              onChange={(e) => setZoom(+e.target.value)}
            />
          </label>
          <button className="btn" onClick={upload}>
            Save photo
          </button>
        </>
      )}
      {user.provider === 'local' && (
        <details>
          <summary>Change password</summary>
          <form onSubmit={change}>
            <label>
              Current password
              <input type="password" name="current" autoComplete="current-password" required />
            </label>
            <label>
              New password
              <input type="password" name="password" autoComplete="new-password" minLength={12} required />
            </label>
            <button className="btn">Update password</button>
          </form>
        </details>
      )}
    </div>
  );
}
