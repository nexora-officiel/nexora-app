import React, { useEffect, useState } from 'react';
import { ArrowLeft, Bell, Calendar, Plus, Trash2, X } from 'lucide-react';
import { useBackHandler } from '../utils/backNavigation';

export interface LiveEventItem {
  id: string;
  title: string;
  dateTime: string;
  description: string;
  registered: boolean;
  createdAt: number;
}

interface LiveEventsModalProps {
  open: boolean;
  userHandle: string;
  onClose: () => void;
  onStartLiveNow?: () => void;
}

export function LiveEventsModal({
  open,
  userHandle,
  onClose,
  onStartLiveNow,
}: LiveEventsModalProps) {
  const storageKey = `nexora_live_events_${userHandle.toLowerCase()}`;
  const [tab, setTab] = useState<'created' | 'registered'>('created');
  const [events, setEvents] = useState<LiveEventItem[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [description, setDescription] = useState('');

  useBackHandler(createOpen, () => setCreateOpen(false));
  useBackHandler(open && !createOpen, onClose);

  useEffect(() => {
    if (!open) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? (JSON.parse(raw) as LiveEventItem[]) : [];
      setEvents(Array.isArray(parsed) ? parsed : []);
    } catch {
      setEvents([]);
    }
  }, [open, storageKey]);

  const persist = (next: LiveEventItem[]) => {
    setEvents(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !dateTime) return;
    const item: LiveEventItem = {
      id: `evt-${Date.now()}`,
      title: cleanTitle.slice(0, 80),
      dateTime,
      description: description.trim().slice(0, 220),
      registered: true,
      createdAt: Date.now(),
    };
    persist([item, ...events]);
    setTitle('');
    setDateTime('');
    setDescription('');
    setCreateOpen(false);
    setTab('created');
  };

  const formatEventDate = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString('fr-FR', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  if (!open) return null;

  const displayed = tab === 'created' ? events : events.filter((ev) => ev.registered);

  return (
    <div className="fixed inset-0 z-[60] bg-white text-neutral-950 flex flex-col">
      {/* Header matching Video 2 (0:16) */}
      <header className="shrink-0 h-14 px-3 pt-[env(safe-area-inset-top)] flex items-center justify-between border-b border-neutral-100">
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour"
          className="w-10 h-10 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-6 h-6 text-neutral-950" />
        </button>
        <h2 className="font-display font-bold text-[17px] text-neutral-950">
          Événements LIVE
        </h2>
        <div className="w-10" aria-hidden="true" />
      </header>

      {/* Tabs: Créés | Inscrit(e) */}
      <div className="shrink-0 grid grid-cols-2 border-b border-neutral-100">
        <button
          type="button"
          onClick={() => setTab('created')}
          className={`py-3 text-[14.5px] font-bold border-b-2 transition-colors cursor-pointer ${
            tab === 'created'
              ? 'border-neutral-950 text-neutral-950'
              : 'border-transparent text-neutral-400'
          }`}
        >
          Créés
        </button>
        <button
          type="button"
          onClick={() => setTab('registered')}
          className={`py-3 text-[14.5px] font-bold border-b-2 transition-colors cursor-pointer ${
            tab === 'registered'
              ? 'border-neutral-950 text-neutral-950'
              : 'border-transparent text-neutral-400'
          }`}
        >
          Inscrit(e)
        </button>
      </div>

      {/* Events list */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {displayed.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Calendar className="w-11 h-11 text-neutral-300 mx-auto" strokeWidth={1.6} />
            <p className="font-display font-bold text-base text-neutral-900">
              {tab === 'created'
                ? 'Aucun événement LIVE programmé'
                : 'Aucune inscription pour le moment'}
            </p>
            <p className="text-xs text-neutral-500 max-w-xs mx-auto">
              Programme ton prochain direct pour prévenir tes abonnés à l&apos;avance.
            </p>
          </div>
        ) : (
          displayed.map((ev) => (
            <div
              key={ev.id}
              className="p-4 rounded-2xl border border-neutral-200 bg-white flex items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="text-xs font-semibold text-neutral-500">
                  {formatEventDate(ev.dateTime)}
                </div>
                <div className="font-display font-bold text-[15px] text-neutral-950">
                  {ev.title}
                </div>
                {ev.description && (
                  <p className="text-xs text-neutral-600 leading-snug">{ev.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    persist(
                      events.map((item) =>
                        item.id === ev.id
                          ? { ...item, registered: !item.registered }
                          : item
                      )
                    )
                  }
                  title={ev.registered ? 'Rappel activé' : 'Activer le rappel'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                    ev.registered
                      ? 'bg-[#FE2C55]/10 text-[#FE2C55]'
                      : 'bg-neutral-100 text-neutral-600'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => persist(events.filter((item) => item.id !== ev.id))}
                  aria-label="Supprimer l'événement"
                  className="w-9 h-9 rounded-full bg-neutral-100 hover:bg-rose-50 text-neutral-500 hover:text-[#FE2C55] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Bottom Sticky Pink Action Button: Créer un événement */}
      <div className="shrink-0 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] border-t border-neutral-100 bg-white space-y-2">
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="w-full h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white font-bold text-[15px] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-5 h-5" />
          <span>Créer un événement</span>
        </button>
        {onStartLiveNow && (
          <button
            type="button"
            onClick={() => {
              onClose();
              onStartLiveNow();
            }}
            className="w-full h-10 rounded-xl bg-[#F1F1F2] hover:bg-neutral-200 text-neutral-950 font-semibold text-xs cursor-pointer"
          >
            Passer en LIVE maintenant
          </button>
        )}
      </div>

      {/* Create Event Modal */}
      {createOpen && (
        <div
          onClick={() => setCreateOpen(false)}
          className="fixed inset-0 z-[70] bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreate}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Nouvel événement LIVE</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Titre du LIVE
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Bienvenue dans mon LIVE"
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#FE2C55]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Date et heure
              </label>
              <input
                type="datetime-local"
                required
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#FE2C55]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Description (optionnel)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Dis à ta communauté de quoi tu vas parler..."
                className="w-full p-3 rounded-xl border border-neutral-300 text-sm focus:outline-none focus:border-[#FE2C55]"
              />
            </div>
            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white font-bold text-sm cursor-pointer"
            >
              Programmer l&apos;événement
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
