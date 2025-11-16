import { avataaars, bottts, lorelei, bigEars } from '@dicebear/collection';

export const DEFAULT_AVATAR_SEED = 'happy';
export const DEFAULT_AVATAR_STYLE = 'Human';

export const SEED_OPTIONS = [
  'happy',
  'cool',
  'smart',
  'brave',
  'kind',
  'funny',
  'wild',
  'calm',
  'swift',
  'bold',
  'zen',
  'fire',
  'ice',
  'star',
  'moon',
  'sun',
];

export const AVATAR_STYLES = [
  { name: 'Human', collection: avataaars },
  { name: 'Robot', collection: bottts },
  { name: 'Person', collection: lorelei },
  { name: 'Cartoon', collection: bigEars },
] as const;

export type AvatarStyleName = (typeof AVATAR_STYLES)[number]['name'];

const AVATAR_STYLE_MAP: Record<AvatarStyleName, (typeof AVATAR_STYLES)[number]['collection']> =
  AVATAR_STYLES.reduce((acc, style) => {
    acc[style.name] = style.collection;
    return acc;
  }, {} as Record<AvatarStyleName, (typeof AVATAR_STYLES)[number]['collection']>);

export const getAvatarCollection = (style?: string) => {
  if (style && style in AVATAR_STYLE_MAP) {
    return AVATAR_STYLE_MAP[style as AvatarStyleName];
  }
  return AVATAR_STYLE_MAP[DEFAULT_AVATAR_STYLE];
};

export const getDeterministicAvatar = (identifier: string) => {
  if (!identifier) {
    return {
      seed: DEFAULT_AVATAR_SEED,
      style: DEFAULT_AVATAR_STYLE as AvatarStyleName,
    };
  }

  const normalized = identifier.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash << 5) - hash + normalized.charCodeAt(i);
    hash |= 0; // Convert to 32bit integer
  }

  const seedIndex = Math.abs(hash) % SEED_OPTIONS.length;
  const styleIndex = Math.abs(hash >> 3) % AVATAR_STYLES.length;

  return {
    seed: SEED_OPTIONS[seedIndex],
    style: AVATAR_STYLES[styleIndex].name,
  };
};
