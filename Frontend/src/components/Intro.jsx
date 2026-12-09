import { useEffect } from 'react';
import MailIcon3D from './MailIcon3D';

// Opening screen: the 📨 flies in, opens, and the name appears. Click to skip.
export default function Intro({ onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3150);
    const skip = (e) => e.key === 'Escape' && onDone();
    window.addEventListener('keydown', skip);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', skip);
    };
  }, [onDone]);

  return (
    <div className="intro" onClick={onDone} role="presentation">
      <div className="flex flex-col items-center px-6">
        <MailIcon3D size={Math.min(170, Math.round(window.innerWidth * 0.38))} mode="intro" tile label="BulkMail" />
        <h1 className="intro-title">BulkMail</h1>
        <p className="intro-sub">One mail. Every inbox. Each with their name.</p>
      </div>
    </div>
  );
}
