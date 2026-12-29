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
import { openingLength, readingDuration } from "@/lib/reading";
import { ContentRenderer } from "@/components/content/content-renderer";
import { CitationBox } from "@/components/content/citation-box";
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
  const count = openingLength(chapterData.num);
  const opening = chapterData.blocks.slice(0, count).map((block) => block.text);
  const readerBlocks = chapterData.blocks.slice(count);

  const jsonLd = chapterJsonLd({
    path: `/${chapterData.bookNumber}/${chapterData.slug}`,
    title: chapterData.title,
    description: chapterData.desc ?? getChapterExcerpt(chapterData),
    bookTitle: book?.titleOnly ?? `الباب ${bookNumber}`,
    bookPath: `/${bookNumber}`,
    wordCount: chapterData.wordCount,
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
              <p data-passage={[chapterData.slug, i, 0].join(":")} key={i} className={i === opening.length - 1 ? "font-amiri text-3xl font-bold text-ink sm:text-4xl" : i === opening.length - 2 ? "font-kufi text-sm font-semibold text-accent" : "font-amiri text-2xl text-ink"}>{line}</p>
            ))}
          </div>
        )}
        {!isUnnumberedBookBoundary(chapterData.num) && (
          <span className="mb-3 inline-block rounded-md bg-accent-soft px-2.5 py-1 font-kufi text-xs font-semibold text-accent">
            {chapterData.num}
          </span>
        )}
        <div className="flex items-start gap-2">
          <h1 data-unit-heading="" data-root={chapterData.slug} className="flex-1 font-amiri text-3xl font-bold leading-snug text-ink sm:text-4xl">
            {chapterData.title}
          </h1>
          <CopyLinkButton anchor={chapterData.slug} className="mt-2" />
        </div>
        {chapterData.desc && (
          <p data-unit-description={chapterData.slug} className="mt-3 max-w-2xl font-naskh text-[0.95rem] leading-loose text-ink-soft">
            {toUthmaniQuranSpans(chapterData.desc)}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4 font-kufi text-xs text-ink-faint">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            مدة القراءة: {readingDuration(chapterData.readingTime)}
          </span>
          <span className="flex items-center gap-1.5">
            <FileText className="h-3.5 w-3.5" />~{chapterData.wordCount} كلمة
          </span>
          {!isUnnumberedBookBoundary(chapterData.num) && (
            <span className="flex items-center gap-1.5">
              {chapterData.sections.length} مبحثاً في هذا الفصل
            </span>
          )}
        </div>
      </header>

      {readerBlocks.length > 0 && (
        <div className="mt-6">
          <ContentRenderer blocks={readerBlocks} unit={chapterData.slug} offset={count} />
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

      {(prev || next) && (
        <nav aria-label="الانتقال بين الفصول" dir="rtl" className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch rounded-lg border border-line bg-accent-soft/20 p-1 sm:px-2">
          {prev ? (
            <Link
              href={`/${prev.bookNumber}/${prev.slug}`}
              rel="prev"
              className="grid grid-cols-[auto_auto] min-w-0 content-center items-center justify-center gap-x-1 gap-y-1 rounded-md px-1 py-1.5 sm:flex transition-colors hover:bg-accent-soft/50 focus-visible:outline-2 focus-visible:outline-accent sm:gap-2 sm:px-2"
            >
              <ArrowRight aria-hidden="true" className="row-start-1 h-4 w-4 shrink-0 text-accent sm:h-7 sm:w-7" />
              <div className="contents min-w-0 flex-1 text-center sm:block">
                <p className="row-start-1 font-kufi text-[11px] font-medium text-accent sm:text-xs">الصفحة السابقة</p>
                <p className="col-span-2 row-start-2 text-center font-amiri text-sm leading-snug text-ink [overflow-wrap:anywhere] sm:mt-1 sm:text-base">{prev.title}</p>
              </div>
            </Link>
          ) : <span />}
          <div className="flex items-center justify-center border-x border-line px-1 text-center sm:px-4">
            <p className="max-w-12 font-amiri text-lg font-bold leading-tight text-accent sm:max-w-none sm:text-[22px]">تابع القراءة</p>
          </div>
          {next ? (
            <Link
              href={`/${next.bookNumber}/${next.slug}`}
              rel="next"
              className="grid grid-cols-[auto_auto] min-w-0 content-center items-center justify-center gap-x-1 gap-y-1 rounded-md px-1 py-1.5 sm:flex transition-colors hover:bg-accent-soft/50 focus-visible:outline-2 focus-visible:outline-accent sm:gap-2 sm:px-2"
            >
              <div className="contents min-w-0 flex-1 text-center sm:block">
                <p className="row-start-1 font-kufi text-[11px] font-medium text-accent sm:text-xs">الصفحة التالية</p>
                <p className="col-span-2 row-start-2 text-center font-amiri text-sm leading-snug text-ink [overflow-wrap:anywhere] sm:mt-1 sm:text-base">{next.title}</p>
              </div>
              <ArrowLeft aria-hidden="true" className="col-start-2 row-start-1 h-4 w-4 shrink-0 text-accent sm:h-7 sm:w-7" />
            </Link>
          ) : <span />}
        </nav>
      )}

      {isTruthChapter && (
        <ChapterJumpLink
          href="#2-2-8"
          label="عُد إلى القول الجامع"
          quote="والله خلقكم وما تعملون"
          className="mb-0 mt-10"
        />
      )}

      {showBookNavigation && <ChapterEndNavigationBox />}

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