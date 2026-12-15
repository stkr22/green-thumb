import { useState } from 'react';
import { Check, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';

import { useSuspenseQuery } from '@tanstack/react-query';

import { useCreateLocation, useDeleteLocation, useUpdateLocation } from '../api/hooks/useLocations';
import { locationsQuery } from '../api/queries';
import type { LocationRead } from '../api/types';
import { useConfirm } from '../components/Confirm';

// Mounted only while editing, so every edit starts from the current name and
// Cancel simply discards the draft (no state to resync with the server value).
function RenameForm({ location, onDone }: { location: LocationRead; onDone: () => void }) {
  const updateLocation = useUpdateLocation();
  const [name, setName] = useState(location.name);

  return (
    <form
      className="flex flex-1 items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        updateLocation.mutate({ id: location.id, name: name.trim() }, { onSuccess: onDone });
      }}
    >
      <input
        className="input-base max-w-xs"
        aria-label={`New name for ${location.name}`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />
      <button type="submit" title="Save" aria-label="Save" className="btn-icon text-fern">
        <Check className="h-4 w-4" />
      </button>
      <button type="button" title="Cancel" aria-label="Cancel" onClick={onDone} className="btn-icon">
        <X className="h-4 w-4" />
      </button>
    </form>
  );
}

function LocationRow({ location }: { location: LocationRead }) {
  const deleteLocation = useDeleteLocation();
  const confirm = useConfirm();
  const [editing, setEditing] = useState(false);

  return (
    <li className="flex min-h-14 items-center justify-between gap-2 py-1.5 pl-4 pr-2">
      {editing ? (
        <RenameForm location={location} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <MapPin className="h-4 w-4 shrink-0 text-fern" />
          <span className="font-semibold">{location.name}</span>
          {location.description && <span className="text-sm text-muted">{location.description}</span>}
          <span className="rounded-full bg-sunken px-2 py-0.5 text-xs text-muted">
            {location.plant_count} {location.plant_count === 1 ? 'plant' : 'plants'}
          </span>
        </div>
      )}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          title="Rename"
          aria-label={`Rename ${location.name}`}
          className="btn-icon"
          onClick={() => setEditing(true)}
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Delete"
          aria-label={`Delete ${location.name}`}
          className="btn-icon hover:text-overdue"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${location.name}?`,
              message: 'Plants in this location are kept; they just lose their location.',
              confirmLabel: 'Delete location',
            });
            if (confirmed) deleteLocation.mutate(location.id);
          }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

export function LocationsPage() {
  // Awaited by the route loader; errors reach RouteError.
  const { data: locations } = useSuspenseQuery(locationsQuery);
  const createLocation = useCreateLocation();
  const [name, setName] = useState('');

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="page-title mb-6">Locations</h1>

      <form
        className="mb-6 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          createLocation.mutate({ name: name.trim() }, { onSuccess: () => setName('') });
        }}
      >
        <input
          className="input-base min-w-0 sm:max-w-sm"
          aria-label="New location"
          placeholder="New location, e.g. Living room"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn-primary shrink-0" disabled={createLocation.isPending}>
          <Plus className="h-4 w-4" />
          Add location
        </button>
      </form>

      {locations.length === 0 ? (
        <p className="text-muted">No locations yet. Add rooms or areas where your plants live.</p>
      ) : (
        <ul className="card divide-y divide-line">
          {locations.map((location) => (
            <LocationRow key={location.id} location={location} />
          ))}
        </ul>
      )}
    </div>
  );
}
