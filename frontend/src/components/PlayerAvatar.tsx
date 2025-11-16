import React, { useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE, getAvatarCollection } from '../utils/avatar';

interface PlayerAvatarProps {
  seed?: string;
  style?: string;
  size?: number;
  className?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({ 
  seed = DEFAULT_AVATAR_SEED, 
  style = DEFAULT_AVATAR_STYLE,
  size = 48, 
  className = '' 
}) => {
  const avatarUri = useMemo(() => {
    const collection = getAvatarCollection(style);
    return createAvatar(collection as any, {
      seed,
      size,
    }).toDataUri();
  }, [seed, size, style]);

  return (
    <img 
      src={avatarUri} 
        alt={`${seed}'s avatar`} 
      className={`rounded-full ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

