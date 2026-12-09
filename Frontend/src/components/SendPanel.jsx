import { downloadFile, toCsv } from '../lib/recipients';
import { IconCheck, IconWarn } from './ui';
import MailIcon3D from './MailIcon3D';

// shown while sending and after it finishes
export default function SendPanel({ job, dryRun, onRetryFailed, onDone }) {
  const done = job.sent + job.failed.length;
  const pct = job.total ? Math.round((done / job.total) * 100) : 0;
  const finished = job.status !== 'sending';
  const allGood = finished && job.failed.length === 0 && job.sent > 0;

  return (
    <section className="card p-8 text-center" aria-live="polite">
      <div className="relative mx-auto grid h-[130px] w-[150px] place-items-center">
        {/* the same 📨 as the opening screen: rushes while sending, flies away when done */}
        <MailIcon3D size={110} mode={finished ? 'sent' : 'sending'} tile />
        {finished && (
          <span className={`sent-badge absolute inset-0 m-auto grid h-16 w-16 place-items-center rounded-full text-white shadow-lg ${allGood ? 'bg-green' : 'bg-orange'}`}>
            {allGood ? <IconCheck size={34} /> : <IconWarn size={30} />}
          </span>
        )}
      </div>

      <h2 className="mt-5 text-[28px] font-semibold tracking-tight">{finished ? (allGood ? 'Sent' : job.sent ? 'Sent, with some problems' : 'Not sent') : 'Sending…'}</h2>
      <p className="mt-1 text-[15px] text-ink-2">
        {job.sent} of {job.total} delivered{dryRun ? ' · test mode, nothing really sent' : ''}
      </p>

      <div className="mx-auto mt-6 h-1.5 max-w-sm overflow-hidden rounded-full bg-fill-2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
        <div className={`h-full rounded-full transition-all duration-500 ${finished && !allGood ? 'bg-orange' : 'bg-blue'}`} style={{ width: `${pct}%` }} />
      </div>

      {finished && job.failed.length > 0 && (
        <div className="mx-auto mt-6 max-w-md overflow-hidden rounded-2xl bg-fill text-left">
          <p className="px-4 pt-3 text-[13px] font-medium text-ink-2">{job.failed.length} not delivered</p>
          <ul className="max-h-48 divide-y divide-hair overflow-y-auto">
            {job.failed.map((f) => (
              <li key={f.email} className="px-4 py-2">
                <p className="truncate text-[14px]">{f.email}</p>
                <p className="text-[12px] text-red-ink">{f.error}</p>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 p-3">
            <button type="button" onClick={onRetryFailed} className="btn-primary flex-1 py-2 text-[14px]">
              Try again
            </button>
            <button type="button" onClick={() => downloadFile(toCsv(job.failed), 'not-delivered.csv')} className="btn-plain bg-white">
              Save list
            </button>
          </div>
        </div>
      )}

      {finished && (
        <button type="button" onClick={onDone} className="btn-plain mt-6">
          New message
        </button>
      )}
    </section>
  );
}
