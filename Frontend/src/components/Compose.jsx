import { useRef, useState } from 'react';
import { fillTemplate } from '../lib/recipients';
import { Avatar, IconChevron } from './ui';

// Mail-app style: From / Subject rows, then the message
export function Compose({ subject, message, onSubject, onMessage, from }) {
  const messageRef = useRef(null);

  const insert = (tag) => {
    const ta = messageRef.current;
    const start = ta?.selectionStart ?? message.length;
    const end = ta?.selectionEnd ?? message.length;
    onMessage(message.slice(0, start) + tag + message.slice(end));
    requestAnimationFrame(() => {
      ta?.focus();
      ta?.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  return (
    <section aria-labelledby="msg-title">
      <h2 id="msg-title" className="group-title">
        Message
      </h2>
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-hair px-5 py-3 text-[15px]">
          <span className="w-16 shrink-0 text-ink-3">From</span>
          <span className="truncate">{from || <span className="text-ink-3">Connect Gmail first</span>}</span>
        </div>
        <label className="flex items-center gap-3 border-b border-hair px-5 py-1 text-[15px]">
          <span className="w-16 shrink-0 text-ink-3">Subject</span>
          <input value={subject} onChange={(e) => onSubject(e.target.value)} maxLength={200} className="min-w-0 flex-1 bg-transparent py-2.5 font-medium outline-none placeholder:font-normal placeholder:text-ink-3" placeholder="What is it about?" />
        </label>
        <textarea
          ref={messageRef}
          value={message}
          onChange={(e) => onMessage(e.target.value)}
          maxLength={20000}
          aria-label="Message"
          placeholder={'Hi {{name}},\n\nWrite your message…'}
          className="block min-h-64 w-full resize-y bg-transparent px-5 py-4 text-[15px] leading-relaxed outline-none placeholder:text-ink-3"
        />
        <div className="flex flex-wrap items-center gap-2 border-t border-hair bg-[#fbfbfd] px-5 py-3">
          <span className="text-[13px] text-ink-2">Add for each person:</span>
          <button type="button" onClick={() => insert('{{name}}')} className="rounded-full bg-blue-soft px-3 py-1 text-[13px] font-medium text-blue hover:bg-blue/15">
            Name
          </button>
          <button type="button" onClick={() => insert('{{email}}')} className="rounded-full bg-blue-soft px-3 py-1 text-[13px] font-medium text-blue hover:bg-blue/15">
            Email
          </button>
          <span className="ml-auto text-[12px] tabular-nums text-ink-3">{message.length.toLocaleString()} / 20,000</span>
        </div>
      </div>
    </section>
  );
}

// how the mail will look in each person's inbox
export function Preview({ subject, message, people, sender }) {
  const [index, setIndex] = useState(0);
  const i = Math.min(index, Math.max(0, people.length - 1));
  const person = people[i];
  const filledSubject = fillTemplate(subject, person);
  const filledMessage = fillTemplate(message, person);
  const today = new Date().toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

  return (
    <section aria-labelledby="preview-title">
      <div className="flex items-end justify-between px-4 pb-2">
        <h2 id="preview-title" className="text-[13px] font-medium uppercase tracking-wide text-ink-2">
          Preview
        </h2>
        {people.length > 1 && (
          <div className="flex items-center gap-1 text-[13px] text-ink-2">
            <button type="button" onClick={() => setIndex(Math.max(0, i - 1))} disabled={i === 0} className="rounded-full p-1 hover:bg-fill-2 disabled:opacity-30" aria-label="Previous person">
              <IconChevron dir="left" size={16} />
            </button>
            <span className="tabular-nums">
              {i + 1} of {people.length}
            </span>
            <button type="button" onClick={() => setIndex(Math.min(people.length - 1, i + 1))} disabled={i >= people.length - 1} className="rounded-full p-1 hover:bg-fill-2 disabled:opacity-30" aria-label="Next person">
              <IconChevron size={16} />
            </button>
          </div>
        )}
      </div>

      <article className="card overflow-hidden">
        <header className="flex gap-3 border-b border-hair px-5 py-4">
          <Avatar name={sender?.name} email={sender?.user || 'B'} size={42} />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="truncate text-[15px] font-semibold">{sender?.name || sender?.user || 'You'}</p>
              <span className="shrink-0 text-[12px] text-ink-3">{today}</span>
            </div>
            <p className="truncate text-[15px] font-medium">{filledSubject || <span className="text-ink-3">No subject</span>}</p>
            <p className="truncate text-[13px] text-ink-2">To: {person ? (person.name ? `${person.name} <${person.email}>` : person.email) : <span className="text-ink-3">add recipients</span>}</p>
          </div>
        </header>
        <div className="min-h-32 px-5 py-5 text-[15px] leading-relaxed break-words whitespace-pre-wrap">{filledMessage || <span className="text-ink-3">Your message appears here as you type.</span>}</div>
      </article>
    </section>
  );
}
