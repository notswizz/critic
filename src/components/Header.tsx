"use client";

import { useAuth } from "./AuthProvider";
import { User, LogOut, Trophy, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Header() {
  const { user, signInWithGoogle, logout } = useAuth();
  const [showMenu, setShowMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setShowSearch(false);
      setSearchQuery("");
    }
  };

  return (
    <header className="fixed left-0 right-0 top-0 z-40 bg-gradient-to-b from-black/80 to-transparent px-4 py-3">
      {showSearch ? (
        <form onSubmit={handleSearch} className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search commercials..."
            autoFocus
            className="flex-1 rounded-full bg-zinc-900 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none ring-1 ring-zinc-700 focus:ring-red-500"
          />
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery("");
            }}
            className="text-zinc-400"
          >
            <X size={20} />
          </button>
        </form>
      ) : (
        <div className="flex items-center justify-between">
          <Link href="/" className="text-lg font-bold text-white">
            AdCritic
          </Link>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSearch(true)}
              className="rounded-full p-2 text-white hover:bg-zinc-800/50"
            >
              <Search size={18} />
            </button>

            {user ? (
              <div className="relative">
                <button onClick={() => setShowMenu(!showMenu)}>
                  <img
                    src={user.photoURL || ""}
                    alt=""
                    className="h-8 w-8 rounded-full border border-zinc-600"
                  />
                </button>

                {showMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
                    <div className="absolute right-0 top-10 z-50 w-48 rounded-xl bg-zinc-900 py-1 shadow-lg">
                      <Link
                        href="/profile"
                        className="flex items-center gap-2 px-4 py-2.5 text-sm text-white hover:bg-zinc-800"
                        onClick={() => setShowMenu(false)}
                      >
                        <User size={16} />
                        Profile
                      </Link>
                      <Link
                        href="/leaderboard"
                        className="flex items-center gap-2 px-4 py-2.5 text-sm text-white hover:bg-zinc-800"
                        onClick={() => setShowMenu(false)}
                      >
                        <Trophy size={16} />
                        Leaderboard
                      </Link>
                      <button
                        onClick={() => {
                          logout();
                          setShowMenu(false);
                        }}
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-sm text-red-400 hover:bg-zinc-800"
                      >
                        <LogOut size={16} />
                        Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={signInWithGoogle}
                className="rounded-full border border-zinc-600 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
