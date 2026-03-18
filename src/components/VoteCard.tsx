"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Share2 } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Commercial, HoldSegment } from "@/lib/types";
import { extractVideoId } from "@/lib/utils";
import {
  db,
  doc,
  collection,
  addDoc,
  updateDoc,
  increment,
  getDocs,
  query,
  where,
  serverTimestamp,
} from "@/lib/firebase";

interface VoteCardProps {
  commercial: Commercial;
  onNext: () => void;
}

const BASE_TOKENS_PER_SECOND = 1;

const EMOTIONS = [
  { emoji: "\u{1F602}", label: "Funny" },
  { emoji: "\u{1F634}", label: "Boring" },
  { emoji: "\u{1F525}", label: "Fire" },
  { emoji: "\u{1F62C}", label: "Cringe" },
  { emoji: "\u{1F979}", label: "Emotional" },
  { emoji: "\u{1F4A1}", label: "Clever" },
  { emoji: "\u{1F621}", label: "Annoying" },
  { emoji: "\u{1F92F}", label: "Mind-blown" },
];

const TAG_MATCH_BONUS = 5;
const TAG_BASE_BONUS = 1;
const BRAND_CORRECT_BONUS = 10;

type Phase = "watching" | "emotion" | "brand" | "brand-result" | "tags" | "done";

export default function VoteCard({ commercial, onNext }: VoteCardProps) {
  const { user, signInWithGoogle, refreshTokens, consensusMultiplier } = useAuth();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [isHolding, setIsHolding] = useState(false);
  const [hasEverHeld, setHasEverHeld] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30);
  const [phase, setPhase] = useState<Phase>("watching");

  // Use refs so the message handler always sees latest values
  const phaseRef = useRef(phase);
  const isHoldingRef = useRef(isHolding);
  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { isHoldingRef.current = isHolding; }, [isHolding]);

  const holdSegmentsRef = useRef<HoldSegment[]>([]);
  const currentSegmentStartRef = useRef<number>(0);
  const totalHoldTimeRef = useRef(0);
  const currentTimeRef = useRef(0);
  useEffect(() => { currentTimeRef.current = currentTime; }, [currentTime]);

  const lastTapRef = useRef(0);
  const DOUBLE_TAP_MS = 300;
  const endedRef = useRef(false);

  const [earnedTokens, setEarnedTokens] = useState(0);
  const earnedTokensRef = useRef(0);
  const tokenRate = BASE_TOKENS_PER_SECOND * consensusMultiplier;

  const [brandGuess, setBrandGuess] = useState("");
  const [brandCorrect, setBrandCorrect] = useState(false);
  const [emotion, setEmotion] = useState("");
  const [userTags, setUserTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [tagBonus, setTagBonus] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isHolding) return;
    const interval = setInterval(() => {
      const inc = tokenRate / 10;
      earnedTokensRef.current += inc;
      setEarnedTokens(earnedTokensRef.current);
    }, 100);
    return () => clearInterval(interval);
  }, [isHolding, tokenRate]);

  const sendCommand = useCallback((func: string, args?: unknown) => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: "command", func, args: args ?? "" }),
      "*"
    );
  }, []);

  const endSegment = useCallback((paused: boolean) => {
    const seg: HoldSegment = { start: currentSegmentStartRef.current, end: currentTimeRef.current };
    if (paused) seg.paused = true;
    holdSegmentsRef.current.push(seg);
    totalHoldTimeRef.current += currentTimeRef.current - currentSegmentStartRef.current;
  }, []);

  const handleVideoEnded = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    if (isHoldingRef.current) {
      endSegment(false);
    }
    setIsHolding(false);
    setPhase("emotion");
  }, [endSegment]);

  // Refs for duration used in fallback check
  const durationRef = useRef(30);
  useEffect(() => { durationRef.current = duration; }, [duration]);

  // Listen for YT postMessage — stable callback, reads from refs
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      try {
        const data = JSON.parse(e.data);

        if (data.event === "onStateChange") {
          if (data.info === 0 && phaseRef.current === "watching") {
            handleVideoEnded();
          }
        }

        if (data.event === "infoDelivery" && data.info) {
          if (typeof data.info.currentTime === "number") {
            setCurrentTime(data.info.currentTime);
            // Fallback end detection: if within 0.5s of end, trigger
            if (
              durationRef.current > 0 &&
              data.info.currentTime >= durationRef.current - 0.5 &&
              phaseRef.current === "watching"
            ) {
              handleVideoEnded();
            }
          }
          if (typeof data.info.duration === "number" && data.info.duration > 0) {
            setDuration(data.info.duration);
          }
          if (data.info.playerState === 0 && phaseRef.current === "watching") {
            handleVideoEnded();
          }
        }
      } catch { /* not JSON */ }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [handleVideoEnded]);

  // Set up iframe API listener — retry a few times to ensure connection
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    const sendListen = () => {
      iframe.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: "yt-player" }), "*");
      iframe.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }), "*");
    };
    iframe.addEventListener("load", sendListen);
    // Retry connection a few times after load
    const retries = [500, 1500, 3000];
    const timers = retries.map((ms) => setTimeout(sendListen, ms));
    sendListen();
    return () => {
      iframe.removeEventListener("load", sendListen);
      timers.forEach(clearTimeout);
    };
  }, [commercial.id]);

  const startSegment = () => { currentSegmentStartRef.current = currentTime; };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (phase !== "watching") return;
    e.preventDefault();
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) { handleSkip(); return; }
    lastTapRef.current = now;
    setIsHolding(true);
    setHasEverHeld(true);
    sendCommand("playVideo");
    startSegment();
  };

  const handlePointerUp = () => {
    if (!isHolding || phase !== "watching") return;
    setIsHolding(false);
    sendCommand("pauseVideo");
    endSegment(true);
  };

  const handleSkip = async () => {
    if (isHolding) { endSegment(false); setIsHolding(false); sendCommand("pauseVideo"); }
    await saveViewRecord(true);
    onNext();
  };

  const saveViewRecord = async (skipped: boolean) => {
    if (!user) return;
    const record = {
      commercialId: commercial.id,
      userId: user.uid,
      holdSegments: holdSegmentsRef.current,
      totalHoldTime: Math.round(totalHoldTimeRef.current * 100) / 100,
      videoDuration: Math.round(duration * 100) / 100,
      engagementRatio: duration > 0 ? Math.round((totalHoldTimeRef.current / duration) * 1000) / 1000 : 0,
      skipped,
      ...(skipped ? { skippedAt: Math.round(currentTime * 100) / 100 } : {}),
      completed: !skipped,
      ...(emotion ? { emotion } : {}),
      ...(brandGuess.trim() ? { brandGuess: brandGuess.trim(), brandCorrect } : {}),
      ...(userTags.length > 0 ? { userTags } : {}),
      createdAt: serverTimestamp(),
    };
    await addDoc(collection(db, "views"), record);
    const commercialRef = doc(db, "commercials", commercial.id);
    const updates: Record<string, unknown> = { totalViews: increment(1) };
    if (skipped) updates.totalSkips = increment(1);
    else updates.totalCompleted = increment(1);
    await updateDoc(commercialRef, updates);
  };

  const handleEmotionSelect = (selected: string) => {
    setEmotion(selected);
    setPhase("brand");
  };

  const handleBrandSubmit = () => {
    const guess = brandGuess.trim().toLowerCase();
    const actual = commercial.brand.toLowerCase();
    const correct = actual === guess || actual.includes(guess) || guess.includes(actual);
    setBrandCorrect(correct);
    setPhase("brand-result");
    setTimeout(() => setPhase("tags"), 1500);
  };

  const handleAddTag = () => {
    const tag = tagInput.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (tag && !userTags.includes(tag) && userTags.length < 5) setUserTags([...userTags, tag]);
    setTagInput("");
  };

  const handleRemoveTag = (tag: string) => {
    setUserTags(userTags.filter((t) => t !== tag));
  };

  const computeConsensusUpdate = async () => {
    const viewsSnap = await getDocs(
      query(collection(db, "views"), where("commercialId", "==", commercial.id), where("completed", "==", true))
    );
    if (viewsSnap.empty) return 1;
    const emotionCounts: Record<string, number> = {};
    viewsSnap.docs.forEach((d) => {
      const data = d.data();
      if (data.emotion) emotionCounts[data.emotion] = (emotionCounts[data.emotion] || 0) + 1;
    });
    const topEmotion = Object.entries(emotionCounts).sort((a, b) => b[1] - a[1])[0];
    if (topEmotion && emotion === topEmotion[0]) return 1;
    if (topEmotion) return 0;
    return 0.5;
  };

  const handleTagsSubmit = async () => {
    if (!user) { await signInWithGoogle(); return; }
    setSaving(true);
    const existingTags = commercial.tags.map((t) => t.toLowerCase());
    let bonus = 0;
    for (const tag of userTags) {
      bonus += existingTags.includes(tag) ? TAG_MATCH_BONUS : TAG_BASE_BONUS;
    }
    setTagBonus(bonus);
    await saveViewRecord(false);
    const alignment = await computeConsensusUpdate();
    const userRef = doc(db, "users", user.uid);
    const userSnap = await getDocs(
      query(collection(db, "views"), where("userId", "==", user.uid), where("completed", "==", true))
    );
    const pastVotes = userSnap.size;
    const alpha = Math.max(0.1, 1 / (pastVotes + 1));
    const currentScore = (consensusMultiplier - 0.5) / 2.5;
    const newScore = currentScore * (1 - alpha) + alignment * alpha;
    const brandBonus = brandCorrect ? BRAND_CORRECT_BONUS : 0;
    const tokensToAward = Math.round(earnedTokensRef.current) + bonus + brandBonus;
    await updateDoc(userRef, { tokens: increment(tokensToAward), totalVotes: increment(1), consensusScore: newScore });
    await refreshTokens();
    setPhase("done");
    setSaving(false);
    setTimeout(() => onNext(), 2000);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?id=${commercial.id}`;
    if (navigator.share) await navigator.share({ title: commercial.title, url: shareUrl });
    else await navigator.clipboard.writeText(shareUrl);
  };

  const videoId = extractVideoId(commercial.videoUrl).videoId;
  const embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=0&controls=0&rel=0&modestbranding=1&showinfo=0&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}`;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col bg-black select-none overflow-hidden">
      {/* Video area */}
      <div
        className="relative flex-1 touch-none"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* 16:9 container centered, black fills the rest */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black">
          <div className="relative w-full" style={{ aspectRatio: "16/9", maxHeight: "100%" }}>
            <iframe
              ref={iframeRef}
              src={embedUrl}
              className="absolute inset-0 h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            />
          </div>
        </div>

        {/* Thumbnail overlay — pre-play */}
        {!hasEverHeld && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/90">
            <img
              src={commercial.thumbnailUrl}
              alt=""
              className="absolute inset-0 h-full w-full object-cover opacity-40 blur-sm"
            />
            <div className="relative z-10 flex flex-col items-center gap-5">
              <div className="animate-ring-breathe flex h-20 w-20 items-center justify-center rounded-full border-2 border-white/30">
                <div className="h-10 w-10 rounded-full bg-gradient-to-br from-white to-zinc-300 shadow-[0_0_30px_rgba(255,255,255,0.3)]" />
              </div>
              <span className="text-sm font-medium tracking-wide text-zinc-400">
                Hold to play
              </span>
            </div>
          </div>
        )}

        {/* Paused overlay */}
        {hasEverHeld && !isHolding && phase === "watching" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/40 animate-fade-in">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 backdrop-blur-sm border border-white/20">
              <div className="ml-1 h-0 w-0 border-y-[10px] border-l-[16px] border-y-transparent border-l-white" />
            </div>
          </div>
        )}

        {/* Token counter */}
        {hasEverHeld && phase === "watching" && (
          <div className="pointer-events-none absolute left-4 top-16 flex items-center gap-2 animate-fade-in">
            <div className={`flex items-center gap-2 rounded-full px-3.5 py-2 transition-all duration-300 ${
              isHolding
                ? "bg-emerald-500/20 border border-emerald-500/40 animate-glow-pulse"
                : "bg-zinc-900/80 border border-zinc-700/50"
            }`}>
              <span className="text-sm">{"\u{1FA99}"}</span>
              <span className={`text-base font-bold tabular-nums tracking-tight ${
                isHolding ? "text-emerald-400" : "text-zinc-500"
              }`}>
                {earnedTokens.toFixed(1)}
              </span>
            </div>
            {isHolding && (
              <span className="animate-count-up text-xs font-semibold text-emerald-400/80">
                +{tokenRate.toFixed(1)}/s
              </span>
            )}
          </div>
        )}

        {/* LIVE indicator */}
        {isHolding && (
          <div className="pointer-events-none absolute right-4 top-16 flex items-center gap-1.5 rounded-full bg-red-500/20 border border-red-500/30 px-3 py-1.5 animate-fade-in">
            <div className="h-2 w-2 animate-pulse rounded-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)]" />
            <span className="text-xs font-bold tracking-wider text-red-400">LIVE</span>
          </div>
        )}

      </div>

      {/* Bottom bar during watching */}
      {phase === "watching" && hasEverHeld && (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent px-5 pb-5 pt-10">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-medium uppercase tracking-widest text-zinc-700">
              double-tap to skip
            </p>
            <button onClick={handleShare} className="rounded-full bg-white/10 p-2 backdrop-blur-sm border border-white/10 transition-colors hover:bg-white/20">
              <Share2 size={14} className="text-zinc-500" />
            </button>
          </div>
        </div>
      )}

      {/* === FEEDBACK PANELS === */}

      {/* Emotion */}
      {phase === "emotion" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up glass-panel rounded-t-3xl px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            How did that make you feel?
          </h3>
          <div className="mb-5 flex items-center justify-center gap-2">
            <div className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/20 px-3 py-1">
              <span className="text-xs">{"\u{1FA99}"}</span>
              <span className="text-xs font-bold text-emerald-400 tabular-nums">{Math.round(earnedTokens)}</span>
            </div>
            <span className="text-xs text-zinc-600">earned — finish to claim</span>
          </div>
          <div className="grid grid-cols-4 gap-2.5">
            {EMOTIONS.map((e) => (
              <button
                key={e.label}
                onClick={() => handleEmotionSelect(e.label.toLowerCase())}
                className="group flex flex-col items-center gap-1.5 rounded-2xl bg-zinc-800/80 py-3.5 transition-all duration-150 active:scale-95 hover:bg-zinc-700/80 hover:shadow-[0_0_20px_rgba(255,255,255,0.05)]"
              >
                <span className="text-2xl transition-transform group-hover:scale-110">{e.emoji}</span>
                <span className="text-[10px] font-medium text-zinc-500 group-hover:text-zinc-300">{e.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Brand Guess */}
      {phase === "brand" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up glass-panel rounded-t-3xl px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            What brand was that?
          </h3>
          <p className="mb-5 text-center text-xs text-zinc-500">
            <span className="text-emerald-400 font-semibold">+{BRAND_CORRECT_BONUS}</span> bonus if you nail it
          </p>
          <input
            type="text"
            value={brandGuess}
            onChange={(e) => setBrandGuess(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && brandGuess.trim() && handleBrandSubmit()}
            placeholder="Type your guess..."
            autoFocus
            className="w-full rounded-2xl bg-zinc-800/80 px-5 py-4 text-center text-lg font-medium text-white placeholder-zinc-600 outline-none ring-1 ring-zinc-700/50 transition-all focus:ring-emerald-500/50 focus:shadow-[0_0_20px_rgba(16,185,129,0.1)]"
            maxLength={50}
          />
          <button
            onClick={handleBrandSubmit}
            disabled={!brandGuess.trim()}
            className="mt-4 w-full rounded-2xl bg-gradient-to-r from-white to-zinc-100 py-3.5 text-sm font-bold text-black transition-all hover:shadow-[0_0_30px_rgba(255,255,255,0.15)] disabled:opacity-30 active:scale-[0.98]"
          >
            Submit Guess
          </button>
        </div>
      )}

      {/* Brand Result */}
      {phase === "brand-result" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up glass-panel rounded-t-3xl px-6 pb-8 pt-8">
          <div className="flex flex-col items-center gap-4 animate-pop-in">
            {brandCorrect ? (
              <>
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/20 border border-emerald-500/30 shadow-[0_0_40px_rgba(16,185,129,0.3)]">
                  <span className="text-4xl">{"\u{1F3AF}"}</span>
                </div>
                <h3 className="text-2xl font-black text-white">Nailed it!</h3>
                <p className="text-sm text-zinc-400">
                  It was <span className="font-bold text-white">{commercial.brand}</span>
                </p>
                <p className="animate-shimmer text-lg font-black">+{BRAND_CORRECT_BONUS} bonus</p>
              </>
            ) : (
              <>
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-orange-500/15 border border-orange-500/20">
                  <span className="text-4xl">{"\u{1F605}"}</span>
                </div>
                <h3 className="text-2xl font-black text-white">Not quite!</h3>
                <p className="text-sm text-zinc-400">
                  It was <span className="font-bold text-white">{commercial.brand}</span>
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Tags */}
      {phase === "tags" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up glass-panel rounded-t-3xl px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            Tag this ad
          </h3>
          <p className="mb-5 text-center text-xs text-zinc-500">
            <span className="text-emerald-400 font-semibold">+{TAG_MATCH_BONUS}</span>/matching tag &middot; <span className="text-zinc-400 font-semibold">+{TAG_BASE_BONUS}</span>/new tag
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && tagInput.trim()) { e.preventDefault(); handleAddTag(); }
              }}
              placeholder="e.g. funny, superbowl, car"
              autoFocus
              className="flex-1 rounded-xl bg-zinc-800/80 px-4 py-3 text-sm text-white placeholder-zinc-600 outline-none ring-1 ring-zinc-700/50 transition-all focus:ring-emerald-500/50"
              maxLength={30}
            />
            <button
              onClick={handleAddTag}
              disabled={!tagInput.trim() || userTags.length >= 5}
              className="rounded-xl bg-emerald-500/20 border border-emerald-500/30 px-4 py-3 text-sm font-semibold text-emerald-400 transition-all hover:bg-emerald-500/30 disabled:opacity-30 active:scale-95"
            >
              Add
            </button>
          </div>
          {userTags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {userTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => handleRemoveTag(tag)}
                  className="group flex items-center gap-1.5 rounded-full bg-white/10 border border-white/10 px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-red-500/20 hover:border-red-500/30 hover:text-red-400"
                >
                  #{tag}
                  <span className="text-zinc-600 group-hover:text-red-400">&times;</span>
                </button>
              ))}
            </div>
          )}
          <p className="mt-3 text-center text-[10px] font-medium uppercase tracking-widest text-zinc-700">
            {userTags.length}/5 tags
          </p>
          <button
            onClick={handleTagsSubmit}
            disabled={saving}
            className="mt-4 w-full rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-bold text-black transition-all hover:shadow-[0_0_30px_rgba(16,185,129,0.3)] disabled:opacity-50 active:scale-[0.98]"
          >
            {saving ? (
              <span className="flex items-center justify-center gap-2">
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-black/30 border-t-black" />
                Saving...
              </span>
            ) : (
              `Claim ${Math.round(earnedTokens)}${userTags.length > 0 ? " + bonus" : ""} tokens`
            )}
          </button>
        </div>
      )}

      {/* Done */}
      {phase === "done" && (() => {
        const brandB = brandCorrect ? BRAND_CORRECT_BONUS : 0;
        const totalBonus = tagBonus + brandB;
        const total = Math.round(earnedTokens) + totalBonus;
        return (
          <div className="absolute inset-0 flex items-center justify-center bg-black/85 animate-fade-in">
            <div className="flex flex-col items-center gap-4 animate-pop-in">
              <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-500/15 border border-emerald-500/25 shadow-[0_0_60px_rgba(16,185,129,0.2)]">
                <span className="text-5xl">{"\u{1FA99}"}</span>
              </div>
              <p className="text-3xl font-black text-white">+{total}</p>
              <p className="text-sm font-medium text-zinc-500">tokens earned</p>
              {totalBonus > 0 && (
                <div className="flex items-center gap-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-4 py-1.5">
                  <span className="animate-shimmer text-xs font-bold">
                    {brandB > 0 ? `Brand +${brandB}` : ""}
                    {brandB > 0 && tagBonus > 0 ? " \u00B7 " : ""}
                    {tagBonus > 0 ? `Tags +${tagBonus}` : ""}
                  </span>
                </div>
              )}
              <p className="text-[10px] uppercase tracking-widest text-zinc-700">
                {tokenRate.toFixed(1)}x earn rate
              </p>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
