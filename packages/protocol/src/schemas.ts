import { z } from 'zod';
import { AVATAR_IDS, CHAT_MAX_LENGTH, MAX_SEATS, MIN_SEATS, NAME_MAX_LENGTH, TIMING_BOUNDS } from '@lastlantern/content';

const idKey = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/);
const playerId = z.string().min(1).max(40).regex(/^[A-Za-z0-9_-]+$/);
const matchId = z.string().min(4).max(64).regex(/^[A-Za-z0-9_-]+$/);

export const displayName = z
  .string()
  .transform((s) => s.normalize('NFKC').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1, 'Choose a name').max(NAME_MAX_LENGTH));

export const avatarId = z.string().refine((v) => AVATAR_IDS.includes(v), 'Unknown avatar');

export const roomCode = z
  .string()
  .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ''))
  .pipe(z.string().length(6));

export const ProfileSchema = z.object({ name: displayName, avatar: avatarId });

export const RoomCreateSchema = ProfileSchema.extend({
  solo: z
    .object({
      seats: z.number().int().min(MIN_SEATS).max(MAX_SEATS),
      speed: z.enum(['standard', 'fast', 'relaxed']),
      difficulty: z.enum(['easy', 'normal', 'hard']),
      /** Ignored unless the server has a language model configured. */
      llmBots: z.boolean().optional(),
    })
    .strict()
    .optional(),
  /** Developer-only; refused by production servers. */
  debug: z
    .object({
      seed: z.string().regex(/^[0-9a-f]{64}$/).optional(),
      timeScale: z.number().min(0.02).max(1).optional(),
    })
    .strict()
    .optional(),
}).strict();
export const RoomJoinSchema = ProfileSchema.extend({
  code: roomCode,
  secret: z.string().max(64).regex(/^[A-Za-z0-9_-]*$/).optional(),
});

const timingShape = Object.fromEntries(
  Object.entries(TIMING_BOUNDS).map(([k, [lo, hi]]) => [k, z.number().int().min(lo).max(hi).optional()]),
) as Record<keyof typeof TIMING_BOUNDS, z.ZodOptional<z.ZodNumber>>;

export const RoomConfigureSchema = z
  .object({
    seats: z.number().int().min(MIN_SEATS).max(MAX_SEATS).optional(),
    speed: z.enum(['standard', 'fast', 'relaxed', 'custom']).optional(),
    customTimings: z.object(timingShape).partial().optional(),
    rescueNight: z.number().int().min(3).max(12).optional(),
    difficulty: z.enum(['easy', 'normal', 'hard']).optional(),
    linkOnly: z.boolean().optional(),
    fillWithBots: z.boolean().optional(),
    llmBots: z.boolean().optional(),
    listed: z.boolean().optional(),
    allowSpectators: z.boolean().optional(),
  })
  .strict();

export const SpectateSchema = z
  .object({
    code: z.string().regex(/^[A-Z0-9]{6}$/),
    secret: z.string().max(64).regex(/^[A-Za-z0-9_-]*$/).optional(),
  })
  .strict();

export const QuickJoinSchema = ProfileSchema.strict();

export const AddBotSchema = z.object({ count: z.number().int().min(1).max(MAX_SEATS).optional() }).strict();
export const RemoveBotSchema = z.object({ playerId }).strict();
export const KickSchema = z.object({ playerId }).strict();
export const ReadySchema = z.object({ ready: z.boolean() }).strict();
export const LobbyChatSchema = z.object({ text: z.string().min(1).max(CHAT_MAX_LENGTH) }).strict();
export const TakeoverSchema = z.object({ playerId, allow: z.boolean() }).strict();

const gameplayBase = z.object({ matchId, phaseId: z.number().int().min(0), key: idKey });

export const ChatSendSchema = gameplayBase
  .extend({
    channel: z.enum(['public', 'veil', 'afterlife']),
    text: z.string().min(1).max(CHAT_MAX_LENGTH * 2),
    quoteId: z.string().min(6).max(32).regex(/^[a-f0-9]+$/).optional(),
  })
  .strict();

export const NightSubmitSchema = gameplayBase.extend({ targetId: playerId.nullable() }).strict();
export const BallotSubmitSchema = gameplayBase.extend({ targetId: z.union([playerId, z.literal('abstain')]) }).strict();
export const PhaseReadySchema = gameplayBase.extend({ ready: z.boolean() }).strict();

export const ReportSchema = z
  .object({
    playerId,
    eventId: z.string().min(6).max(32).regex(/^[a-f0-9]+$/).optional(),
    reason: z.enum(['harassment', 'spam', 'personal_info', 'cheating', 'other']),
    note: z.string().max(300).optional(),
  })
  .strict();

export type RoomConfigureInput = z.infer<typeof RoomConfigureSchema>;
export type ChatSendInput = z.infer<typeof ChatSendSchema>;
export type NightSubmitInput = z.infer<typeof NightSubmitSchema>;
export type BallotSubmitInput = z.infer<typeof BallotSubmitSchema>;
export type PhaseReadyInput = z.infer<typeof PhaseReadySchema>;
export type ReportInput = z.infer<typeof ReportSchema>;
