import { useEffect, useState } from 'react';

function pad(value) {
  return String(value).padStart(2, '0');
}

function formatClock(date) {
  const hours = date.getHours() % 12 || 12;
  return `${hours}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export default function Clock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer;
    const tick = () => {
      setNow(new Date());
      timer = window.setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <time className="jukebox-clock" dateTime={now.toISOString()} aria-label="Current time">
      {formatClock(now)}
    </time>
  );
}
