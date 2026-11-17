const CONTACT_LABEL = "تواصل";
const SUBJECT_PREFIX = `${CONTACT_LABEL}: `;

export function contactChapter(subject: string): string {
  return subject ? `${SUBJECT_PREFIX}${subject}` : CONTACT_LABEL;
}

export function isContactMessage(chapter: string | null | undefined): boolean {
  return chapter === CONTACT_LABEL || Boolean(chapter?.startsWith(SUBJECT_PREFIX));
}

export function contactSubject(chapter: string | null | undefined): string | null {
  if (!chapter?.startsWith(SUBJECT_PREFIX)) return null;
  return chapter.slice(SUBJECT_PREFIX.length) || null;
}
