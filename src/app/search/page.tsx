"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import Link from "next/link";
import Header from "@/components/Header";

interface SearchResult {
  id: string;
  title: string;
  brand: string;
  thumbnailUrl: string;
  tags: string[];
}

function SearchResults() {
  const searchParams = useSearchParams();
  const q = searchParams.get("q") || "";
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (q) {
      search(q);
    }
  }, [q]);

  const search = async (query: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.results);
      }
    } catch (err) {
      console.error("Search failed:", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-black px-4 pb-8 pt-4">
      <div className="flex items-center gap-3 pb-4">
        <Link href="/" className="text-zinc-400 hover:text-white">
          <ArrowLeft size={24} />
        </Link>
        <h1 className="text-lg font-bold text-white">
          Results for &ldquo;{q}&rdquo;
        </h1>
      </div>

      {loading ? (
        <div className="flex items-center justify-center pt-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
        </div>
      ) : results.length === 0 ? (
        <div className="flex flex-col items-center pt-20 text-center">
          <Search size={40} className="text-zinc-700" />
          <p className="mt-3 text-zinc-400">No commercials found</p>
          <p className="mt-1 text-sm text-zinc-600">
            Try different keywords — our AI searches content, mood, brands, and more
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {results.map((r) => (
            <Link
              key={r.id}
              href={`/?id=${r.id}`}
              className="flex gap-3 rounded-xl bg-zinc-900 p-3 transition-colors hover:bg-zinc-800"
            >
              {r.thumbnailUrl && (
                <img
                  src={r.thumbnailUrl}
                  alt=""
                  className="h-20 w-32 rounded-lg object-cover"
                />
              )}
              <div className="flex flex-1 flex-col justify-center">
                <p className="text-sm font-medium text-white">{r.title}</p>
                {r.brand && (
                  <p className="mt-0.5 text-xs text-zinc-500">{r.brand}</p>
                )}
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="flex flex-wrap gap-1">
                    {r.tags?.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-zinc-800 px-2 py-0.5 text-xs text-zinc-400"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center bg-black">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
        </div>
      }
    >
      <SearchResults />
    </Suspense>
  );
}
