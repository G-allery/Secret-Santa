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
import { executeEventDraw, addParticipantAfterDraw, DrawServiceError } from '../src/lib/services/draws';
import {
  getInvitationStateByToken,
  redeemInvitationByToken,
  issueReplacementInvitation,
  getParticipantSessionCookieName,
} from '../src/lib/services/invitations';
import { processDueReveals, forcePublishEventReveal } from '../src/lib/reveal-scheduler';
import {
  getGuessPageStateByToken,
  submitParticipantGuess,
} from '../src/lib/services/guesses';
import { buildEventDashboardPayload } from '../src/lib/services/event-dashboard';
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

    // Re-entering on the SAME browser (even with bound cookie) is also blocked (strict one-time only)
    const sameBrowserReentry = await getInvitationStateByToken(rawToken, (name) =>
      name === getParticipantSessionCookieName(eventA.id) ? redeemed.cookieValue : undefined
    );
    assert.equal(sameBrowserReentry.state, 'already_redeemed');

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

  await suite.test('21. Add participant after draw: splice logic, secrecy, notifications & edge cases', async () => {
    const eventC = await createEvent(
      {
        name: 'Family Late Join',
        exchangeDate: '2026-12-30',
        exchangeTime: '20:00',
        timezone: 'Africa/Cairo',
        adminUserIds: [adminA.id],
      },
      owner
    );

    const p1 = await registerEventParticipant({
      eventId: eventC.id,
      firstName: 'P1',
      lastName: 'One',
      source: 'admin_added',
      actorUserId: adminA.id,
    });
    const p2 = await registerEventParticipant({
      eventId: eventC.id,
      firstName: 'P2',
      lastName: 'Two',
      source: 'admin_added',
      actorUserId: adminA.id,
    });
    const p3 = await registerEventParticipant({
      eventId: eventC.id,
      firstName: 'P3',
      lastName: 'Three',
      source: 'admin_added',
      actorUserId: adminA.id,
    });
    if (p1.status !== 'created' || p2.status !== 'created' || p3.status !== 'created') {
      throw new Error('Failed to create initial participants');
    }

    // Must fail before draw exists
    await assert.rejects(
      () =>
        addParticipantAfterDraw({
          eventId: eventC.id,
          switchParticipantId: p1.participant.id,
          firstName: 'Late',
          lastName: 'Joiner',
          actorUser: adminA,
        }),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'NO_ACTIVE_DRAW'
    );

    // Run draw for Event C
    const drawC = await executeEventDraw(eventC.id, adminA, 'initial');
    assert.equal(drawC.participantCount, 3);

    // Snapshot original assignments and tokens before adding C
    const beforeAssignRes = await db.query<{
      giver_participant_id: string;
      recipient_participant_id: string;
    }>(
      `SELECT giver_participant_id, recipient_participant_id
       FROM assignments WHERE draw_run_id = $1`,
      [drawC.drawRunId]
    );
    const beforeMap = new Map(
      beforeAssignRes.rows.map((r) => [r.giver_participant_id, r.recipient_participant_id])
    );
    const originalRecipientOfP1 = beforeMap.get(p1.participant.id)!;

    const p1OldTokenRes = await db.query<{ id: string }>(
      `SELECT id FROM invitation_tokens
       WHERE draw_run_id = $1 AND event_participant_id = $2 AND revoked_at IS NULL`,
      [drawC.drawRunId, p1.participant.id]
    );
    const p1OldTokenId = p1OldTokenRes.rows[0].id;

    // Must fail if trying to add an existing participant in the same event
    await assert.rejects(
      () =>
        addParticipantAfterDraw({
          eventId: eventC.id,
          switchParticipantId: p1.participant.id,
          firstName: 'P2',
          lastName: 'Two',
          actorUser: adminA,
        }),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'PARTICIPANT_ALREADY_EXISTS'
    );

    // Must fail if switchParticipantId belongs to a DIFFERENT event (Event A)
    const eventAPart = await db.query<{ id: string }>(
      `SELECT id FROM event_participants WHERE event_id = $1 LIMIT 1`,
      [eventA.id]
    );
    await assert.rejects(
      () =>
        addParticipantAfterDraw({
          eventId: eventC.id,
          switchParticipantId: eventAPart.rows[0].id,
          firstName: 'Late',
          lastName: 'Joiner',
          actorUser: adminA,
        }),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'PARTICIPANT_NOT_FOUND'
    );

    // Ensure failed attempts rolled back cleanly (count still 3)
    const countBefore = await db.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM event_participants WHERE event_id = $1`,
      [eventC.id]
    );
    assert.equal(countBefore.rows[0].cnt, 3);

    // Perform valid Add Participant After Draw (C switches with P1)
    const addRes = await addParticipantAfterDraw({
      eventId: eventC.id,
      switchParticipantId: p1.participant.id,
      firstName: 'Carol',
      lastName: 'Late',
      actorUser: adminA,
    });

    assert.equal(addRes.participantCount, 4);
    assert.equal(addRes.notifications.length, 2);
    // Ensure NO recipient identity leaks in result JSON
    assert.equal(JSON.stringify(addRes).includes(originalRecipientOfP1), false);

    // Verify assignments: P1 -> C, C -> originalRecipientOfP1, P2 & P3 unchanged!
    const afterAssignRes = await db.query<{
      giver_participant_id: string;
      recipient_participant_id: string;
    }>(
      `SELECT giver_participant_id, recipient_participant_id
       FROM assignments WHERE draw_run_id = $1`,
      [drawC.drawRunId]
    );
    assert.equal(afterAssignRes.rows.length, 4);
    const afterMap = new Map(
      afterAssignRes.rows.map((r) => [r.giver_participant_id, r.recipient_participant_id])
    );
    assert.equal(afterMap.get(p1.participant.id), addRes.newParticipant.id);
    assert.equal(afterMap.get(addRes.newParticipant.id), originalRecipientOfP1);
    assert.equal(afterMap.get(p2.participant.id), beforeMap.get(p2.participant.id));
    assert.equal(afterMap.get(p3.participant.id), beforeMap.get(p3.participant.id));

    // Verify bijection (everybody gives once, receives once, no self-gifts)
    assert.equal(new Set(afterMap.values()).size, 4);
    for (const [g, r] of afterMap.entries()) {
      assert.notEqual(g, r);
    }

    // Verify P1's old token is revoked, and P1 + C have unread notifications while P2/P3 do not
    const oldTokCheck = await db.query<{ revoked_at: string | null }>(
      `SELECT revoked_at FROM invitation_tokens WHERE id = $1`,
      [p1OldTokenId]
    );
    assert.ok(oldTokCheck.rows[0].revoked_at);

    const notifsRes = await db.query<{ event_participant_id: string; type: string }>(
      `SELECT event_participant_id, type FROM participant_notifications WHERE event_id = $1`,
      [eventC.id]
    );
    assert.equal(notifsRes.rows.length, 2);
    assert.ok(
      notifsRes.rows.some(
        (n) => n.event_participant_id === p1.participant.id && n.type === 'assignment_changed'
      )
    );
    assert.ok(
      notifsRes.rows.some(
        (n) => n.event_participant_id === addRes.newParticipant.id && n.type === 'assignment_ready'
      )
    );

    // Must fail on already revealed event (Event A)
    await assert.rejects(
      () =>
        addParticipantAfterDraw({
          eventId: eventA.id,
          switchParticipantId: eventAPart.rows[0].id,
          firstName: 'After',
          lastName: 'Reveal',
          actorUser: adminA,
        }),
      (err: unknown) => err instanceof DrawServiceError && err.code === 'DRAW_LOCKED_AFTER_REVEAL'
    );
  });

  await suite.test('22. Guess Your Secret Santa feature works securely end-to-end', async () => {
    const evGuess = await createEvent(
      {
        name: 'Guessing Event',
        exchangeDate: '2026-12-27',
        exchangeTime: '20:00',
        timezone: 'Africa/Cairo',
      },
      owner
    );

    const r1 = await registerEventParticipant({
      eventId: evGuess.id,
      firstName: 'Ahmed',
      lastName: 'One',
      source: 'admin_added',
    });
    const r2 = await registerEventParticipant({
      eventId: evGuess.id,
      firstName: 'Mark',
      lastName: 'Two',
      source: 'admin_added',
    });
    const r3 = await registerEventParticipant({
      eventId: evGuess.id,
      firstName: 'John',
      lastName: 'Three',
      source: 'admin_added',
    });
    assert.equal(r1.status, 'created');
    assert.equal(r2.status, 'created');
    assert.equal(r3.status, 'created');
    if (r1.status !== 'created' || r2.status !== 'created' || r3.status !== 'created') {
      throw new Error('Expected created participants');
    }
    const g1 = r1.participant;
    const g2 = r2.participant;
    const g3 = r3.participant;

    const drawG = await executeEventDraw(evGuess.id, owner, 'initial');

    // Add a 4th participant after the draw and verify they get a guessing token + latest assignment is used
    const addLate = await addParticipantAfterDraw({
      eventId: evGuess.id,
      switchParticipantId: g1.id,
      firstName: 'Peter',
      lastName: 'Late',
      actorUser: owner,
    });
    const g4Id = addLate.newParticipant.id;

    // Fetch dashboard payload to get guessing paths & verify stats before reveal
    const dashInitial = await buildEventDashboardPayload(evGuess.id);
    assert.ok(dashInitial);
    assert.equal(dashInitial.participants.length, 4);
    assert.equal(dashInitial.guessingStats.revealed, false);
    assert.equal(dashInitial.guessingStats.totalParticipants, 4);
    assert.equal(dashInitial.guessingStats.submittedGuessesCount, 0);
    assert.equal(dashInitial.guessingStats.notGuessedCount, 4);
    assert.equal(dashInitial.guessingStats.correctGuessesCount, null);
    assert.equal(dashInitial.guessingStats.incorrectGuessesCount, null);
    assert.equal(dashInitial.guessingStats.accuracyPercentage, null);
    assert.deepEqual(dashInitial.guessingStats.results, []);

    const tokenByPartId = new Map<string, string>();
    for (const p of dashInitial.participants) {
      assert.ok(
        p.guessPath && p.guessPath.startsWith('/guess/'),
        'Every participant must have a guessPath'
      );
      tokenByPartId.set(p.id, p.guessPath.replace('/guess/', ''));
    }

    const tokenG4 = tokenByPartId.get(g4Id)!;
    const tokenG1 = tokenByPartId.get(g1.id)!;

    // Verify participant page state before submitting guess (no assignment leakage)
    const g4StateBefore = await getGuessPageStateByToken(tokenG4);
    assert.equal(g4StateBefore.state, 'ready_to_guess');
    assert.equal(g4StateBefore.candidates.length, 3);
    assert.equal(
      g4StateBefore.candidates.some((c) => c.id === g4Id),
      false,
      'Self must not appear in candidate list'
    );
    assert.equal('actualSantaName' in g4StateBefore, false);

    // Reject self-guess
    const selfRes = await submitParticipantGuess(tokenG4, g4Id);
    assert.equal(selfRes.status, 'cannot_guess_self');

    // Reject candidate from a different event (Event A)
    const evAPartRes = await db.query<{ id: string }>(
      `SELECT id FROM event_participants WHERE event_id = $1 LIMIT 1`,
      [eventA.id]
    );
    const crossEventRes = await submitParticipantGuess(tokenG4, evAPartRes.rows[0].id);
    assert.equal(crossEventRes.status, 'invalid_candidate');

    // Inspect true Secret Santa of g4 (Peter Late) after splice -> must be g1 (Ahmed One)
    const trueSantasRes = await db.query<{
      giver_participant_id: string;
      recipient_participant_id: string;
    }>(
      `SELECT giver_participant_id, recipient_participant_id
       FROM assignments WHERE draw_run_id = $1`,
      [drawG.drawRunId]
    );
    const santaOfRecipient = new Map(
      trueSantasRes.rows.map((r) => [r.recipient_participant_id, r.giver_participant_id])
    );
    assert.equal(santaOfRecipient.get(g4Id), g1.id);

    // Submit CORRECT guess for Peter Late (guesses Ahmed One)
    const g4Submit = await submitParticipantGuess(tokenG4, g1.id);
    assert.equal(g4Submit.status, 'created');
    assert.equal(g4Submit.guessedSantaName, g1.display_name);

    // Prevent changing guess after submission
    const duplicateRes = await submitParticipantGuess(tokenG4, g2.id);
    assert.equal(duplicateRes.status, 'already_guessed');

    // Submit WRONG guess for Ahmed One (pick any eligible candidate != Ahmed's actual Santa)
    const actualSantaOfG1 = santaOfRecipient.get(g1.id)!;
    const wrongCandidateForG1 = [g2.id, g3.id, g4Id].find((id) => id !== actualSantaOfG1)!;
    const g1Submit = await submitParticipantGuess(tokenG1, wrongCandidateForG1);
    assert.equal(g1Submit.status, 'created');

    // Simulate status='completed' WITHOUT revealed_at -> MUST still hide all results & correctness!
    await db.query(`UPDATE events SET status = 'completed', revealed_at = NULL WHERE id = $1`, [
      evGuess.id,
    ]);

    const g4StateLocked = await getGuessPageStateByToken(tokenG4);
    assert.equal(g4StateLocked.state, 'submitted_waiting');
    assert.equal(g4StateLocked.guessedSantaName, g1.display_name);
    assert.equal('actualSantaName' in g4StateLocked, false);
    assert.equal('isCorrect' in g4StateLocked, false);

    const dashCompletedButUnrevealed = await buildEventDashboardPayload(evGuess.id);
    assert.ok(dashCompletedButUnrevealed);
    assert.equal(dashCompletedButUnrevealed.guessingStats.revealed, false);
    assert.equal(dashCompletedButUnrevealed.guessingStats.submittedGuessesCount, 2);
    assert.equal(dashCompletedButUnrevealed.guessingStats.notGuessedCount, 2);
    assert.equal(dashCompletedButUnrevealed.guessingStats.correctGuessesCount, null);
    assert.equal(dashCompletedButUnrevealed.guessingStats.incorrectGuessesCount, null);
    assert.equal(dashCompletedButUnrevealed.guessingStats.accuracyPercentage, null);
    assert.deepEqual(dashCompletedButUnrevealed.guessingStats.results, []);

    // Restore status='drawn' and perform official reveal
    await db.query(`UPDATE events SET status = 'drawn' WHERE id = $1`, [evGuess.id]);
    await forcePublishEventReveal(evGuess.id, owner.id);

    // Verify participant result page after official reveal
    const g4StateRevealed = await getGuessPageStateByToken(tokenG4);
    assert.equal(g4StateRevealed.state, 'revealed_result');
    assert.equal(g4StateRevealed.actualSantaName, g1.display_name);
    assert.equal(g4StateRevealed.guessedSantaName, g1.display_name);
    assert.equal(g4StateRevealed.isCorrect, true);

    const g1StateRevealed = await getGuessPageStateByToken(tokenG1);
    assert.equal(g1StateRevealed.state, 'revealed_result');
    assert.equal(g1StateRevealed.isCorrect, false);

    // Verify admin dashboard guessing stats & full comparison after official reveal
    const dashRevealed = await buildEventDashboardPayload(evGuess.id);
    assert.ok(dashRevealed);
    assert.equal(dashRevealed.guessingStats.revealed, true);
    assert.equal(dashRevealed.guessingStats.totalParticipants, 4);
    assert.equal(dashRevealed.guessingStats.submittedGuessesCount, 2);
    assert.equal(dashRevealed.guessingStats.notGuessedCount, 2);
    assert.equal(dashRevealed.guessingStats.correctGuessesCount, 1);
    assert.equal(dashRevealed.guessingStats.incorrectGuessesCount, 1);
    assert.equal(dashRevealed.guessingStats.accuracyPercentage, 50);
    assert.equal(dashRevealed.guessingStats.results.length, 4);

    const peterRow = dashRevealed.guessingStats.results.find((r) => r.participantId === g4Id);
    assert.ok(peterRow);
    assert.equal(peterRow.actualSantaName, g1.display_name);
    assert.equal(peterRow.guessedSantaName, g1.display_name);
    assert.equal(peterRow.isCorrect, true);

    const ahmedRow = dashRevealed.guessingStats.results.find((r) => r.participantId === g1.id);
    assert.ok(ahmedRow);
    assert.equal(ahmedRow.isCorrect, false);

    // After official reveal, unguessed participants cannot submit a late guess
    const tokenG2 = tokenByPartId.get(g2.id)!;
    const lateSubmit = await submitParticipantGuess(tokenG2, g3.id);
    assert.equal(lateSubmit.status, 'guessing_closed');
  });
});
