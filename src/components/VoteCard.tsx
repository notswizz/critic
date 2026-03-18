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
  serverTimestamp,
} from "@/lib/firebase";

interface VoteCardProps {
  commercial: Commercial;
  onNext: () => void;
}

const COMPLETION_REWARD = 10;

const EMOTIONS = [
  { emoji: "😂", label: "Funny" },
  { emoji: "😴", label: "Boring" },
  { emoji: "🔥", label: "Fire" },
  { emoji: "😬", label: "Cringe" },
  { emoji: "🥹", label: "Emotional" },
  { emoji: "💡", label: "Clever" },
  { emoji: "😡", label: "Annoying" },
  { emoji: "🤯", label: "Mind-blown" },
];

const INTENTS = [
  { label: "I'd buy this", value: "would-buy" },
  { label: "Maybe", value: "maybe" },
  { label: "No way", value: "no-way" },
  { label: "Already own it", value: "already-own" },
];

type Phase = "watching" | "emotion" | "intent" | "oneword" | "done";

export default function VoteCard({ commercial, onNext }: VoteCardProps) {
  const { user, signInWithGoogle, refreshTokens } = useAuth();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Playback state
  const [isHolding, setIsHolding] = useState(false);
  const [hasEverHeld, setHasEverHeld] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(30); // default, updated from YT
  const [phase, setPhase] = useState<Phase>("watching");

  // Engagement tracking
  const holdSegmentsRef = useRef<HoldSegment[]>([]);
  const currentSegmentStartRef = useRef<number>(0);
  const totalHoldTimeRef = useRef(0);

  // Double-tap detection
  const lastTapRef = useRef(0);
  const DOUBLE_TAP_MS = 300;

  // Feedback state
  const [emotion, setEmotion] = useState("");
  const [intent, setIntent] = useState("");
  const [oneWord, setOneWord] = useState("");
  const [saving, setSaving] = useState(false);

  // YouTube iframe API communication
  const sendCommand = useCallback((func: string, args?: unknown) => {
    const iframe = iframeRef.current;
    if (!iframe?.contentWindow) return;
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: "command", func, args: args ?? "" }),
      "*"
    );
  }, []);

  // Listen for YouTube postMessage events
  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (typeof e.data !== "string") return;
      try {
        const data = JSON.parse(e.data);

        // Player state changes
        if (data.event === "onStateChange") {
          // 0 = ended
          if (data.info === 0 && phase === "watching") {
            handleVideoEnded();
          }
        }

        // Info delivery (currentTime, duration, playerState)
        if (data.event === "infoDelivery" && data.info) {
          if (typeof data.info.currentTime === "number") {
            setCurrentTime(data.info.currentTime);
          }
          if (typeof data.info.duration === "number" && data.info.duration > 0) {
            setDuration(data.info.duration);
          }
          if (data.info.playerState === 0 && phase === "watching") {
            handleVideoEnded();
          }
        }
      } catch {
        // not JSON
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [phase]);

  // Set up iframe API listener on load
  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    const sendListen = () => {
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: "listening", id: "yt-player" }),
        "*"
      );
      iframe.contentWindow?.postMessage(
        JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"] }),
        "*"
      );
    };

    iframe.addEventListener("load", sendListen);
    sendListen();
    return () => iframe.removeEventListener("load", sendListen);
  }, [commercial.id]);


  const handleVideoEnded = () => {
    // End current hold segment if active
    if (isHolding) {
      endSegment(false);
    }
    setIsHolding(false);
    setPhase("emotion");
  };

  const startSegment = () => {
    currentSegmentStartRef.current = currentTime;
  };

  const endSegment = (paused: boolean) => {
    const seg: HoldSegment = {
      start: currentSegmentStartRef.current,
      end: currentTime,
    };
    if (paused) seg.paused = true;
    holdSegmentsRef.current.push(seg);
    totalHoldTimeRef.current += currentTime - currentSegmentStartRef.current;
  };

  // Hold to play
  const handlePointerDown = (e: React.PointerEvent) => {
    if (phase !== "watching") return;
    e.preventDefault();

    // Double-tap detection
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_MS) {
      handleSkip();
      return;
    }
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
    // End current segment if holding
    if (isHolding) {
      endSegment(false);
      setIsHolding(false);
      sendCommand("pauseVideo");
    }

    // Record the skip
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
      engagementRatio: duration > 0
        ? Math.round((totalHoldTimeRef.current / duration) * 1000) / 1000
        : 0,
      skipped,
      ...(skipped ? { skippedAt: Math.round(currentTime * 100) / 100 } : {}),
      completed: !skipped,
      ...(emotion ? { emotion } : {}),
      ...(intent ? { purchaseIntent: intent } : {}),
      ...(oneWord.trim() ? { oneWord: oneWord.trim() } : {}),
      createdAt: serverTimestamp(),
    };

    await addDoc(collection(db, "views"), record);

    // Update commercial stats
    const commercialRef = doc(db, "commercials", commercial.id);
    const updates: Record<string, unknown> = {
      totalViews: increment(1),
    };
    if (skipped) {
      updates.totalSkips = increment(1);
    } else {
      updates.totalCompleted = increment(1);
    }
    await updateDoc(commercialRef, updates);
  };

  // Feedback handlers
  const handleEmotionSelect = (selected: string) => {
    setEmotion(selected);
    setPhase("intent");
  };

  const handleIntentSelect = (selected: string) => {
    setIntent(selected);
    setPhase("oneword");
  };

  const handleOneWordSubmit = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }

    setSaving(true);

    await saveViewRecord(false);

    // Reward tokens
    await updateDoc(doc(db, "users", user.uid), {
      tokens: increment(COMPLETION_REWARD),
      totalVotes: increment(1),
    });
    await refreshTokens();

    setPhase("done");
    setSaving(false);

    // Auto-advance after brief delay
    setTimeout(() => {
      onNext();
    }, 1000);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?id=${commercial.id}`;
    if (navigator.share) {
      await navigator.share({ title: commercial.title, url: shareUrl });
    } else {
      await navigator.clipboard.writeText(shareUrl);
    }
  };

  const videoId = extractVideoId(commercial.videoUrl).videoId;
  const embedUrl = `https://www.youtube.com/embed/${videoId}?autoplay=0&controls=0&rel=0&modestbranding=1&showinfo=0&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1&origin=${typeof window !== "undefined" ? window.location.origin : ""}`;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col bg-black select-none">
      {/* Video area — hold to play */}
      <div
        className="relative flex-1 touch-none"
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <iframe
          ref={iframeRef}
          src={embedUrl}
          className="pointer-events-none h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        />

        {/* Thumbnail overlay when not yet held */}
        {!hasEverHeld && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black">
            <img
              src={commercial.thumbnailUrl}
              alt={commercial.title}
              className="absolute inset-0 h-full w-full object-cover opacity-70"
            />
            <div className="relative z-10 flex flex-col items-center gap-3">
              {/* Brand/tag pill */}
              <div className="flex items-center gap-2">
                {commercial.brand && (
                  <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                    {commercial.brand}
                  </span>
                )}
                {commercial.tags[0] && (
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs text-zinc-300 backdrop-blur-sm">
                    #{commercial.tags[0]}
                  </span>
                )}
              </div>

              <p className="mt-1 text-center text-lg font-semibold text-white drop-shadow-lg">
                {commercial.title}
              </p>

              {/* Hold prompt */}
              <div className="mt-4 flex flex-col items-center gap-1">
                <div className="h-16 w-16 rounded-full border-2 border-white/40 flex items-center justify-center animate-pulse">
                  <div className="h-8 w-8 rounded-full bg-white/80" />
                </div>
                <span className="mt-2 text-xs text-zinc-400">Hold anywhere to play</span>
              </div>
            </div>
          </div>
        )}

        {/* Paused indicator */}
        {hasEverHeld && !isHolding && phase === "watching" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50">
              <div className="ml-1 h-0 w-0 border-y-[12px] border-l-[20px] border-y-transparent border-l-white" />
            </div>
          </div>
        )}

        {/* Holding indicator */}
        {isHolding && (
          <div className="pointer-events-none absolute right-4 top-20 flex items-center gap-1.5 rounded-full bg-red-500/80 px-3 py-1">
            <div className="h-2 w-2 animate-pulse rounded-full bg-white" />
            <span className="text-xs font-medium text-white">LIVE</span>
          </div>
        )}
      </div>


      {/* Bottom info — visible during watching */}
      {phase === "watching" && hasEverHeld && (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black via-black/80 to-transparent px-4 pb-6 pt-12">
          <div className="flex items-end justify-between">
            <div className="flex-1 pr-4">
              {commercial.brand && (
                <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  {commercial.brand}
                </span>
              )}
              <p className="text-sm text-white">{commercial.title}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {commercial.tags.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs text-white"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            <button onClick={handleShare} className="flex flex-col items-center gap-1">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/40">
                <Share2 size={20} className="text-white" />
              </div>
            </button>
          </div>

          <p className="mt-3 text-center text-xs text-zinc-600">
            double-tap to skip
          </p>
        </div>
      )}

      {/* Feedback: Emotion */}
      {phase === "emotion" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up rounded-t-3xl bg-zinc-900 px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            How did that make you feel?
          </h3>
          <p className="mb-5 text-center text-xs text-zinc-500">+{COMPLETION_REWARD} tokens for completing feedback</p>

          <div className="grid grid-cols-4 gap-3">
            {EMOTIONS.map((e) => (
              <button
                key={e.label}
                onClick={() => handleEmotionSelect(e.label.toLowerCase())}
                className={`flex flex-col items-center gap-1.5 rounded-2xl py-3 transition-all active:scale-95 ${
                  emotion === e.label.toLowerCase()
                    ? "bg-white/20 ring-2 ring-white"
                    : "bg-zinc-800 hover:bg-zinc-700"
                }`}
              >
                <span className="text-2xl">{e.emoji}</span>
                <span className="text-xs text-zinc-400">{e.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Feedback: Purchase Intent */}
      {phase === "intent" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up rounded-t-3xl bg-zinc-900 px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            Would you buy this?
          </h3>
          <p className="mb-5 text-center text-xs text-zinc-500">Almost there...</p>

          <div className="flex flex-col gap-2">
            {INTENTS.map((i) => (
              <button
                key={i.value}
                onClick={() => handleIntentSelect(i.value)}
                className={`rounded-xl py-3.5 text-sm font-medium transition-all active:scale-[0.98] ${
                  intent === i.value
                    ? "bg-white text-black"
                    : "bg-zinc-800 text-white hover:bg-zinc-700"
                }`}
              >
                {i.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Feedback: One Word */}
      {phase === "oneword" && (
        <div className="absolute inset-x-0 bottom-0 animate-slide-up rounded-t-3xl bg-zinc-900 px-6 pb-8 pt-6">
          <h3 className="mb-1 text-center text-lg font-bold text-white">
            Describe this ad in one word
          </h3>
          <p className="mb-5 text-center text-xs text-zinc-500">Last step!</p>

          <input
            type="text"
            value={oneWord}
            onChange={(e) => setOneWord(e.target.value.replace(/\s/g, ""))}
            onKeyDown={(e) => e.key === "Enter" && oneWord.trim() && handleOneWordSubmit()}
            placeholder="e.g. iconic, meh, genius"
            autoFocus
            className="w-full rounded-xl bg-zinc-800 px-4 py-3.5 text-center text-lg text-white placeholder-zinc-600 outline-none ring-1 ring-zinc-700 focus:ring-white"
            maxLength={30}
          />

          <button
            onClick={handleOneWordSubmit}
            disabled={!oneWord.trim() || saving}
            className="mt-4 w-full rounded-xl bg-white py-3.5 text-sm font-bold text-black transition-colors hover:bg-zinc-200 disabled:opacity-50"
          >
            {saving ? "Saving..." : `Done (+${COMPLETION_REWARD} tokens)`}
          </button>
        </div>
      )}

      {/* Done state */}
      {phase === "done" && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <div className="flex flex-col items-center gap-2">
            <span className="text-4xl">✅</span>
            <p className="text-lg font-bold text-white">+{COMPLETION_REWARD} tokens</p>
          </div>
        </div>
      )}
    </div>
  );
}

