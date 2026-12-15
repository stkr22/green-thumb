// A plant's face: its cover photo cropped to the leaf shape, or its initial on
// a tint picked from its name. Most plants never get a photo, so the stable
// per-plant tint and letter are what let people recognise a plant in a list
// before reading its name.

import { thumbnailUrl } from '../api/client';

// Botanical tints that hold their contrast in both colour schemes.
const TINTS = [
  'bg-[#d3e8cf] text-[#2c5a30] dark:bg-[#21402a] dark:text-[#a8dcaa]',
  'bg-[#e2e7c4] text-[#4e5a17] dark:bg-[#343a19] dark:text-[#d5df92]',
  'bg-[#cfe5e0] text-[#1f5a50] dark:bg-[#183a35] dark:text-[#9ed9cc]',
  'bg-[#e6dccb] text-[#6a4b22] dark:bg-[#3b2f1d] dark:text-[#e3c79a]',
  'bg-[#d9e0ee] text-[#334d78] dark:bg-[#222f45] dark:text-[#aec4ea]',
];

function tintFor(name: string): string {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return TINTS[hash % TINTS.length] ?? TINTS[0]!;
}

const SIZES = {
  sm: 'h-11 w-11 text-xl',
  md: 'h-16 w-16 text-3xl',
  lg: 'h-24 w-24 text-5xl',
};

interface PlantAvatarProps {
  name: string;
  photoId?: string | null;
  size?: keyof typeof SIZES;
}

export function PlantAvatar({ name, photoId, size = 'md' }: PlantAvatarProps) {
  const box = `leaf shrink-0 ${SIZES[size]}`;
  if (photoId) {
    // Decorative: the plant's name is always right next to it.
    return <img src={thumbnailUrl(photoId)} alt="" loading="lazy" className={`${box} object-cover`} />;
  }
  return (
    <span aria-hidden="true" className={`${box} font-display flex items-center justify-center ${tintFor(name)}`}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
