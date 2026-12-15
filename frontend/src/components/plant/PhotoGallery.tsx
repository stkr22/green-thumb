import { useRef, useState } from 'react';
import { Camera, Star, Trash2 } from 'lucide-react';

import { thumbnailUrl } from '../../api/client';
import { useDeletePhoto, usePhotos, useUploadPhoto } from '../../api/hooks/usePhotos';
import { useSetCoverPhoto } from '../../api/hooks/usePlants';
import { formatDate } from '../../lib/dates';
import { useConfirm } from '../Confirm';
import { useToast } from '../Toast';

export function PhotoGallery({ plantId, coverPhotoId }: { plantId: string; coverPhotoId: string | null }) {
  const { data: photos = [] } = usePhotos(plantId);
  const uploadPhoto = useUploadPhoto(plantId);
  const deletePhoto = useDeletePhoto(plantId);
  const setCover = useSetCoverPhoto(plantId);
  const { notify } = useToast();
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(0);

  const uploadFiles = async (files: FileList) => {
    setUploading(files.length);
    try {
      // Sequential keeps the requests small-server friendly and the counter honest.
      // A rejected file (too large, not an image) is reported by the global
      // mutation toast and must not stop the rest of the batch.
      for (const file of Array.from(files)) {
        await uploadPhoto.mutateAsync(file).catch(() => undefined);
        setUploading((count) => count - 1);
      }
    } finally {
      setUploading(0);
    }
  };

  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="section-title">Photos</h2>
        <button
          type="button"
          className="btn-secondary px-3 py-1.5"
          disabled={uploading > 0}
          onClick={() => fileInputRef.current?.click()}
        >
          <Camera className="h-4 w-4" />
          {uploading > 0 ? `Uploading ${uploading}…` : 'Upload'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-label="Upload photos"
          onChange={(event) => {
            if (event.target.files?.length) void uploadFiles(event.target.files);
            event.target.value = '';
          }}
        />
      </div>
      {photos.length === 0 ? (
        <p className="text-sm text-muted">No photos yet. A photo every few months shows how it grows.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo) => {
            const isCover = photo.id === coverPhotoId;
            return (
              <li key={photo.id} className="group relative">
                <img
                  src={thumbnailUrl(photo.id)}
                  alt={`Photo from ${formatDate(photo.uploaded_at)}`}
                  loading="lazy"
                  width={400}
                  height={128}
                  className="h-36 w-full rounded-2xl object-cover"
                />
                {/* Always visible on touch screens; hover/focus-revealed on desktop. */}
                <div className="absolute inset-0 flex items-end justify-between rounded-2xl bg-black/20 p-2 sm:bg-black/30 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                  <button
                    type="button"
                    aria-pressed={isCover}
                    aria-label={isCover ? 'Current cover photo' : 'Set as cover photo'}
                    title={isCover ? 'Current cover photo' : 'Set as cover photo'}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-amber-600 hover:bg-white"
                    onClick={() => setCover.mutate(photo.id)}
                  >
                    <Star className="h-4 w-4" fill={isCover ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete photo"
                    title="Delete photo"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-red-700 hover:bg-white"
                    onClick={async () => {
                      // Unlike logs/reminders, a photo can't be restored client-side.
                      const confirmed = await confirm({
                        title: 'Delete this photo?',
                        message: 'The photo cannot be restored afterwards.',
                        confirmLabel: 'Delete photo',
                      });
                      if (confirmed) deletePhoto.mutate(photo.id, { onSuccess: () => notify('Photo deleted') });
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
