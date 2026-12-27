import type { PersonaId } from '@lastlantern/content';

/**
 * Original dialogue library for deterministic bots. {t} target, {a} another player,
 * {v} victim / removed player, {role} a role name, {n} a number.
 * Each intent has a shared pool plus persona-flavoured lines.
 */

type Pool = { any: string[] } & Partial<Record<PersonaId, string[]>>;

export const LINES = {
  greet: {
    any: [
      'Hey everyone. Wish we were meeting under better circumstances.',
      'Okay. Nobody leaves the lodge alone tonight, agreed?',
      'Hi all. My phone has been on zero bars since the bridge.',
      'Let’s just stay calm and keep talking. That’s how we get through this.',
      'Hello. I’m mostly here for the fire, honestly.',
    ],
    cautious: ['Hi. I’ll be listening more than talking for now.', 'Evening. Let’s not rush to judge anyone yet.'],
    contrarian: ['Introductions? Sure. Just know a friendly face proves nothing.', 'Everyone’s suddenly very polite. Noted.'],
    impulsive: ['Right, who here looks like they have a secret? Because somebody does.', 'Hi! Okay, I already have a bad feeling about someone.'],
    analytical: ['Evening. I’ll be keeping track of who says what. Nothing personal.', 'Hi. Quick note: votes are public later, so think before you pile on.'],
    conciliatory: ['Hi everyone — let’s look out for each other, okay?', 'Hello! Let’s try to keep this civil whatever happens.'],
  } as Pool,
  reactDeath: {
    any: [
      '{v}… gone. I talked to them right before lights out.',
      'Somebody here decided {v} was a threat. Why {v}?',
      'We lost {v}. That has to tell us something about who they were onto.',
      'I can’t believe {v} is gone. Who was {v} suspicious of?',
    ],
    analytical: ['{v} was a {role}. The Veil picked them for a reason — who was {v} pressuring?'],
    impulsive: ['{v}?! Okay, gloves off. Somebody in this circle did that.'],
    conciliatory: ['Poor {v}. Let’s make sure that wasn’t for nothing.'],
    contrarian: ['Everyone’s going to act shocked about {v}. One of you isn’t.'],
  } as Pool,
  reactQuiet: {
    any: [
      'Nobody gone. Either the Warden got lucky or the Veil couldn’t agree.',
      'Everyone made it through the night. I don’t trust it.',
      'A quiet night. Somebody barred the right door.',
    ],
    analytical: ['No disappearance means a shelter landed or the Veil tied. Both tell us something.'],
    cautious: ['Quiet night. Let’s use the time and not waste a ballot.'],
  } as Pool,
  accuse: {
    any: [
      'I keep coming back to {t}. {r}',
      '{t}, I’m not comfortable with you right now. {r}',
      'My read: {t}. {r}',
      'If I had to vote right now it would be {t}. {r}',
    ],
    impulsive: ['It’s {t}. I can feel it. {r}', '{t}. Just — {t}. {r}'],
    analytical: ['Looking at the record, {t} stands out. {r}', 'Putting it plainly: {t} is my top suspect. {r}'],
    cautious: ['I could be wrong, but {t} worries me. {r}', 'Not certain, but leaning {t}. {r}'],
    contrarian: ['Everyone’s ignoring {t}, which is exactly why I’m not. {r}'],
    conciliatory: ['I hate saying it, but {t} doesn’t add up for me. {r}'],
  } as Pool,
  reasons: {
    quiet: ['They’ve barely said a word.', 'Very quiet for someone with a vote.', 'Hiding in the back of the room.'],
    votedGuest: ['They voted to send away {a}, and {a} was innocent.', 'They pushed hard on {a}. {a} turned out to be a guest.'],
    defendedVeil: ['They stuck up for {a} — and {a} was Veil.', 'They vouched for {a}. That aged badly.'],
    drifterResult: ['The Drifter says they were out last night.', 'They were seen moving after dark.'],
    victimSuspect: ['{a} was suspicious of them right before {a} disappeared.', '{a} had questions about them, and now {a} is gone.'],
    deflecting: ['Every time they get questioned they change the subject.', 'They keep redirecting.'],
    bandwagon: ['I’m not the only one who sees it.', 'Others have noticed too.'],
    accusedMe: ['They came after me with nothing.', 'They’re pushing on me pretty hard for someone with no evidence.'],
    gut: ['Call it instinct.', 'Something about their story is off.', 'Just a feeling, but a strong one.'],
  },
  defend: {
    any: [
      'Me? I’ve been straight with everyone. Look at my votes.',
      '{t}, that’s a stretch. What exactly did I do?',
      'If you vote me out you’re wasting a ballot. I’m a guest.',
      'Accusing me is convenient for someone. Ask who benefits.',
    ],
    impulsive: ['Oh come on, {t}! That’s ridiculous.', 'Me?! {t}, you’re the one acting weird.'],
    analytical: ['Check the vote record before you come at me, {t}.', 'I’ve been consistent. {t}, can you say the same?'],
    cautious: ['I understand the suspicion, but I promise I’m not the Veil.', 'I know I’ve been quiet. That’s not the same as guilty.'],
    contrarian: ['Funny how {t} picked me. Very funny.'],
    conciliatory: ['I get it, everyone is scared. But it isn’t me, {t}.'],
  } as Pool,
  agree: {
    any: ['I agree with {a} about {t}.', '{a} has a point about {t}.', 'Same read as {a}. {t} bothers me too.', '+1 on {t}.'],
    contrarian: ['Fine, I’ll go with {a} on {t} — but I’m watching you too, {a}.'],
  } as Pool,
  doubt: {
    any: ['{t}, I’m not sold on that claim.', 'Convenient claim, {t}.', 'Anyone can say that, {t}.'],
    analytical: ['{t}’s claim conflicts with what we know. Someone is lying.'],
  } as Pool,
  trust: {
    any: ['I trust {t} for now.', '{t} has been consistent. I’m leaving them alone.', 'I don’t think it’s {t}.'],
    conciliatory: ['Let’s give {t} the benefit of the doubt.'],
  } as Pool,
  claimDrifter: {
    any: [
      'Okay, I’m the Drifter. I watched {t} last night — they were out of their cabin.',
      'Drifter here. {t} was moving last night. Do with that what you will.',
      'I watch doors. Last night {t}’s door opened.',
    ],
  } as Pool,
  claimDrifterQuiet: {
    any: ['I’m the Drifter. I watched {t} — they never left. I’d leave {t} alone.', 'Drifter here. {t} stayed put last night.'],
  } as Pool,
  claimWarden: {
    any: ['Fine. I’m the Warden. Vote me out and you lose your shelter.', 'I’m the Warden. Please don’t waste me.'],
  } as Pool,
  claimGuest: {
    any: ['I’m just a guest. No powers, just a vote.', 'Plain guest. I have nothing to hide.'],
  } as Pool,
  voteIntent: {
    any: ['I’m voting {t}.', 'My ballot goes to {t}.', '{t} gets my vote unless someone changes my mind.'],
    cautious: ['Probably {t}, unless something better comes up.'],
  } as Pool,
  abstainIntent: {
    any: ['I don’t have enough to vote someone out. Abstaining for now.', 'Not convinced by anyone yet.'],
  } as Pool,
  answerQuestion: {
    any: ['Honestly? I don’t know yet, {t}.', 'Still thinking, {t}. Ask me after the vote record grows.', 'Good question, {t}. My gut says watch the quiet ones.'],
    analytical: ['{t}, look at who voted together last round. That’s where I’d start.'],
    impulsive: ['{t}, I already said who I think it is!'],
  } as Pool,
  afterRemovalGood: {
    any: ['Told you.', 'One down.', 'Finally.', 'Good. Keep going.'],
    conciliatory: ['That was the right call, everyone.'],
  } as Pool,
  afterRemovalBad: {
    any: ['We got that wrong.', 'Ugh. That’s on all of us.', 'The Veil are laughing at us right now.', 'That was a guest. Who pushed for that?'],
  } as Pool,
  afterlife: {
    any: [
      'Well. That happened.',
      'From here it’s so obvious. Come on, people.',
      'I should have kept my mouth shut.',
      'Can anyone else hear the lake from here?',
      'At least the fire is warm on this side.',
      'They’re going to get it wrong again, aren’t they.',
    ],
  } as Pool,
  veilPropose: {
    any: ['Let’s take {t} tonight.', '{t}. They’re getting too close.', 'I say {t}. Agreed?', 'Go for {t} — they’re steering the room.'],
  } as Pool,
  veilAgree: {
    any: ['Agreed, {t}.', 'Fine by me. {t}.', 'Locking {t}.', 'Yes. {t}.'],
  } as Pool,
  veilPlan: {
    any: ['Tomorrow I’ll push on {t}. Back me up.', 'Keep pressure on {t} during the day.', 'Don’t defend me too hard tomorrow.'],
  } as Pool,
} as const;

export type LineKey = keyof typeof LINES;

export function poolFor(key: Exclude<LineKey, 'reasons'>, persona: PersonaId): string[] {
  const pool = LINES[key] as Pool;
  const own = pool[persona] ?? [];
  return [...pool.any, ...own, ...own]; // persona lines weighted double
}

export function render(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '').replace(/\s+/g, ' ').trim();
}
