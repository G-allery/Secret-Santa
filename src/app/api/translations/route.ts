import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { ensureDbReady } from '@/lib/db/init';
import { HttpAuthError, requireGlobalOwner } from '@/lib/auth';
import { extractRequestIp, logAdminAction } from '@/lib/audit';
import { TRANSLATION_DICTIONARY, type TranslationKey } from '@/lib/i18n';
import { getMergedTranslationList, getTranslationOverrides } from '@/lib/i18n/server';

export async function GET() {
  try {
    await requireGlobalOwner();
    const translations = await getMergedTranslationList();
    return NextResponse.json({ translations });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const owner = await requireGlobalOwner();
    const body = await request.json().catch(() => ({}));
    const db = await ensureDbReady();
    const current = await getTranslationOverrides();
    const ip = extractRequestIp(request);

    if (body.action === 'approve_all') {
      const next = { ...current };
      for (const key of Object.keys(TRANSLATION_DICTIONARY) as TranslationKey[]) {
        next[key] = {
          ...(next[key] || {}),
          approved: true,
          updatedAt: new Date().toISOString(),
        };
      }
      await db.query(
        `INSERT INTO platform_settings (key, value, updated_by, updated_at)
         VALUES ('translation_overrides', $1::jsonb, $2, NOW())
         ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
        [JSON.stringify(next), owner.id]
      );
      await logAdminAction({
        actorUserId: owner.id,
        action: 'translations_approved_all',
        ipAddress: ip,
      });
      revalidatePath('/', 'layout');
      return NextResponse.json({ translations: await getMergedTranslationList() });
    }

    const key = typeof body.key === 'string' ? (body.key as TranslationKey) : null;
    if (!key || !(key in TRANSLATION_DICTIONARY)) {
      return NextResponse.json({ error: 'INVALID_TRANSLATION_KEY' }, { status: 400 });
    }

    const next = { ...current };
    if (body.action === 'reset') {
      delete next[key];
    } else {
      const existingOv = next[key] || {};
      next[key] = {
        ...existingOv,
        ...(typeof body.ar === 'string' ? { ar: body.ar.trim() } : {}),
        ...(typeof body.en === 'string' ? { en: body.en.trim() } : {}),
        ...(typeof body.approved === 'boolean' ? { approved: body.approved } : {}),
        updatedAt: new Date().toISOString(),
      };
    }

    await db.query(
      `INSERT INTO platform_settings (key, value, updated_by, updated_at)
       VALUES ('translation_overrides', $1::jsonb, $2, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(next), owner.id]
    );

    await logAdminAction({
      actorUserId: owner.id,
      action: 'translation_updated',
      targetType: 'translation',
      targetId: key,
      metadata: {
        ar: typeof body.ar === 'string' ? body.ar : undefined,
        en: typeof body.en === 'string' ? body.en : undefined,
        approved: typeof body.approved === 'boolean' ? body.approved : undefined,
        reset: body.action === 'reset',
      },
      ipAddress: ip,
    });

    revalidatePath('/', 'layout');
    return NextResponse.json({ translations: await getMergedTranslationList() });
  } catch (err) {
    if (err instanceof HttpAuthError) {
      return NextResponse.json({ error: err.code }, { status: err.status });
    }
    console.error('PATCH /api/translations error:', err);
    return NextResponse.json({ error: 'INTERNAL_ERROR' }, { status: 500 });
  }
}
