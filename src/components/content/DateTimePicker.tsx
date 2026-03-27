"use client";

import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";

type Props = {
  value: string; // ISO datetime string fragment "YYYY-MM-DDTHH:mm"
  onChange: (value: string) => void;
  placeholder?: string;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

export default function DateTimePicker({ value, onChange, placeholder = "Pick date & time" }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Parse current value
  const parsed = value ? new Date(value) : null;
  const [viewYear, setViewYear] = useState(parsed?.getFullYear() ?? new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(parsed?.getMonth() ?? new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState<Date | null>(parsed);
  const [hour, setHour] = useState(parsed ? parsed.getHours() % 12 || 12 : 10);
  const [minute, setMinute] = useState(parsed ? parsed.getMinutes() : 0);
  const [ampm, setAmpm] = useState<"AM" | "PM">(parsed && parsed.getHours() >= 12 ? "PM" : "AM");

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Build calendar grid
  const firstDay = new Date(viewYear, viewMonth, 1);
  const startDay = firstDay.getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const today = new Date();

  const prevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear(viewYear - 1); }
    else setViewMonth(viewMonth - 1);
  };
  const nextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear(viewYear + 1); }
    else setViewMonth(viewMonth + 1);
  };

  const selectDay = (day: number) => {
    const d = new Date(viewYear, viewMonth, day);
    setSelectedDate(d);
    emitChange(d, hour, minute, ampm);
  };

  const emitChange = (date: Date | null, h: number, m: number, ap: "AM" | "PM") => {
    if (!date) return;
    const hours24 = ap === "AM" ? (h === 12 ? 0 : h) : (h === 12 ? 12 : h + 12);
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours24, m);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}T${String(hours24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    onChange(iso);
  };

  const updateHour = (h: number) => {
    setHour(h);
    emitChange(selectedDate, h, minute, ampm);
  };
  const updateMinute = (m: number) => {
    setMinute(m);
    emitChange(selectedDate, hour, m, ampm);
  };
  const toggleAmpm = () => {
    const next = ampm === "AM" ? "PM" : "AM";
    setAmpm(next);
    emitChange(selectedDate, hour, minute, next);
  };

  const formattedDisplay = parsed
    ? parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
      " at " +
      parsed.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })
    : placeholder;

  const clear = (e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedDate(null);
    onChange("");
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      {/* Trigger */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex items-center gap-2 px-3 py-2 rounded-xl border text-xs transition-all text-left w-full",
          parsed
            ? "border-[rgba(255,255,255,0.20)] bg-[rgba(255,255,255,0.06)] text-white"
            : "border-[rgba(255,255,255,0.15)] bg-[rgba(255,255,255,0.04)] text-[rgba(255,255,255,0.85)]",
        )}
      >
        <Calendar className="w-3.5 h-3.5 shrink-0 text-[rgba(255,255,255,0.7)]" />
        <span className="flex-1 truncate">{formattedDisplay}</span>
        {parsed && (
          <button onClick={clear} className="p-0.5 rounded hover:bg-white/10 text-[rgba(255,255,255,0.3)] hover:text-white/60">
            <X className="w-3 h-3" />
          </button>
        )}
      </button>

      {/* Dropdown */}
      {open && (
        <div className="absolute left-0 bottom-full mb-2 z-50 w-[280px] bg-[#1a1a1a] border border-[rgba(255,255,255,0.1)] rounded-2xl shadow-[0_24px_80px_rgba(0,0,0,0.8)] overflow-hidden">
          {/* Month nav */}
          <div className="flex items-center justify-between px-4 pt-4 pb-2">
            <button onClick={prevMonth} className="p-1 rounded-lg hover:bg-white/5 text-[rgba(255,255,255,0.4)] hover:text-white transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-heading font-semibold text-white">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button onClick={nextMonth} className="p-1 rounded-lg hover:bg-white/5 text-[rgba(255,255,255,0.4)] hover:text-white transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 px-3">
            {DAYS.map((d) => (
              <div key={d} className="text-center text-[10px] font-medium text-[rgba(255,255,255,0.6)] py-1.5">{d}</div>
            ))}
          </div>

          {/* Day grid */}
          <div className="grid grid-cols-7 px-3 pb-3">
            {Array.from({ length: startDay }).map((_, i) => (
              <div key={`e-${i}`} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const day = i + 1;
              const isToday = today.getFullYear() === viewYear && today.getMonth() === viewMonth && today.getDate() === day;
              const isSelected = selectedDate?.getFullYear() === viewYear && selectedDate?.getMonth() === viewMonth && selectedDate?.getDate() === day;

              return (
                <button
                  key={day}
                  onClick={() => selectDay(day)}
                  className={cn(
                    "w-8 h-8 mx-auto flex items-center justify-center rounded-lg text-xs font-medium transition-all",
                    isSelected
                      ? "bg-[#DA4E24] text-white"
                      : isToday
                        ? "text-[#DA4E24] bg-[#DA4E24]/10"
                        : "text-[rgba(255,255,255,0.8)] hover:bg-[rgba(255,255,255,0.06)] hover:text-white",
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Time selector */}
          <div className="border-t border-[rgba(255,255,255,0.08)] px-4 py-3 flex items-center gap-3">
            <Clock className="w-3.5 h-3.5 text-[rgba(255,255,255,0.3)] shrink-0" />
            <div className="flex items-center gap-1">
              <select
                value={hour}
                onChange={(e) => updateHour(parseInt(e.target.value))}
                className="bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#DA4E24]/50 [color-scheme:dark] appearance-none text-center w-12"
              >
                {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => (
                  <option key={h} value={h}>{String(h).padStart(2, "0")}</option>
                ))}
              </select>
              <span className="text-white/30 text-xs">:</span>
              <select
                value={minute}
                onChange={(e) => updateMinute(parseInt(e.target.value))}
                className="bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-[#DA4E24]/50 [color-scheme:dark] appearance-none text-center w-12"
              >
                {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map((m) => (
                  <option key={m} value={m}>{String(m).padStart(2, "0")}</option>
                ))}
              </select>
              <button
                onClick={toggleAmpm}
                className="px-2.5 py-1.5 rounded-lg bg-[rgba(255,255,255,0.06)] border border-[rgba(255,255,255,0.08)] text-xs text-white font-medium hover:bg-[rgba(255,255,255,0.1)] transition-colors"
              >
                {ampm}
              </button>
            </div>
          </div>

          {/* Footer */}
          <div className="border-t border-[rgba(255,255,255,0.08)] px-4 py-2.5 flex items-center justify-between">
            <button
              onClick={() => {
                const now = new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                selectDay(now.getDate());
              }}
              className="text-[11px] text-[#DA4E24] hover:text-[#E8622C] transition-colors font-medium"
            >
              Today
            </button>
            <button
              onClick={() => setOpen(false)}
              className="px-3 py-1 rounded-lg text-[11px] bg-[rgba(255,255,255,0.06)] text-white hover:bg-[rgba(255,255,255,0.1)] transition-colors font-medium"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
