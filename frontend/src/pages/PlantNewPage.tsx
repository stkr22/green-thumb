import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Camera } from 'lucide-react';

import { uploadPhoto } from '../api/hooks/usePhotos';
import { setCoverPhoto, useCreatePlant } from '../api/hooks/usePlants';
import { plantKeys } from '../api/queries';
import { Field } from '../components/Field';
import { PlantForm } from '../components/PlantForm';
import { useToast } from '../components/Toast';

export function PlantNewPage() {
  const navigate = useNavigate();
  const createPlant = useCreatePlant();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoName, setPhotoName] = useState<string>('');

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="page-title mb-6">Add plant</h1>
      <div className="card p-5 sm:p-6">
        <PlantForm
          submitLabel="Create plant"
          busy={createPlant.isPending}
          onSubmit={(payload) => {
            createPlant.mutate(payload, {
              onSuccess: async (plant) => {
                // The plant exists from here on, so always move to it: staying on
                // the form after a failed photo upload invites a duplicate submit.
                const file = fileInputRef.current?.files?.[0];
                let photoError: string | null = null;
                if (file) {
                  try {
                    // The photo picked while creating the plant is its face.
                    const photo = await uploadPhoto(plant.id, file);
                    await setCoverPhoto(plant.id, photo.id);
                    // Created before the cover existed; refresh the cards and detail.
                    void queryClient.invalidateQueries({ queryKey: plantKeys.all });
                  } catch (error) {
                    photoError = error instanceof Error ? error.message : 'upload failed';
                  }
                }
                if (photoError) notify(`${plant.name} created, but the photo was not saved: ${photoError}`, 'error');
                else notify(`${plant.name} created`);
                navigate(`/plants/${plant.id}`);
              },
            });
          }}
        >
          <Field label="Photo (optional)">
            {(id) => (
              <>
                <button type="button" className="btn-secondary" onClick={() => fileInputRef.current?.click()}>
                  <Camera className="h-4 w-4" />
                  {photoName || 'Choose photo'}
                </button>
                <input
                  id={id}
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => setPhotoName(event.target.files?.[0]?.name ?? '')}
                />
              </>
            )}
          </Field>
        </PlantForm>
      </div>
    </div>
  );
}
