import { Link } from 'react-router';
import { MapPin } from 'lucide-react';

import { useCreateLog, useDeleteLog } from '../api/hooks/useLogs';
import type { PlantListItem } from '../api/types';
import { CareEventChip } from './CareEventChip';
import { PlantAvatar } from './PlantAvatar';
import { useToast } from './Toast';
import { careEventStyle } from '../lib/careEvents';
import { formatDaysAgo } from '../lib/dates';

interface PlantCardProps {
  plant: PlantListItem;
  locationName?: string;
}

const QUICK_EVENTS = ['watering', 'fertilising'];

export function PlantCard({ plant, locationName }: PlantCardProps) {
  const createLog = useCreateLog(plant.id);
  const deleteLog = useDeleteLog(plant.id);
  const { notify } = useToast();
  const dueEvents = plant.due_events ?? [];
  const needsCare = dueEvents.length > 0;

  // The title link is "stretched" over the whole card (its ::after covers it),
  // while the quick-log buttons sit above it as siblings. Buttons nested inside
  // a link are invalid HTML and made the whole card read as one link.
  // Compact by design: a small tile keeps several plants on a phone screen, and the column layout pins the buttons to the
  // bottom so they line up across a row of cards of different heights.
  return (
    <article
      className={`card relative flex flex-col gap-3 p-4 transition-colors hover:border-line-strong ${
        needsCare ? 'ring-1 ring-overdue/40' : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <PlantAvatar name={plant.name} photoId={plant.cover_photo_id} />
        <div className="min-w-0 flex-1">
          <h3 className="font-display truncate text-[1.4rem]">
            <Link to={`/plants/${plant.id}`} className="after:absolute after:inset-0 after:rounded-3xl after:content-['']">
              {plant.name}
            </Link>
          </h3>
          {plant.species_display_name && <p className="truncate text-sm italic text-muted">{plant.species_display_name}</p>}
          {locationName && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
              <MapPin className="h-3 w-3" />
              {locationName}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        {dueEvents.map((eventType) => (
          <CareEventChip key={eventType} eventType={eventType}>
            {careEventStyle(eventType).verb} due
          </CareEventChip>
        ))}
        <span className="text-muted">
          {plant.last_watered_at ? `Watered ${formatDaysAgo(plant.last_watered_at)}` : 'Never watered'}
        </span>
      </div>

      {plant.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {plant.tags.map((tag) => (
            <span key={tag} className="rounded-full bg-sunken px-2 py-0.5 text-xs text-muted">
              {tag}
            </span>
          ))}
        </div>
      )}

      <div className="relative z-10 mt-auto grid grid-cols-2 gap-2">
        {QUICK_EVENTS.map((eventType) => {
          const event = careEventStyle(eventType);
          return (
            <button
              key={eventType}
              type="button"
              className="btn-secondary px-2"
              aria-label={`${event.verb} ${plant.name}`}
              disabled={createLog.isPending}
              onClick={() =>
                createLog.mutate(
                  { event_type: eventType },
                  {
                    onSuccess: (log) =>
                      notify(`${event.pastTense} ${plant.name}`, 'success', {
                        label: 'Undo',
                        onClick: () => deleteLog.mutate(log.id),
                      }),
                  },
                )
              }
            >
              <event.Icon className={`h-4 w-4 ${event.icon}`} />
              {event.verb}
            </button>
          );
        })}
      </div>
    </article>
  );
}
