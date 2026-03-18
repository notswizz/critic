"use client";

import { useEffect, useState, useCallback } from "react";
import VoteCard from "@/components/VoteCard";
import Header from "@/components/Header";
import { Commercial } from "@/lib/types";
import { useAuth } from "@/components/AuthProvider";
import {
  db,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  limit,
  Timestamp,
} from "@/lib/firebase";

export default function FeedPage() {
  const { user } = useAuth();
  const [queue, setQueue] = useState<Commercial[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      // Get all approved commercials
      const q = query(
        collection(db, "commercials"),
        where("status", "==", "approved"),
        orderBy("createdAt", "desc"),
        limit(50)
      );
      const snapshot = await getDocs(q);

      let commercials = snapshot.docs.map((doc) => {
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

      // If user is signed in, filter out ones they've already viewed
      if (user) {
        const viewsSnap = await getDocs(
          query(
            collection(db, "views"),
            where("userId", "==", user.uid)
          )
        );
        const viewedIds = new Set(viewsSnap.docs.map((d) => d.data().commercialId));

        commercials = commercials.filter(
          (c) => !viewedIds.has(c.id)
        );
      }

      // Shuffle for variety
      commercials.sort(() => Math.random() - 0.5);

      setQueue(commercials);
      setCurrentIndex(0);
    } catch (err) {
      console.error("Failed to load queue:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleNext = () => {
    if (currentIndex < queue.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      // Reload queue when exhausted
      loadQueue();
    }
  };

  if (loading) {
    return (
      <div className="flex h-[100dvh] items-center justify-center bg-black">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
      </div>
    );
  }

  const current = queue[currentIndex];

  if (!current) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center bg-black px-6 text-center">
        <Header />
        <div className="text-4xl">🍿</div>
        <h2 className="mt-4 text-xl font-bold text-white">You&apos;re all caught up!</h2>
        <p className="mt-2 text-sm text-zinc-400">
          {user
            ? "No more commercials to watch. Check back soon!"
            : "Sign in to start watching and earning tokens!"}
        </p>
      </div>
    );
  }

  return (
    <div className="h-[100dvh] bg-black">
      <Header />
      <VoteCard
        key={current.id}
        commercial={current}
        onNext={handleNext}
      />
    </div>
  );
}
