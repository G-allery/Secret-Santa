'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import type { Locale } from '@/lib/i18n';
import { useT } from './I18nProvider';

export function CopyButton({
  text,
  locale,
  label,
  sharePrefix,
  className = '',
}: {
  text: string;
  locale: Locale;
  label?: string;
  sharePrefix?: string;
  className?: string;
}) {
  const t = useT();
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const url =
      text.startsWith('/') && typeof window !== 'undefined'
        ? `${window.location.origin}${text}`
        : text;
    const fullText = sharePrefix ? `${sharePrefix}\n\n${url}` : url;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = fullText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer ${
        copied
          ? 'bg-[#15803D] text-white border-[#15803D]'
          : 'bg-[#FBF7F0] text-[#14532D] border-[#14532D]/20 hover:border-[#B91C1C] hover:bg-red-50/70'
      } ${className}`}
    >
      {copied ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
      <span>{copied ? t('common.copied') : label || t('common.copy')}</span>
    </button>
  );
}
