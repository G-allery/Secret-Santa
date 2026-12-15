import crypto from 'node:crypto';

export interface DrawRestrictionPair {
  giverId: string;
  recipientId: string;
  bidirectional?: boolean;
}

export interface DrawInput {
  participantIds: string[];
  preventMutualExchanges?: boolean;
  excludedPairs?: DrawRestrictionPair[];
}

export interface DrawAssignmentPair {
  giverId: string;
  recipientId: string;
}

export type DrawErrorCode = 'NOT_ENOUGH_PARTICIPANTS' | 'NO_VALID_ASSIGNMENT';

export class DrawError extends Error {
  code: DrawErrorCode;
  constructor(code: DrawErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Generates a cryptographically randomized Secret Santa bijection:
 * - Nobody receives themselves
 * - Every participant gives exactly once and receives exactly once
 * - Respects excludedPairs and optional preventMutualExchanges
 * - Validates the complete assignment before returning
 */
export function generateValidDraw(input: DrawInput): DrawAssignmentPair[] {
  const uniqueIds = Array.from(new Set(input.participantIds));
  const n = uniqueIds.length;

  if (n < 2) {
    throw new DrawError('NOT_ENOUGH_PARTICIPANTS', 'At least 2 participants are required');
  }
  if (input.preventMutualExchanges && n < 3) {
    throw new DrawError('NO_VALID_ASSIGNMENT', 'Preventing mutual exchanges requires at least 3 participants');
  }

  // Build forbidden adjacency set
  const forbidden = new Set<string>();
  for (const id of uniqueIds) {
    forbidden.add(`${id}->${id}`);
  }
  for (const pair of input.excludedPairs ?? []) {
    forbidden.add(`${pair.giverId}->${pair.recipientId}`);
    if (pair.bidirectional !== false) {
      forbidden.add(`${pair.recipientId}->${pair.giverId}`);
    }
  }

  // Build candidate recipients per giver
  const allowedByGiver = new Map<string, string[]>();
  for (const giver of uniqueIds) {
    const candidates = uniqueIds.filter((r) => !forbidden.has(`${giver}->${r}`));
    if (candidates.length === 0) {
      throw new DrawError('NO_VALID_ASSIGNMENT', 'No valid recipient candidates for a participant');
    }
    allowedByGiver.set(giver, candidates);
  }

  // Order givers by most constrained first (with randomized tie-breaking) for fast backtracking
  const giversOrdered = secureShuffle(uniqueIds).sort(
    (a, b) => (allowedByGiver.get(a)?.length ?? 0) - (allowedByGiver.get(b)?.length ?? 0)
  );

  // Shuffle each giver's candidates once per attempt
  const candidatesPerIndex = giversOrdered.map((g) => secureShuffle(allowedByGiver.get(g)!));
  const usedRecipients = new Set<string>();
  const giverToRecipient = new Map<string, string>();
  const result: DrawAssignmentPair[] = new Array(n);

  let steps = 0;
  const MAX_STEPS = 250_000;

  function backtrack(idx: number): boolean {
    if (steps++ > MAX_STEPS) return false;
    if (idx === n) return true;

    const giver = giversOrdered[idx];
    const candidates = candidatesPerIndex[idx];

    for (const recipient of candidates) {
      if (usedRecipients.has(recipient)) continue;
      if (input.preventMutualExchanges && giverToRecipient.get(recipient) === giver) {
        continue;
      }

      usedRecipients.add(recipient);
      giverToRecipient.set(giver, recipient);
      result[idx] = { giverId: giver, recipientId: recipient };

      if (backtrack(idx + 1)) {
        return true;
      }

      usedRecipients.delete(recipient);
      giverToRecipient.delete(giver);
    }

    return false;
  }

  const solved = backtrack(0);
  if (!solved) {
    throw new DrawError('NO_VALID_ASSIGNMENT', 'Could not find a valid assignment matching all restrictions');
  }

  validateDraw(uniqueIds, result, input.preventMutualExchanges ?? false, forbidden);
  return result;
}

export function validateDraw(
  participantIds: string[],
  assignments: DrawAssignmentPair[],
  preventMutualExchanges: boolean,
  forbidden?: Set<string>
): void {
  const expectedSet = new Set(participantIds);
  if (assignments.length !== expectedSet.size) {
    throw new Error('Draw size mismatch');
  }
  const givers = new Set<string>();
  const recipients = new Set<string>();
  const map = new Map<string, string>();

  for (const { giverId, recipientId } of assignments) {
    if (!expectedSet.has(giverId) || !expectedSet.has(recipientId)) {
      throw new Error('Unknown participant in draw');
    }
    if (giverId === recipientId) {
      throw new Error('Self-assignment detected');
    }
    if (forbidden?.has(`${giverId}->${recipientId}`)) {
      throw new Error('Forbidden pair assigned');
    }
    if (givers.has(giverId)) {
      throw new Error('Duplicate giver detected');
    }
    if (recipients.has(recipientId)) {
      throw new Error('Duplicate recipient detected');
    }
    givers.add(giverId);
    recipients.add(recipientId);
    map.set(giverId, recipientId);
  }

  if (preventMutualExchanges) {
    for (const [g, r] of map.entries()) {
      if (map.get(r) === g) {
        throw new Error('Mutual gift exchange detected');
      }
    }
  }
}
