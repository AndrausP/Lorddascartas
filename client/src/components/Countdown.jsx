import { useEffect, useState } from 'react';

export default function Countdown({ deadline }) {
  const [secs, setSecs] = useState(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));

  useEffect(() => {
    setSecs(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const t = setInterval(() => {
      setSecs(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    }, 250);
    return () => clearInterval(t);
  }, [deadline]);

  return <span className={`countdown ${secs <= 5 ? 'countdown-danger' : ''}`}>{secs}s</span>;
}
