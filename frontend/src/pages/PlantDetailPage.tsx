import { useRef, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { Camera, MapPin, Pencil, Trash2 } from 'lucide-react';

import { photoUrl } from '../api/client';
import { useCreateLog } from '../api/hooks/useLogs';
import { useUploadPhoto } from '../api/hooks/usePhotos';
import { useDeletePlant, usePlant, useSetCoverPhoto, useUpdatePlant } from '../api/hooks/usePlants';
import { locationsQuery } from '../api/queries';
import type { PlantDetail } from '../api/types';
import { useConfirm } from '../components/Confirm';
import { Field } from '../components/Field';
import { Modal } from '../components/Modal';
import { PlantAvatar } from '../components/PlantAvatar';
import { PlantForm } from '../components/PlantForm';
import { useToast } from '../components/Toast';
import { CareActions } from '../components/plant/CareActions';
import { CareGuide } from '../components/plant/CareGuide';
import { CareHistory } from '../components/plant/CareHistory';
import { PhotoGallery } from '../components/plant/PhotoGallery';
import { RemindersSection } from '../components/plant/RemindersSection';

function speciesLine(plant: PlantDetail): string {
  const name = plant.species?.name ?? plant.species_name;
  const scientific = plant.species?.scientific_name ?? plant.scientific_name;
  return [name, scientific].filter(Boolean).join(' · ');
}

function CustomLogForm({ plantId, onDone }: { plantId: string; onDone: () => void }) {
  const createLog = useCreateLog(plantId);
  const { notify } = useToast();
  const [eventType, setEventType] = useState('');
  const [notes, setNotes] = useState('');

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const type = eventType.trim();
        if (!type) return;
        createLog.mutate(
          { event_type: type, notes: notes || null },
          {
            onSuccess: () => {
              notify(`${type} logged`);
              onDone();
            },
          },
        );
      }}
    >
      <Field label="Event type">
        {(id) => (
          <input
            id={id}
            className="input-base"
            placeholder="misting, pruning, …"
            required
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          />
        )}
      </Field>
      <Field label="Notes (optional)">
        {(id) => (
          <textarea id={id} className="input-base" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        )}
      </Field>
      <button type="submit" className="btn-primary self-start" disabled={createLog.isPending}>
        Log event
      </button>
    </form>
  );
}

/** Header button for plants without a cover: the first photo becomes the cover. */
function AddCoverPhotoButton({ plantId }: { plantId: string }) {
  const uploadPhoto = useUploadPhoto(plantId);
  const setCover = useSetCoverPhoto(plantId);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = uploadPhoto.isPending || setCover.isPending;

  return (
    <>
      <button type="button" className="btn-secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
        <Camera className="h-4 w-4" />
        {busy ? 'Uploading…' : 'Add photo'}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="Add a cover photo"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) uploadPhoto.mutate(file, { onSuccess: (photo) => setCover.mutate(photo.id) });
        }}
      />
    </>
  );
}

export function PlantDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const confirm = useConfirm();
  // Both awaited by the route loader; a missing plant ends up on RouteError.
  const { data: plant } = usePlant(id);
  const { data: locations } = useSuspenseQuery(locationsQuery);
  const updatePlant = useUpdatePlant(id);
  const deletePlant = useDeletePlant();
  const [editOpen, setEditOpen] = useState(false);
  const [customLogOpen, setCustomLogOpen] = useState(false);

  const locationName = locations.find((location) => location.id === plant.location_id)?.name;
  const species = speciesLine(plant);
  const hasCover = Boolean(plant.cover_photo_id);

  const handleDelete = async () => {
    const confirmed = await confirm({
      title: `Delete ${plant.name}?`,
      message: 'Its photos, care history and reminders are deleted too. This cannot be undone.',
      confirmLabel: 'Delete plant',
    });
    if (!confirmed) return;
    deletePlant.mutate(plant.id, {
      onSuccess: () => {
        notify(`${plant.name} deleted`);
        navigate('/plants');
      },
    });
  };

  // Sections run from daily use to reference: log care, see what's due next,
  // then the care guide, photos and the full history.
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:gap-6">
      <div className="card overflow-hidden">
        {plant.cover_photo_id && (
          <img src={photoUrl(plant.cover_photo_id)} alt={plant.name} className="h-56 w-full object-cover sm:h-80" />
        )}
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-4">
            {!hasCover && <PlantAvatar name={plant.name} size="lg" />}
            <div className="min-w-0 flex-1 basis-48">
              <h1 className="page-title break-words sm:text-5xl">{plant.name}</h1>
              {species && <p className="mt-1 italic text-muted">{species}</p>}
              {(locationName || plant.tags.length > 0) && (
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                  {locationName && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {locationName}
                    </span>
                  )}
                  {plant.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-sunken px-2 py-0.5 text-xs">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {!hasCover && <AddCoverPhotoButton plantId={plant.id} />}
              <button type="button" className="btn-secondary" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" />
                Edit
              </button>
              <button
                type="button"
                className="btn-danger h-10 w-10 px-0"
                aria-label={`Delete ${plant.name}`}
                title={`Delete ${plant.name}`}
                onClick={() => void handleDelete()}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
          {plant.notes && <p className="mt-4 max-w-prose text-sm text-muted">{plant.notes}</p>}

          <div className="mt-5">
            <CareActions plant={plant} onCustom={() => setCustomLogOpen(true)} />
          </div>
        </div>
      </div>

      <RemindersSection plantId={plant.id} />
      <CareGuide plant={plant} />
      <PhotoGallery plantId={plant.id} coverPhotoId={plant.cover_photo_id} />
      <CareHistory plantId={plant.id} />

      <Modal title={`Edit ${plant.name}`} open={editOpen} onClose={() => setEditOpen(false)}>
        <PlantForm
          initial={plant}
          submitLabel="Save changes"
          busy={updatePlant.isPending}
          onSubmit={(payload) => updatePlant.mutate(payload, { onSuccess: () => setEditOpen(false) })}
        />
      </Modal>

      <Modal title="Log custom care event" open={customLogOpen} onClose={() => setCustomLogOpen(false)}>
        <CustomLogForm plantId={plant.id} onDone={() => setCustomLogOpen(false)} />
      </Modal>
    </div>
  );
}
