import { CURATED_ARTWORK, type ArtworkItem } from '@royal-puzzle/shared';

export interface ArtworkCollectionPage {
  slug: string;
  title: string;
  metaTitle: string;
  description: string;
  intro: string;
  artworkIds: string[];
}

export const ARTWORK_COLLECTIONS: ArtworkCollectionPage[] = [
  {
    slug: 'fantasy-picture-puzzles',
    title: 'Fantasy & Royal Classic Picture Puzzles',
    metaTitle: 'Free Fantasy & Royal Picture Puzzles Online — Sliding Tile Collection | Royal Puzzle',
    description:
      'Play free online fantasy and royal sliding picture puzzles including Mona Lisa, King Louis XIV, Queen Elizabeth I, floating palaces, and gilded crowns.',
    intro:
      'Step into an illustrated royal gallery combining iconic historical portraits like Mona Lisa and King Louis XIV with original fantasy paintings. Every artwork is playable across 3×3 to 6×6 sliding grids with seven visual variants.',
    artworkIds: [
      'mona_lisa_davinci',
      'king_louis_xiv_rigaud',
      'queen_elizabeth_armada',
      'napoleon_crossing_alps',
      'starry_night_vangogh',
      'girl_pearl_earring_vermeer',
      'royal_crown_chamber',
      'floating_sanctum',
    ],
  },
  {
    slug: 'castle-picture-puzzles',
    title: 'Castle Picture Puzzles',
    metaTitle: 'Free Castle Picture Puzzles Online — Gothic & Royal Fortresses | Royal Puzzle',
    description:
      'Solve free online castle sliding puzzles featuring Neuschwanstein Royal Castle, moonlit gothic citadels, sky-borne palaces, and 16-bit keeps.',
    intro:
      'Architectural spires, bridges, stained glass, and glowing fortress windows make castle artwork ideal for sliding tile puzzles—offering crisp vertical and horizontal landmarks in every quadrant.',
    artworkIds: ['neuschwanstein_royal_castle', 'obsidian_citadel', 'floating_sanctum', 'renaissance_masquerade', 'retro_kingdom_keep'],
  },
  {
    slug: 'dragon-image-puzzles',
    title: 'Dragon & Mythic Creature Image Puzzles',
    metaTitle: 'Free Dragon Image Puzzles Online — Sliding Fantasy Creatures | Royal Puzzle',
    description:
      'Play free dragon and mythic creature sliding picture puzzles online, including the Emerald Wyrm of the Gilded Vault and the Crimson Phoenix.',
    intro:
      'Rich scales, treasure hoards, and blazing wings create dramatic color contrast that makes dragon and mythic creature puzzles rewarding to reassemble on 4×4 and 5×5 grids.',
    artworkIds: ['emerald_wyrm', 'crimson_phoenix', 'imperial_owl'],
  },
  {
    slug: 'nature-picture-puzzles',
    title: 'Nature & Enchanted Forest Picture Puzzles',
    metaTitle: 'Free Nature & Forest Picture Puzzles Online | Royal Puzzle',
    description:
      'Relax with free online nature sliding picture puzzles featuring lantern-lit enchanted forests, mirror ponds, and moonlit botanical conservatories.',
    intro:
      'Explore serene twilight glades and botanical glasshouses. Subtle lantern reflections and foliage patterns reward careful observation and steady rhythm.',
    artworkIds: ['enchanted_glade', 'alchemist_conservatory', 'sakura_duelist'],
  },
  {
    slug: 'animal-picture-puzzles',
    title: 'Animal & Royal Guardian Picture Puzzles',
    metaTitle: 'Free Animal Picture Puzzles Online — Owl, Phoenix & Stag Art | Royal Puzzle',
    description:
      'Solve free online animal sliding picture puzzles showcasing the Sentinel Snowy Owl, Golden Stag Sanctuary, and mythic royal companions.',
    intro:
      'Feathers, eyes, and natural silhouettes give animal paintings memorable focal points that help beginners and speedsolvers lock the center tiles quickly.',
    artworkIds: ['imperial_owl', 'enchanted_glade', 'crimson_phoenix'],
  },
  {
    slug: 'retro-pixel-art-puzzles',
    title: 'Retro Pixel-Art & Anime Sliding Puzzles',
    metaTitle: 'Free Retro Pixel-Art Sliding Puzzles Online | Royal Puzzle',
    description:
      'Play nostalgic 16-bit pixel-art castle puzzles, twilight anime shrines, and retro artwork variants directly in your browser.',
    intro:
      'Inspired by golden-age 16-bit console adventures, these puzzles pair crisp pixel-art castles and stylized twilight illustrations with optional retro and cel-shaded visual variants.',
    artworkIds: ['retro_kingdom_keep', 'sakura_duelist', 'gilded_labyrinth', 'clockwork_astrolabe'],
  },
  {
    slug: 'magical-potion-puzzles',
    title: 'Magical Potion & Arcane Relic Puzzles',
    metaTitle: 'Free Magical Potion & Alchemy Sliding Puzzles Online | Royal Puzzle',
    description:
      'Play free magical potion and alchemy sliding picture puzzles featuring luminous crystal vials, celestial astrolabes, and midnight glasshouses.',
    intro:
      'Distinct ruby, sapphire, emerald, and molten-gold apothecary bottles provide vivid visual clues for solving challenging 4×4 and 5×5 grids.',
    artworkIds: ['elixir_of_sovereigns', 'alchemist_conservatory', 'clockwork_astrolabe', 'gilded_labyrinth'],
  },
];

export function getCollectionBySlug(slug: string): (ArtworkCollectionPage & { artworks: ArtworkItem[] }) | undefined {
  const col = ARTWORK_COLLECTIONS.find((c) => c.slug === slug);
  if (!col) return undefined;
  const artworks = col.artworkIds
    .map((id) => CURATED_ARTWORK.find((a) => a.id === id))
    .filter((a): a is ArtworkItem => Boolean(a));
  return { ...col, artworks };
}
