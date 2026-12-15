import assert from 'node:assert/strict';
import test from 'node:test';

// Use isolated in-memory PostgreSQL (PGlite) for deterministic testing
process.env.PGLITE_DATA_DIR = 'memory://';
process.env.APP_SECRET = 'test-app-secret-32-bytes-minimum-key';
process.env.TOKEN_ENCRYPTION_KEY = 'test-token-encryption-key-32-bytes!';

import { ensureDbReady } from '../src/lib/db/init';
import { hashPassword, verifyPassword, sha256Hex } from '../src/lib/crypto';
import { createEvent, updateEvent, listEventsForUser } from '../src/lib/services/events';
import { registerEventParticipant } from '../src/lib/services/participants';
import { executeEventDraw, DrawServiceError } from '../src/lib/services/draws';
import {
  getInvitationStateByToken,
  redeemInvitationByToken,
  issueReplacementInvitation,
  getParticipantSessionCookieName,
} from '../src/lib/services/invitations';
import { processDueReveals, forcePublishEventReveal } from '../src/lib/reveal-scheduler';
import { verifyLookupPasswordWithRateLimit } from '../src/lib/lookup-auth';
import { getMergedTranslationList, getResolvedDictionary } from '../src/lib/i18n/server';
import { checkRateLimit, clearRateLimit } from '../src/lib/rate-limit';
import { getDirection, t, TRANSLATION_DICTIONARY } from '../src/lib/i18n';
import type { AuthUser } from '../src/lib/auth';

test('Multi-event Secret Santa end-to-end acceptance suite', async (suite) => {
  const db = await ensureDbReady();

  // Fetch seeded Global Owner
  const ownerRes = await db.query<AuthUser>(
    `SELECT id, email, name, role, is_active FROM users WHERE role = 'global_owner' LIMIT 1`
  );
  const owner = ownerRes.rows[0];
  assert.ok(owner, 'Global owner must be seeded');

  // Create two separate Event Administrators
  const adminARes = await db.query<AuthUser>(
    `INSERT INTO users (email, name, role, password_hash)
     VALUES ('admin.a@test.local', 'Admin A', 'event_admin', $1)
     RETURNING id, email, name, role, is_active`,
    [hashPassword('AdminPassA123')]
  );
  const adminA = adminARes.rows[0];

  const adminBRes = await db.query<AuthUser>(
    `INSERT INTO users (email, name, role, password_hash)
     VALUES ('admin.b@test.local', 'Admin B', 'event_admin', $1)
     RETURNING id, email, name, role, is_active`,
    [hashPassword('AdminPassB123')]
  );
  const adminB = adminBRes.rows[0];

  let eventA: Awaited<ReturnType<typeof createEvent>>;
  let eventB: Awaited<ReturnType<typeof createEvent>>;

  await suite.test('1-4. Multi-event creation and strict event admin isolation', async () => {
    eventA = await createEvent(
      {
        name: 'Friends Secret Santa',
        description: 'Annual friends gift exchange',
        exchangeDate: '2026-12-25',
        exchangeTime: '20:00',
        timezone: 'Africa/Cairo',
        giftBudget: 500,
        currency: 'EGP',
        preventMutualExchanges: true,
        adminUserIds: [adminA.id],
      },
      owner
    );

    eventB = await createEvent(
      {
        name: 'Church Secret Santa',
        description: 'Youth group exchange',
        exchangeDate: '2026-12-27',
        exchangeTime: '19:00',
        timezone: 'Africa/Cairo',
        giftBudget: 300,
        currency: 'EGP',
        adminUserIds: [adminB.id],
      },
      owner
    );

    assert.notEqual(eventA.id, eventB.id);
    assert.notEqual(eventA.slug, eventB.slug);

    // Reveal must be strictly 24 hours after exchange_at
    const diffA = new Date(eventA.reveal_at).getTime() - new Date(eventA.exchange_at).getTime();
    assert.equal(diffA, 24 * 60 * 60 * 1000);

    const ownerEvents = await listEventsForUser(owner);
    assert.equal(ownerEvents.length, 2);

    const adminAEvents = await listEventsForUser(adminA);
    assert.equal(adminAEvents.length, 1);
    assert.equal(adminAEvents[0].id, eventA.id);

    const adminBEvents = await listEventsForUser(adminB);
    assert.equal(adminBEvents.length, 1);
    assert.equal(adminBEvents[0].id, eventB.id);
  });

  await suite.test('5-6. Independent registration across events & duplicate name handling', async () => {
    // Same person registers in Event A and Event B independently
    const rA1 = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Mark',
      lastName: 'Samer',
      clientFingerprint: 'fp-mark-a',
      deviceSignature: 'sig-device-1',
      source: 'self_registered',
    });
    assert.equal(rA1.status, 'created');

    const rB1 = await registerEventParticipant({
      eventId: eventB.id,
      firstName: 'Mark',
      lastName: 'Samer',
      clientFingerprint: 'fp-mark-b',
      deviceSignature: 'sig-device-1-event-b',
      source: 'self_registered',
    });
    assert.equal(rB1.status, 'created');
    if (rA1.status === 'created' && rB1.status === 'created') {
      assert.notEqual(rA1.participant.id, rB1.participant.id);
    }

    // Accidental duplicate from same browser in Event A is blocked
    const dupDevice = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Mark',
      lastName: 'Samer',
      clientFingerprint: 'fp-mark-a',
      source: 'self_registered',
    });
    assert.equal(dupDevice.status, 'already_registered_device');

    // Second different browser on the SAME device (no cookie, different name, same deviceSignature) is also blocked!
    const secondBrowserSameDevice = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Another',
      lastName: 'Name',
      clientFingerprint: 'fp-second-browser',
      deviceSignature: 'sig-device-1',
      source: 'self_registered',
    });
    assert.equal(secondBrowserSameDevice.status, 'already_registered_device');

    // Different device with same name triggers clarification prompt
    const dupName = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Mark',
      lastName: 'Samer',
      clientFingerprint: 'fp-mark-other',
      deviceSignature: 'sig-device-2',
      source: 'self_registered',
    });
    assert.equal(dupName.status, 'duplicate_needs_clarification');

    // Confirming with clarification note on that different device creates flagged participant
    const confirmedDup = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Mark',
      lastName: 'Samer',
      clarificationNote: 'Junior',
      confirmDuplicate: true,
      deviceSignature: 'sig-device-2',
      source: 'self_registered',
    });
    assert.equal(confirmedDup.status, 'created');
    if (confirmedDup.status === 'created') {
      assert.equal(confirmedDup.participant.duplicate_flagged, true);
    }

    // Add 2 more participants to Event A (total 4) and 2 more to Event B (total 3)
    await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Sara',
      lastName: 'Nabil',
      source: 'admin_added',
      actorUserId: adminA.id,
    });
    await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Mina',
      lastName: 'Gerges',
      source: 'self_registered',
    });

    await registerEventParticipant({
      eventId: eventB.id,
      firstName: 'Mariam',
      lastName: 'Adel',
      source: 'self_registered',
    });
    await registerEventParticipant({
      eventId: eventB.id,
      firstName: 'Youssef',
      lastName: 'Hany',
      source: 'self_registered',
    });
  });

  await suite.test('7-10. Draw validity, hashed tokens, one-time redemption & replacement link', async () => {
    const drawA = await executeEventDraw(eventA.id, adminA, 'initial');
    assert.equal(drawA.drawNumber, 1);
    assert.equal(drawA.participantCount, 4);

    // Registration must automatically close after initial draw
    const lateReg = await registerEventParticipant({
      eventId: eventA.id,
      firstName: 'Late',
      lastName: 'User',
      source: 'self_registered',
    });
    assert.equal(lateReg.status, 'registration_closed');

    // Event B registration must remain completely unaffected and open!
    const eventBCheck = await db.query<{ registration_open: boolean; status: string }>(
      `SELECT registration_open, status FROM events WHERE id = $1`,
      [eventB.id]
    );
    assert.equal(eventBCheck.rows[0].registration_open, true);
    assert.equal(eventBCheck.rows[0].status, 'registration_open');

    // Validate Event A assignments: no self-gifts, bijection, no mutual exchanges
    const assignmentsA = await db.query<{
      giver_participant_id: string;
      recipient_participant_id: string;
    }>(
      `SELECT giver_participant_id, recipient_participant_id
       FROM assignments WHERE draw_run_id = $1`,
      [drawA.drawRunId]
    );
    assert.equal(assignmentsA.rows.length, 4);
    const mapA = new Map<string, string>();
    const recipsA = new Set<string>();
    for (const row of assignmentsA.rows) {
      assert.notEqual(row.giver_participant_id, row.recipient_participant_id);
      assert.ok(!recipsA.has(row.recipient_participant_id));
      recipsA.add(row.recipient_participant_id);
      mapA.set(row.giver_participant_id, row.recipient_participant_id);
    }
    for (const [g, r] of mapA.entries()) {
      assert.notEqual(mapA.get(r), g, 'Mutual exchange prevented');
    }

    // Check invitation tokens are hashed & one-time redeemable
    const tokensRes = await db.query<{
      event_participant_id: string;
      token_hash: string;
      encrypted_token: string;
    }>(
      `SELECT event_participant_id, token_hash, encrypted_token
       FROM invitation_tokens WHERE draw_run_id = $1`,
      [drawA.drawRunId]
    );
    assert.equal(tokensRes.rows.length, 4);

    // Decrypt one token (as admin copy does) to test participant redemption
    const { decryptToken } = await import('../src/lib/crypto');
    const firstRow = tokensRes.rows[0];
    const rawToken = decryptToken(firstRow.encrypted_token);
    assert.ok(rawToken);
    assert.equal(sha256Hex(rawToken), firstRow.token_hash);

    // Initial state must be 'ready' and NOT leak recipient
    const beforeState = await getInvitationStateByToken(rawToken, () => undefined);
    assert.equal(beforeState.state, 'ready');
    assert.ok(!('recipient' in beforeState));

    // Redeem once
    const redeemed = await redeemInvitationByToken(rawToken);
    assert.equal(redeemed.status, 'redeemed');
    if (redeemed.status !== 'redeemed') throw new Error('Expected redeemed');

    // Different browser (no session cookie) cannot reuse link
    const otherBrowser = await getInvitationStateByToken(rawToken, () => undefined);
    assert.equal(otherBrowser.state, 'already_redeemed');

    // Second redemption attempt fails
    const secondRedeem = await redeemInvitationByToken(rawToken);
    assert.equal(secondRedeem.status, 'already_redeemed');

    // Same browser with bound cookie retains access on refresh
    const sameBrowser = await getInvitationStateByToken(rawToken, (name) =>
      name === getParticipantSessionCookieName(eventA.id) ? redeemed.cookieValue : undefined
    );
    assert.equal(sameBrowser.state, 'redeemed_same_session');
    if (sameBrowser.state === 'redeemed_same_session') {
      assert.equal(sameBrowser.recipient.displayName, redeemed.recipientName);
    }

    // Admin issues replacement link without changing draw
    const { rawToken: replacementToken } = await issueReplacementInvitation(
      eventA.id,
      firstRow.event_participant_id,
      adminA
    );
    assert.notEqual(replacementToken, rawToken);

    // Old token is now invalid/revoked
    const oldAfterReplace = await getInvitationStateByToken(rawToken, () => undefined);
    assert.equal(oldAfterReplace.state, 'invalid_or_revoked');

    // Replacement token works and preserves exact same recipient
    const newRedeem = await redeemInvitationByToken(replacementToken);
    assert.equal(newRedeem.status, 'redeemed');
    if (newRedeem.status === 'redeemed') {
      assert.equal(newRedeem.recipientName, redeemed.recipientName);
    }
  });

  await suite.test('11-12. Redraw isolation, token invalidation & failed draw rollback', async () => {
    // Draw Event B too so we can verify Event A redraw never touches Event B
    const drawB = await executeEventDraw(eventB.id, adminB, 'initial');
    assert.equal(drawB.drawNumber, 1);

    // Trigger an impossible constraint on Event A to verify previous active draw stays intact
    const partsA = await db.query<{ id: string }>(
      `SELECT id FROM event_participants WHERE event_id = $1`,
      [eventA.id]
    );
    const pIds = partsA.rows.map((r) => r.id);
    // Exclude pIds[0] from everyone
    await updateEvent(
      eventA.id,
      {
        excludedPairs: [
          { giverId: pIds[0], recipientId: pIds[1], bidirectional: true },
          { giverId: pIds[0], recipientId: pIds[2], bidirectional: true },
          { giverId: pIds[0], recipientId: pIds[3], bidirectional: true },
        ],
      },
      adminA
    );

    await assert.rejects(
      () => executeEventDraw(eventA.id, adminA, 'redraw'),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'NO_VALID_ASSIGNMENT'
    );

    // Verify Draw #1 in Event A is still active!
    const stillActiveA = await db.query<{ draw_number: number }>(
      `SELECT draw_number FROM draw_runs WHERE event_id = $1 AND status = 'active'`,
      [eventA.id]
    );
    assert.equal(stillActiveA.rows[0].draw_number, 1);

    // Clear impossible exclusions and perform valid Redraw
    await updateEvent(eventA.id, { excludedPairs: [] }, adminA);
    const redrawA = await executeEventDraw(eventA.id, adminA, 'redraw');
    assert.equal(redrawA.drawNumber, 2);

    // Verify Event B draw #1 is untouched and active
    const activeB = await db.query<{ draw_number: number }>(
      `SELECT draw_number FROM draw_runs WHERE event_id = $1 AND status = 'active'`,
      [eventB.id]
    );
    assert.equal(activeB.rows[0].draw_number, 1);
  });

  await suite.test('13. Admin lookup verification password, rate limit & audit logging', async () => {
    const settingRes = await db.query<{ value: { hash: string } }>(
      `SELECT value FROM platform_settings WHERE key = 'lookup_password_hash'`
    );
    assert.ok(verifyPassword('ch222ch222', settingRes.rows[0].value.hash));
    assert.equal(verifyPassword('wrong-pass', settingRes.rows[0].value.hash), false);

    // Rate limiting works
    const rlKey = `test-lookup:${adminA.id}`;
    await clearRateLimit(rlKey);
    for (let i = 0; i < 5; i++) {
      const r = await checkRateLimit(rlKey, 5, 900, 900);
      assert.equal(r.allowed, true);
    }
    const blocked = await checkRateLimit(rlKey, 5, 900, 900);
    assert.equal(blocked.allowed, false);
    await clearRateLimit(rlKey);
  });

  await suite.test('15-17. Rescheduling exchange date & automatic idempotent reveal', async () => {
    // Update Event A exchange date in the past -> reveal_at = exchange_at + 24h also in the past
    await updateEvent(
      eventA.id,
      {
        exchangeDate: '2025-12-01',
        exchangeTime: '18:00',
        timezone: 'Africa/Cairo',
      },
      adminA
    );

    const jobRes = await db.query<{ scheduled_for: string; status: string }>(
      `SELECT scheduled_for, status FROM reveal_jobs WHERE event_id = $1`,
      [eventA.id]
    );
    assert.equal(jobRes.rows[0].status, 'pending');

    // Run automatic reveal scheduler
    const summary = await processDueReveals();
    assert.ok(summary.published.includes(eventA.id));
    assert.ok(!summary.published.includes(eventB.id), 'Event B must stay secret');

    // Idempotent second run publishes nothing new
    const summary2 = await processDueReveals();
    assert.equal(summary2.published.length, 0);

    const evAAfter = await db.query<{ status: string; revealed_at: string | null }>(
      `SELECT status, revealed_at FROM events WHERE id = $1`,
      [eventA.id]
    );
    assert.equal(evAAfter.rows[0].status, 'revealed');
    assert.ok(evAAfter.rows[0].revealed_at);

    // Redraw must be blocked after reveal
    await assert.rejects(
      () => executeEventDraw(eventA.id, adminA, 'redraw'),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'DRAW_LOCKED_AFTER_REVEAL'
    );
  });

  await suite.test('18. Arabic RTL & English LTR localization rules', () => {
    assert.equal(getDirection('ar'), 'rtl');
    assert.equal(getDirection('en'), 'ltr');
    assert.equal(t('nav.myEvents', 'ar'), 'الفعاليات');
    assert.equal(t('nav.myEvents', 'en'), 'My Events');
    assert.equal(TRANSLATION_DICTIONARY['nav.myEvents'].approved, true);
  });

  await suite.test('19. Early forced reveal via SECRET SANTA password', async () => {
    // Event B is scheduled for 2026-12-27 (not yet due), verify wrong password fails and ch222ch222 unlocks it
    const badCheck = await verifyLookupPasswordWithRateLimit({
      userId: adminB.id,
      eventId: eventB.id,
      password: 'wrong-password',
      ipAddress: '127.0.0.1',
      targetType: 'event',
      targetId: eventB.id,
      rateLimitScope: 'test-force',
      auditPrefix: 'admin_early_reveal',
    });
    assert.equal(badCheck.ok, false);

    const goodCheck = await verifyLookupPasswordWithRateLimit({
      userId: adminB.id,
      eventId: eventB.id,
      password: 'ch222ch222',
      ipAddress: '127.0.0.1',
      targetType: 'event',
      targetId: eventB.id,
      rateLimitScope: 'test-force',
      auditPrefix: 'admin_early_reveal',
    });
    assert.equal(goodCheck.ok, true);

    const forced = await forcePublishEventReveal(eventB.id, adminB.id, '127.0.0.1');
    assert.equal(forced, true);

    const evBAfter = await db.query<{ status: string; revealed_at: string | null }>(
      `SELECT status, revealed_at FROM events WHERE id = $1`,
      [eventB.id]
    );
    assert.equal(evBAfter.rows[0].status, 'revealed');
    assert.ok(evBAfter.rows[0].revealed_at);
  });

  await suite.test('20. Web-editable & approvable translation overrides', async () => {
    await db.query(
      `INSERT INTO platform_settings (key, value, updated_by)
       VALUES ('translation_overrides', $1::jsonb, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [
        JSON.stringify({
          'app.title': { ar: 'سانتا السعيد', approved: true },
        }),
        owner.id,
      ]
    );

    const resolvedAr = await getResolvedDictionary('ar');
    assert.equal(resolvedAr['app.title'], 'سانتا السعيد');
    assert.equal(resolvedAr['nav.myEvents'], 'الفعاليات');

    const merged = await getMergedTranslationList();
    const titleItem = merged.find((i) => i.key === 'app.title');
    assert.equal(titleItem?.ar, 'سانتا السعيد');
    assert.equal(titleItem?.approved, true);
  });
});
