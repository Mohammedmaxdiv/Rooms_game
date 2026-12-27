import { useEffect, useState } from 'react';
import { CHARACTER_MAP } from '../../data/characters/characters';
import { getCachedPortrait, subscribePortrait } from './portraitRenderer';
import { CharacterCustomization, CharacterId } from '../../shared/types/lobby';

interface OperatorGlyphProps {
  characterId: CharacterId;
  customization?: CharacterCustomization;
  className?: string;
  /** Kept only for API compatibility — format badges (GLB/VRM) are never shown. */
  showFormatBadge?: boolean;
}

/**
 * Displays a REAL captured 3D portrait photo of the actual character model.
 * Never renders hand-drawn SVG characters or GLB/VRM format labels.
 */
export function OperatorGlyph({
  characterId,
  customization,
  className = 'w-full h-full',
}: OperatorGlyphProps) {
  const def = CHARACTER_MAP[characterId];
  const [photoUrl, setPhotoUrl] = useState<string | null>(() =>
    getCachedPortrait(characterId, customization),
  );

  useEffect(() => {
    setPhotoUrl(getCachedPortrait(characterId, customization));
    return subscribePortrait(characterId, customization, (url) => {
      setPhotoUrl(url);
    });
  }, [
    characterId,
    customization?.outfitId,
    customization?.outfitTintHex,
    customization?.pantsHex,
    customization?.hairColorHex,
  ]);

  if (photoUrl) {
    return (
      <div className={`relative overflow-hidden bg-[#0b0b0d] ${className}`}>
        <img
          src={photoUrl}
          alt={def ? def.nameEn : characterId}
          className="w-full h-full object-cover object-[50%_20%] block select-none"
          draggable={false}
        />
      </div>
    );
  }

  // Minimal obsidian shimmer placeholder while the real 3D photo is being captured
  return (
    <div
      className={`relative overflow-hidden bg-[#141418] flex items-center justify-center ${className}`}
      aria-label={def ? def.nameEn : characterId}
    >
      <div className="w-5 h-5 rounded-full border-2 border-[#8c6d1f]/40 border-t-[#d4af37] animate-spin" />
    </div>
  );
}
