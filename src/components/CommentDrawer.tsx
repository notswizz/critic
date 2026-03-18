"use client";

import { useState, useEffect, useRef } from "react";
import { X, Send } from "lucide-react";
import { useAuth } from "./AuthProvider";
import {
  db,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  doc,
  updateDoc,
  increment,
  serverTimestamp,
  Timestamp,
} from "@/lib/firebase";
import { Comment } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

interface CommentDrawerProps {
  commercialId: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function CommentDrawer({ commercialId, isOpen, onClose }: CommentDrawerProps) {
  const { user, signInWithGoogle } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen && commercialId) {
      loadComments();
    }
  }, [isOpen, commercialId]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  const loadComments = async () => {
    setLoading(true);
    const commentsRef = collection(db, "commercials", commercialId, "comments");
    const q = query(commentsRef, orderBy("createdAt", "desc"));
    const snapshot = await getDocs(q);
    const loaded = snapshot.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        commercialId,
        userId: data.userId,
        userName: data.userName,
        userPhoto: data.userPhoto,
        text: data.text,
        createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate() : new Date(),
      } as Comment;
    });
    setComments(loaded);
    setLoading(false);
  };

  const handleSubmit = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!newComment.trim()) return;

    const commentsRef = collection(db, "commercials", commercialId, "comments");
    await addDoc(commentsRef, {
      userId: user.uid,
      userName: user.displayName,
      userPhoto: user.photoURL,
      text: newComment.trim(),
      createdAt: serverTimestamp(),
    });

    // Update comment count
    const commercialRef = doc(db, "commercials", commercialId);
    await updateDoc(commercialRef, { totalComments: increment(1) });

    setNewComment("");
    await loadComments();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />

      {/* Drawer */}
      <div className="relative z-10 flex max-h-[70vh] flex-col rounded-t-2xl bg-zinc-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <span className="text-sm font-semibold text-white">
            {comments.length} comment{comments.length !== 1 ? "s" : ""}
          </span>
          <button onClick={onClose} className="text-zinc-400">
            <X size={20} />
          </button>
        </div>

        {/* Comments list */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <p className="text-center text-sm text-zinc-500">Loading...</p>
          ) : comments.length === 0 ? (
            <p className="text-center text-sm text-zinc-500">No comments yet. Be the first!</p>
          ) : (
            <div className="flex flex-col gap-4">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-3">
                  <img
                    src={comment.userPhoto || "/default-avatar.png"}
                    alt=""
                    className="h-8 w-8 rounded-full"
                  />
                  <div className="flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-zinc-300">
                        {comment.userName}
                      </span>
                      <span className="text-xs text-zinc-600">
                        {timeAgo(comment.createdAt)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-zinc-200">{comment.text}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Input */}
        <div className="flex items-center gap-2 border-t border-zinc-800 px-4 py-3">
          <input
            ref={inputRef}
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            placeholder={user ? "Add a comment..." : "Sign in to comment"}
            className="flex-1 rounded-full bg-zinc-800 px-4 py-2 text-sm text-white placeholder-zinc-500 outline-none"
          />
          <button
            onClick={handleSubmit}
            disabled={!newComment.trim() && !!user}
            className="rounded-full bg-red-500 p-2 text-white transition-colors hover:bg-red-600 disabled:opacity-50"
          >
            <Send size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
