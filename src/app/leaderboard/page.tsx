"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Eye, CheckCircle, SkipForward } from "lucide-react";
import Link from "next/link";
import { Commercial } from "@/lib/types";
import {
  db,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  Timestamp,
} from "@/lib/firebase";

type TimeFilter = "today" | "week" | "all";

export default function LeaderboardPage() {
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLeaderboard();
  }, [timeFilter]);

  const loadLeaderboard = async () => {
    setLoading(true);
    try {
      const q = query(
        collection(db, "commercials"),
        where("status", "==", "approved"),
        orderBy("totalCompleted", "desc")
      );
      const snapshot = await getDocs(q);

      let results = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          ...data,
          createdAt:
            data.createdAt instanceof Timestamp
              ? data.createdAt.toDate()
              : new Date(),
        } as Commercial;
      });

      // Filter by time
      const now = Date.now();
      if (timeFilter === "today") {
        results = results.filter(
          (c) => now - c.createdAt.getTime() < 24 * 60 * 60 * 1000
        );
      } else if (timeFilter === "week") {
        results = results.filter(
          (c) => now - c.createdAt.getTime() < 7 * 24 * 60 * 60 * 1000
        );
      }

      // Only show commercials with at least 1 view
      results = results.filter((c) => c.totalViews > 0);

      setCommercials(results);
    } catch (err) {
      console.error("Failed to load leaderboard:", err);
    } finally {
      setLoading(false);
    }
  };

  const filters: { label: string; value: TimeFilter }[] = [
    { label: "Today", value: "today" },
    { label: "This Week", value: "week" },
    { label: "All Time", value: "all" },
  ];

  const completionRate = (c: Commercial) =>
    c.totalViews > 0 ? Math.round((c.totalCompleted / c.totalViews) * 100) : 0;

  return (
    <div className="min-h-[100dvh] bg-black px-4 pb-8 pt-4">
      <div className="flex items-center gap-3 pb-4">
        <Link href="/" className="text-zinc-400 hover:text-white">
          <ArrowLeft size={24} />
        </Link>
        <h1 className="text-lg font-bold text-white">Top Commercials</h1>
      </div>

      {/* Time filters */}
      <div className="mb-4 flex gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setTimeFilter(f.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              timeFilter === f.value
                ? "bg-red-500 text-white"
                : "bg-zinc-900 text-zinc-400 hover:text-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center pt-20">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
        </div>
      ) : commercials.length === 0 ? (
        <div className="pt-20 text-center">
          <p className="text-zinc-400">No ranked commercials yet</p>
          <p className="mt-1 text-sm text-zinc-600">
            Commercials need views to appear here
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {commercials.map((c, i) => (
            <div
              key={c.id}
              className="flex gap-3 rounded-xl bg-zinc-900 p-3"
            >
              {/* Rank */}
              <div className="flex w-8 flex-shrink-0 items-center justify-center">
                <span
                  className={`text-lg font-bold ${
                    i === 0
                      ? "text-yellow-500"
                      : i === 1
                      ? "text-zinc-400"
                      : i === 2
                      ? "text-orange-700"
                      : "text-zinc-600"
                  }`}
                >
                  {i + 1}
                </span>
              </div>

              {/* Thumbnail */}
              {c.thumbnailUrl && (
                <img
                  src={c.thumbnailUrl}
                  alt=""
                  className="h-16 w-24 flex-shrink-0 rounded-lg object-cover"
                />
              )}

              {/* Info */}
              <div className="flex flex-1 flex-col justify-center">
                <p className="text-sm font-medium text-white">{c.title}</p>
                {c.brand && (
                  <p className="mt-0.5 text-xs text-zinc-500">{c.brand}</p>
                )}
                <div className="mt-1.5 flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1 text-zinc-400">
                    <Eye size={12} />
                    {c.totalViews || 0}
                  </span>
                  <span className="flex items-center gap-1 text-green-500">
                    <CheckCircle size={12} />
                    {completionRate(c)}%
                  </span>
                  <span className="flex items-center gap-1 text-zinc-500">
                    <SkipForward size={12} />
                    {c.totalSkips || 0}
                  </span>
                </div>
                {/* Tags */}
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {c.tags.slice(0, 3).map((tag) => (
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
          ))}
        </div>
      )}
    </div>
  );
}
