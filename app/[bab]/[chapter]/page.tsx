import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isUnnumberedBookBoundary } from "@/lib/route";
import { ArrowLeft, ArrowRight, Clock, FileText } from "lucide-react";
import Link from "next/link";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { CopyLinkButton } from "@/components/content/copy-link-button";
import { ReadingProgress } from "@/components/layout/reading-progress";
import { ChapterContent } from "@/components/content/chapter-content";
import { ChapterJumpLink } from "@/components/content/chapter-jump-link";
import { ChapterEndNavigationBox } from "@/components/content/chapter-end-navigation-box";
import { ChapterIntroBanner } from "@/components/content/chapter-intro-banner";
import { ContentRenderer } from "@/components/content/content-renderer";
import { CitationBox } from "@/components/content/citation-box";
import { BookDownloadCta } from "@/components/analytics/book-download-cta";
import { FullBookDownloadButton } from "@/components/analytics/full-book-download-button";
import { SectionComments } from "@/features/discussions/components/section-comments";
import { FloatingCommentButton } from "@/features/comments/components/floating-comment-button";
import { getAdjacentChapters, getAllChapterSlugs, getBook, getChapter, getChapterExcerpt } from "@/lib/content";
import { ogImages, twitterShare } from "@/lib/share-image";
import { chapterJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { toUthmaniQuranSpans } from "@/lib/quran-uthmani";

export function generateStaticParams() {
  return getAllChapterSlugs().map(({ bookNumber, slug }) => ({
    bab: String(bookNumber),
    chapter: slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ bab: string; chapter: string }>;
}): Promise<Metadata> {
  const { bab, chapter } = await params;
  const bookNumber = parseInt(bab, 10);
  const ch = getChapter(bookNumber, chapter);
  if (!ch) return {};
  const path = `/${ch.bookNumber}/${ch.slug}`;
  const description = ch.desc ?? (getChapterExcerpt(ch) || `${ch.title} — ${ch.bookTitleOnly}`);
  const title = `${ch.title} — ${ch.bookTitleOnly}`;
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "article",
      url: path,
      title,
      description,
      section: ch.bookTitleOnly,
      images: ogImages,
    },
    twitter: { ...twitterShare, title, description },
  };
}

export default async function ChapterPage({
  params,
}: {
  params: Promise<{ bab: string; chapter: string }>;
}) {
  const { bab, chapter } = await params;
  const bookNumber = parseInt(bab, 10);
  if (Number.isNaN(bookNumber)) notFound();

  const chapterData = getChapter(bookNumber, chapter);
  if (!chapterData) notFound();

  const book = getBook(bookNumber);
  const { prev, next } = getAdjacentChapters(bookNumber, chapter);

  const showBookNavigation = bookNumber === 6 && chapter === "6-1";
  const isTruthChapter = bookNumber === 2 && chapter === "2-2";
  const openings = [
    ["بسم الله الرحمن الرحيم", "الباب الأول", "الله وأصل الوجود"],
    ["الباب الثاني", "نظام الوجود ومقامات التدبير"],
    ["الباب الثالث", "الإنسان وموضعه من الوجود"],
    ["الباب الرابع", "ميزان الفعل الإنسانيّ"],
    ["الباب الخامس", "العمران الإنسانيّ والتشريع"],
    ["الباب السادس", "المصير الإنسانيّ"],
    ["الباب السابع", "مفاتيح تدبر كتاب الله"],
  ];
  function openingFrom(previousBook: number): string[] {
    const expected = openings[previousBook];
    if (!expected) return [];
    const source = getChapter(previousBook, previousBook === 0 ? "pre-2" : `${previousBook}-z`);
    const target = getChapter(previousBook + 1, `${previousBook + 1}-0`);
    const tail = source?.blocks.slice(-expected.length);
    return target && tail?.length === expected.length &&
      tail.every((block, i) => block.type === "paragraph" && block.text === expected[i])
      ? expected : [];
  }
  const opening = chapterData.num === `${bookNumber}.0` && bookNumber >= 1 && bookNumber <= 7
    ? openingFrom(bookNumber - 1) : [];
  const outgoing = chapterData.num === "pre.2" || (bookNumber >= 1 && bookNumber <= 6 && chapterData.num === `${bookNumber}.z`)
    ? openingFrom(bookNumber) : [];
  const readerBlocks = outgoing.length ? chapterData.blocks.slice(0, -outgoing.length) : chapterData.blocks;
  const openingWords = (lines: string[]) => lines.reduce((sum, line) => sum + line.trim().split(/\s+/).length, 0);
  const readerWords = chapterData.wordCount + openingWords(opening) - openingWords(outgoing);
  const readerMinutes = Math.max(1, Math.round(readerWords / 180));

  const jsonLd = chapterJsonLd({
    path: `/${chapterData.bookNumber}/${chapterData.slug}`,
    title: chapterData.title,
    description: chapterData.desc ?? getChapterExcerpt(chapterData),
    bookTitle: book?.titleOnly ?? `الباب ${bookNumber}`,
    bookPath: `/${bookNumber}`,
    wordCount: readerWords,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <ReadingProgress />

      <Breadcrumbs
        items={[
          { label: book?.titleOnly ?? `الباب ${bookNumber}`, href: `/${bab}` },
          { label: chapterData.title },
        ]}
      />

      <header
        id={chapterData.slug}
        data-chapter-id={`${bab}/${chapter}`}
        data-chapter-title={chapterData.title}
        className="group relative mb-8 scroll-mt-24 border-b border-line pb-6"
      >
        {opening.length > 0 && (
          <div className="mb-8 space-y-3 border-b border-line pb-6 text-center">
            {opening.map((line, i) => (
              <p key={i} className={i === opening.length - 1 ? "font-amiri text-3xl font-bold text-ink sm:text-4xl" : i === opening.length - 2 ? "font-kufi text-sm font-semibold text-accent" : "font-amiri text-2xl text-ink"}>{line}</p>
            ))}
          </div>
        )}
        {!isUnnumberedBookBoundary(chapterData.num) && (
          <span className="mb-3 inline-block rounded-md bg-accent-soft px-2.5 py-1 font-kufi text-xs font-semibold text-accent">
            {chapterData.num}
          </span>
        )}
        <div className="flex items-start gap-2">
          <h1 className="flex-1 font-amiri text-3xl font-bold leading-snug text-ink sm:text-4xl">
            {chapterData.title}
          </h1>
          <CopyLinkButton anchor={chapterData.slug} className="mt-2" />
        </div>
        {chapterData.desc && (
          <p className="mt-3 max-w-2xl font-naskh text-[0.95rem] leading-loose text-ink-soft">
            {toUthmaniQuranSpans(chapterData.desc)}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4 font-kufi text-xs text-ink-faint">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {readerMinutes} دقائق قراءة
          </span>
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />~{readerWords} كلمة
          </span>
          {!isUnnumberedBookBoundary(chapterData.num) && (
            <span className="flex items-center gap-1.5">
              {chapterData.sections.length} مبحثاً في هذا الفصل
            </span>
          )}
        </div>
      </header>

      <BookDownloadCta />

      {showBookNavigation && <ChapterIntroBanner />}

      {readerBlocks.length > 0 && (
        <div className="mt-6">
          <ContentRenderer blocks={readerBlocks} />
        </div>
      )}
      <ChapterContent
        sections={chapterData.sections}
        interstitials={
          isTruthChapter
            ? {
                "2-2-4": (
                  <ChapterJumpLink
                    href="#2-2-1-1"
                    label="عُد إلى أصل السؤال"
                    quote="وما الذي يترتب على وجود عاقل في السماء؟"
                  />
                ),
              }
            : undefined
        }
      />

      {isTruthChapter && (
        <ChapterJumpLink
          href="#2-2-8"
          label="عُد إلى القول الجامع"
          quote="والله خلقكم وما تعملون"
          className="mb-0 mt-10"
        />
      )}

      {showBookNavigation && <ChapterEndNavigationBox />}

      {(prev || next) && (
        <nav aria-label="الانتقال بين الفصول" className="mt-8 space-y-3 border-t border-line pt-5">
          {next && (
            <Link
              href={`/${next.bookNumber}/${next.slug}`}
              className="group flex items-center justify-between gap-4 rounded-xl border border-accent-bright bg-accent-soft/50 p-5 transition-colors hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <div className="space-y-2">
                <p className="font-kufi text-sm font-semibold text-accent">متابعة القراءة</p>
                <p className="font-kufi text-xs text-ink-soft">{next.bookTitle}</p>
                <p className="font-amiri text-2xl font-bold text-ink">{next.title}</p>
              </div>
              <ArrowLeft aria-hidden="true" className="h-6 w-6 shrink-0 text-accent" />
            </Link>
          )}
          {prev && (
            <Link
              href={`/${prev.bookNumber}/${prev.slug}`}
              className="inline-flex items-center gap-2 rounded-md p-2 font-kufi text-xs text-ink-soft hover:text-accent focus-visible:outline-2 focus-visible:outline-accent"
            >
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
              الفصل السابق: {prev.title}
            </Link>
          )}
        </nav>
      )}

      <div className="mt-10">
        <CitationBox title={chapterData.title} />
      </div>

      <SectionComments
        sectionId={`${bab}/${chapter}`}
        sectionTitle={chapterData.title}
        bookTitle={book?.titleOnly ?? `الباب ${bookNumber}`}
      />

      <section className="mt-10 rounded-2xl border border-line bg-card p-6 text-center">
        <h2 className="font-amiri text-xl font-bold text-ink">
          هل أعجبك هذا الفصل؟
        </h2>
        <p className="mx-auto mt-2 max-w-xl font-kufi text-sm leading-relaxed text-ink-soft">
          حمّل الكتاب كاملاً بصيغة PDF واقرأ جميع الأبواب والفصول دون اتصال
          بالإنترنت.
        </p>
        <div className="mt-5 flex justify-center">
          <FullBookDownloadButton />
        </div>
      </section>

      <FloatingCommentButton sectionId={`${bab}/${chapter}`} />
    </>
  );
}