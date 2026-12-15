import { NextResponse } from 'next/server';
import { LOCALE_COOKIE_NAME, normalizeLocale } from '@/lib/i18n';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const locale = normalizeLocale(body?.locale);
  const res = NextResponse.json({ locale });
  res.cookies.set(LOCALE_COOKIE_NAME, locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
  });
  return res;
}
