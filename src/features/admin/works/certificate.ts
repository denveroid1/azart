// Pure helpers for the printable Certificate of Authenticity (CoA).
// Kept separate from CertificateModal.tsx so formatting and URL logic are unit-tested.
import type { Lang, Work } from '@/shared/core/types.ts';
import { workPath } from '@/shared/routing/router.ts';

export const SITE_ORIGIN = 'https://annazubar.com';

export interface CertificateInput {
  work: Work;
  allWorks: Work[];
  certLang: Lang;
  unitLabel: string;
  collector: string;
  medium: string;
  year: string;
  issueDate: string;
}

export interface CertificateData {
  idCode: string;
  titlePrimary: string;
  titleSecondary: string;
  dimsText: string;
  mediumText: string;
  yearText: string;
  dateText: string;
  collectorText: string;
  url: string;
  imageUrl: string;
}

function fmtDim(n: number): string {
  return String(Math.round(n * 10) / 10);
}

export function formatCertDims(
  work: Pick<Work, 'width_cm' | 'height_cm' | 'depth_cm'>,
  unitLabel: string,
): string {
  const parts: string[] = [];
  for (const v of [work.width_cm, work.height_cm, work.depth_cm]) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
      parts.push(fmtDim(v));
    }
  }
  if (parts.length === 0) return '';
  return `${parts.join(' × ')} ${unitLabel}`;
}

export function defaultCertYear(
  work: Pick<Work, 'created_at'>,
  nowYear = new Date().getFullYear(),
): string {
  if (work.created_at) {
    const m = String(work.created_at).match(/^(\d{4})-/);
    if (m) {
      const y = Number(m[1]);
      if (y >= 2000 && y <= 2100) return String(y);
    }
  }
  return String(nowYear);
}

export function todayIsoDate(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shortCertId(workId: string): string {
  const cleaned = String(workId)
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase();
  const suffix = (cleaned || '0000').slice(0, 8);
  return `AZ-${suffix}`;
}

export function formatCertDate(isoDate: string, certLang: Lang): string {
  const m = String(isoDate)
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return isoDate.trim();
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(date.getTime())) return isoDate.trim();
  try {
    return new Intl.DateTimeFormat(certLang === 'ru' ? 'ru-RU' : 'en-US', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(date);
  } catch {
    return isoDate.trim();
  }
}

export function canonicalWorkUrl(work: Work, allWorks: Work[]): string {
  return `${SITE_ORIGIN}${workPath(work, allWorks)}`;
}

export function buildCertificateData(input: CertificateInput): CertificateData {
  const { work, allWorks, certLang, unitLabel, collector, medium, year, issueDate } = input;
  const ru = (work.title_ru || '').trim();
  const en = (work.title_en || '').trim();
  const titlePrimary = certLang === 'ru' ? ru || en : en || ru;
  const other = certLang === 'ru' ? en : ru;
  const titleSecondary = other && other !== titlePrimary ? other : '';
  return {
    idCode: shortCertId(work.id),
    titlePrimary,
    titleSecondary,
    dimsText: formatCertDims(work, unitLabel),
    mediumText: medium.trim(),
    yearText: year.trim(),
    dateText: formatCertDate(issueDate, certLang),
    collectorText: collector.trim(),
    url: canonicalWorkUrl(work, allWorks),
    imageUrl: work.image_url || work.thumb_url || '',
  };
}
