import Link from "next/link";
const SECONDARY_BUTTON_CLASS =
  "inline-flex w-full items-center justify-center gap-2 rounded-lg border border-accent bg-transparent px-5 py-2.5 font-kufi text-sm font-semibold text-accent transition-colors hover:bg-accent hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card md:w-auto md:min-w-[16rem]";

export function ChapterEndNavigationBox() {
  return (
    <section
      aria-label="روابط الكتاب"
      className="mt-12 rounded-2xl border-2 border-accent bg-card p-6 text-center shadow-sm md:p-8"
    >
      <h2 className="font-amiri text-xl font-bold text-ink md:text-2xl">
        هذا الفصل جزء من كتاب «أصل الوجود»
      </h2>
      <p className="mx-auto mt-3 max-w-2xl font-naskh text-sm leading-loose text-ink-soft md:text-base">
        قراءة في القرآن بالقرآن، من خلق الكون إلى الجنة والنار. الكتاب كاملاً
        مجاناً.
      </p>
      <div className="mt-6 flex flex-col items-stretch gap-3 md:flex-row md:flex-wrap md:items-center md:justify-center">
        <Link href="/1/1-1" className={SECONDARY_BUTTON_CLASS}>
          ابدأ القراءة من الفصل الأول
        </Link>
        <Link href="/toc" className={SECONDARY_BUTTON_CLASS}>
          فهرس الكتاب
        </Link>
      </div>
    </section>
  );
}
