import { useCallback, useEffect, useState } from 'react';
import { errorText } from '../lib/api';
import { listSent, removeSent } from '../lib/history';
import { downloadFile, toCsv } from '../lib/recipients';
import { IconChevron } from './ui';

const when = (d) => {
  const date = new Date(d);
  const today = new Date().toDateString() === date.toDateString();
  return today ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
};

const fetchHistory = (database) =>
  listSent(database).then(
    (items) => ({ ok: true, items }),
    (err) => ({ ok: false, error: errorText(err) }),
  );

export default function History({ refreshKey, onReuse, notify, database }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);

  const show = useCallback((result) => {
    if (result.ok) {
      setItems(result.items);
      setError('');
    } else {
      setError(result.error);
    }
  }, []);

  const load = () => fetchHistory(database).then(show);

  // load the list when the page opens and after each send
  useEffect(() => {
    let live = true;
    fetchHistory(database).then((r) => live && show(r));
    return () => {
      live = false;
    };
  }, [show, refreshKey, database]);

  const remove = async (c) => {
    if (!window.confirm(`Delete “${c.subject}” from Sent?`)) return;
    try {
      await removeSent(database, c.id);
      setItems((list) => list.filter((x) => x.id !== c.id));
      setOpen(null);
    } catch (err) {
      notify(errorText(err), 'bad');
    }
  };

  return (
    <section>
      <div className="mb-6 flex items-end justify-between">
        <div>
          <h1 className="text-[34px] font-semibold tracking-tight">Sent</h1>
          {!database && <p className="text-[13px] text-ink-2">Saved in this browser.</p>}
        </div>
        <button type="button" onClick={load} className="text-[15px] text-blue hover:underline">
          Refresh
        </button>
      </div>

      {error && <p className="card p-5 text-[15px] text-red-ink">{error}</p>}
      {!items && !error && <div className="card h-40 animate-pulse" />}
      {items?.length === 0 && (
        <div className="card p-10 text-center">
          <p className="text-[17px] font-semibold">No sent mail</p>
          <p className="mt-1 text-[15px] text-ink-2">Mails you send show up here.</p>
        </div>
      )}

      {items?.length > 0 && (
        <ul className="card divide-y divide-hair overflow-hidden">
          {items.map((c) => {
            const isOpen = open === c.id;
            return (
              <li key={c.id}>
                <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 px-5 py-3.5 text-left hover:bg-[#fafafa]">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.status === 'sending' ? 'bg-blue' : c.failed.length ? 'bg-orange' : 'bg-green'}`} aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="truncate text-[15px] font-semibold">{c.subject}</span>
                      <span className="shrink-0 text-[13px] text-ink-3">{when(c.createdAt)}</span>
                    </span>
                    <span className="block truncate text-[13px] text-ink-2">
                      {c.sent} of {c.total} delivered
                      {c.failed.length > 0 && ` · ${c.failed.length} failed`}
                      {c.dryRun && ' · test'}
                      {c.sender && ` · from ${c.sender}`}
                    </span>
                  </span>
                  <IconChevron dir={isOpen ? 'down' : 'right'} size={16} className="shrink-0 text-ink-3" />
                </button>
                {isOpen && (
                  <div className="px-5 pb-5">
                    <p className="rounded-2xl bg-fill p-4 text-[14px] leading-relaxed break-words whitespace-pre-wrap">{c.message}</p>
                    {c.failed.length > 0 && (
                      <div className="mt-3 text-[13px]">
                        <p className="font-medium text-red-ink">Not delivered</p>
                        <ul className="mt-1 max-h-32 overflow-y-auto text-ink-2">
                          {c.failed.map((f) => (
                            <li key={f.email}>
                              {f.email} — {f.error}
                            </li>
                          ))}
                        </ul>
                        <button type="button" onClick={() => downloadFile(toCsv(c.failed), 'not-delivered.csv')} className="mt-1 text-blue hover:underline">
                          Save this list
                        </button>
                      </div>
                    )}
                    <div className="mt-4 flex gap-2">
                      <button type="button" onClick={() => onReuse(c)} className="btn-plain">
                        Use again
                      </button>
                      <button type="button" onClick={() => remove(c)} className="btn-plain text-red-ink">
                        Delete
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
