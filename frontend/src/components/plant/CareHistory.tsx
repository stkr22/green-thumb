// One history per plant: care events and photos in a single month-grouped
// timeline, so each event appears exactly once. It is also where entries are
// filtered by type and deleted (with Undo).

import { useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';

import { photoUrl, thumbnailUrl } from '../../api/client';
import { useCreateLog, useDeleteLog, useJournalLogs } from '../../api/hooks/useLogs';
import { usePhotos } from '../../api/hooks/usePhotos';
import { JOURNAL_LOG_LIMIT } from '../../api/queries';
import type { CareLogRead, PhotoRead } from '../../api/types';
import { careEventStyle, DEFAULT_CARE_EVENTS } from '../../lib/careEvents';
import { formatDate, formatDateTime } from '../../lib/dates';
import { useToast } from '../Toast';

type Entry = { at: string; kind: 'photo'; photo: PhotoRead } | { at: string; kind: 'event'; log: CareLogRead };

const PHOTOS = '__photos__';
// Enough to see the recent rhythm without turning the page into the archive.
const COLLAPSED_ENTRIES = 12;

function monthLabel(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function LogEntry({ log, plantId }: { log: CareLogRead; plantId: string }) {
  const deleteLog = useDeleteLog(plantId);
  const createLog = useCreateLog(plantId);
  const { notify } = useToast();
  const event = careEventStyle(log.event_type);

  return (
    <li className="relative flex items-start gap-3 py-1.5">
      <span className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-surface ${event.chip}`}>
        <event.Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 pt-1 text-sm">
        <span className="font-medium">{event.label}</span>
        <span className="ml-2 text-muted">{formatDateTime(log.logged_at)}</span>
        {log.notes && <p className="mt-0.5 text-muted">{log.notes}</p>}
      </div>
      <button
        type="button"
        aria-label={`Delete ${log.event_type} entry`}
        title="Delete entry"
        className="btn-icon h-8 w-8 hover:text-overdue"
        onClick={() =>
          deleteLog.mutate(log.id, {
            onSuccess: () =>
              // Undo recreates the entry with its original timestamp.
              notify(`${event.label} entry deleted`, 'success', {
                label: 'Undo',
                onClick: () => createLog.mutate({ event_type: log.event_type, notes: log.notes, logged_at: log.logged_at }),
              }),
          })
        }
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </li>
  );
}

function PhotoEntry({ photo }: { photo: PhotoRead }) {
  return (
    <li className="relative flex items-center gap-3 py-1.5">
      <span className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sunken text-muted ring-4 ring-surface">
        <Camera className="h-4 w-4" />
      </span>
      <a href={photoUrl(photo.id)} target="_blank" rel="noreferrer" className="shrink-0">
        <img
          src={thumbnailUrl(photo.id)}
          alt={`Photo from ${formatDate(photo.uploaded_at)}`}
          loading="lazy"
          width={96}
          height={96}
          className="h-24 w-24 rounded-2xl object-cover hover:opacity-90"
        />
      </a>
      <span className="text-sm text-muted">{formatDate(photo.uploaded_at)}</span>
    </li>
  );
}

export function CareHistory({ plantId }: { plantId: string }) {
  const { data: logs = [] } = useJournalLogs(plantId);
  const { data: photos = [] } = usePhotos(plantId);
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(false);

  const entries: Entry[] = [
    ...(filter === '' || filter === PHOTOS
      ? photos.map((photo): Entry => ({ at: photo.uploaded_at, kind: 'photo', photo }))
      : []),
    ...(filter === PHOTOS
      ? []
      : logs.filter((log) => !filter || log.event_type === filter).map((log): Entry => ({ at: log.logged_at, kind: 'event', log }))),
  ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  const shown = expanded ? entries : entries.slice(0, COLLAPSED_ENTRIES);
  const byMonth = new Map<string, Entry[]>();
  for (const entry of shown) {
    const label = monthLabel(entry.at);
    byMonth.set(label, [...(byMonth.get(label) ?? []), entry]);
  }

  const filters = [
    { value: '', label: 'All' },
    ...DEFAULT_CARE_EVENTS.map((event) => ({ value: event.eventType, label: event.label })),
    { value: PHOTOS, label: 'Photos' },
  ];

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="history-heading">
      <h2 id="history-heading" className="section-title mb-3">
        History
      </h2>
      <div role="group" aria-label="Show in history" className="mb-4 flex flex-wrap gap-1.5">
        {filters.map(({ value, label }) => (
          <button
            key={value || 'all'}
            type="button"
            aria-pressed={filter === value}
            className={`rounded-full px-3 py-1 text-sm font-medium transition-colors ${
              filter === value ? 'bg-ink text-surface' : 'bg-sunken text-muted hover:text-ink'
            }`}
            onClick={() => {
              setFilter(value);
              setExpanded(false);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <p className="text-sm text-muted">
          {filter ? 'Nothing of this kind yet.' : 'Nothing logged yet. Tap a care card above after watering, feeding or repotting.'}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {[...byMonth.entries()].map(([month, monthEntries]) => (
            <div key={month}>
              <h3 className="mb-1 text-sm font-semibold text-muted">{month}</h3>
              {/* The vertical rule runs through the icon centres (16px in). */}
              <ol className="relative before:absolute before:top-3 before:bottom-3 before:left-[15px] before:w-0.5 before:bg-line">
                {monthEntries.map((entry) =>
                  entry.kind === 'photo' ? (
                    <PhotoEntry key={`photo-${entry.photo.id}`} photo={entry.photo} />
                  ) : (
                    <LogEntry key={`log-${entry.log.id}`} log={entry.log} plantId={plantId} />
                  ),
                )}
              </ol>
            </div>
          ))}
        </div>
      )}

      {entries.length > COLLAPSED_ENTRIES && (
        <button type="button" className="btn-secondary mt-4" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show less' : `Show all ${entries.length}`}
        </button>
      )}
      {logs.length === JOURNAL_LOG_LIMIT && (
        <p className="mt-3 text-xs text-faint">History shows the latest {JOURNAL_LOG_LIMIT} care events.</p>
      )}
    </section>
  );
}
