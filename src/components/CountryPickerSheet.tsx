import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Search, X } from 'lucide-react';
import { EligibleCountryCode } from '../types/nexora';
import { ALL_COUNTRIES, ELIGIBLE_COUNTRIES, isMonetizationEligibleCountry } from '../data/countriesAndPayments';
import { useBackHandler } from '../utils/backNavigation';

interface CountryPickerSheetProps {
  open: boolean;
  selectedCode: EligibleCountryCode;
  onSelect: (code: EligibleCountryCode) => void;
  onClose: () => void;
}

const COLLATOR_FR = new Intl.Collator('fr', { sensitivity: 'base' });

export function CountryPickerSheet({
  open,
  selectedCode,
  onSelect,
  onClose,
}: CountryPickerSheetProps) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'monetized'>('all');
  const listRef = useRef<HTMLDivElement | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useBackHandler(open, onClose);

  const selectedCountry = useMemo(
    () => ALL_COUNTRIES.find((c) => c.code === selectedCode),
    [selectedCode]
  );

  const sourceList = filterMode === 'monetized' ? ELIGIBLE_COUNTRIES : ALL_COUNTRIES;

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...sourceList].sort((a, b) =>
      COLLATOR_FR.compare(a.name, b.name)
    );
    const filtered = q
      ? sorted.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.code.toLowerCase().includes(q) ||
            c.dialCode.includes(q)
        )
      : sorted;

    const groups: Array<{ letter: string; items: typeof ALL_COUNTRIES }> = [];
    for (const country of filtered) {
      const firstLetter = country.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .charAt(0)
        .toUpperCase();
      const existing = groups.find((g) => g.letter === firstLetter);
      if (existing) {
        existing.items.push(country);
      } else {
        groups.push({ letter: firstLetter, items: [country] });
      }
    }
    return groups;
  }, [query, sourceList]);

  const letters = useMemo(() => grouped.map((g) => g.letter), [grouped]);

  if (!open) return null;

  const jumpToLetter = (letter: string) => {
    const node = sectionRefs.current[letter];
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-white text-neutral-950 flex flex-col">
      {/* Header matching screenshot */}
      <header className="shrink-0 h-14 px-4 pt-[env(safe-area-inset-top)] border-b border-neutral-100 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setQuery('');
            onClose();
          }}
          aria-label="Retour"
          className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6 text-neutral-950" />
        </button>
        <h2 className="font-display font-bold text-[17px] text-neutral-950 text-center truncate">
          Choisis le pays ou la région
        </h2>
        <div className="w-10" aria-hidden="true" />
      </header>

      {/* Search bar + filter */}
      <div className="shrink-0 px-4 py-3 bg-white space-y-2.5 border-b border-neutral-100">
        <div className="h-11 px-3.5 rounded-lg bg-[#F1F1F2] flex items-center gap-2.5">
          <Search className="w-4.5 h-4.5 text-neutral-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un pays ou indicatif (+225, +33...)"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer"
              className="w-6 h-6 rounded-full bg-neutral-300 text-neutral-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-neutral-950 text-white'
                : 'bg-[#F1F1F2] text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            Tous les pays ({ALL_COUNTRIES.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('monetized')}
            className={`h-8 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              filterMode === 'monetized'
                ? 'bg-[#FE2C55] text-white'
                : 'bg-[#F1F1F2] text-neutral-700 hover:bg-neutral-200'
            }`}
          >
            Monétisation ({ELIGIBLE_COUNTRIES.length})
          </button>
        </div>
      </div>

      {/* Main list + right A-Z rail */}
      <div className="relative flex-1 min-h-0 flex">
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pr-9"
        >
          {/* Selected country pinned at top with pink checkmark */}
          {selectedCountry && !query.trim() && (
            <button
              type="button"
              onClick={() => {
                onSelect(selectedCountry.code);
                onClose();
              }}
              className="w-full py-4 border-b border-neutral-100 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <span className="min-w-0">
                <span className="text-[16px] font-medium text-neutral-950 flex items-center gap-2">
                  <span>{selectedCountry.flag}</span>
                  <span className="truncate">{selectedCountry.name}</span>
                  <span className="text-xs text-neutral-400 font-normal shrink-0">
                    {selectedCountry.dialCode}
                  </span>
                </span>
                <span className="text-[11px] font-medium text-neutral-500 mt-0.5 block">
                  {isMonetizationEligibleCountry(selectedCountry.code)
                    ? 'Monétisation vidéos + Cadeaux LIVE'
                    : 'Gains via LIVE uniquement'}
                </span>
              </span>
              <Check className="w-5 h-5 text-[#FE2C55] stroke-[2.5] shrink-0" />
            </button>
          )}

          {grouped.length === 0 ? (
            <div className="py-12 text-center text-sm text-neutral-500">
              Aucun pays ou région trouvé pour « {query} ».
            </div>
          ) : (
            grouped.map((group) => (
              <div
                key={group.letter}
                ref={(el) => {
                  sectionRefs.current[group.letter] = el;
                }}
              >
                <div className="pt-5 pb-2 text-[14px] font-bold text-neutral-950">
                  {group.letter}
                </div>
                <div>
                  {group.items.map((country) => {
                    const isSelected = country.code === selectedCode;
                    const eligible = isMonetizationEligibleCountry(country.code);
                    return (
                      <button
                        key={country.code}
                        type="button"
                        onClick={() => {
                          onSelect(country.code);
                          setQuery('');
                          onClose();
                        }}
                        className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-neutral-50 rounded-lg cursor-pointer"
                      >
                        <span className="min-w-0">
                          <span className="text-[15px] font-normal text-neutral-950 flex items-center gap-2">
                            <span>{country.flag}</span>
                            <span className="truncate">{country.name}</span>
                            <span className="text-xs text-neutral-400 shrink-0">
                              {country.dialCode}
                            </span>
                          </span>
                          <span
                            className={`text-[11px] mt-0.5 block ${
                              eligible ? 'text-emerald-700 font-medium' : 'text-neutral-400'
                            }`}
                          >
                            {eligible ? 'Monétisation + LIVE' : 'LIVE uniquement'}
                          </span>
                        </span>
                        {isSelected && (
                          <Check className="w-5 h-5 text-[#FE2C55] stroke-[2.5] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Sticky A-Z Jump Rail */}
        {letters.length > 0 && (
          <nav
            aria-label="Index alphabétique"
            className="absolute right-1 top-2 bottom-4 flex flex-col items-center justify-center gap-0.5 select-none z-10"
          >
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => jumpToLetter(letter)}
                className="w-6 h-4 text-[10px] font-semibold text-neutral-500 hover:text-black flex items-center justify-center cursor-pointer"
              >
                {letter}
              </button>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
