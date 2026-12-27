/**
 * Original narration for Blackpine Retreat. Lines are picked deterministically from a
 * match-scoped index so replays read identically. Placeholders: {name}, {role}, {round},
 * {nights}.
 */

export const LOCATIONS = {
  lodge: {
    name: 'The Lodge',
    blurb: 'A wide hearth, rain-streaked windows, and a ring of chairs that grows emptier.',
  },
  boathouse: {
    name: 'The Boathouse',
    blurb: 'Lanterns sway over black water. Somewhere a hull knocks against the dock.',
  },
  watchtower: {
    name: 'The Watchtower',
    blurb: 'Wind through the slats, the treeline breathing, a radio that only hisses.',
  },
  trailhead: {
    name: 'The Trailhead',
    blurb: 'Fog over the washed-out road. The only way out, and the only way in.',
  },
} as const;

export type LocationId = keyof typeof LOCATIONS;

export const NARRATION = {
  intro: [
    'The road washed out an hour ago. The radio died twenty minutes later. The lantern on the lodge porch is the only light for miles — and someone in this room already knows how the weekend ends.',
    'Thunder rolls over Blackpine Lake. Every phone reads NO SERVICE. Somebody suggests introductions, the way you would at any reunion. Nobody says what they are all thinking.',
    'The storm has sealed the valley. The guests gather by the fire, wet coats steaming, and agree to stay together until help arrives. Not everyone means it.',
  ],
  nightFalls: [
    'The lantern gutters. Doors close along the cabin row, one by one.',
    'Night settles over Blackpine. Rain finds every gap in the roof.',
    'The fire burns down to embers. Somewhere, a floorboard answers a footstep.',
    'Wind tears across the lake. Under it, something quieter is moving.',
    'The generator coughs and dies. In the dark, plans are being made.',
  ],
  quietDawn: [
    'Grey light finds every chair still filled. Whatever walked last night found its door barred — or never chose one.',
    'Dawn arrives with nothing missing but sleep. Nobody believes it means the danger has passed.',
    'Every guest answers when their name is called. The relief lasts exactly as long as the coffee.',
    'The storm eases for an hour at sunrise. All accounted for. For now.',
  ],
  disappearance: [
    "{name}'s cabin door is found swinging on its hinge. The bed was never slept in. Among their things: proof they were the {role}.",
    "At first light, {name}'s chair by the hearth sits empty. Their lantern is still warm. They were the {role}.",
    "Footprints lead from {name}'s cabin to the water's edge and stop. Their journal names them the {role}.",
    "The boathouse door has been forced. {name} is gone. A soaked badge in the reeds marks them as the {role}.",
    "{name} never came down for breakfast. Their room is perfectly, terribly tidy. They were the {role}.",
  ],
  ballotRemoval: [
    'The group has spoken. {name} is escorted to the old boathouse and locked in for the duration. Their papers reveal the {role}.',
    'By the light of the hearth, {name} is sent to wait out the storm in the watchtower, alone. They were the {role}.',
    "{name} doesn't argue at the end. They hand over their lantern. Their secret: the {role}.",
  ],
  noRemoval: [
    'No consensus. The ballots go into the fire and the room goes quiet.',
    'The count falls short. Nobody is sent away tonight — and everyone notices who wanted someone gone.',
    'Indecision wins the vote. The guests trade looks that say more than the tally did.',
  ],
  rescueRadio: [
    'The radio spits static. Rescue is {nights} out.',
    'A voice breaks through the static for half a second, then nothing. {nights} until the road clears.',
    'Searchlights flicker on the far ridge. {nights} to go, if the weather holds.',
    'The radio crackles clearer than ever. {nights} more before the rescue party arrives.',
  ],
  /** Dawn of the rescue night itself: the ballot today is the last one. */
  rescueRadioFinal: [
    'Engines on the ridge road. The rescue party reaches the lodge after today\'s vote. One more ballot.',
    'The radio is clear at last: "Hold on until the vote. We\'re almost there."',
  ],
  endings: {
    veil_eliminated:
      'With the last Veil agent exposed, the lodge finally breathes. When rescue lights crest the ridge at dawn, the survivors walk out together.',
    veil_control:
      'By morning there are too few guests left to resist. The Veil hold the lodge, the radio, and the story everyone will tell when the road reopens.',
    rescue:
      'Headlights cut through the fog at the trailhead. The rescue party has arrived — and whatever the Veil planned, they have run out of night.',
  },
} as const;

export function pickLine(lines: readonly string[], index: number): string {
  if (lines.length === 0) return '';
  const i = ((index % lines.length) + lines.length) % lines.length;
  return lines[i] as string;
}

export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}
