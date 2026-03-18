"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import { auth, googleProvider, db, doc, getDoc, updateDoc, serverTimestamp } from "@/lib/firebase";
import { setDoc } from "firebase/firestore";

const STARTING_TOKENS = 50;

interface AuthContextType {
  user: User | null;
  loading: boolean;
  tokens: number;
  consensusMultiplier: number; // 0.5x to 3x earn rate
  refreshTokens: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  tokens: 0,
  consensusMultiplier: 1,
  refreshTokens: async () => {},
  signInWithGoogle: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tokens, setTokens] = useState(0);
  const [consensusMultiplier, setConsensusMultiplier] = useState(1);

  // Convert consensusScore (0-1) to a multiplier (0.5x-3x)
  const scoreToMultiplier = (score: number) => 0.5 + score * 2.5;

  const refreshTokens = async () => {
    if (!user) return;
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      setTokens(data.tokens || 0);
      setConsensusMultiplier(scoreToMultiplier(data.consensusScore ?? 0.5));
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setLoading(false);

      if (user) {
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef);

        if (!userSnap.exists()) {
          await setDoc(userRef, {
            displayName: user.displayName,
            photoURL: user.photoURL,
            tokens: STARTING_TOKENS,
            totalSubmissions: 0,
            totalVotes: 0,
            totalFiresReceived: 0,
            consensusScore: 0.5,
            joinedAt: serverTimestamp(),
          });
          setTokens(STARTING_TOKENS);
          setConsensusMultiplier(scoreToMultiplier(0.5));
        } else {
          await updateDoc(userRef, {
            displayName: user.displayName,
            photoURL: user.photoURL,
          });
          const data = userSnap.data();
          setTokens(data.tokens || 0);
          setConsensusMultiplier(scoreToMultiplier(data.consensusScore ?? 0.5));
        }
      } else {
        setTokens(0);
      }
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ user, loading, tokens, consensusMultiplier, refreshTokens, signInWithGoogle, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
