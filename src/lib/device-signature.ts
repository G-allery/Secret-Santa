import { sha256Hex } from './crypto';
import { extractRequestIp } from './audit';

export interface ClientDeviceTraits {
  screen?: string;
  timezone?: string;
}

export function extractOsFamily(userAgent: string | null): string {
  const ua = (userAgent || '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  if (/windows/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/linux/.test(ua)) return 'linux';
  return 'other';
}

/**
 * Computes a browser-independent device signature scoped to a specific event
 * using public IP + OS family + normalized screen dimensions + timezone.
 */
export function computeServerDeviceSignature(
  eventId: string,
  request: Request,
  traits?: ClientDeviceTraits
): string {
  const ip = extractRequestIp(request);
  const os = extractOsFamily(request.headers.get('user-agent'));
  const screen = typeof traits?.screen === 'string' ? traits.screen.trim().slice(0, 32) : '';
  const tz = typeof traits?.timezone === 'string' ? traits.timezone.trim().slice(0, 64) : '';
  return sha256Hex(`${eventId}|${ip}|${os}|${screen}|${tz}`);
}
