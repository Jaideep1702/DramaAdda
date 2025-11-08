import React, { useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import { avataaars } from '@dicebear/collection';

interface PlayerAvatarProps {
  seed: string;
  size?: number;
  className?: string;
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({ 
  seed, 
  size = 48, 
  className = '' 
}) => {
  const avatarUri = useMemo(() => {
    return createAvatar(avataaars, {
      seed: seed,
      size: size,
    }).toDataUri();
  }, [seed, size]);

  return (
    <img 
      src={avatarUri} 
      alt={`${seed}'s avatar`} 
      className={`rounded-full ${className}`}
      style={{ width: size, height: size }}
    />
  );
};

