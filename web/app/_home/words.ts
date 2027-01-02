// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/words.ts: what the landing page says to a hotel, to a restaurant and to
 * a lounge or bar. The same page, the same parts, in the words of their place.
 *
 * Why: Anthony, 2027-01-02: "someone who owns just a restaurant or lounge and
 * bar still feels among". The plan he agreed is in docs/product/LANDING.md.
 *
 * A heading is two pieces: the plain words, then the words in gold.
 *
 * Never: promise a restaurant's screen that names a guest (the real one does
 * not: tv/RestaurantShow.tsx), show a price, or a made up result.
 */
export const KINDS = ['hotel', 'restaurant', 'lounge'] as const
export type Kind = (typeof KINDS)[number]
type Heading = readonly [string, string]
type Pair = readonly [string, string]
type Four<T> = readonly [T, T, T, T]
type Asked = { ask: string; to: string; then: string; photo: string; at: string }

export type Words = {
  /** On a button, and the one shown until they type their own. */
  label: string
  empty: string
  path: string
  links: readonly Pair[]
  /** The first screen. */
  ready: string
  room: string
  roomSays: string
  title: Heading
  sells: string
  welcomed: string
  /** The key card. */
  asks: Heading
  opens: string
  come: string
  /** Under the TV. */
  put: string
  next: Heading
  nextLink: string
  fieldName: string
  /** What the TV can show, each with what is told about it. */
  turns: readonly (readonly [string, string, string])[]
  turnsAsk: string
  toldName: string
  /** One order, and who it goes to. */
  order: {
    title: Heading
    lead: readonly [string, string]
    from: string
    asks: Four<Asked>
  }
  /** The night. */
  scenes: readonly [string, string, string]
  evening: { title: Heading; lead: readonly [string, string] }
  menu: Four<string>
  drinks: Four<string>
  first: 'menu' | 'drinks'
  opinion: string
  opinions: Four<string>
  morning: { title: Heading; lead: string; photo: 'desk' | 'opening'; list: Four<string> }
  /** The system, the AI, the privacy. */
  system: { title: Heading; who: string; phone: string; phoneSays: string }
  runs: readonly Pair[]
  notes: readonly [string, string, string]
  found: string
  kept: string
  apart: string
  keys: string
  safe: Heading
  setUp: string
  form: string
}

const MENU = ['Grilled sea bass', 'Jollof rice', 'Ribeye steak', 'Warm chocolate cake'] as const
const DINNER = ['The food', 'The service', 'The atmosphere', 'Only the team reads it'] as const
const BITES = ['Pepper soup', 'Beef suya', 'Grilled prawns', 'Plantain and sauce'] as const
const GLASSES = [
  'Red wine by the glass',
  'Chapman',
  'Whisky by the shot',
  'Fresh orange juice',
] as const
const POURS = ['Whisky by the shot', 'Cognac by the bottle', 'Champagne', 'Chapman'] as const

// What a restaurant and a lounge share.
const THANKS = [
  'Thank you',
  'From time to time the screen thanks the room, and asks them privately how it was.',
] as const
const MANAGER = {
  ask: 'Something was not right',
  to: 'Manager',
  then: 'A guest told you privately, and the manager reads it while the table is still there.',
  photo: 'owner',
  at: '78% 30%',
} as const
const BILL = {
  ask: 'The bill, please',
  to: 'Till',
  then: 'All the table had is on it already, on one itemised bill.',
  photo: 'dinner',
  at: '60% 50%',
} as const
const TEAM = ['Your team', 'Each person opens the work of their own job and nothing else.'] as const
const OPINIONS = [
  'Private Opinions',
  'Guests scan the code at their table and tell you quietly, before they tell anybody else.',
] as const

export const WORDS: Record<Kind, Words> = {
  hotel: {
    label: 'Hotel',
    empty: 'Your Hotel',
    path: '/',
    links: [
      ['#welcome', 'The welcome'],
      ['#concierge', 'Concierge'],
      ['#system', 'The system'],
      ['#inventory', 'Inventory'],
      ['#restaurants', 'Restaurants'],
      ['#ai', 'AI'],
      ['#privacy', 'Privacy'],
    ],
    ready: 'Your suite is ready',
    room: 'room',
    roomSays: "A hotel suite at night, its TV lit with the guests' names",
    title: ['The room knows', 'their name.'],
    sells:
      'is the AI powered system that runs your whole hotel or restaurant, and welcomes each guest by name on the TV in their room.',
    welcomed:
      'This is what each of your guests walks into, with the name of your hotel above theirs.',
    asks: ['Who is', 'checking in?'],
    opens: 'Open my door',
    come: 'Check in as a guest',
    put: 'your hotel',
    next: ['Now see them', 'come back.'],
    nextLink: 'See their next stay',
    fieldName: 'The name of your hotel',
    turns: [
      [
        'First',
        'stay',
        'They have just checked in. Their name is on the screen before they unpack.',
      ],
      ['Second', 'stay', 'They are back, and the TV says welcome back.'],
      [
        'Third',
        'stay',
        'From the third stay they are on your Gold List, and the TV welcomes them home.',
      ],
    ],
    turnsAsk: 'Which stay is it?',
    toldName: 'Signature Welcome.',
    order: {
      title: ['They ask the TV.', 'Your team moves.'],
      lead: [
        'With the',
        'Concierge, a guest asks from the TV or from their own phone, and the request goes straight to the department that answers it.',
      ],
      from: 'Room 204',
      asks: [
        {
          ask: 'Two more towels',
          to: 'Housekeeping',
          then: 'The housekeeper has it on their phone. Nobody had to ring reception.',
          photo: 'towels',
          at: '68% 50%',
        },
        {
          ask: 'Dinner in the room',
          to: 'Kitchen',
          then: 'The kitchen has the order. Once it is served, it is on the bill of room 204.',
          photo: 'kitchen',
          at: '50% 32%',
        },
        {
          ask: 'A whisky',
          to: 'Bar',
          then: 'The bar sees the room and the order, and it goes on the same bill.',
          photo: 'bar',
          at: '50% 30%',
        },
        {
          ask: 'A taxi in 30 minutes',
          to: 'Front desk',
          then: 'The front desk books it and marks it done. The guest sees that on the TV.',
          photo: 'desk',
          at: '40% 26%',
        },
      ],
    },
    scenes: ['Bar', 'Restaurant', 'Morning'],
    evening: {
      title: ['A restaurant', 'without rooms?'],
      lead: [
        '',
        'works there too. Your dishes show on your own screens, and guests tell you privately how it was.',
      ],
    },
    menu: MENU,
    drinks: GLASSES,
    first: 'menu',
    opinion: 'How was your dinner?',
    opinions: DINNER,
    morning: {
      title: ['In the morning,', 'one bill.'],
      lead: "The room, last night's dinner and the whisky are on it already. Your guest checks out with one itemised receipt.",
      photo: 'desk',
      list: ['Deluxe room, 3 nights', 'Grilled sea bass', 'Jollof rice', 'Whisky, 2 shots'],
    },
    system: {
      title: ['One place for', 'the whole house.'],
      who: 'The front desk, the kitchen and the storeroom',
      phone: 'app-phone',
      phoneSays: 'Requests on the front desk phone: a wake up call, a taxi and fresh towels',
    },
    runs: [
      [
        'Front desk',
        'Bookings, Check-Ins and check out. Who is in which room, and who pays today.',
      ],
      ['Bills', 'Rooms, meals and extras on one bill, with discounts and an itemised receipt.'],
      ['Kitchen and bar', 'Orders arrive by room, in order, each one followed until it is served.'],
      ['Housekeeping', 'Towels, cleaning and laundry, each request ticked off when it is done.'],
      [
        'Gold List',
        'Guests who keep coming back. From their third stay, the TV welcomes them home.',
      ],
      TEAM,
    ],
    notes: [
      'Lovely room. The shower ran cold.',
      'We would come again. Please fix the hot water.',
      'Wonderful breakfast. No hot water on Tuesday.',
    ],
    found: 'Three guests mentioned the hot water this week.',
    kept: 'name, phone number, room or bill',
    apart: "Each hotel's records are kept apart, so no other hotel can open yours.",
    keys: 'The kitchen sees orders. The front desk sees guests. You decide who sees money.',
    safe: ['What happens in your hotel', 'stays in your hotel.'],
    setUp: 'your rooms, your menu and your team',
    form: 'Hotel',
  },

  restaurant: {
    label: 'Restaurant',
    empty: 'Your Restaurant',
    path: '/restaurants/',
    links: [
      ['#welcome', 'Your screens'],
      ['#inventory', 'Inventory'],
      ['#restaurants', 'Your menu'],
      ['#concierge', 'Orders'],
      ['#system', 'The system'],
      ['#ai', 'AI'],
      ['#privacy', 'Privacy'],
    ],
    ready: 'Your table is ready',
    room: 'dining',
    roomSays: "A restaurant at night, tonight's menu lit on the screen on its wall",
    title: ["Tonight's menu", 'is served.'],
    sells:
      'is the AI powered system that runs your whole restaurant: the menu on your own screens, every order, every bottle, and what your guests really think.',
    welcomed: 'Your guests look up, and there is your menu, under the name of your restaurant.',
    asks: ['Who is', 'joining us?'],
    opens: 'Show me to my table',
    come: 'Walk in as a guest',
    put: 'your restaurant',
    next: ['Now change', 'the menu.'],
    nextLink: 'Change the menu',
    fieldName: 'The name of your restaurant',
    turns: [
      ['The menu', '', 'Your dishes show on every screen you have, under your own name.'],
      [
        'Sold out',
        '',
        'The jollof rice is finished. Mark it sold out on your phone and it leaves the screens.',
      ],
      [THANKS[0], '', THANKS[1]],
    ],
    turnsAsk: 'What does the screen show?',
    toldName: 'Your screens.',
    order: {
      title: ['One order.', 'The whole team has it.'],
      lead: [
        'In',
        'the order goes straight from the table to the kitchen or the bar. Nobody carries paper, and nothing is forgotten on the way.',
      ],
      from: 'Table 6',
      asks: [
        {
          ask: 'Two grilled sea bass',
          to: 'Kitchen',
          then: 'The kitchen has it with the table on it, and follows it until it is served.',
          photo: 'kitchen',
          at: '50% 32%',
        },
        {
          ask: 'Red wine, 2 glasses',
          to: 'Bar',
          then: 'The bar pours it, and your stock knows two glasses have gone.',
          photo: 'bar',
          at: '50% 30%',
        },
        BILL,
        MANAGER,
      ],
    },
    scenes: ['Bar', 'Menu', 'Morning'],
    evening: {
      title: ['One menu,', 'on every screen.'],
      lead: [
        'Food, drinks and a private word with your guests. Change a dish once in',
        'and every screen follows.',
      ],
    },
    menu: MENU,
    drinks: GLASSES,
    first: 'menu',
    opinion: 'How was your dinner?',
    opinions: DINNER,
    morning: {
      title: ['In the morning,', 'you already know.'],
      lead: 'What sold, what the bar is missing and what your guests said are on your phone before you open.',
      photo: 'opening',
      list: [
        'Every table has paid',
        'Bar counted, 3 shots missing',
        'Jollof rice sold the most',
        'Guests mentioned the wait',
      ],
    },
    system: {
      title: ['One place for', 'the whole restaurant.'],
      who: 'The floor, the kitchen, the bar and the storeroom',
      phone: 'app-bar',
      phoneSays:
        'Inventory on a phone: what is running low in the bar, and how much is left of each drink',
    },
    runs: [
      [
        'Menu and screens',
        'Dishes, pictures and prices, all in one place. Mark one sold out and it is gone.',
      ],
      [
        'Kitchen and bar',
        'Orders arrive by table, in order, each one followed until it is served.',
      ],
      ['Bills', 'Food and drinks on one bill, with discounts and an itemised receipt.'],
      ['Inventory', 'What came in, what was sold and what is missing, from the store to the bar.'],
      OPINIONS,
      TEAM,
    ],
    notes: [
      'The sea bass was lovely. We waited a long time for it.',
      'We would come again. The food came late.',
      'Wonderful music. Dinner took an hour.',
    ],
    found: 'Three tables mentioned the wait this week.',
    kept: 'name, phone number or bill',
    apart: "Each restaurant's records are kept apart, so no other restaurant can open yours.",
    keys: 'The kitchen sees orders. The bar sees drinks. You decide who sees money.',
    safe: ['What happens in your restaurant', 'stays in your restaurant.'],
    setUp: 'your menu, your screens and your team',
    form: 'Restaurant',
  },

  lounge: {
    label: 'Lounge',
    empty: 'Your Lounge',
    path: '/lounges/',
    links: [
      ['#welcome', 'Your screens'],
      ['#inventory', 'Inventory'],
      ['#restaurants', 'Your drinks'],
      ['#concierge', 'Orders'],
      ['#system', 'The system'],
      ['#ai', 'AI'],
      ['#privacy', 'Privacy'],
    ],
    ready: 'Your night is ready',
    room: 'lounge',
    roomSays: "A lounge at night, tonight's drinks lit on the screen above the bar",
    title: ['The bar', 'is open.'],
    sells:
      'is the AI powered system that runs your whole lounge: the drinks on your own screens, every bottle counted in shots, and what your guests really think.',
    welcomed: 'Your guests look up, and there are your drinks, under the name of your lounge.',
    asks: ['Who is', 'joining us?'],
    opens: 'Show me in',
    come: 'Walk in as a guest',
    put: 'your lounge',
    next: ['Now change', 'the drinks.'],
    nextLink: 'Change the drinks',
    fieldName: 'The name of your lounge',
    turns: [
      ['The drinks', '', 'Your drinks show on every screen you have, under your own name.'],
      [
        'Sold out',
        '',
        'The cognac is finished. Mark it sold out on your phone and it leaves the screens.',
      ],
      [THANKS[0], '', THANKS[1]],
    ],
    turnsAsk: 'What does the screen show?',
    toldName: 'Your screens.',
    order: {
      title: ['One order.', 'The whole team has it.'],
      lead: [
        'In',
        'the order goes straight from the table to the bar or the kitchen. Nobody shouts over the music, and nothing is forgotten on the way.',
      ],
      from: 'Table 6',
      asks: [
        {
          ask: 'A bottle of cognac',
          to: 'Bar',
          then: 'The bar brings it to table 6, and your stock knows that bottle has gone.',
          photo: 'bar',
          at: '50% 30%',
        },
        {
          ask: 'Beef suya for four',
          to: 'Kitchen',
          then: 'The kitchen has it with the table on it, and follows it until it is served.',
          photo: 'kitchen',
          at: '50% 32%',
        },
        BILL,
        MANAGER,
      ],
    },
    scenes: ['Bar', 'Drinks', 'Morning'],
    evening: {
      title: ['Your drinks,', 'on every screen.'],
      lead: [
        'Drinks, small plates and a private word with your guests. Change a drink once in',
        'and every screen follows.',
      ],
    },
    menu: BITES,
    drinks: POURS,
    first: 'drinks',
    opinion: 'How was your night?',
    opinions: ['The drinks', 'The service', 'The music', 'Only the team reads it'],
    morning: {
      title: ['In the morning,', 'you already know.'],
      lead: 'What sold, what the bar is missing and what your guests said are on your phone before you open again.',
      photo: 'opening',
      list: [
        'Every table has paid',
        'Bar counted, 3 shots missing',
        'Cognac sold the most',
        'Guests felt too warm',
      ],
    },
    system: {
      title: ['One place for', 'the whole lounge.'],
      who: 'The floor, the bar, the kitchen and the storeroom',
      phone: 'app-bar',
      phoneSays:
        'Inventory on a phone: what is running low in the bar, and how much is left of each drink',
    },
    runs: [
      [
        'Drinks and screens',
        'Drinks, pictures and prices, all in one place. Mark one sold out and it is gone.',
      ],
      ['Inventory', 'Every bottle from the store to the bar, counted in shots and glasses.'],
      [
        'Bar and kitchen',
        'Orders arrive by table, in order, each one followed until it is served.',
      ],
      ['Bills', 'Drinks and food on one bill, with discounts and an itemised receipt.'],
      OPINIONS,
      TEAM,
    ],
    notes: [
      'Great music. Too warm by the window.',
      'Best cocktails we have had. Our corner was hot.',
      'We stayed late. Please look at the air conditioning.',
    ],
    found: 'Three tables said it was too warm this week.',
    kept: 'name, phone number or bill',
    apart: "Each lounge's records are kept apart, so no other lounge can open yours.",
    keys: 'The bar sees drinks. The kitchen sees orders. You decide who sees money.',
    safe: ['What happens in your lounge', 'stays in your lounge.'],
    setUp: 'your drinks, your bar stock and your team',
    form: 'Lounge or bar',
  },
}
