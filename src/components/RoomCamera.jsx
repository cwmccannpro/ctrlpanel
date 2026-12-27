import { useEffect, useState } from 'react';
import { authApi } from '../lib/api.js';

export default function RoomCamera({ online }) {
  const [watching, setWatching] = useState(false);
  const [frame, setFrame] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!watching || !online) {
      setWatching(false);
      setFrame(null);
      return;
    }
    let closed = false;
    let id;
    let timer;
    const stop = () => setWatching(false);
    const onVisibility = () => { if (document.hidden) stop(); };
    const cancel = requestId => authApi.post('/room/camera/stop', { id: requestId }).catch(() => {});
    const fail = e => {
      if (closed) return;
      setError(e.message);
      stop();
    };
    async function read() {
      try {
        const result = await authApi.post('/room/camera/result', { id }, { signal: AbortSignal.timeout(8000) });
        if (closed) return;
        if (result.jpeg) {
          setFrame(result);
          id = null;
          timer = setTimeout(requestFrame, 700);
        } else {
          timer = setTimeout(read, 900);
        }
      } catch (e) { fail(e); }
    }
    async function requestFrame() {
      if (closed || document.hidden) return stop();
      const requested = crypto.randomUUID();
      id = requested;
      try {
        await authApi.post('/room/camera/request', { id }, { signal: AbortSignal.timeout(8000) });
        if (closed) { cancel(requested); return; }
        timer = setTimeout(read, 900);
      } catch (e) { fail(e); }
    }
    requestFrame();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', stop);
    return () => {
      closed = true;
      clearTimeout(timer);
      if (id) cancel(id);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', stop);
    };
  }, [watching, online]);

  return <section className="room-camera" aria-labelledby="room-camera-title">
    <h2 id="room-camera-title">Room camera</h2>
    <p>View a fresh image from the desktop webcam every few seconds.</p>
    <button className="btn" type="button" disabled={!online} onClick={() => { setError(''); setWatching(!watching); }}>
      {watching ? 'Stop viewing' : 'View camera'}
    </button>
    {error && <p className="room-failure" role="alert">{error}</p>}
    {online && watching && (frame ? <figure>
      <img alt="Latest view from the room webcam" src={`data:image/jpeg;base64,${frame.jpeg}`} />
      <figcaption>Last image received {new Date(frame.receivedAt).toLocaleTimeString()}</figcaption>
    </figure> : <p role="status">Waiting for the desktop webcam…</p>)}
  </section>;
}
