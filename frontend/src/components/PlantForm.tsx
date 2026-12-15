// Shared create/edit plant form (React Hook Form + Zod). Tags are entered as a
// comma-separated string and converted on submit. Species is picked from the
// shared species library (with inline creation); the free-text species fields
// are an opt-in fallback for plants without a species link, so the form
// doesn't open with three species fields.

import { useState } from 'react';
import type { ReactNode } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
// zod/mini: same validation, tree-shakable functional API, much smaller bundle.
import { z } from 'zod/mini';

import { useLocations } from '../api/hooks/useLocations';
import { useCreateSpecies, useSpecies } from '../api/hooks/useSpecies';
import type { PlantCreate, PlantDetail } from '../api/types';
import { Field } from './Field';
import { Modal } from './Modal';
import { SpeciesForm } from './SpeciesForm';

const plantFormSchema = z.object({
  name: z.string().check(z.minLength(1, 'Name is required'), z.maxLength(200)),
  species_id: z.string(),
  species_name: z.string(),
  scientific_name: z.string(),
  location_id: z.string(),
  notes: z.string(),
  tags: z.string(),
});

type PlantFormValues = z.infer<typeof plantFormSchema>;

function toPlantPayload(values: PlantFormValues): PlantCreate {
  return {
    name: values.name,
    species_id: values.species_id || null,
    species_name: values.species_name || null,
    scientific_name: values.scientific_name || null,
    location_id: values.location_id || null,
    notes: values.notes || null,
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
  };
}

interface PlantFormProps {
  initial?: PlantDetail;
  submitLabel: string;
  busy: boolean;
  onSubmit: (payload: PlantCreate) => void;
  /** Extra controls rendered just above the submit button (e.g. a photo picker). */
  children?: ReactNode;
}

export function PlantForm({ initial, submitLabel, busy, onSubmit, children }: PlantFormProps) {
  const { data: locations = [] } = useLocations();
  const { data: speciesList = [] } = useSpecies();
  const createSpecies = useCreateSpecies();
  const [newSpeciesOpen, setNewSpeciesOpen] = useState(false);
  const form = useForm<PlantFormValues>({
    resolver: zodResolver(plantFormSchema),
    defaultValues: {
      name: initial?.name ?? '',
      species_id: initial?.species_id ?? '',
      species_name: initial?.species_name ?? '',
      scientific_name: initial?.scientific_name ?? '',
      location_id: initial?.location_id ?? '',
      notes: initial?.notes ?? '',
      tags: initial?.tags.join(', ') ?? '',
    },
  });
  const speciesId = useWatch({ control: form.control, name: 'species_id' });
  // Open from the start when editing a plant that already uses the free text.
  const [manualSpecies, setManualSpecies] = useState(Boolean(initial?.species_name || initial?.scientific_name));

  return (
    <>
      <form
        className="flex flex-col gap-4"
        onSubmit={form.handleSubmit((values) => onSubmit(toPlantPayload(values)))}
      >
        <Field label="Name" error={form.formState.errors.name?.message}>
          {(id) => <input id={id} className="input-base" placeholder="My Monstera" {...form.register('name')} />}
        </Field>

        <Field
          label="Species"
          hint={!initial && speciesId ? "The species' default care reminders are added automatically." : undefined}
        >
          {(id) => (
            <div className="flex gap-2">
              <select id={id} className="input-base" {...form.register('species_id')}>
                <option value="">No species</option>
                {speciesList.map((species) => (
                  <option key={species.id} value={species.id}>
                    {species.name}
                    {species.scientific_name ? ` (${species.scientific_name})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn-secondary shrink-0 px-3"
                title="Create a new species"
                onClick={() => setNewSpeciesOpen(true)}
              >
                <Plus className="h-4 w-4" />
                New
              </button>
            </div>
          )}
        </Field>

        {/* Free-text fallback for plants that aren't worth a species entry. */}
        {!speciesId && !manualSpecies && (
          <button
            type="button"
            className="-mt-2 self-start text-sm font-medium text-fern underline-offset-2 hover:underline"
            onClick={() => setManualSpecies(true)}
          >
            Not in the list? Type the species instead
          </button>
        )}
        {!speciesId && manualSpecies && (
          <>
            <Field label="Species (free text)">
              {(id) => <input id={id} className="input-base" placeholder="Monstera" {...form.register('species_name')} />}
            </Field>
            <Field label="Scientific name">
              {(id) => (
                <input id={id} className="input-base" placeholder="Monstera deliciosa" {...form.register('scientific_name')} />
              )}
            </Field>
          </>
        )}

        <Field label="Location">
          {(id) => (
            <select id={id} className="input-base" {...form.register('location_id')}>
              <option value="">No location</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="Tags (comma-separated)">
          {(id) => <input id={id} className="input-base" placeholder="tropical, low-light" {...form.register('tags')} />}
        </Field>

        <Field label="Notes">
          {(id) => <textarea id={id} className="input-base" rows={3} {...form.register('notes')} />}
        </Field>

        {children}

        <button type="submit" className="btn-primary mt-2 self-start" disabled={busy}>
          {submitLabel}
        </button>
      </form>

      {/* Sibling of the form: nesting a <form> inside a <form> is invalid HTML. */}
      <Modal title="New species" open={newSpeciesOpen} onClose={() => setNewSpeciesOpen(false)}>
        <SpeciesForm
          submitLabel="Create species"
          busy={createSpecies.isPending}
          onSubmit={(payload) => {
            createSpecies.mutate(payload, {
              onSuccess: (created) => {
                form.setValue('species_id', created.id);
                setNewSpeciesOpen(false);
              },
            });
          }}
        />
      </Modal>
    </>
  );
}
