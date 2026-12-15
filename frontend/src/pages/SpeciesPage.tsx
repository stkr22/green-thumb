import { useDeferredValue, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Pencil, Plus, Search, Sprout, Trash2 } from 'lucide-react';

import { useApplySeasonPlan } from '../api/hooks/useSeasons';
import { useCreateSpecies, useDeleteSpecies, useUpdateSpecies } from '../api/hooks/useSpecies';
import { speciesQuery } from '../api/queries';
import type { SpeciesListItem } from '../api/types';
import { useConfirm } from '../components/Confirm';
import { Modal } from '../components/Modal';
import { SpeciesForm } from '../components/SpeciesForm';
import { useToast } from '../components/Toast';

function intervalSummary(species: SpeciesListItem): string {
  const entries = Object.entries(species.default_intervals);
  if (entries.length === 0) return '';
  return entries.map(([eventType, days]) => `${eventType} every ${days}d`).join(', ');
}

function SpeciesRow({ species, onEdit }: { species: SpeciesListItem; onEdit: () => void }) {
  const deleteSpecies = useDeleteSpecies();
  const confirm = useConfirm();
  const summary = intervalSummary(species);

  return (
    <li className="flex items-center justify-between gap-2 py-2.5 pl-4 pr-2">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Sprout className="h-4 w-4 shrink-0 text-fern" />
          <span className="font-semibold">{species.name}</span>
          {species.scientific_name && <span className="text-sm italic text-muted">{species.scientific_name}</span>}
          <span className="rounded-full bg-sunken px-2 py-0.5 text-xs text-muted">
            {species.plant_count} {species.plant_count === 1 ? 'plant' : 'plants'}
          </span>
          {species.toxicity && (
            <span className="rounded-full bg-overdue-soft px-2 py-0.5 text-xs text-overdue">{species.toxicity}</span>
          )}
          {species.deadheading && (
            <span className="rounded-full bg-soon-soft px-2 py-0.5 text-xs text-soon">deadheading</span>
          )}
        </div>
        {summary && <p className="mt-1 text-xs text-muted">{summary}</p>}
      </div>
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          title="Edit"
          aria-label={`Edit ${species.name}`}
          className="btn-icon"
          onClick={onEdit}
        >
          <Pencil className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Delete"
          aria-label={`Delete ${species.name}`}
          className="btn-icon hover:text-overdue"
          onClick={async () => {
            const confirmed = await confirm({
              title: `Delete ${species.name}?`,
              message: 'Plants of this species are kept; they lose the species link and its care guide.',
              confirmLabel: 'Delete species',
            });
            if (confirmed) deleteSpecies.mutate(species.id);
          }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </li>
  );
}

export function SpeciesPage() {
  const [search, setSearch] = useState('');
  // Query on the deferred value: a new search suspends only the deferred
  // render, so typing stays responsive and the current list stays visible.
  // The unfiltered list was awaited by the route loader.
  const deferredSearch = useDeferredValue(search.trim());
  const { data: species } = useSuspenseQuery(speciesQuery(deferredSearch));
  const createSpecies = useCreateSpecies();
  const updateSpecies = useUpdateSpecies();
  const applySeasonPlan = useApplySeasonPlan();
  const { notify } = useToast();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<SpeciesListItem | null>(null);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h1 className="page-title">Species</h1>
        <button type="button" className="btn-primary" onClick={() => setAddOpen(true)}>
          <Plus className="h-4 w-4" />
          Add species
        </button>
      </div>

      <div className="relative mb-6 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input
          type="search"
          aria-label="Search species"
          className="input-base pl-9"
          placeholder="Search species…"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      {species.length === 0 ? (
        <p className="text-muted">
          {search
            ? 'No species match your search.'
            : 'No species yet. Add one to share care advice and default reminders across plants of the same kind.'}
        </p>
      ) : (
        <ul className="card divide-y divide-line" aria-busy={deferredSearch !== search.trim()}>
          {species.map((item) => (
            <SpeciesRow key={item.id} species={item} onEdit={() => setEditing(item)} />
          ))}
        </ul>
      )}

      <Modal title="Add species" open={addOpen} onClose={() => setAddOpen(false)}>
        <SpeciesForm
          submitLabel="Create species"
          busy={createSpecies.isPending}
          onSubmit={(payload) => {
            createSpecies.mutate(payload, {
              onSuccess: (created) => {
                notify(`${created.name} created`);
                setAddOpen(false);
              },
            });
          }}
        />
      </Modal>

      <Modal title={`Edit ${editing?.name ?? ''}`} open={editing !== null} onClose={() => setEditing(null)}>
        {editing && (
          <SpeciesForm
            initial={editing}
            submitLabel="Save changes"
            busy={updateSpecies.isPending}
            onSubmit={(payload) => {
              updateSpecies.mutate(
                { id: editing.id, ...payload },
                {
                  onSuccess: () => {
                    // Season plans are copied onto reminders when a plant is
                    // created, so an edit only reaches existing plants if the
                    // user asks for it. Offering it here is the moment it
                    // makes sense; per-plant tuning is what the copy protects.
                    notify(`${payload.name} updated`, 'success', {
                      label: 'Apply pace to existing plants',
                      onClick: () =>
                        applySeasonPlan.mutate(editing.id, {
                          onSuccess: (result) =>
                            notify(
                              `Seasonal pace applied to ${result.reminders_updated} ${
                                result.reminders_updated === 1 ? 'reminder' : 'reminders'
                              }`,
                            ),
                        }),
                    });
                    setEditing(null);
                  },
                },
              );
            }}
          />
        )}
      </Modal>
    </div>
  );
}
