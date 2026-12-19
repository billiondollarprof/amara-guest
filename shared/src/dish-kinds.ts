// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * dish-kinds.ts: which kinds of food and drink a dish is (rice dishes,
 * soups and stews, swallows, cocktails...), from the words in its name, its
 * section and its line, and the dishes close to what somebody typed when
 * nothing on the menu matches it.
 *
 * Why: Anthony, 2026-12-16 (BOOKINGS-AND-BILLS.md section 11): "I also want
 * the system to be smart ... we don't need AI for this one, it's code."
 * Somebody types "ofada rice" or "native soup" and the hotel has neither by
 * that name: say so, then offer what is close. A built in word list ties
 * the names people type to the kinds they belong to.
 *
 * Never: offer a dish that shares no kind with what was typed; guess a kind
 * from a word that is not on the list.
 */
import { findDishes, type Findable } from './menu'

// ===== 1. The kinds, and the words that name them =============================
// A word or phrase belongs to a kind when a person typing it is looking for
// that kind. Phrases (two words or more) must appear whole and in order.
// Lowercase, no accents. Add words here as hotels find them missing.
export const DISH_KINDS: Record<string, string[]> = {
  rice: ['rice', 'jollof', 'ofada', 'fried rice', 'coconut rice', 'risotto', 'pilau', 'biryani'],
  soups: [
    'soup',
    'stew',
    'egusi',
    'banga',
    'ogbono',
    'okra',
    'okro',
    'efo riro',
    'edikang ikong',
    'afang',
    'oha',
    'ofe',
    'nsala',
    'native',
    'bitterleaf',
    'ewedu',
    'gbegiri',
    'owo',
  ],
  swallows: [
    'swallow',
    'eba',
    'garri',
    'amala',
    'fufu',
    'pounded yam',
    'semo',
    'semovita',
    'tuwo',
    'starch',
    'lafun',
    'wheat meal',
  ],
  pepper_soup: ['pepper soup', 'peppersoup', 'point and kill'],
  grills: [
    'suya',
    'grill',
    'grilled',
    'barbecue',
    'bbq',
    'kebab',
    'asun',
    'kilishi',
    'roast',
    'roasted',
    'peppered',
    'shawarma',
  ],
  small_chops: [
    'small chops',
    'puff puff',
    'puff-puff',
    'samosa',
    'spring roll',
    'chin chin',
    'gizdodo',
    'mosa',
    'finger food',
    'canapes',
  ],
  pasta: [
    'pasta',
    'spaghetti',
    'macaroni',
    'noodles',
    'penne',
    'lasagne',
    'lasagna',
    'linguine',
    'fettuccine',
    'carbonara',
    'bolognese',
  ],
  burgers: ['burger', 'sandwich', 'club', 'wrap', 'panini', 'hot dog', 'toastie'],
  salads: ['salad', 'coleslaw', 'caesar'],
  seafood: [
    'fish',
    'prawn',
    'prawns',
    'shrimp',
    'crab',
    'lobster',
    'calamari',
    'croaker',
    'tilapia',
    'catfish',
    'snail',
    'snails',
    'periwinkle',
    'seafood',
    'salmon',
    'tuna',
  ],
  chicken: ['chicken', 'wings', 'turkey', 'hen'],
  meat: [
    'beef',
    'steak',
    'goat',
    'goat meat',
    'ram',
    'oxtail',
    'lamb',
    'cow',
    'ponmo',
    'shaki',
    'assorted',
    'meat',
    'pork',
    'ribs',
  ],
  beans: ['beans', 'moi moi', 'moimoi', 'akara', 'ewa agoyin', 'gbegiri'],
  yam_plantain: ['yam', 'plantain', 'dodo', 'porridge', 'asaro', 'boli', 'chips', 'fries'],
  breakfast: [
    'breakfast',
    'egg',
    'eggs',
    'omelette',
    'pancake',
    'pancakes',
    'toast',
    'cereal',
    'oats',
    'pap',
    'akamu',
    'ogi',
    'bread',
  ],
  desserts: [
    'dessert',
    'cake',
    'ice cream',
    'pudding',
    'brownie',
    'cheesecake',
    'creme',
    'mousse',
    'tart',
    'parfait',
    'fruit salad',
    'sweet',
  ],
  juices: ['juice', 'smoothie', 'zobo', 'kunu', 'tigernut', 'fresh fruit', 'milkshake', 'shake'],
  cocktails: [
    'cocktail',
    'cocktails',
    'mocktail',
    'mocktails',
    'chapman',
    'mojito',
    'margarita',
    'daiquiri',
    'martini',
    'pina colada',
    'sangria',
    'long island',
    'cosmopolitan',
    'negroni',
  ],
  beers: [
    'beer',
    'beers',
    'lager',
    'stout',
    'gulder',
    'trophy',
    'heineken',
    'guinness',
    'hero',
    'budweiser',
    'legend',
    'star',
    'tiger',
    'desperados',
    'smirnoff ice',
    'cider',
  ],
  wines: [
    'wine',
    'wines',
    'champagne',
    'prosecco',
    'merlot',
    'cabernet',
    'chardonnay',
    'rose',
    'sauvignon',
    'moscato',
    'shiraz',
    'red wine',
    'white wine',
    'sparkling',
  ],
  spirits: [
    'whisky',
    'whiskey',
    'vodka',
    'gin',
    'rum',
    'brandy',
    'cognac',
    'tequila',
    'hennessy',
    'shot',
    'shots',
    'liqueur',
    'bourbon',
    'scotch',
    'spirits',
  ],
  soft_drinks: [
    'coke',
    'fanta',
    'sprite',
    'soda',
    'malt',
    'maltina',
    'water',
    'schweppes',
    'pepsi',
    '7up',
    'soft drink',
    'soft drinks',
    'mineral',
    'tonic',
  ],
  hot_drinks: [
    'tea',
    'coffee',
    'espresso',
    'cappuccino',
    'latte',
    'americano',
    'hot chocolate',
    'milo',
    'mocha',
  ],
}

// ===== 2. Reading words ======================================================
function words(text: string): string[] {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

// "pounded yam" is in "Pounded yam and egusi": the phrase's words, side by
// side, in order. A single word must match a whole word ("rice", never the
// "rice" inside "price").
function holds(text: string[], phrase: string): boolean {
  const want = words(phrase)
  for (let i = 0; i + want.length <= text.length; i++) {
    if (want.every((w, j) => text[i + j] === w)) return true
  }
  return false
}

// ===== 3. The kinds a piece of text names ====================================
export function kindsOf(text: string): string[] {
  const all = words(text)
  if (all.length === 0) return []
  return Object.entries(DISH_KINDS)
    .filter(([, list]) => list.some((phrase) => holds(all, phrase)))
    .map(([kind]) => kind)
}

// ===== 4. What is close to what was typed ====================================
// Only when nothing on the menu matches what was typed (findDishes is
// empty). The dishes that share a kind with it, those sharing the most
// first, then A to Z. Six at most, so the answer stays short.
export function closeDishes<T extends Findable>(
  dishes: readonly T[],
  typed: string,
  most = 6,
): T[] {
  if (words(typed).length === 0 || findDishes(dishes, typed).length > 0) return []
  const wanted = new Set(kindsOf(typed))
  if (wanted.size === 0) return []
  return dishes
    .map((dish) => ({
      dish,
      shared: kindsOf(`${dish.name} ${dish.section} ${dish.note ?? ''}`).filter((k) =>
        wanted.has(k),
      ).length,
    }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || a.dish.name.localeCompare(b.dish.name, 'en'))
    .slice(0, most)
    .map((x) => x.dish)
}
