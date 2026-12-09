import { useMemo, useRef, useState } from 'react';
import { downloadFile, mergeRecipients, parseFile, parseText, toCsv } from '../lib/recipients';
import { Avatar, IconDoc, IconSearch, IconUpload, IconWarn, IconX } from './ui';

const SAMPLE_CSV = 'email,name\narun@example.com,Arun\npriya@example.com,Priya\n';
const PAGE = 50;

export default function Recipients({ list, onChange, notify, max, source, onSource }) {
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const fileInput = useRef(null);

  const valid = list.filter((r) => r.valid).length;
  const invalid = list.length - valid;

  const add = (incoming, label) => {
    const res = mergeRecipients(list, incoming);
    onChange(res.list);
    if (!res.added && !res.duplicates) return notify(`No email addresses found in ${label}.`, 'warn');
    const extra = [res.duplicates && `${res.duplicates} already added`, res.invalid && `${res.invalid} not valid`].filter(Boolean).join(' · ');
    notify(`${res.added} added${extra ? ` · ${extra}` : ''}`, res.invalid ? 'warn' : 'good');
    return res;
  };

  const readFiles = async (files) => {
    const file = files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls|csv|txt|ods)$/i.test(file.name)) return notify('Choose an Excel, CSV or text file.', 'bad');
    if (file.size > 5 * 1024 * 1024) return notify('That file is bigger than 5 MB.', 'bad');
    setBusy(true);
    try {
      const res = await parseFile(file);
      const added = add(res.rows, file.name);
      if (added?.added) onSource({ name: file.name, column: res.column, nameColumn: res.nameColumn, count: added.added });
    } catch (err) {
      console.error(err);
      notify(`Could not read “${file.name}”.`, 'bad');
    } finally {
      setBusy(false);
    }
  };

  const addTyped = () => {
    if (!typed.trim()) return;
    add(parseText(typed), 'what you typed');
    setTyped('');
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = q ? list.filter((r) => r.email.toLowerCase().includes(q) || r.name.toLowerCase().includes(q)) : list;
    return [...rows].sort((a, b) => Number(a.valid) - Number(b.valid)); // problems first
  }, [list, query]);

  const clearAll = () => {
    onChange([]);
    onSource(null);
    setQuery('');
  };

  const dropProps = {
    onDragOver: (e) => {
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e) => {
      e.preventDefault();
      setOver(false);
      readFiles(e.dataTransfer.files);
    },
  };

  const fileField = (
    <input
      ref={fileInput}
      type="file"
      hidden
      accept=".xlsx,.xls,.csv,.txt,.ods"
      onChange={(e) => {
        readFiles(e.target.files);
        e.target.value = '';
      }}
    />
  );

  const typeBox = (
    <div className="flex gap-2">
      <input
        className="input py-2.5"
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addTyped();
          }
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData('text');
          if (/[\n,;]/.test(text)) {
            e.preventDefault();
            add(parseText(text), 'what you pasted');
          }
        }}
        placeholder="Type or paste addresses, then press Enter"
        aria-label="Add email addresses"
      />
      <button type="button" onClick={addTyped} disabled={!typed.trim()} className="btn-plain shrink-0">
        Add
      </button>
    </div>
  );

  /* ---------- nothing added yet: one big drop area ---------- */
  if (!list.length) {
    return (
      <section aria-labelledby="to-title">
        <h2 id="to-title" className="group-title">
          Recipients
        </h2>
        <div className="card p-5">
          <div
            {...dropProps}
            className={`flex flex-col items-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${over ? 'border-blue bg-blue-soft' : 'border-black/10 bg-[#fbfbfd]'}`}
          >
            <span className={`grid h-14 w-14 place-items-center rounded-2xl transition ${over ? 'bg-blue text-white' : 'bg-white text-blue shadow-sm'}`}>
              <IconUpload size={26} />
            </span>
            <p className="mt-4 text-[17px] font-semibold">{busy ? 'Reading the file…' : over ? 'Drop to add' : 'Drop your Excel or CSV file'}</p>
            <p className="mt-1 text-[14px] text-ink-2">
              or{' '}
              <button type="button" className="link" onClick={() => fileInput.current?.click()} disabled={busy}>
                choose a file
              </button>
            </p>
            <p className="mt-3 max-w-xs text-[12px] leading-snug text-ink-3">The email and name columns are found by themselves. .xlsx, .xls, .csv or .txt</p>
            {fileField}
          </div>
          <div className="my-4 flex items-center gap-3 text-[12px] text-ink-3">
            <span className="h-px flex-1 bg-hair" />
            or add by hand
            <span className="h-px flex-1 bg-hair" />
          </div>
          {typeBox}
          <button type="button" onClick={() => downloadFile(SAMPLE_CSV, 'bulkmail-sample.csv')} className="mt-3 text-[13px] text-ink-2 hover:text-blue">
            Download a sample file
          </button>
        </div>
      </section>
    );
  }

  /* ---------- the list ---------- */
  return (
    <section aria-labelledby="to-title" {...dropProps}>
      <div className="flex items-end justify-between px-4 pb-2">
        <h2 id="to-title" className="text-[13px] font-medium uppercase tracking-wide text-ink-2">
          Recipients
        </h2>
        <button type="button" onClick={clearAll} className="text-[14px] text-blue hover:underline">
          Clear all
        </button>
      </div>

      <div className={`card overflow-hidden transition ${over ? 'ring-4 ring-blue/30' : ''}`}>
        {/* summary */}
        <div className="flex items-center gap-3 border-b border-hair p-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-soft text-blue">
            <IconDoc size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">{source ? source.name : 'Added by hand'}</p>
            <p className="truncate text-[13px] text-ink-2">
              {valid} {valid === 1 ? 'person' : 'people'}
              {source?.column && ` · emails from “${source.column}”`}
              {source?.nameColumn && ` · names from “${source.nameColumn}”`}
            </p>
          </div>
          <button type="button" onClick={() => fileInput.current?.click()} className="btn-plain shrink-0 px-3 py-1.5 text-[13px]" disabled={busy}>
            {busy ? 'Reading…' : 'Add file'}
          </button>
          {fileField}
        </div>

        {/* warnings */}
        {(invalid > 0 || valid > max) && (
          <div className="flex items-center gap-2 border-b border-hair bg-[#fff8ec] px-4 py-2.5 text-[13px] text-[#8a5300]">
            <IconWarn size={16} className="shrink-0" />
            <span className="flex-1">
              {invalid > 0 && `${invalid} ${invalid === 1 ? 'address is' : 'addresses are'} not valid and will be skipped.`}
              {valid > max && ` Only ${max} can be sent at once.`}
            </span>
            {invalid > 0 && (
              <button type="button" onClick={() => onChange(list.filter((r) => r.valid))} className="font-semibold text-blue hover:underline">
                Remove
              </button>
            )}
          </div>
        )}

        {/* search */}
        {list.length > 8 && (
          <div className="relative border-b border-hair px-4 py-2.5">
            <IconSearch size={16} className="pointer-events-none absolute top-1/2 left-7 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShown(PAGE);
              }}
              placeholder={`Search ${list.length} people`}
              aria-label="Search recipients"
              className="w-full rounded-lg bg-fill py-1.5 pr-3 pl-9 text-[14px] outline-none focus:ring-2 focus:ring-blue/30"
            />
          </div>
        )}

        {/* people */}
        <ul className="max-h-[360px] divide-y divide-hair overflow-y-auto">
          {filtered.slice(0, shown).map((r) => (
            <li key={r.id} className="group flex items-center gap-3 px-4 py-2.5 hover:bg-[#fafafa]">
              <Avatar name={r.name} email={r.email} size={34} />
              <div className="min-w-0 flex-1">
                {r.name && <p className="truncate text-[15px] font-medium">{r.name}</p>}
                <p className={`truncate ${r.name ? 'text-[13px]' : 'text-[15px]'} ${r.valid ? (r.name ? 'text-ink-2' : 'text-ink') : 'text-red-ink'}`}>{r.email}</p>
              </div>
              {!r.valid && <span className="rounded-full bg-red/10 px-2 py-0.5 text-[11px] font-semibold text-red-ink">Not valid</span>}
              <button
                type="button"
                onClick={() => onChange(list.filter((x) => x.id !== r.id))}
                className="rounded-full p-1.5 text-ink-3 opacity-60 hover:bg-fill hover:text-ink group-hover:opacity-100"
                aria-label={`Remove ${r.email}`}
              >
                <IconX size={15} />
              </button>
            </li>
          ))}
          {!filtered.length && <li className="px-4 py-6 text-center text-[14px] text-ink-2">No one matches “{query}”.</li>}
        </ul>
        {filtered.length > shown && (
          <button type="button" onClick={() => setShown((s) => s + 200)} className="w-full border-t border-hair py-3 text-[14px] font-medium text-blue hover:bg-[#fafafa]">
            Show {Math.min(200, filtered.length - shown)} more
          </button>
        )}

        {/* add more */}
        <div className="border-t border-hair p-4">
          {typeBox}
          <div className="mt-2 flex justify-end">
            <button type="button" onClick={() => downloadFile(toCsv(list.filter((r) => r.valid)), 'recipients.csv')} className="text-[13px] text-ink-2 hover:text-blue">
              Export list
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
