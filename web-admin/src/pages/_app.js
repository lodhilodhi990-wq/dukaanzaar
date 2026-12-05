import { useEffect } from 'react';
import '../styles/webpos.css';

export default function DukaanZaarApp({ Component, pageProps }) {
  useEffect(() => {
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  return <Component {...pageProps} />;
}
