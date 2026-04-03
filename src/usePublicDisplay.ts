import { useEffect, useState } from "react";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { signInAnonymously } from "firebase/auth";
import { db, auth } from "./firebase";
import type { PublicDisplayDoc } from "./types";

export function usePublicDisplay(gameCode: string | null) {
  const [display, setDisplay] = useState<PublicDisplayDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsub = () => {};
    const activeCode = gameCode?.toUpperCase();
    const sessionActiveRef = { current: false };

    const start = async () => {
      if (!activeCode) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        if (!auth.currentUser) {
          await signInAnonymously(auth);
        }

        const displayRef = doc(db, `games/${activeCode}/public/display`);

        unsub = onSnapshot(
          displayRef,
          (snap) => {
            if (snap.exists()) {
              const data = snap.data();
              if (data && data.status) {
                sessionActiveRef.current = true;
                setDisplay(data as PublicDisplayDoc);
                setError(null);
                
                if (data.tvConnected !== true) {
                  setDoc(displayRef, { tvConnected: true }, { merge: true }).catch(() => {});
                }
              } else {
                setDisplay(null);
                setError("Waiting for game host...");
              }
            } else {
              const wasActive = sessionActiveRef.current;
              setDisplay(null);
              setError(wasActive ? "Lobby closed by host" : "Game not found");
              sessionActiveRef.current = false;
            }
            setLoading(false);
          },
          (err) => {
            console.error("Firestore snapshot error:", err);
            setError("Connection lost");
            setLoading(false);
            sessionActiveRef.current = false;
          }
        );
      } catch (err) {
        console.error("Auth failed:", err);
        setError("Connection failed");
        setLoading(false);
      }
    };

    start();

    return () => {
      unsub();
      if (activeCode && sessionActiveRef.current) {
        const displayRef = doc(db, `games/${activeCode}/public/display`);
        setDoc(displayRef, { tvConnected: false }, { merge: true }).catch(() => {});
      }
    };
  }, [gameCode]);

  return { display, loading, error };
}
