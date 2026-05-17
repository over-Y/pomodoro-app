import { useState, useRef, useCallback, useEffect } from "react";
import "./App.css";

/* ── Constants ─────────────────────────────────────── */
const WORK = 25 * 60;
const SHORT = 5 * 60;
const LONG = 15 * 60;
const LONG_EVERY = 4;
const RING_CIRCUMFERENCE = 2 * Math.PI * 88; // ~553

const PHASE_TRAY_COLORS = {
  work: [255, 69, 58],
  short_break: [48, 209, 88],
  long_break: [10, 132, 255],
};

const PHASE_META = {
  work: { label: "工  作", color: "#ff453a" },
  short_break: { label: "短休息", color: "#30d158" },
  long_break: { label: "长休息", color: "#0a84ff" },
};

/* ── Web Audio beep ────────────────────────────────── */
let audioCtx = null;
function playDing() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.connect(g);
    g.connect(audioCtx.destination);
    o.type = "sine";
    o.frequency.setValueAtTime(880, audioCtx.currentTime);
    o.frequency.setValueAtTime(1100, audioCtx.currentTime + 0.08);
    g.gain.setValueAtTime(0.18, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.35);
    o.start(audioCtx.currentTime);
    o.stop(audioCtx.currentTime + 0.35);
  } catch { /* ignore */ }
}

/* ── Helpers ────────────────────────────────────────── */
function fmt(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export default function App() {
  /* ── UI toggles ─────────────────────────────────── */
  const [darkMode, setDarkMode] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(false);

  /* ── Timer state ────────────────────────────────── */
  const [phase, setPhase] = useState("work");           // 'work' | 'short_break' | 'long_break'
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(WORK);
  const [total, setTotal] = useState(WORK);
  const [pomos, setPomos] = useState(0);

  const intervalRef = useRef(null);

  /* ── Phase total lookup ─────────────────────────── */
  const phaseTotal = useCallback((p) => {
    if (p === "work") return WORK;
    if (p === "short_break") return SHORT;
    return LONG;
  }, []);

  /* ── Finish current phase ───────────────────────── */
  const finishPhase = useCallback(() => {
    if (phase === "work") {
      // Work just ended → break
      const newCount = pomos + 1;
      setPomos(newCount);
      const nextPhase = newCount % LONG_EVERY === 0 ? "long_break" : "short_break";
      setPhase(nextPhase);
      setTotal(phaseTotal(nextPhase));
      setRemaining(phaseTotal(nextPhase));
    } else {
      // Break just ended → work
      setPhase("work");
      setTotal(WORK);
      setRemaining(WORK);
    }
    setRunning(false);
    playDing();
  }, [phase, pomos, phaseTotal]);

  /* ── Tick ───────────────────────────────────────── */
  const tick = useCallback(() => {
    setRemaining((prev) => {
      if (prev <= 1) {
        finishPhase();
        return 0;
      }
      return prev - 1;
    });
  }, [finishPhase]);

  /* ── Start / resume timer ───────────────────────── */
  const start = useCallback(() => {
    if (running) return;
    setRunning(true);
  }, [running]);

  /* ── Pause ──────────────────────────────────────── */
  const pause = useCallback(() => {
    setRunning(false);
  }, []);

  /* ── Reset ──────────────────────────────────────── */
  const reset = useCallback(() => {
    setRunning(false);
    setPhase("work");
    setRemaining(WORK);
    setTotal(WORK);
  }, []);

  /* ── Run / stop interval ────────────────────────── */
  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(tick, 1000);
    } else if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running, tick]);

  /* ── Tray update ────────────────────────────────── */
  useEffect(() => {
    const phaseLabel = phase === "work" ? "专注中" : phase === "short_break" ? "短休息" : "长休息";
    const tip = `番茄钟 — ${phaseLabel} ${fmt(remaining)}`;
    const [rr, gg, bb] = PHASE_TRAY_COLORS[phase];
    window.electronAPI?.updateTray({ tooltip: tip, r: rr, g: gg, b: bb });
  }, [phase, remaining]);

  /* ── Theme ──────────────────────────────────────── */
  useEffect(() => {
    document.body.className = darkMode ? "dark" : "";
  }, [darkMode]);

  /* ── Derived values ─────────────────────────────── */
  const meta = PHASE_META[phase];
  const fraction = total > 0 ? remaining / total : 0;
  const dashOffset = RING_CIRCUMFERENCE * (1 - fraction);
  const statusText = running ? (phase === "work" ? "专注中…" : "休息中…")
    : remaining < total ? "已暂停" : "准备开始";

  /* ── Toggles ────────────────────────────────────── */
  const toggleTheme = () => setDarkMode((p) => !p);
  const toggleAlwaysOnTop = () => {
    setAlwaysOnTop((p) => {
      window.electronAPI?.setAlwaysOnTop(!p);
      return !p;
    });
  };

  return (
    <div className={`app-shell ${darkMode ? "dark" : ""}`}>
      <div className="bg-layer" />

      <div className="glass-card">
        {/* ── Drag handle ── */}
        <div className="drag-region window-handle" />

        {/* ── Top bar ── */}
        <div className="top-bar no-drag">
          <button className="top-btn" onClick={toggleTheme} title="切换深浅色">
            {darkMode ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
              </svg>
            )}
          </button>
          <button className="top-btn" onClick={toggleAlwaysOnTop} title="窗口置顶">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="3" y="3" width="18" height="18" rx="3"/>
              <line x1="3" y1="9" x2="21" y2="9"/>
            </svg>
          </button>
        </div>

        {/* ── Timer ring ── */}
        <div className="ring-container no-drag">
          <svg className="ring-svg" viewBox="0 0 200 200">
            <circle
              cx="100" cy="100" r="88"
              fill="none"
              stroke="var(--ring-track)"
              strokeWidth="6"
            />
            <circle
              cx="100" cy="100" r="88"
              fill="none"
              stroke={meta.color}
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 100 100)"
              className="ring-progress"
            />
          </svg>
          <div className="timer-text">
            <span className="time-display">{fmt(remaining)}</span>
            <span className="phase-label">{meta.label}</span>
          </div>
        </div>

        {/* ── Status ── */}
        <p className="status-text no-drag">{statusText}</p>

        {/* ── Pomodoro counter ── */}
        <p className="pomo-count no-drag">完成 {pomos} 个番茄</p>

        {/* ── Controls ── */}
        <div className="controls no-drag">
          {!running ? (
            <button className="ctrl-btn btn-primary" onClick={start}>开始</button>
          ) : (
            <button className="ctrl-btn btn-secondary" onClick={pause}>暂停</button>
          )}
          <button className="ctrl-btn btn-tertiary" onClick={reset}>重置</button>
        </div>
      </div>
    </div>
  );
}
