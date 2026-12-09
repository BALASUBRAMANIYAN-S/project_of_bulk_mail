import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SERVER_NAME, checkKey, errorText, getAccessKey, getStatus, sendBatch, setAccessKey } from './lib/api';
import { addSent } from './lib/history';
import { clearGmail, loadGmail } from './lib/gmail';
import { makeEntry } from './lib/recipients';
import ConnectGmail from './components/ConnectGmail';
import { Compose, Preview } from './components/Compose';
import Recipients from './components/Recipients';
import SendPanel from './components/SendPanel';
import History from './components/History';
import { Avatar, IconLock } from './components/ui';
import MailIcon3D from './components/MailIcon3D';
import Intro from './components/Intro';

const DRAFT_KEY = 'bulkmail-draft';

// errors that mean the rest of the list would fail too
const STOP_ERRORS = /did not accept|daily sending limit|Could not reach/i;

// the opening animation plays once each time the site is opened (not on every reload)
const playIntro = () => {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || sessionStorage.getItem('bulkmail-intro')) return false;
    sessionStorage.setItem('bulkmail-intro', '1');
    return true;
  } catch {
    return false;
  }
};

const fetchStatus = () =>
  getStatus().then(
    (status) => ({ ok: true, status }),
    (err) => ({ ok: false, error: errorText(err) }),
  );

const loadDraft = () => {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || '{}');
    return {
      subject: typeof d.subject === 'string' ? d.subject : '',
      message: typeof d.message === 'string' ? d.message : '',
      recipients: Array.isArray(d.recipients) ? d.recipients.filter((r) => typeof r?.email === 'string').map((r) => makeEntry(r.email, String(r.name || ''))) : [],
      source: d.source && typeof d.source.name === 'string' ? d.source : null,
    };
  } catch {
    return { subject: '', message: '', recipients: [], source: null };
  }
};

export default function App() {
  const [draft] = useState(loadDraft);
  const [intro, setIntro] = useState(playIntro);
  const endIntro = useCallback(() => setIntro(false), []);
  const [subject, setSubject] = useState(draft.subject);
  const [message, setMessage] = useState(draft.message);
  const [recipients, setRecipients] = useState(draft.recipients);
  const [source, setSource] = useState(draft.source);
  const [gmail, setGmail] = useState(loadGmail);
  const [changing, setChanging] = useState(false);
  const [menu, setMenu] = useState(false);
  const [status, setStatus] = useState(null);
  const [offline, setOffline] = useState('');
  const [job, setJob] = useState(null);
  const [tab, setTab] = useState('compose');
  const [historyKey, setHistoryKey] = useState(0);
  const [toast, setToast] = useState(null);
  const [key, setKey] = useState(getAccessKey());
  const [keyError, setKeyError] = useState('');
  const toastTimer = useRef();

  const notify = useCallback((text, tone = 'good') => {
    clearTimeout(toastTimer.current);
    setToast({ text, tone });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const showStatus = useCallback((result) => {
    if (result.ok) {
      setStatus(result.status);
      setOffline('');
    } else {
      setOffline(result.error);
    }
  }, []);

  const loadStatus = useCallback(() => fetchStatus().then(showStatus), [showStatus]);

  // ask the server how it is set up, now and every 30 seconds
  useEffect(() => {
    let live = true;
    const check = () => fetchStatus().then((r) => live && showStatus(r));
    check();
    const t = setInterval(check, 30000);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, [showStatus]);

  // keep the draft if the page is closed
  useEffect(() => {
    const t = setTimeout(() => {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ subject, message, source, recipients: recipients.map(({ email, name }) => ({ email, name })) }));
    }, 400);
    return () => clearTimeout(t);
  }, [subject, message, recipients, source]);


  const valid = useMemo(() => recipients.filter((r) => r.valid), [recipients]);
  const max = status?.maxRecipients || 500;
  const sender = gmail || (status?.serverGmail ? { user: status.serverGmail, name: '' } : status?.dryRun ? { user: 'test@example.com', name: 'Test mode' } : null);
  const needsKey = status?.keyRequired && !getAccessKey();
  const needsGmail = status && !sender;

  let blocker = '';
  if (!valid.length) blocker = 'Add recipients';
  else if (valid.length > max) blocker = `Only ${max} people per send`;
  else if (!subject.trim()) blocker = 'Add a subject';
  else if (!message.trim()) blocker = 'Write a message';

  const send = async () => {
    const who = `${valid.length} ${valid.length === 1 ? 'person' : 'people'}`;
    if (!window.confirm(`${status?.dryRun ? 'Test send (nothing is really sent)' : `Send from ${sender.user}`} to ${who}?\n\n“${subject.trim()}”`)) return;
    const list = valid.map(({ email, name }) => ({ email, name }));
    const size = status?.batchSize || 20;
    const mail = { subject, message, ...(gmail ? { gmail } : {}) };
    let sent = 0;
    const failed = [];
    let stopped = '';
    setJob({ status: 'sending', total: list.length, sent: 0, failed: [] });
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // send a small batch at a time; each request finishes in a few seconds
    for (let i = 0; i < list.length; i += size) {
      const batch = list.slice(i, i + size);
      let result;
      try {
        result = await sendBatch({ ...mail, recipients: batch });
      } catch (err) {
        stopped = errorText(err);
      }
      // nothing in this batch went out because of the login, the daily limit or the network: stop here
      const stopError = result && result.sent === 0 && result.failed.length && result.failed.every((f) => STOP_ERRORS.test(f.error)) ? result.failed[0].error : '';
      if (stopped || stopError) {
        stopped ||= stopError;
        failed.push(...list.slice(i).map((r) => ({ email: r.email, error: stopped })));
        break;
      }
      sent += result.sent;
      failed.push(...result.failed);
      setJob({ status: 'sending', total: list.length, sent, failed: [...failed] });
    }

    const finished = { status: sent === 0 ? 'failed' : 'done', total: list.length, sent, failed };
    setJob(finished);
    if (stopped) notify(stopped, 'bad');
    try {
      await addSent(status?.database, { subject, message, sender: sender?.user || '', dryRun: Boolean(status?.dryRun), ...finished });
      setHistoryKey((k) => k + 1);
    } catch (err) {
      notify(`Sent, but not saved in the history: ${errorText(err)}`, 'warn');
    }
  };

  const retryFailed = () => {
    const failed = new Set(job.failed.map((f) => f.email.toLowerCase()));
    setRecipients((list) => list.filter((r) => failed.has(r.email.toLowerCase())));
    setSource(null);
    setJob(null);
  };

  const newMessage = () => {
    setJob(null);
    setSubject('');
    setMessage('');
    setRecipients([]);
    setSource(null);
  };

  const signOut = () => {
    if (!window.confirm('Sign out? Your Gmail address and App Password are removed from this browser.')) return;
    clearGmail();
    setGmail(null);
    setMenu(false);
  };

  const saveKey = async (e) => {
    e.preventDefault();
    setAccessKey(key.trim());
    try {
      await checkKey();
      setKeyError('');
      loadStatus();
    } catch (err) {
      setAccessKey('');
      setKeyError(errorText(err));
    }
  };

  /* ---------- page body ---------- */
  let body;
  if (offline) {
    body = (
      <div className="card mx-auto max-w-md p-8 text-center">
        <p className="text-[22px] font-semibold">Can’t reach BulkMail</p>
        <p className="mt-2 text-[15px] text-ink-2">
          The server at <span className="font-mono text-[13px]">{SERVER_NAME}</span> is not answering.{' '}
          {import.meta.env.DEV ? (
            <>
              Start it with <span className="font-mono text-[13px]">npm start</span> in the Backend folder.
            </>
          ) : (
            'Try again in a moment.'
          )}
        </p>
        <button type="button" onClick={loadStatus} className="btn-primary mt-6">
          Try again
        </button>
      </div>
    );
  } else if (!status) {
    body = <div className="card mx-auto h-64 max-w-md animate-pulse" />;
  } else if (needsKey) {
    body = (
      <form onSubmit={saveKey} className="card mx-auto max-w-md p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-fill text-ink">
          <IconLock size={26} />
        </span>
        <h2 className="mt-4 text-[24px] font-semibold tracking-tight">Enter the access key</h2>
        <p className="mt-1 text-[15px] text-ink-2">Ask the owner of this BulkMail.</p>
        <input className="input mt-5 text-center" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Access key" autoComplete="current-password" />
        {keyError && <p className="mt-2 text-[14px] text-red-ink">{keyError}</p>}
        <button type="submit" disabled={!key.trim()} className="btn-primary mt-4 w-full py-3">
          Continue
        </button>
      </form>
    );
  } else if (tab === 'sent') {
    body = (
      <History
        refreshKey={historyKey}
        onReuse={(c) => {
          setSubject(c.subject);
          setMessage(c.message);
          setTab('compose');
          notify('Copied into a new message');
        }}
        notify={notify}
        database={status.database}
      />
    );
  } else if (needsGmail || changing) {
    body = (
      <ConnectGmail
        initial={gmail}
        onCancel={changing && sender ? () => setChanging(false) : null}
        onConnected={(login) => {
          setGmail(login);
          setChanging(false);
          notify(`Connected as ${login.user}`);
        }}
      />
    );
  } else if (job) {
    body = <SendPanel job={job} dryRun={status.dryRun} onRetryFailed={retryFailed} onDone={newMessage} />;
  } else {
    body = (
      <div className="space-y-8 pb-28">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">New Message</h1>
          <p className="text-[15px] text-ink-2">One mail, sent to each person on their own.</p>
        </div>
        <Recipients list={recipients} onChange={setRecipients} notify={notify} max={max} source={source} onSource={setSource} />
        <Compose subject={subject} message={message} onSubject={setSubject} onMessage={setMessage} from={sender ? (sender.name ? `${sender.name} <${sender.user}>` : sender.user) : ''} />
        <Preview subject={subject} message={message} people={valid} sender={sender} />
      </div>
    );
  }

  const showSendBar = !offline && status && !needsKey && !needsGmail && !changing && !job && tab === 'compose';

  return (
    <div className="min-h-screen">
      {intro && <Intro onDone={endIntro} />}
      {/* top bar */}
      <header className="sticky top-0 z-30 border-b border-hair bg-white/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-5">
          <span className="flex items-center gap-1.5 text-[17px] font-semibold">
            <MailIcon3D size={34} mode="idle" tile />
            BulkMail
          </span>

          <nav className="flex rounded-[10px] bg-fill-2 p-0.5" role="tablist" aria-label="Pages">
            {[
              ['compose', 'New'],
              ['sent', 'Sent'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-lg px-4 py-1 text-[13px] font-medium transition ${tab === id ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]' : 'text-ink-2 hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="relative flex justify-end">
            {gmail ? (
              <>
                <button type="button" onClick={() => setMenu((m) => !m)} className="rounded-full" aria-label={`Account: ${gmail.user}`} aria-expanded={menu}>
                  <Avatar name={gmail.name} email={gmail.user} size={30} />
                </button>
                {menu && (
                  <>
                    <button type="button" className="fixed inset-0 cursor-default" aria-label="Close menu" onClick={() => setMenu(false)} />
                    <div className="absolute top-11 right-0 z-10 w-64 overflow-hidden rounded-2xl bg-white/90 text-[14px] shadow-[0_10px_40px_rgba(0,0,0,0.18)] ring-1 ring-black/5 backdrop-blur-xl">
                      <div className="border-b border-hair px-4 py-3">
                        <p className="truncate font-semibold">{gmail.name || 'Gmail'}</p>
                        <p className="truncate text-[13px] text-ink-2">{gmail.user}</p>
                      </div>
                      <button
                        type="button"
                        className="block w-full px-4 py-2.5 text-left hover:bg-fill"
                        onClick={() => {
                          setChanging(true);
                          setTab('compose');
                          setMenu(false);
                        }}
                      >
                        Change account
                      </button>
                      <button type="button" className="block w-full px-4 py-2.5 text-left text-red-ink hover:bg-fill" onClick={signOut}>
                        Sign out
                      </button>
                    </div>
                  </>
                )}
              </>
            ) : status?.dryRun ? (
              <span className="rounded-full bg-orange/15 px-2.5 py-1 text-[12px] font-semibold text-[#a35a00]">Test mode</span>
            ) : (
              <span className="w-[30px]" />
            )}
          </div>
        </div>
      </header>

      <main key={intro ? 'wait' : 'in'} className={`mx-auto max-w-3xl px-5 py-8 ${intro ? '' : 'page-in'}`}>
        {body}
      </main>

      {/* floating send bar */}
      {showSendBar && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-hair bg-white/75 backdrop-blur-xl backdrop-saturate-150">
          <div className="mx-auto flex max-w-3xl items-center gap-4 px-5 py-3">
            <p className="min-w-0 flex-1 truncate text-[14px] text-ink-2">
              {blocker || (
                <>
                  Ready to send to <strong className="text-ink">{valid.length}</strong> {valid.length === 1 ? 'person' : 'people'}
                  {status.dryRun && ' · test mode'}
                </>
              )}
            </p>
            <button type="button" onClick={send} disabled={Boolean(blocker)} className="btn-primary shrink-0 px-6">
              {status.dryRun ? 'Test send' : 'Send'}
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-full px-5 py-2.5 text-[14px] font-medium text-white shadow-[0_8px_30px_rgba(0,0,0,0.2)] ${showSendBar ? 'bottom-20' : 'bottom-6'} ${
            toast.tone === 'bad' ? 'bg-red-ink' : toast.tone === 'warn' ? 'bg-[#a35a00]' : 'bg-ink/90 backdrop-blur'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
