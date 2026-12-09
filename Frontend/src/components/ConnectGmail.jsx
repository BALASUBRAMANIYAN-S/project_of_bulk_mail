import { useState } from 'react';
import { errorText, verifyGmail } from '../lib/api';
import { saveGmail } from '../lib/gmail';
import { IconChevron, IconEye, IconLock } from './ui';
import MailIcon3D from './MailIcon3D';

export default function ConnectGmail({ onConnected, onCancel, initial }) {
  const [name, setName] = useState(initial?.name || '');
  const [user, setUser] = useState(initial?.user || '');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const login = { name, user: user.trim(), pass: pass.replace(/\s+/g, '') };
      await verifyGmail(login);
      saveGmail(login);
      onConnected(login);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mx-auto max-w-md p-8 text-center">
      <MailIcon3D size={84} mode="idle" tile className="mx-auto" />
      <h2 className="mt-5 text-[28px] font-semibold tracking-tight">Connect your Gmail</h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Mails are sent from your own Gmail. You only need to do this once on this device.</p>

      <div className="mt-6 space-y-3 text-left">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name (shown as sender)" autoComplete="name" maxLength={80} />
        <input className="input" type="email" value={user} onChange={(e) => setUser(e.target.value)} placeholder="Gmail address" autoComplete="email" required />
        <div className="relative">
          <input
            className={`input pr-12 ${pass ? 'font-mono tracking-wider' : ''}`}
            type={show ? 'text' : 'password'}
            value={pass}
            onChange={(e) => setPass(e.target.value)}
            placeholder="App Password (16 letters)"
            autoComplete="current-password"
            required
          />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-1.5 text-ink-3 hover:text-ink" aria-label={show ? 'Hide password' : 'Show password'}>
            <IconEye off={show} size={18} />
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-left text-[14px] text-red-ink">
          {error}
        </p>
      )}

      <button type="submit" disabled={busy || !user || !pass} className="btn-primary mt-5 w-full py-3">
        {busy ? 'Checking…' : 'Connect'}
      </button>
      {onCancel && (
        <button type="button" onClick={onCancel} className="mt-2 w-full py-2 text-[15px] text-blue hover:underline">
          Cancel
        </button>
      )}

      <button type="button" onClick={() => setHelp((h) => !h)} className="mt-4 inline-flex items-center gap-1 text-[14px] font-medium text-blue" aria-expanded={help}>
        How do I get an App Password?
        <IconChevron dir={help ? 'down' : 'right'} size={14} />
      </button>
      {help && (
        <ol className="mt-3 list-decimal space-y-1.5 rounded-2xl bg-fill p-4 pl-8 text-left text-[14px] leading-relaxed text-ink-2">
          <li>Turn on 2-Step Verification in your Google account.</li>
          <li>
            Open{' '}
            <a className="link" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
              myaccount.google.com/apppasswords
            </a>
            .
          </li>
          <li>Type a name like “BulkMail” and press Create.</li>
          <li>Copy the 16 letters here. Your normal Gmail password does not work.</li>
        </ol>
      )}

      <p className="mt-5 flex items-start justify-center gap-1.5 text-[12px] leading-snug text-ink-3">
        <IconLock size={14} className="mt-px shrink-0" />
        Saved only in this browser. Use Sign out on a shared computer.
      </p>
    </form>
  );
}
