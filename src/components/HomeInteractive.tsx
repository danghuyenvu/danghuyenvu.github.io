import { useEffect, useMemo, useRef, useState } from "react";

type WriteupItem = {
  slug: string;
  title: string;
  date: string;
  categories: string[];
  tags: string[];
  difficulty?: string;
  pinned: boolean;
  summary?: string;
};


type SearchIndexEntry = {
  slug: string;
  searchText: string;
};

// Shared between component instances and reused across searches.
let searchIndexPromise: Promise<Record<string, string>> | null = null;

function loadSearchIndex(
  baseUrl: string,
): Promise<Record<string, string>> {
  if (!searchIndexPromise) {
    const normalizedBase = baseUrl.endsWith("/")
      ? baseUrl
      : `${baseUrl}/`;

    searchIndexPromise = fetch(
      `${normalizedBase}search-index.json`,
    )
      .then((response) => {
        if (!response.ok) {
          throw new Error(
            `Failed to load search index: ${response.status}`,
          );
        }

        return response.json() as Promise<SearchIndexEntry[]>;
      })
      .then((entries) =>
        Object.fromEntries(
          entries.map(({ slug, searchText }) => [
            slug,
            searchText,
          ]),
        ),
      )
      .catch((error) => {
        // Allow a later attempt if the request fails.
        searchIndexPromise = null;
        throw error;
      });
  }

  return searchIndexPromise;
}


type Props = {
  writeups: WriteupItem[];
  baseUrl: string;
};

type SortMode = "latest" | "oldest" | "title";

function Meta({ w }: { w: WriteupItem }) {
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-[11px] text-ink-soft">
      <span className="text-accent">{w.categories.join(" · ")}</span>
      {w.difficulty && <span>· {w.difficulty}</span>}
      {w.tags.map((tag) => (
        <span key={tag}>#{tag}</span>
      ))}
    </div>
  );
}

function PinnedCard({
  w,
  baseUrl,
}: {
  w: WriteupItem;
  baseUrl: string;
}) {
  return (
    <a
      href={`${baseUrl}writeups/${w.slug}/`}
      className="group flex h-full flex-col gap-2 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
    >
      {w.date && (
        <time className="font-mono text-[11px] text-ink-soft">
          {w.date}
        </time>
      )}
      <h3 className="font-medium leading-snug transition-colors group-hover:text-accent">
        {w.title}
      </h3>
      {w.summary && (
        <p className="line-clamp-2 text-sm text-ink-soft">{w.summary}</p>
      )}
      <div className="mt-auto pt-2">
        <Meta w={w} />
      </div>
    </a>
  );
}

const arrowClass =
  "flex h-7 w-7 items-center justify-center rounded-md border border-line font-mono text-sm text-ink-soft transition-colors enabled:hover:border-accent enabled:hover:text-ink disabled:opacity-30";

// Single scrolling row, so the section height stays fixed however many are pinned.
function PinnedRow({
  items,
  baseUrl,
}: {
  items: WriteupItem[];
  baseUrl: string;
}) {
  const rowRef = useRef<HTMLUListElement>(null);
  const [canScroll, setCanScroll] = useState({ left: false, right: false });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const update = () => {
      const left = row.scrollLeft > 1;
      const right = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      setCanScroll((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right },
      );
    };

    // Also fires once on observe, which sets the initial state.
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener("scroll", update, { passive: true });

    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", update);
    };
  }, [items]);

  const scrollByCard = (direction: 1 | -1) => {
    const row = rowRef.current;
    const card = row?.firstElementChild;
    if (!row || !card) return;

    const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    row.scrollBy({
      left: direction * (card.getBoundingClientRect().width + gap),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  };

  return (
    <>
      <div className="mb-4 flex min-h-7 items-center justify-between">
        <h2 className="font-mono text-xs uppercase tracking-widest text-accent">
          Featured
        </h2>
        {(canScroll.left || canScroll.right) && (
          <div className="flex gap-2">
            <button
              type="button"
              aria-label="Previous featured writeups"
              disabled={!canScroll.left}
              onClick={() => scrollByCard(-1)}
              className={arrowClass}
            >
              ‹
            </button>
            <button
              type="button"
              aria-label="More featured writeups"
              disabled={!canScroll.right}
              onClick={() => scrollByCard(1)}
              className={arrowClass}
            >
              ›
            </button>
          </div>
        )}
      </div>
      <ul
        ref={rowRef}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto [scrollbar-width:none]"
      >
        {items.map((w) => (
          <li
            key={w.slug}
            className="min-w-0 shrink-0 grow basis-[85%] snap-start sm:basis-[45%]"
          >
            <PinnedCard w={w} baseUrl={baseUrl} />
          </li>
        ))}
      </ul>
    </>
  );
}

function Stat({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="flex min-w-28 flex-1 flex-col-reverse gap-1 rounded-xl border border-line bg-surface px-4 py-3">
      <dt className="font-mono text-[11px] text-ink-soft">{label}</dt>
      <dd
        className={`text-2xl font-semibold leading-none ${
          highlight ? "text-accent" : "text-ink"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

const pill = (active: boolean) =>
  `px-3 py-1 rounded-full border font-mono text-xs transition-colors ${
    active
      ? "bg-accent text-paper border-accent"
      : "border-line text-ink-soft hover:border-accent hover:text-ink"
  }`;

const selectClass =
  "rounded-md border border-line bg-surface px-3 py-1.5 font-mono text-xs text-ink-soft outline-none transition-colors hover:border-accent focus:border-accent";

export default function HomeInteractive({ writeups, baseUrl }: Props) {
  const all = useMemo(
    () =>
      [...writeups].sort(
        (a, b) => (b.date || "").localeCompare(a.date || ""),
      ),
    [writeups],
  );

  const categories = useMemo(
    () => [...new Set(all.flatMap((w) => w.categories))].sort(),
    [all],
  );

  const categoryCounts = useMemo(
    () =>
      categories
        .map((name) => ({
          name,
          count: all.filter((w) => w.categories.includes(name)).length,
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    [all, categories],
  );

  const difficulties = useMemo(() => {
    const order = ["easy", "medium", "hard", "insane"];
    const found = [...new Set(
      all.map((w) => w.difficulty).filter((d): d is string => Boolean(d)),
    )];

    return found.sort((a, b) => {
      const ai = order.indexOf(a.toLowerCase());
      const bi = order.indexOf(b.toLowerCase());
      if (ai === -1 && bi === -1) return a.localeCompare(b);
      if (ai === -1) return 1;
      if (bi === -1) return -1;
      return ai - bi;
    });
  }, [all]);

  const pinned = useMemo(() => all.filter((w) => w.pinned), [all]);

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [difficulty, setDifficulty] = useState("all");
  const [sort, setSort] = useState<SortMode>("latest");
  const searchRef = useRef<HTMLInputElement>(null);
  const [searchIndex, setSearchIndex] =
    useState<Record<string, string> | null>(null);

  const [searchIndexError, setSearchIndexError] =
    useState(false);

  const [searchIndexLoading, setSearchIndexLoading] =
    useState(false);

  useEffect(() => {
    if (!query.trim() || searchIndex !== null) return;

    let cancelled = false;

    setSearchIndexLoading(true);
    setSearchIndexError(false);

    loadSearchIndex(baseUrl)
      .then((index) => {
        if (!cancelled) {
          setSearchIndex(index);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(error);
          setSearchIndexError(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSearchIndexLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [query, baseUrl, searchIndex]);


  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const isFiltering =
    query.trim() !== "" || category !== null || difficulty !== "all";

  const results = useMemo(() => {
    const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

    const filtered = all.filter(
      (w) =>
        (!category || w.categories.includes(category)) &&
        (difficulty === "all" || w.difficulty === difficulty) &&
        terms.every((term) =>
          (searchIndex?.[w.slug] ?? "").includes(term),
        ),
    );

    return filtered.sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      if (sort === "oldest") return (a.date || "").localeCompare(b.date || "");
      return (b.date || "").localeCompare(a.date || "");
    });
  }, [all, category, difficulty, query, searchIndex, sort]);


  const resetFilters = () => {
    setQuery("");
    setCategory(null);
    setDifficulty("all");
  };

  return (
    <div>
      <div className="mb-10">
        <h1 className="mb-2 text-2xl font-semibold">Lab Writeups</h1>
        {/* Preserving for an introduction block */}
        {/* <p className="max-w-[60ch] text-ink-soft">
          Notes and reports (or maybe drafts) from labs and exercises —
          methodology, findings, and what I learned working through each one.
        </p> */}
        {all.length > 0 && (
          <dl
            aria-label="Writeup statistics"
            className="mt-5 flex flex-wrap gap-3"
          >
            <Stat label="Total writeups" value={all.length} highlight />
            {categoryCounts.map(({ name, count }) => (
              <Stat key={name} label={name} value={count} />
            ))}
          </dl>
        )}
      </div>

      {pinned.length > 0 && (
        <section className="mb-12">
          <PinnedRow items={pinned} baseUrl={baseUrl} />
        </section>
      )}

      <section className="mb-6 flex flex-col gap-4">
        <div className="relative">
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setQuery("");
                e.currentTarget.blur();
              }
            }}
            placeholder="Search titles, tags, content…"
            aria-label="Search writeups"
            className="w-full rounded-lg border border-line bg-surface px-4 py-2.5 pr-10 text-sm text-ink outline-none transition-colors placeholder:text-ink-soft focus:border-accent"
          />
          {!query && (
            <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-line px-1.5 font-mono text-[11px] text-ink-soft">
              /
            </kbd>
          )}
        </div>

        {categories.length > 1 && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setCategory(null)} className={pill(category === null)}>
              all
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(category === cat ? null : cat)}
                className={pill(category === cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {difficulties.length > 1 && (
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              aria-label="Filter by difficulty"
              className={selectClass}
            >
              <option value="all">any difficulty</option>
              {difficulties.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          )}

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortMode)}
            aria-label="Sort writeups"
            className={selectClass}
          >
            <option value="latest">latest first</option>
            <option value="oldest">oldest first</option>
            <option value="title">title A–Z</option>
          </select>

          <span className="ml-auto font-mono text-xs text-ink-soft">
            {isFiltering ? `${results.length} of ${all.length}` : all.length} writeup
            {all.length === 1 ? "" : "s"}
          </span>

          {isFiltering && (
            <button
              onClick={resetFilters}
              className="font-mono text-xs text-accent underline underline-offset-2 hover:text-accent-text"
            >
              clear
            </button>
          )}
        </div>
      </section>

      {query.trim() && searchIndex === null && !searchIndexError ? (
        <p className="font-mono text-sm text-ink-soft">
          Loading search index...
        </p>
      ) : searchIndexError ? (
        <p className="font-mono text-sm text-ink-soft">
          Failed to load search index. Try changing your search query to retry.
        </p>
      ) : results.length === 0 ? (
        <p className="font-mono text-sm text-ink-soft">
          {all.length === 0
            ? "No writeups yet. Drop a .md file into src/content/writeups/ to get started."
            : "No writeups match your search."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {results.map((w) => (
            <li key={w.slug} className="py-5 first:pt-0">
              <a
                href={`${baseUrl}writeups/${w.slug}/`}
                className="group block"
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-4">
                  <h2 className="font-medium transition-colors group-hover:text-accent">
                    {w.title}
                  </h2>
                  {w.date && (
                    <time className="shrink-0 font-mono text-xs text-ink-soft">
                      {w.date}
                    </time>
                  )}
                </div>

                {w.summary && (
                  <p className="mb-2 max-w-[60ch] text-sm text-ink-soft">
                    {w.summary}
                  </p>
                )}
                <Meta w={w} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}