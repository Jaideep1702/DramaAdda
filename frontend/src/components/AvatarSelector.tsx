import React, { useState, useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import { avataaars, bottts, lorelei, bigEars } from '@dicebear/collection';

// Available avatar styles
const AVATAR_STYLES = [
  { name: 'Human', collection: avataaars },
  { name: 'Robot', collection: bottts },
  { name: 'Person', collection: lorelei },
  { name: 'Cartoon', collection: bigEars },
];

// Seed options for variety
const SEED_OPTIONS = [
  'happy', 'cool', 'smart', 'brave', 'kind', 'funny', 'wild', 'calm',
  'swift', 'bold', 'zen', 'fire', 'ice', 'star', 'moon', 'sun'
];

interface AvatarSelectorProps {
  onSelect: (avatarSeed: string, avatarStyle: string) => void;
  initialSeed?: string;
  initialStyle?: string;
}

export const AvatarSelector: React.FC<AvatarSelectorProps> = ({ 
  onSelect, 
  initialSeed = 'happy', 
  initialStyle = 'Human' 
}) => {
  const [selectedSeed, setSelectedSeed] = useState(initialSeed);
  const [selectedStyle, setSelectedStyle] = useState(initialStyle);

  const handleSeedSelect = (seed: string) => {
    setSelectedSeed(seed);
    onSelect(seed, selectedStyle);
  };

  const handleStyleSelect = (styleName: string) => {
    setSelectedStyle(styleName);
    onSelect(selectedSeed, styleName);
  };

  const generateAvatarUri = (seed: string, styleName: string) => {
    const style = AVATAR_STYLES.find(s => s.name === styleName);
    if (!style) return '';
    
    return createAvatar(style.collection as any, {
      seed: seed,
      size: 64,
    }).toDataUri();
  };

  const currentAvatarUri = useMemo(() => {
    return generateAvatarUri(selectedSeed, selectedStyle);
  }, [selectedSeed, selectedStyle]);

  return (
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-3">
        Choose Your Avatar
      </label>
      
      {/* Style Selection */}
      <div className="mb-3">
        <div className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">Avatar Style:</div>
        <div className="flex gap-2 flex-wrap">
          {AVATAR_STYLES.map((style) => (
            <button
              key={style.name}
              type="button"
              onClick={() => handleStyleSelect(style.name)}
              className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all ${
                selectedStyle === style.name
                  ? 'bg-gradient-to-r from-purple-500 to-pink-500 text-white ring-2 ring-purple-600 shadow-lg transform scale-105'
                  : 'bg-gray-100 hover:bg-gray-200 text-gray-700 hover:shadow-md'
              }`}
            >
              {style.name}
            </button>
          ))}
        </div>
      </div>

      {/* Seed Selection */}
      <div className="mb-3">
        <div className="text-xs font-semibold text-gray-600 mb-2 uppercase tracking-wide">Character:</div>
        <div className="grid grid-cols-4 gap-2 p-3 bg-gray-50 rounded-lg max-h-60 overflow-y-auto border border-gray-200">
          {SEED_OPTIONS.map((seed) => {
            const avatarUri = generateAvatarUri(seed, selectedStyle);
            return (
              <button
                key={seed}
                type="button"
                onClick={() => handleSeedSelect(seed)}
                className={`p-2 rounded-lg transition-all hover:scale-110 ${
                  selectedSeed === seed
                    ? 'bg-gradient-to-br from-purple-500 to-pink-500 ring-2 ring-purple-600 scale-110 shadow-lg'
                    : 'bg-white hover:bg-gray-100 hover:shadow-md'
                }`}
                title={`Select ${seed}`}
              >
                <img 
                  src={avatarUri} 
                  alt={seed} 
                  className="w-full h-full rounded-lg"
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview */}
      <div className="text-center mt-4 p-4 bg-gradient-to-br from-purple-50 to-pink-50 rounded-xl border-2 border-purple-200">
        <div className="text-xs font-bold text-gray-600 mb-2 uppercase tracking-wide">Your Avatar:</div>
        <div className="flex justify-center">
          <div className="relative">
            <img 
              src={currentAvatarUri} 
              alt="Selected avatar" 
              className="w-24 h-24 rounded-full border-4 border-white shadow-xl"
            />
            <div className="absolute -bottom-2 -right-2 bg-green-500 text-white text-xs font-bold px-2 py-1 rounded-full shadow-lg">
              Ready!
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

