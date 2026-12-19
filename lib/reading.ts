export function openingLength(num: string): number {
  return num === "1.0" ? 3 : /^[2-7]\.0$/.test(num) ? 2 : 0;
}

export function readingMinutes(words: number): number {
  return Math.max(1, Math.round(words / 180));
}

export function readingDuration(minutes: number): string {
  if (minutes === 1) return "دقيقة واحدة";
  if (minutes === 2) return "دقيقتان";
  const remainder = minutes % 100;
  const unit = remainder >= 3 && remainder <= 10 ? "دقائق" : "دقيقة";
  return `${minutes} ${unit}`;
}
