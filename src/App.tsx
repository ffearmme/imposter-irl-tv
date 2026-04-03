import { useState, useEffect, useRef, createContext, useContext } from "react";
import "./App.css";
import { doc as fsDoc, setDoc } from "firebase/firestore";
import { db } from "./firebase";
import { usePublicDisplay } from "./usePublicDisplay";
import type { PublicDisplayDoc, PublicPlayer, PlayerColor, GameStatus } from "./types";

// ─── Context for Fog of War (Hidden Kills) ───────────────────────────────────
const PlayerStatusContext = createContext<{ publiclyDeadNames: string[] }>({
  publiclyDeadNames: [],
});

// ─── Color palette ────────────────────────────────────────────────────────────
const COLOR_MAP: Record<PlayerColor, { bg: string; glow: string; emoji: string }> = {
  red:    { bg: "#ff4455", glow: "rgba(255,68,85,0.35)",   emoji: "🔴" },
  cyan:   { bg: "#00d4c8", glow: "rgba(0,212,200,0.35)",   emoji: "🩵" },
  blue:   { bg: "#4fa3ff", glow: "rgba(79,163,255,0.35)",  emoji: "🔵" },
  yellow: { bg: "#ffd166", glow: "rgba(255,209,102,0.35)", emoji: "🟡" },
  orange: { bg: "#ff7c3a", glow: "rgba(255,124,58,0.35)",  emoji: "🟠" },
  purple: { bg: "#c084fc", glow: "rgba(192,132,252,0.35)", emoji: "🟣" },
  pink:   { bg: "#f472b6", glow: "rgba(244,114,182,0.35)", emoji: "🩷" },
  lime:   { bg: "#84cc16", glow: "rgba(132,204,22,0.35)",  emoji: "🟢" },
};

function getColorStyle(color: PlayerColor) {
  return COLOR_MAP[color] ?? COLOR_MAP.blue;
}

// ─── Star Field ───────────────────────────────────────────────────────────────
function StarField() {
  const stars = useRef(
    Array.from({ length: 80 }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 2 + 0.5,
      dur: (Math.random() * 4 + 2).toFixed(1),
      delay: (Math.random() * 4).toFixed(1),
    }))
  );

  return (
    <div className="star-field">
      {stars.current.map((s) => (
        <div
          key={s.id}
          className="star"
          style={{
            left: `${s.x}%`,
            top: `${s.y}%`,
            width: s.size,
            height: s.size,
            ["--dur" as string]: `${s.dur}s`,
            ["--delay" as string]: `${s.delay}s`,
          }}
        />
      ))}
    </div>
  );
}

// ─── Astronaut avatar ─────────────────────────────────────────────────────────
function Astronaut({ color, size = 48 }: { color: PlayerColor; size?: number }) {
  const [hasError, setHasError] = useState(false);
  const c = getColorStyle(color);

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        background: hasError ? `radial-gradient(circle at 35% 35%, ${c.bg}cc, ${c.bg})` : "transparent",
        boxShadow: hasError ? `0 0 ${size / 2}px ${c.glow}` : "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: size * 0.48,
        flexShrink: 0,
        position: "relative",
      }}
    >
      {!hasError ? (
        <img
          src={`/characters/${color}.png`}
          alt={color}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            filter: `drop-shadow(0 0 ${size / 4}px ${c.glow})`,
          }}
          onError={() => setHasError(true)}
        />
      ) : (
        "🧑‍🚀"
      )}
    </div>
  );
}

// ─── Status badge ─────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: GameStatus }) {
  const map: Record<GameStatus, { label: string; cls: string }> = {
    lobby:         { label: "Lobby",     cls: "status-lobby"    },
    playing:       { label: "Playing",   cls: "status-playing"  },
    meeting_intro: { label: "Meeting",   cls: "status-meeting"  },
    meeting:       { label: "Voting",    cls: "status-meeting"  },
    ejection:      { label: "Ejection", cls: "status-ejection" },
    finished:      { label: "Finished", cls: "status-finished" },
  };
  const { label, cls } = map[status] ?? map.lobby;
  return (
    <span className={`status-badge ${cls}`}>
      <span className="status-badge-dot" />
      {label}
    </span>
  );
}

// ─── Task bar ─────────────────────────────────────────────────────────────────
function TaskBar({ completed, total }: { completed: number; total: number }) {
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div className="task-bar-container">
      <div className="task-bar-header">
        <span className="task-bar-label">Task Progress</span>
        <span className="task-bar-count">{pct}%</span>
      </div>
      <div className="task-bar-track">
        <div
          className="task-bar-fill"
          style={{ ["--task-pct" as string]: `${pct}%`, width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

// ─── Countdown timer ─────────────────────────────────────────────────────────
function useCountdown(endsAt: string | null): number {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    if (!endsAt) { setSecs(0); return; }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((new Date(endsAt).getTime() - Date.now()) / 1000));
      setSecs(diff);
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [endsAt]);
  return secs;
}

// ─── Circular timer ───────────────────────────────────────────────────────────
function RingTimer({ endsAt, totalSecs, color }: { endsAt: string | null; totalSecs: number; color: string }) {
  const secs = useCountdown(endsAt);
  const r = 86;
  const circ = 2 * Math.PI * r;
  const pct = totalSecs > 0 ? secs / totalSecs : 0;
  const offset = circ * (1 - pct);

  return (
    <div className="meeting-timer-ring">
      <svg width="200" height="200" viewBox="0 0 200 200">
        <circle cx="100" cy="100" r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="8" />
        <circle
          cx="100" cy="100" r={r} fill="none"
          stroke={color} strokeWidth="8"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 0.5s linear" }}
        />
      </svg>
      <div className="meeting-timer-center">
        <span className="meeting-timer-count" style={{ color }}>{secs}</span>
        <span className="meeting-timer-label">seconds</span>
      </div>
    </div>
  );
}

// ─── Lobby Screen ─────────────────────────────────────────────────────────────
function LobbyScreen({ doc }: { doc: PublicDisplayDoc }) {
  return (
    <>
      <div className="center-stage">
        <div className="lobby-code-box">
          <span className="lobby-code-label">Join the Game</span>
          <div className="lobby-code-text">{doc.code}</div>
        </div>

        <div className="headline-block" style={{ marginBottom: 32 }}>
          <div className="subheadline">{doc.subheadline}</div>
        </div>

        <div className="player-grid">
          {doc.players?.map((p) => (
            <PlayerCard key={p.name} player={p} />
          ))}
        </div>
        
        {(!doc.players || doc.players.length === 0) && (
          <div className="full-center" style={{ marginTop: 40, background: 'transparent' }}>
             <div className="loading-spinner" />
             <div className="full-center-sub">Waiting for crew to join...</div>
          </div>
        )}
      </div>
      <SidebarPlayers players={doc.players} />
    </>
  );
}

// ─── Playing Screen ───────────────────────────────────────────────────────────
function PlayingScreen({ doc }: { doc: PublicDisplayDoc }) {
  return (
    <>
      <div className="center-stage">
        <div className="headline-block">
          <div className="headline glow-text-green">{doc.headline}</div>
          <div className="subheadline">{doc.subheadline}</div>
        </div>
        <TaskBar completed={doc.taskProgress.completed} total={doc.taskProgress.total} />
        <div className="player-grid">
          {doc.players?.map((p) => (
            <PlayerCard key={p.name} player={p} />
          ))}
        </div>
      </div>
      <SidebarPlayers players={doc.players} showTask doc={doc} />
    </>
  );
}

// ─── Meeting Intro Screen ─────────────────────────────────────────────────────
function MeetingIntroScreen({ doc }: { doc: PublicDisplayDoc }) {
  const secs = useCountdown(doc.meetingIntroEndsAt);
  return (
    <>
      <div className="center-stage">
        <div className="intro-banner">
          <span className="intro-banner-icon">🚨</span>
          <span className="intro-banner-label">Emergency Meeting</span>
          <div className="intro-banner-countdown">{secs || "!"}</div>
          <div className="subheadline" style={{ marginTop: 4 }}>
            {secs > 0 ? "Voting opens in…" : "VOTING STARTING NOW"}
          </div>
        </div>
      </div>
      <SidebarPlayers players={doc.players} />
    </>
  );
}

// ─── Meeting / Voting Screen ──────────────────────────────────────────────────
function MeetingScreen({ doc }: { doc: PublicDisplayDoc }) {
  const votedNames = doc.voteSummary?.votedBy || [];

  return (
    <div className="center-stage" style={{ borderRight: "none" }}>
      <div className="headline-block" style={{ marginBottom: 16 }}>
        <div className="headline glow-text-orange">{doc.headline}</div>
        <div className="subheadline">{doc.subheadline}</div>
      </div>

      <div className="meeting-main">
        <div className="meeting-timer-box">
          <RingTimer
            endsAt={doc.meetingEndsAt}
            totalSecs={60}
            color="var(--accent-orange)"
          />
        </div>

        <div className="voting-vote-grid">
          {doc.players?.map((p) => {
            const hasVoted = votedNames.includes(p.name);
            const isDead = !p.alive;
            return (
              <div key={p.name} className={`vote-player-card ${isDead ? 'dead' : ''} ${hasVoted ? 'voted' : ''}`}>
                <Astronaut color={p.color} size={64} />
                <div className="vote-player-info">
                  <div className="vote-player-name">{p.name}</div>
                  {hasVoted && !isDead && (
                    <div className="voted-check">✓</div>
                  )}
                </div>
                {isDead && (
                    <div className="voted-label dead-label">ELIMINATED</div>
                )}
                {hasVoted && !isDead && (
                    <div className="voted-label">VOTED</div>
                )}
              </div>
            );
          })}
        </div>
      </div>

    </div>
  );
}

// ─── Ejection Screen ─────────────────────────────────────────────────────────
// ─── Cinematic Ejection Screen ────────────────────────────────────────────────
function CinematicEjection({ doc }: { doc: PublicDisplayDoc }) {
  const name = doc.lastEjectedPlayerName;
  const wasImposter = doc.lastEjectedWasImposter;
  const isTie = doc.voteSummary?.isTie || !name;

  const ejectedPlayer = doc.players.find(
    (p) => p.name.toLowerCase() === name?.toLowerCase()
  );
  const color: PlayerColor = ejectedPlayer?.color ?? "blue";

  return (
    <div className="center-stage cinematic-container" style={{ borderRight: "none" }}>
      <div className="stars-overlay" />
      
      {isTie ? (
        <div className="ejection-reveal-box no-player">
          <div className="ejection-outcome-large glow-text-yellow">⚖️ TIE VOTE</div>
          <div className="ejection-verdict-text">No one was ejected (Skip/Tie)</div>
          <div className="ejection-subline">{doc.subheadline}</div>
        </div>
      ) : (
        <div className="ejection-reveal-box">
          <div className="ejection-character-wrap">
            <Astronaut color={color} size={180} />
          </div>
          <div className="ejection-name-reveal">{name?.toUpperCase()}</div>
          <div className="ejection-verdict-text">was ejected from the ship</div>
          
          <div className="ejection-truth-wrap">
            {wasImposter === true && (
              <div className="truth-card truth-imposter">
                🚨 {name} WAS AN IMPOSTER
              </div>
            )}
            {wasImposter === false && (
              <div className="truth-card truth-crew">
                ✓ {name} WAS NOT AN IMPOSTER
              </div>
            )}
            {wasImposter === null && (
              <div className="truth-card truth-unknown">
                REVEALING IDENTITY...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Winner Screen ────────────────────────────────────────────────────────────
function FinishedScreen({ doc }: { doc: PublicDisplayDoc }) {
  const crewWon = doc.winner === "crew";
  
  // Requirement: Use the explicit winners array if available, fallback to role filtering
  const explicitWinners = doc.winners || [];
  const playersWithRoles = doc.players?.filter(p => p.role === doc.winner) || [];
  
  const displayPlayers = explicitWinners.length > 0 
    ? explicitWinners 
    : (playersWithRoles.length > 0 ? playersWithRoles : []);

  return (
    <div className="center-stage" style={{ borderRight: "none" }}>
      <div className="winner-screen">
        <div className="winner-icon">{crewWon ? "🏆" : "💀"}</div>
        <div
          className={`winner-title ${crewWon ? "glow-text-green" : "glow-text-red"}`}
          style={{ color: crewWon ? "var(--accent-green)" : "var(--accent-red)" }}
        >
          {doc.headline}
        </div>
        <div className="winner-sub">{doc.subheadline}</div>
        
        {displayPlayers.length > 0 && (
          <div className={`winner-confetti-row luxury-grid ${displayPlayers.length === 1 ? 'single-winner' : ''}`}>
            {(displayPlayers as { name: string; color: PlayerColor; role?: string }[]).map((p) => (
              <div key={p.name} className="winner-player-card">
                <Astronaut 
                  color={p.color} 
                  size={displayPlayers.length === 1 ? 160 : 88} 
                />
                <div className="winner-player-name">{p.name}</div>
                {p.role && (
                  <div className="winner-role-tag">{p.role.toUpperCase()}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Player Card (grid) ───────────────────────────────────────────────────────
function PlayerCard({ player }: { player: PublicPlayer }) {
  const { publiclyDeadNames } = useContext(PlayerStatusContext);
  const isPubliclyDead = publiclyDeadNames.includes(player.name);
  const c = getColorStyle(player.color);

  return (
    <div className={`player-card ${isPubliclyDead ? "dead" : ""}`}>
      <Astronaut color={player.color} size={56} />
      <span className="player-name-text">{player.name}</span>
      <span className={`player-status-tag ${isPubliclyDead ? "tag-dead" : "tag-alive"}`}>
        {isPubliclyDead ? "Ejected" : "Alive"}
      </span>
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "var(--radius-md)",
          border: `1.5px solid ${c.bg}33`,
          pointerEvents: "none",
        }}
      />
    </div>
  );
}

// ─── Sidebar Players ──────────────────────────────────────────────────────────
function SidebarPlayers({
  players,
  showTask,
  doc,
}: {
  players: PublicPlayer[];
  showTask?: boolean;
  doc?: PublicDisplayDoc;
}) {
  const { publiclyDeadNames } = useContext(PlayerStatusContext);
  
  return (
    <div className="sidebar">
      <div className="sidebar-section">
        <div className="sidebar-section-title">Crew Manifest</div>
        {players?.map((p) => {
          const isPubliclyDead = publiclyDeadNames.includes(p.name);
          return (
            <div key={p.name} className={`sidebar-player-row ${isPubliclyDead ? "dead" : ""}`}>
              <Astronaut color={p.color} size={34} />
              <div className="sidebar-player-info">
                <div className="sidebar-player-name">{p.name}</div>
                <div className="sidebar-player-status">
                  {p.color?.charAt(0).toUpperCase() + p.color?.slice(1)} suit
                </div>
              </div>
              <div className={`sidebar-alive-dot ${isPubliclyDead ? "dot-dead" : "dot-alive"}`} />
            </div>
          );
        })}
      </div>
      {showTask && doc && (
        <div className="sidebar-section">
          <div className="sidebar-section-title">Tasks</div>
          {doc.taskProgress && (
            <TaskBar
              completed={doc.taskProgress.completed || 0}
              total={doc.taskProgress.total || 0}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ─── Fullscreen Nudge ─────────────────────────────────────────────────────────
function FullscreenNudge({ visible }: { visible: boolean }) {
  if (!visible) return null;
  return (
    <div className="fullscreen-nudge">
      <div className="fullscreen-nudge-arrow">↑</div>
      <div className="fullscreen-nudge-text">Tap for full immersion! ✨</div>
    </div>
  );
}

// ─── Top Bar ──────────────────────────────────────────────────────────────────
function TopBar({ doc, onExit }: { doc: PublicDisplayDoc; onExit: () => void }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showNudge, setShowNudge] = useState(false);

  useEffect(() => {
    const handle = () => {
      const isFS = !!document.fullscreenElement;
      setIsFullscreen(isFS);
      if (isFS) setShowNudge(false);
    };
    document.addEventListener("fullscreenchange", handle);

    // Initial nudge after 8 seconds if not fullscreen
    const initialTimer = setTimeout(() => {
      if (!document.fullscreenElement) {
        setShowNudge(true);
        setTimeout(() => setShowNudge(false), 6000);
      }
    }, 8000);

    // Occasional reminder every 5 minutes
    const intervalTimer = setInterval(() => {
      if (!document.fullscreenElement) {
        setShowNudge(true);
        // Hide after 6 seconds of showing
        setTimeout(() => setShowNudge(false), 6000);
      }
    }, 300000);

    return () => {
      document.removeEventListener("fullscreenchange", handle);
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, []);

  const toggleFullscreen = () => {
    setShowNudge(false);
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error(`Error attempting to enable full-screen mode: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  return (
    <div className="top-bar">
      <div className="top-bar-left">
        <div className="top-bar-brand">
          <img
            src="/astronaut.png"
            alt="logo"
            style={{ width: 36, height: 36, objectFit: "contain", filter: "drop-shadow(0 0 8px rgba(255,80,80,0.5))" }}
          />
          <span className="top-bar-title">IMPOSTER</span>
          <span className="top-bar-irl">IRL</span>
          <span className="top-bar-code">#{doc.code}</span>
        </div>
      </div>
      <div className="top-bar-right">
        <StatusBadge status={doc.status} />
        <div style={{ position: "relative" }}>
          <button
            className={`control-btn ${isFullscreen ? "active" : ""}`}
            onClick={toggleFullscreen}
            title={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
          >
            {isFullscreen ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 15v6h-6M3 9V3h6" />
              </svg>
            )}
          </button>
          <FullscreenNudge visible={showNudge} />
        </div>
        <button className="exit-btn" onClick={onExit}>← Exit</button>
      </div>
    </div>
  );
}

// ─── Display Router (with Transition Guard) ──────────────────────────────────
function DisplayRouter({ doc }: { doc: PublicDisplayDoc }) {
  const [activeStatus, setActiveStatus] = useState<GameStatus>(doc.status);
  const [isLocked, setIsLocked] = useState(false);

  useEffect(() => {
    // If we're entering ejection, lock the screen for a dramatic reveal (4.5s)
    if (doc.status === "ejection" && !isLocked) {
      setActiveStatus("ejection");
      setIsLocked(true);
      setTimeout(() => {
        setIsLocked(false);
      }, 4500);
    } 
    // If not locked, follow the document's status
    else if (!isLocked) {
      setActiveStatus(doc.status);
    }
  }, [doc.status, isLocked]);

  switch (activeStatus) {
    case "lobby":         return <LobbyScreen doc={doc} />;
    case "playing":       return <PlayingScreen doc={doc} />;
    case "meeting_intro": return <MeetingIntroScreen doc={doc} />;
    case "meeting":       return <MeetingScreen doc={doc} />;
    case "ejection":      return <CinematicEjection doc={doc} />;
    case "finished":      return <FinishedScreen doc={doc} />;
    default:              return <LobbyScreen doc={doc} />;
  }
}

// ─── Enter Screen ─────────────────────────────────────────────────────────────
function EnterScreen({ onJoin }: { onJoin: (code: string) => void }) {
  const [code, setCode] = useState("");
  const handle = () => { if (code.trim().length >= 4) onJoin(code.trim()); };
  return (
    <div className="enter-screen">
      <div className="enter-logo">
        <img
          src="/astronaut.png"
          alt="Imposter IRL astronaut"
          style={{
            width: "clamp(100px, 14vw, 180px)",
            height: "auto",
            filter: "drop-shadow(0 0 32px rgba(255,80,80,0.45))",
            animation: "floatY 3s ease-in-out infinite",
            marginBottom: 8,
          }}
        />
        <div className="enter-logo-title">IMPOSTER</div>
        <div className="enter-logo-irl">IRL</div>
        <div className="enter-logo-sub">TV Display — Live Game Feed</div>
      </div>
      <div className="enter-form">
        <label className="enter-form-label">Enter game code</label>
        <div className="enter-input-row">
          <input
            className="enter-input"
            placeholder="ZEPHYR"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && handle()}
            autoFocus
          />
          <button className="enter-btn" onClick={handle}>Watch →</button>
        </div>
        <div className="enter-hint">Ask the host for the 6-character game code</div>
      </div>
    </div>
  );
}

// ─── Auto Exit Helper ────────────────────────────────────────────────────────
function AutoExit({ onExit }: { onExit: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onExit, 1000);
    return () => clearTimeout(timer);
  }, [onExit]);
  return <div className="loading-spinner" style={{ width: 24, height: 24, marginTop: 16 }} />;
}

// ─── Root App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [gameCode, setGameCode] = useState<string | null>(() => {
    return sessionStorage.getItem("gameCode");
  });

  const [mouseActive, setMouseActive] = useState(true);
  const timeoutRef = useRef<number | null>(null);

  // ─── Fog of War (Hidden Kills) Logic ────────────────────────────────────────
  const [publiclyDeadNames, setPubliclyDeadNames] = useState<string[]>([]);
  const { display: doc, loading, error } = usePublicDisplay(gameCode);

  useEffect(() => {
    if (!doc) return;
    if (doc.status === "lobby") {
      setPubliclyDeadNames([]);
      return;
    }
    const isRevealPhase = ["meeting_intro", "meeting", "ejection", "finished"].includes(doc.status);
    if (isRevealPhase) {
      const trulyDead = doc.players?.filter((p) => !p.alive).map((p) => p.name) || [];
      setPubliclyDeadNames((prev) => {
        if (JSON.stringify(prev) !== JSON.stringify(trulyDead)) return trulyDead;
        return prev;
      });
    }
  }, [doc?.status, doc?.players]);

  // 🚩 TAB CLOSE SIGNAL
  useEffect(() => {
    const handleUnload = () => {
      const code = gameCode || sessionStorage.getItem("gameCode");
      if (code) {
        const displayRef = fsDoc(db, `games/${code}/public/display`);
        setDoc(displayRef, { tvConnected: false }, { merge: true }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [gameCode]);

  useEffect(() => {
    const handleMove = () => {
      setMouseActive(true);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => setMouseActive(false), 3000);
    };
    window.addEventListener("mousemove", handleMove);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const handleJoin = (code: string) => {
    sessionStorage.setItem("gameCode", code);
    setGameCode(code);
  };

  const handleExit = async () => {
    if (gameCode) {
      const displayRef = fsDoc(db, `games/${gameCode}/public/display`);
      setDoc(displayRef, { tvConnected: false }, { merge: true }).catch(() => {});
    }
    sessionStorage.removeItem("gameCode");
    setGameCode(null);
  };

  return (
    <div className={`app ${!mouseActive ? "cursor-hidden" : ""}`}>
      <StarField />
      <div className="orb orb-1" />
      <div className="orb orb-2" />
      <div className="orb orb-3" />
      <div className="scanline" />
      <div className="content">
        {!gameCode ? (
          <EnterScreen onJoin={handleJoin} />
        ) : loading ? (
          <div className="full-center">
            <div className="loading-spinner" />
            <div className="full-center-title">Connecting…</div>
            <div className="full-center-sub">Tuning into game {gameCode}</div>
          </div>
        ) : error ? (
          <div className="full-center">
            <div className="error-icon">{error === "Lobby closed by host" ? "👋" : "🚫"}</div>
            <div className="full-center-title">{error}</div>
            <div className="full-center-sub">
              {error === "Lobby closed by host" 
                ? "This session has ended. Returning to home..."
                : "Check the game code and try again"}
            </div>
            {error === "Lobby closed by host" ? (
               <AutoExit onExit={handleExit} />
            ) : (
               <button className="enter-btn" onClick={handleExit}>← Back</button>
            )}
          </div>
        ) : doc ? (
          <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <TopBar doc={doc} onExit={handleExit} />
            <div className="main-area">
              <PlayerStatusContext.Provider value={{ publiclyDeadNames }}>
                <DisplayRouter doc={doc} />
              </PlayerStatusContext.Provider>
            </div>
          </div>
        ) : (
          <div className="full-center">
            <div className="loading-spinner" />
            <div className="full-center-title">Connecting…</div>
            <div className="full-center-sub">Initializing display...</div>
          </div>
        )}
      </div>
    </div>
  );
}

