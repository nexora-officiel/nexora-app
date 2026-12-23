import React, { useEffect, useMemo, useRef } from 'react';

const ITEM_HEIGHT = 52;

const MONTHS_SHORT_FR = [
  { value: '01', label: 'Janv.' },
  { value: '02', label: 'Févr.' },
  { value: '03', label: 'Mars' },
  { value: '04', label: 'Avr.' },
  { value: '05', label: 'Mai' },
  { value: '06', label: 'Juin' },
  { value: '07', label: 'Juil.' },
  { value: '08', label: 'Août' },
  { value: '09', label: 'Sept.' },
  { value: '10', label: 'Oct.' },
  { value: '11', label: 'Nov.' },
  { value: '12', label: 'Déc.' },
];

interface WheelColumnProps {
  ariaLabel: string;
  options: Array<{ value: string; label: string }>;
  selectedValue: string;
  onSelect: (value: string, fromUser: boolean) => void;
}

function WheelColumn({
  ariaLabel,
  options,
  selectedValue,
  onSelect,
}: WheelColumnProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const debounceRef = useRef<number | null>(null);
  const programmaticScrollRef = useRef(false);
  const mountedRef = useRef(false);

  const selectedIndex = useMemo(() => {
    const idx = options.findIndex((o) => o.value === selectedValue);
    return idx >= 0 ? idx : 0;
  }, [options, selectedValue]);

  // Keep scroll position aligned when value changes externally or on mount
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const targetTop = selectedIndex * ITEM_HEIGHT;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      programmaticScrollRef.current = true;
      el.scrollTo({
        top: targetTop,
        behavior: mountedRef.current ? 'smooth' : 'auto',
      });
      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 280);
    }
    mountedRef.current = true;
  }, [selectedIndex]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el || programmaticScrollRef.current) return;
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      const idx = Math.max(
        0,
        Math.min(options.length - 1, Math.round(el.scrollTop / ITEM_HEIGHT))
      );
      const next = options[idx];
      if (next && next.value !== selectedValue) {
        onSelect(next.value, true);
      }
      // Gently snap exact center if slightly off
      const exactTop = idx * ITEM_HEIGHT;
      if (Math.abs(el.scrollTop - exactTop) > 1) {
        programmaticScrollRef.current = true;
        el.scrollTo({ top: exactTop, behavior: 'smooth' });
        window.setTimeout(() => {
          programmaticScrollRef.current = false;
        }, 200);
      }
    }, 90);
  };

  const handleOptionClick = (idx: number, value: string) => {
    const el = scrollerRef.current;
    if (el) {
      programmaticScrollRef.current = true;
      el.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
      window.setTimeout(() => {
        programmaticScrollRef.current = false;
      }, 280);
    }
    onSelect(value, true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown' && selectedIndex < options.length - 1) {
      e.preventDefault();
      handleOptionClick(selectedIndex + 1, options[selectedIndex + 1].value);
    } else if (e.key === 'ArrowUp' && selectedIndex > 0) {
      e.preventDefault();
      handleOptionClick(selectedIndex - 1, options[selectedIndex - 1].value);
    }
  };

  return (
    <div className="relative h-[156px] w-full select-none">
      {/* Framing divider lines around the middle active row */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-[52px] h-[52px] border-y border-neutral-300 z-10"
      />

      <div
        ref={scrollerRef}
        role="listbox"
        tabIndex={0}
        aria-label={ariaLabel}
        onScroll={handleScroll}
        onKeyDown={handleKeyDown}
        className="h-full overflow-y-auto snap-y snap-mandatory focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        style={{ paddingTop: ITEM_HEIGHT, paddingBottom: ITEM_HEIGHT }}
      >
        {options.map((opt, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              onClick={() => handleOptionClick(idx, opt.value)}
              className={`w-full h-[52px] snap-center flex items-center justify-center transition-colors cursor-pointer ${
                isSelected
                  ? 'text-[22px] font-medium text-[#161823]'
                  : 'text-[20px] font-normal text-neutral-400/75 hover:text-neutral-600'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface BirthdayWheelPickerProps {
  day: string;
  month: string;
  year: string;
  onChange: (next: { day: string; month: string; year: string }) => void;
}

export function BirthdayWheelPicker({
  day,
  month,
  year,
  onChange,
}: BirthdayWheelPickerProps) {
  const maxYear = new Date().getFullYear() + 1;

  const years = useMemo(() => {
    const items: Array<{ value: string; label: string }> = [];
    for (let y = 1945; y <= maxYear; y += 1) {
      items.push({ value: String(y), label: String(y) });
    }
    return items;
  }, [maxYear]);

  const maxDayInMonth = useMemo(() => {
    const y = Number(year) || 2000;
    const m = Number(month) || 1;
    return new Date(y, m, 0).getDate();
  }, [year, month]);

  const days = useMemo(() => {
    const items: Array<{ value: string; label: string }> = [];
    for (let d = 1; d <= maxDayInMonth; d += 1) {
      const val = String(d).padStart(2, '0');
      items.push({ value: val, label: String(d) });
    }
    return items;
  }, [maxDayInMonth]);

  const handleSelectDay = (nextDay: string) => {
    onChange({ day: nextDay, month, year });
  };

  const handleSelectMonth = (nextMonth: string) => {
    const y = Number(year) || 2000;
    const m = Number(nextMonth) || 1;
    const maxD = new Date(y, m, 0).getDate();
    const clampedDay = String(Math.min(Number(day) || 1, maxD)).padStart(2, '0');
    onChange({ day: clampedDay, month: nextMonth, year });
  };

  const handleSelectYear = (nextYear: string) => {
    const y = Number(nextYear) || 2000;
    const m = Number(month) || 1;
    const maxD = new Date(y, m, 0).getDate();
    const clampedDay = String(Math.min(Number(day) || 1, maxD)).padStart(2, '0');
    onChange({ day: clampedDay, month, year: nextYear });
  };

  return (
    <div className="w-full max-w-[330px] mx-auto grid grid-cols-3 gap-6">
      <WheelColumn
        ariaLabel="Jour de naissance"
        options={days}
        selectedValue={day}
        onSelect={handleSelectDay}
      />
      <WheelColumn
        ariaLabel="Mois de naissance"
        options={MONTHS_SHORT_FR}
        selectedValue={month}
        onSelect={handleSelectMonth}
      />
      <WheelColumn
        ariaLabel="Année de naissance"
        options={years}
        selectedValue={year}
        onSelect={handleSelectYear}
      />
    </div>
  );
}

export function BirthdayCakeIllustration() {
  return (
    <svg
      viewBox="0 0 112 96"
      className="w-[96px] h-[82px] shrink-0"
      aria-hidden="true"
    >
      {/* Sparkles in NEXORA coral/pink */}
      <g fill="#FE2C55">
        <path d="M18 22l2.1 5.4L25.5 29.5l-5.4 2.1L18 37l-2.1-5.4-5.4-2.1 5.4-2.1L18 22Z" />
        <path d="M93 29l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8L93 29Z" />
        <path d="M40 12l1.2 2.8 2.8 1.2-2.8 1.2L40 20l-1.2-2.8L36 16l2.8-1.2L40 12Z" />
        <path d="M77 10l1.1 2.4 2.4 1.1-2.4 1.1L77 17l-1.1-2.4-2.4-1.1 2.4-1.1L77 10Z" />
      </g>

      {/* Candle Flame */}
      <path
        d="M56 14c4.5 5.2 7.5 9.8 7.5 13.7a7.5 7.5 0 0 1-15 0c0-3.9 3-8.5 7.5-13.7Z"
        fill="#FE2C55"
      />
      <path
        d="M56 20c2.2 2.6 3.5 4.8 3.5 6.8a3.5 3.5 0 0 1-7 0c0-2 1.3-4.2 3.5-6.8Z"
        fill="#FFB020"
      />

      {/* Candle */}
      <rect
        x="51.5"
        y="37"
        width="9"
        height="13"
        rx="2.5"
        fill="#FFFFFF"
        stroke="#1F2329"
        strokeWidth="3.5"
      />

      {/* Cake Base */}
      <rect
        x="24"
        y="50"
        width="64"
        height="28"
        rx="5"
        fill="#FFFFFF"
        stroke="#1F2329"
        strokeWidth="3.5"
      />

      {/* Frosting wave in NEXORA Cyan */}
      <path
        d="M25.8 55c0-2 1.6-3.4 3.6-3.4h53.2c2 0 3.6 1.4 3.6 3.4v6.2c0 1.4-1.4 2.6-3.1 2.6-2.5 0-3.7-2.6-6.2-2.6s-3.7 2.6-6.3 2.6-3.7-2.6-6.2-2.6-3.7 2.6-6.3 2.6-3.7-2.6-6.2-2.6-3.7 2.6-6.3 2.6-3.7-2.6-6.2-2.6-3.7 2.6-6.3 2.6c-1.7 0-3.1-1.2-3.1-2.6V55Z"
        fill="#20D5EC"
      />

      {/* Crisp frosting outline */}
      <path
        d="M25 63.5c2.6 0 3.8-2.6 6.4-2.6s3.8 2.6 6.3 2.6 3.8-2.6 6.3-2.6 3.8 2.6 6.3 2.6 3.8-2.6 6.3-2.6 3.8 2.6 6.3 2.6 3.8-2.6 6.3-2.6 3.8 2.6 6.3 2.6 3.8-2.6 6.3-2.6 3.8 2.6 6.2 2.6"
        fill="none"
        stroke="#1F2329"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Cake plate */}
      <rect
        x="16"
        y="78"
        width="80"
        height="8"
        rx="4"
        fill="#FFFFFF"
        stroke="#1F2329"
        strokeWidth="3.5"
      />
    </svg>
  );
}
