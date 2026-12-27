/**
 * 24 original avatar descriptors. The web client renders each one as a generative painted
 * SVG portrait; the descriptors are cosmetic only and are never linked to role assignment.
 */

export type HairStyle =
  | 'short' | 'long' | 'bun' | 'curly' | 'buzz' | 'bald' | 'braid' | 'wavy'
  | 'ponytail' | 'afro' | 'sidepart' | 'bob' | 'locs' | 'swept';
export type FacialHair = 'none' | 'beard' | 'stubble' | 'mustache' | 'goatee';
export type Accessory = 'none' | 'glasses' | 'round_glasses' | 'beanie' | 'earrings' | 'scarf' | 'cap' | 'headband' | 'hood' | 'bandana';
export type Outfit = 'flannel' | 'raincoat' | 'sweater' | 'denim' | 'parka' | 'vest' | 'turtleneck' | 'hoodie';
export type FaceShape = 'oval' | 'round' | 'square' | 'long' | 'heart';
export type Expression = 'neutral' | 'wary' | 'smirk' | 'stern' | 'worried' | 'warm';
export type AgeCue = 'young' | 'mid' | 'older';

export interface AvatarDef {
  id: string;
  title: string;
  skin: string;
  skinShadow: string;
  hair: HairStyle;
  hairColor: string;
  facial: FacialHair;
  accessory: Accessory;
  accessoryColor: string;
  outfit: Outfit;
  outfitColor: string;
  outfitAccent: string;
  face: FaceShape;
  expression: Expression;
  age: AgeCue;
  eyes: string;
}

const SKIN = {
  porcelain: ['#f3d9c6', '#d9b49b'],
  fair: ['#ecc8a8', '#cfa483'],
  sand: ['#e0b48c', '#bf8f68'],
  olive: ['#c99a6b', '#a37850'],
  tan: ['#b98258', '#94623c'],
  bronze: ['#a06a44', '#7c4f30'],
  umber: ['#7d4f33', '#5c3722'],
  deep: ['#5b3826', '#402516'],
} as const;

type SkinKey = keyof typeof SKIN;

function a(
  id: string,
  title: string,
  skin: SkinKey,
  hair: HairStyle,
  hairColor: string,
  facial: FacialHair,
  accessory: Accessory,
  accessoryColor: string,
  outfit: Outfit,
  outfitColor: string,
  outfitAccent: string,
  face: FaceShape,
  expression: Expression,
  age: AgeCue,
  eyes: string,
): AvatarDef {
  const [tone, shadow] = SKIN[skin];
  return { id, title, skin: tone, skinShadow: shadow, hair, hairColor, facial, accessory, accessoryColor, outfit, outfitColor, outfitAccent, face, expression, age, eyes };
}

export const AVATARS: AvatarDef[] = [
  a('ember', 'The Firekeeper', 'olive', 'wavy', '#2b1a12', 'stubble', 'none', '#000', 'flannel', '#8c2f26', '#2a1512', 'square', 'stern', 'mid', '#4a3423'),
  a('heron', 'The Birdwatcher', 'porcelain', 'bun', '#b9783f', 'none', 'round_glasses', '#c9a15a', 'sweater', '#4f6b5c', '#2e4238', 'oval', 'wary', 'mid', '#3f6b58'),
  a('marrow', 'The Ferryman', 'bronze', 'bald', '#1a1410', 'beard', 'none', '#000', 'raincoat', '#c2902b', '#5e4513', 'square', 'neutral', 'older', '#2d2017'),
  a('sable', 'The Novelist', 'deep', 'locs', '#17110d', 'none', 'earrings', '#d8b25a', 'turtleneck', '#22252e', '#0f1015', 'long', 'smirk', 'mid', '#2b1b12'),
  a('wren', 'The Medic', 'fair', 'ponytail', '#d9b46a', 'none', 'none', '#000', 'parka', '#7a1f2b', '#3d0f16', 'heart', 'worried', 'young', '#4c7a98'),
  a('juniper', 'The Ranger', 'tan', 'braid', '#3b2216', 'none', 'cap', '#3d5a3b', 'vest', '#5a6b3a', '#2f3a1e', 'oval', 'stern', 'mid', '#4a3a22'),
  a('cobalt', 'The Engineer', 'umber', 'buzz', '#120c09', 'goatee', 'glasses', '#2b2b2b', 'hoodie', '#2d4a6b', '#162536', 'round', 'neutral', 'young', '#2a1a10'),
  a('rook', 'The Retired Judge', 'porcelain', 'sidepart', '#c9c5bf', 'mustache', 'glasses', '#8a7350', 'sweater', '#6b5a43', '#3b3024', 'long', 'stern', 'older', '#5a6670'),
  a('fennel', 'The Chef', 'sand', 'curly', '#5b2e17', 'none', 'bandana', '#a83a2a', 'denim', '#3e5878', '#1f2c3d', 'round', 'warm', 'mid', '#5a3a1e'),
  a('ash', 'The Photographer', 'fair', 'swept', '#2a2420', 'stubble', 'scarf', '#8f6a3e', 'raincoat', '#2f3b36', '#151c19', 'oval', 'smirk', 'young', '#3b5a4a'),
  a('marigold', 'The Teacher', 'bronze', 'afro', '#22150e', 'none', 'headband', '#d49a2e', 'sweater', '#b5562e', '#5e2b15', 'round', 'warm', 'mid', '#2d1a0e'),
  a('thistle', 'The Botanist', 'porcelain', 'bob', '#7a2f1e', 'none', 'none', '#000', 'turtleneck', '#5b4a6e', '#2c2238', 'heart', 'wary', 'young', '#5d7a52'),
  a('cinder', 'The Mechanic', 'tan', 'short', '#1c1410', 'beard', 'beanie', '#5c2a22', 'flannel', '#2f4a3a', '#16241c', 'square', 'neutral', 'mid', '#3a2a1a'),
  a('lark', 'The Musician', 'umber', 'long', '#1a120c', 'none', 'earrings', '#c0c0c8', 'denim', '#4a5a78', '#20283a', 'oval', 'smirk', 'young', '#2a1a12'),
  a('briar', 'The Hunter', 'olive', 'short', '#4a3020', 'beard', 'cap', '#c96a1e', 'vest', '#a5531c', '#3a1e0c', 'square', 'wary', 'older', '#4a4a30'),
  a('mistral', 'The Pilot', 'sand', 'swept', '#c4a56b', 'none', 'scarf', '#d8cfb8', 'parka', '#4b5a3a', '#252e1c', 'long', 'stern', 'mid', '#6a8aa0'),
  a('quill', 'The Archivist', 'deep', 'short', '#0e0a08', 'mustache', 'round_glasses', '#b08a3a', 'turtleneck', '#6b2f2f', '#331515', 'oval', 'neutral', 'older', '#2a1a10'),
  a('nettle', 'The Activist', 'fair', 'curly', '#2a1810', 'none', 'beanie', '#3a5a6a', 'hoodie', '#6a3a5a', '#33182b', 'heart', 'worried', 'young', '#5a4a3a'),
  a('drover', 'The Rancher', 'bronze', 'sidepart', '#9a948c', 'stubble', 'none', '#000', 'denim', '#5a4430', '#2a2016', 'square', 'warm', 'older', '#3a2a1a'),
  a('vesper', 'The Night Nurse', 'olive', 'ponytail', '#140e0a', 'none', 'none', '#000', 'raincoat', '#2b3f5c', '#121c2a', 'oval', 'wary', 'mid', '#3a2a1e'),
  a('tamsin', 'The Lawyer', 'sand', 'bob', '#1e1612', 'none', 'earrings', '#e0c070', 'turtleneck', '#1f2a24', '#0c120e', 'long', 'smirk', 'mid', '#4a3a28'),
  a('gale', 'The Surveyor', 'umber', 'bald', '#000', 'beard', 'glasses', '#555', 'parka', '#8a3a1e', '#40180a', 'round', 'stern', 'older', '#2a1a10'),
  a('saffron', 'The Influencer', 'tan', 'wavy', '#8a4a20', 'none', 'hood', '#3a3f48', 'hoodie', '#c48a2a', '#5e3f10', 'heart', 'warm', 'young', '#5a3a1a'),
  a('hollis', 'The Caretaker', 'porcelain', 'short', '#6a5040', 'goatee', 'beanie', '#4a4a3a', 'flannel', '#3a4a6a', '#1a2234', 'long', 'neutral', 'older', '#5a6a5a'),
];

export const AVATAR_IDS = AVATARS.map((x) => x.id);

export function avatarById(id: string): AvatarDef | undefined {
  return AVATARS.find((x) => x.id === id);
}

/** Original bot display names (clearly labelled as bots in every view). */
export const BOT_NAMES = [
  'Odessa', 'Linus', 'Priya', 'Teodor', 'Marisol', 'Calder', 'Ines', 'Bram', 'Noor', 'Silas',
  'Greta', 'Rafferty', 'Yuki', 'Desmond', 'Aurelie', 'Kofi', 'Hattie', 'Emeric', 'Solveig', 'Tobiah',
  'Ximena', 'Wendell', 'Ottilie', 'Caspian', 'Rosalind', 'Idris', 'Juno', 'Lazlo',
];

export type PersonaId = 'cautious' | 'contrarian' | 'impulsive' | 'analytical' | 'conciliatory';

export interface PersonaDef {
  id: PersonaId;
  label: string;
  blurb: string;
  /** Tendencies in 0..1 */
  talkativeness: number;
  aggression: number;
  herd: number;
  skepticism: number;
}

export const PERSONAS: Record<PersonaId, PersonaDef> = {
  cautious: { id: 'cautious', label: 'Cautious', blurb: 'Slow to accuse, quick to abstain.', talkativeness: 0.45, aggression: 0.25, herd: 0.45, skepticism: 0.6 },
  contrarian: { id: 'contrarian', label: 'Contrarian', blurb: 'Distrusts any crowd, including this one.', talkativeness: 0.7, aggression: 0.6, herd: 0.1, skepticism: 0.85 },
  impulsive: { id: 'impulsive', label: 'Impulsive', blurb: 'Gut first, reasons later.', talkativeness: 0.85, aggression: 0.85, herd: 0.6, skepticism: 0.3 },
  analytical: { id: 'analytical', label: 'Analytical', blurb: 'Reads the vote record like a ledger.', talkativeness: 0.6, aggression: 0.5, herd: 0.3, skepticism: 0.7 },
  conciliatory: { id: 'conciliatory', label: 'Conciliatory', blurb: 'Wants the group to agree on something.', talkativeness: 0.65, aggression: 0.3, herd: 0.8, skepticism: 0.4 },
};

export const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];
