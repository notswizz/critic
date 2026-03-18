"use client";

import { useAuth } from "./AuthProvider";
import { User, LogOut, Trophy, Search, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Header() {
  const { user, tokens, signInWithGoogle, logout } = useAuth();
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
    <header className="fixed left-0 right-0 top-0 z-40 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/90 via-black/60 to-transparent">
      {showSearch ? (
        <form onSubmit={handleSearch} className="flex flex-1 items-center gap-2 rounded-full bg-zinc-900/90 border border-zinc-800 px-4 py-2">
          <Search size={14} className="text-zinc-500 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search..."
            autoFocus
            className="flex-1 bg-transparent text-sm text-white placeholder-zinc-600 outline-none"
          />
          <button
            type="button"
            onClick={() => { setShowSearch(false); setSearchQuery(""); }}
            className="text-zinc-500 hover:text-white transition-colors"
          >
            <X size={14} />
          </button>
        </form>
      ) : (
        <>
          <Link href="/" className="text-base font-black tracking-tight text-white">
            SpotCheck
          </Link>

          <div className="flex items-center gap-2">
            {user && (
              <div className="flex items-center gap-1 rounded-full bg-zinc-900/70 border border-zinc-800/80 px-2.5 py-1">
                <span className="text-[11px]">{"\u{1FA99}"}</span>
                <span className="text-[11px] font-bold tabular-nums text-emerald-400">{tokens.toLocaleString()}</span>
              </div>
            )}

            <button
              onClick={() => setShowSearch(true)}
              className="rounded-full p-1.5 text-zinc-500 hover:text-white transition-colors"
            >
              <Search size={16} />
            </button>

            {user ? (
              <div className="relative">
                <button
                  onClick={() => setShowMenu(!showMenu)}
                  className="h-7 w-7 rounded-full overflow-hidden ring-1 ring-zinc-700 hover:ring-zinc-500 transition-all"
                >
                  <img src={user.photoURL || ""} alt="" className="h-full w-full object-cover" />
                </button>

                {showMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
                    <div className="absolute right-0 top-9 z-50 w-44 rounded-xl bg-zinc-900 border border-zinc-800 py-1 shadow-2xl">
                      <Link
                        href="/profile"
                        className="flex items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                        onClick={() => setShowMenu(false)}
                      >
                        <User size={14} /> Profile
                      </Link>
                      <Link
                        href="/leaderboard"
                        className="flex items-center gap-2 px-3 py-2 text-sm text-zinc-300 hover:text-white hover:bg-zinc-800 transition-colors"
                        onClick={() => setShowMenu(false)}
                      >
                        <Trophy size={14} /> Leaderboard
                      </Link>
                      <div className="my-1 mx-2 h-px bg-zinc-800" />
                      <button
                        onClick={() => { logout(); setShowMenu(false); }}
                        className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-400/70 hover:text-red-400 hover:bg-zinc-800 transition-colors"
                      >
                        <LogOut size={14} /> Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                onClick={signInWithGoogle}
                className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-black transition-opacity hover:opacity-80"
              >
                Sign In
              </button>
            )}
          </div>
        </>
      )}
    </header>
  );
}
