"use client";

import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { UserProfile } from "@/lib/types";
import {
  db,
  doc,
  getDoc,
  Timestamp,
} from "@/lib/firebase";

export default function ProfilePage() {
  const { user, signInWithGoogle } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) loadProfile();
  }, [user]);

  const loadProfile = async () => {
    if (!user) return;
    setLoading(true);

    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      setProfile({
        uid: user.uid,
        displayName: data.displayName,
        photoURL: data.photoURL,
        tokens: data.tokens || 0,
        totalVotes: data.totalVotes || 0,
        consensusScore: data.consensusScore ?? 0.5,
        joinedAt: data.joinedAt instanceof Timestamp ? data.joinedAt.toDate() : new Date(),
      });
    }

    setLoading(false);
  };

  if (!user) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-black px-6">
        <h1 className="text-xl font-bold text-white">Sign in to view your profile</h1>
        <button
          onClick={signInWithGoogle}
          className="mt-4 rounded-full bg-white px-6 py-3 font-semibold text-black"
        >
          Sign in with Google
        </button>
        <Link href="/" className="mt-4 text-sm text-zinc-500">Back to feed</Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-black">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-zinc-600 border-t-white" />
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-black px-4 pb-8 pt-4">
      <div className="flex items-center gap-3 pb-6">
        <Link href="/" className="text-zinc-400 hover:text-white">
          <ArrowLeft size={24} />
        </Link>
        <h1 className="text-lg font-bold text-white">Profile</h1>
      </div>

      {/* Profile header */}
      <div className="flex flex-col items-center pb-6">
        <img
          src={user.photoURL || ""}
          alt=""
          className="h-20 w-20 rounded-full border-2 border-zinc-700"
        />
        <h2 className="mt-3 text-xl font-bold text-white">{user.displayName}</h2>

        {/* Stats */}
        <div className="mt-4 flex gap-6">
          <div className="flex flex-col items-center">
            <span className="text-2xl font-bold text-white">{profile?.tokens || 0}</span>
            <span className="text-xs text-zinc-500">Tokens</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-2xl font-bold text-white">{profile?.totalVotes || 0}</span>
            <span className="text-xs text-zinc-500">Voted</span>
          </div>
          <div className="flex flex-col items-center">
            <span className="text-2xl font-bold text-white">
              {((0.5 + (profile?.consensusScore ?? 0.5) * 2.5)).toFixed(1)}x
            </span>
            <span className="text-xs text-zinc-500">Earn Rate</span>
          </div>
        </div>
      </div>
    </div>
  );
}
