"""
Desktop Pomodoro Timer — Python + tkinter, no extra dependencies.
"""

import tkinter as tk
import sys

if sys.platform == "win32":
    import winsound
else:
    winsound = None

# ── Constants ──────────────────────────────────────────────
WORK_MIN = 25
SHORT_BREAK_MIN = 5
LONG_BREAK_MIN = 15
POMODOROS_BEFORE_LONG = 4

# Colors
BG = "#1E1E2E"
SURFACE = "#2D2D3F"
FG = "#E0E0E0"
MUTED = "#8888A0"
ACCENT_WORK = "#E74C3C"
ACCENT_SHORT = "#2ECC71"
ACCENT_LONG = "#3498DB"
ACCENT_PAUSE = "#F39C12"
RING_BG = "#3D3D55"
RING_W = 10
CANVAS_SIZE = 260

FONT_TIMER = ("Consolas", 44, "bold")
FONT_STATUS = ("Microsoft YaHei", 13, "bold")
FONT_BODY = ("Microsoft YaHei", 11)
FONT_SMALL = ("Microsoft YaHei", 9)


class PomodoroApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("番茄钟")
        self.geometry("360x490")
        self.resizable(False, False)
        self.configure(bg=BG)
        self.iconbitmap(default="")  # suppress default tk icon on Windows

        # ── State ──
        self.work_sec = WORK_MIN * 60
        self.short_break_sec = SHORT_BREAK_MIN * 60
        self.long_break_sec = LONG_BREAK_MIN * 60
        self.current_sec = self.work_sec
        self.total_sec = self.work_sec
        self.running = False
        self.on_break = False
        self.started = False
        self.pomos = 0
        self._job = None
        self._topmost = tk.BooleanVar(value=True)

        self._build_ui()
        self._refresh()
        self.attributes("-topmost", True)

    # ── UI construction ────────────────────────────────────
    def _build_ui(self):
        # Top bar
        bar = tk.Frame(self, bg=BG)
        bar.pack(fill=tk.X, padx=16, pady=(12, 0))
        tk.Checkbutton(
            bar, text="窗口置顶", variable=self._topmost,
            command=lambda: self.attributes("-topmost", self._topmost.get()),
            bg=BG, fg=MUTED, selectcolor=SURFACE,
            font=FONT_SMALL, activebackground=BG, activeforeground=FG,
        ).pack(side=tk.RIGHT)

        # Status
        self.lbl_status = tk.Label(
            self, text="准备开始", font=FONT_STATUS, bg=BG, fg=FG,
        )
        self.lbl_status.pack(pady=(4, 0))

        # Canvas — holds ring + timer text
        pad = 30
        self.canvas = tk.Canvas(
            self, width=CANVAS_SIZE + pad * 2, height=CANVAS_SIZE + pad * 2,
            bg=BG, highlightthickness=0,
        )
        self.canvas.pack(pady=(6, 6))
        cx = (CANVAS_SIZE + pad * 2) / 2
        self._cx = cx
        self._cy = cx
        self._r = CANVAS_SIZE / 2
        self._ring_bbox = (cx - self._r, cx - self._r, cx + self._r, cx + self._r)

        self.txt_timer = self.canvas.create_text(
            cx, cx - 6, text="", font=FONT_TIMER, fill=FG,
        )
        self.txt_phase = self.canvas.create_text(
            cx, cx + 38, text="工作", font=FONT_BODY, fill=MUTED,
        )

        # Session counter
        self.lbl_count = tk.Label(
            self, text="完成: 0 个番茄", font=FONT_BODY, bg=BG, fg=MUTED,
        )
        self.lbl_count.pack(pady=(0, 8))

        # Buttons
        row1 = tk.Frame(self, bg=BG)
        row1.pack()
        row2 = tk.Frame(self, bg=BG)
        row2.pack(pady=(4, 0))

        self.btn_start = _btn(row1, "开 始", self._start, ACCENT_WORK)
        self.btn_start.pack(side=tk.LEFT, padx=3)
        self.btn_pause = _btn(row1, "暂 停", self._pause, ACCENT_PAUSE)
        self.btn_pause.pack(side=tk.LEFT, padx=3)
        self.btn_reset = _btn(row2, "重 置", self._reset, "#6C6C8A")
        self.btn_reset.pack(side=tk.LEFT, padx=3)
        self.btn_skip = _btn(row2, "跳 过", self._skip, "#5C5C7A")
        self.btn_skip.pack(side=tk.LEFT, padx=3)

        # Bind keyboard shortcuts
        self.bind("<space>", lambda e: self._start() if not self.running else self._pause())
        self.bind("<r>", lambda e: self._reset())
        self.bind("<s>", lambda e: self._skip())

    # ── Drawing ─────────────────────────────────────────────
    def _draw_ring(self, fraction):
        """Redraw the progress arc.  fraction 1.0 = full ring, 0.0 = empty."""
        self.canvas.delete("ring_bg", "ring_fg")
        # Background circle
        self.canvas.create_arc(
            *self._ring_bbox, start=90, extent=-359.99,
            outline=RING_BG, width=RING_W, style="arc", tags="ring_bg",
        )
        # Foreground arc
        extent = -fraction * 359.99
        color = self._accent()
        self.canvas.create_arc(
            *self._ring_bbox, start=90, extent=extent,
            outline=color, width=RING_W, style="arc", tags="ring_fg",
        )

    def _accent(self):
        if not self.on_break:
            return ACCENT_WORK
        return ACCENT_SHORT if self.total_sec == self.short_break_sec else ACCENT_LONG

    def _set_timer_text(self):
        m, s = divmod(self.current_sec, 60)
        self.canvas.itemconfig(self.txt_timer, text=f"{m:02d}:{s:02d}")
        self.canvas.itemconfig(self.txt_phase, text=self._phase_label())

    def _phase_label(self):
        if self.on_break:
            return "长休息" if self.total_sec == self.long_break_sec else "短休息"
        return "工  作"

    def _refresh(self):
        fraction = self.current_sec / self.total_sec if self.total_sec else 0
        self._draw_ring(fraction)
        self._set_timer_text()
        # Status line
        if self.on_break:
            t = "长休息" if self.total_sec == self.long_break_sec else "短休息"
            self.lbl_status.configure(text=f"{t}中...", fg=self._accent())
        elif self.running:
            self.lbl_status.configure(text="专注中...", fg=ACCENT_WORK)
        else:
            status = "已暂停" if self.started else "准备开始"
            color = ACCENT_PAUSE if self.started else FG
            self.lbl_status.configure(text=status, fg=color)
        self.lbl_count.configure(text=f"完成: {self.pomos} 个番茄")

    # ── Controls ────────────────────────────────────────────
    def _start(self):
        if self.running:
            return
        self.running = True
        self.started = True
        self._tick()

    def _pause(self):
        self.running = False
        if self._job is not None:
            self.after_cancel(self._job)
            self._job = None
        self.lbl_status.configure(text="已暂停", fg=ACCENT_PAUSE)

    def _reset(self):
        self._pause()
        self.on_break = False
        self.started = False
        self.current_sec = self.work_sec
        self.total_sec = self.work_sec
        self._refresh()

    def _skip(self):
        self._pause()
        self._finish_phase()

    # ── Timer loop ──────────────────────────────────────────
    def _tick(self):
        if not self.running:
            return
        if self.current_sec > 0:
            self.current_sec -= 1
            self._refresh()
            self._job = self.after(1000, self._tick)
        else:
            self._finish_phase()

    def _finish_phase(self):
        self.running = False
        self._beep()
        self._flash()

        if self.on_break:
            # Break over → back to work
            self.on_break = False
            self.current_sec = self.work_sec
            self.total_sec = self.work_sec
        else:
            # Work session completed
            self.pomos += 1
            self.on_break = True
            if self.pomos % POMODOROS_BEFORE_LONG == 0:
                self.current_sec = self.long_break_sec
                self.total_sec = self.long_break_sec
            else:
                self.current_sec = self.short_break_sec
                self.total_sec = self.short_break_sec

        self._refresh()
        self.lbl_status.configure(text="时间到！", fg="#E74C3C")

    # ── Notifications ───────────────────────────────────────
    def _beep(self):
        """Play system notification sound."""
        if winsound:
            winsound.MessageBeep(winsound.MB_ICONEXCLAMATION)
        else:
            self.bell()

    def _flash(self):
        """Brief background flash to grab attention."""
        colors = [ACCENT_WORK, BG, ACCENT_WORK, BG]
        for i, c in enumerate(colors):
            self.after(i * 200, lambda c=c: self.configure(bg=c))
        self.after(len(colors) * 200, lambda: self.configure(bg=BG))


# ── Helpers ─────────────────────────────────────────────────
def _btn(parent, text, cmd, color):
    """Create a flat, hover-sensitive button."""
    b = tk.Button(
        parent, text=text, command=cmd,
        font=FONT_BODY, bg=color, fg=FG,
        activebackground=color, activeforeground=FG,
        relief=tk.FLAT, padx=18, pady=7,
        borderwidth=0, cursor="hand2",
    )
    darker = _darken(color)
    b.bind("<Enter>", lambda e, b=b, d=darker: b.configure(bg=d))
    b.bind("<Leave>", lambda e, b=b, c=color: b.configure(bg=c))
    return b


def _darken(hex_color, factor=0.75):
    h = hex_color.lstrip("#")
    r, g, b = int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)
    return f"#{int(r*factor):02x}{int(g*factor):02x}{int(b*factor):02x}"


if __name__ == "__main__":
    PomodoroApp().mainloop()
