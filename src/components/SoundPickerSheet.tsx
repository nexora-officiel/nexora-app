import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Search,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { SoundTrack } from '../types/nexora';
import { apiFetch, getAuthToken } from '../utils/apiClient';
import { useBackHandler } from '../utils/backNavigation';

interface SoundPickerSheetProps {
  open: boolean;
  selectedSoundId?: string;
  selectedSoundTitle?: string;
  currentUserHandle?: string;
  onSelectSound: (sound: SoundTrack) => void;
  onClearSound?: () => void;
  onClose: () => void;
}

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const LICENSE_LABELS: Record<SoundTrack['license'], string> = {
  original: 'Son original',
  cc: 'Libre de droits (CC)',
  licensed: 'Usage autorisé',
};

export function SoundPickerSheet({
  open,
  selectedSoundId,
  selectedSoundTitle,
  currentUserHandle,
  onSelectSound,
  onClearSound,
  onClose,
}: SoundPickerSheetProps) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<'all' | 'library' | 'video'>('all');
  const [sounds, setSounds] = useState<SoundTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Real audio upload state
  const [uploadPanelOpen, setUploadPanelOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadLicense, setUploadLicense] = useState<SoundTrack['license']>('original');
  const [uploading, setUploading] = useState(false);

  // Real mic recording state inside Sound Picker
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);

  useBackHandler(open, onClose);

  const stopPreview = () => {
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {}
    }
    setPlayingId(null);
  };

  const stopMicRecording = (discard = false) => {
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      if (discard) {
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onstop = null;
      }
      try {
        recorderRef.current.stop();
      } catch {}
    }
    if (recStreamRef.current) {
      recStreamRef.current.getTracks().forEach((t) => t.stop());
      recStreamRef.current = null;
    }
    setRecording(false);
  };

  useEffect(() => {
    if (!open) {
      stopPreview();
      stopMicRecording(true);
      setUploadPanelOpen(false);
      setErrorMsg('');
    }
  }, [open]);

  useEffect(() => {
    return () => {
      stopPreview();
      stopMicRecording(true);
    };
  }, []);

  const fetchSounds = async (qVal: string, srcVal: 'all' | 'library' | 'video') => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (qVal.trim()) params.set('q', qVal.trim());
      if (srcVal !== 'all') params.set('source', srcVal);
      const res = await apiFetch(`/api/sounds?${params.toString()}`);
      if (!res.ok) {
        setSounds([]);
        return;
      }
      const data = (await res.json()) as { sounds?: SoundTrack[] };
      setSounds(Array.isArray(data.sounds) ? data.sounds : []);
    } catch {
      setErrorMsg('Impossible de charger les sons.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => {
      void fetchSounds(query, source);
    }, 180);
    return () => window.clearTimeout(t);
  }, [open, query, source]);

  const togglePlaySound = (sound: SoundTrack) => {
    if (playingId === sound.id) {
      stopPreview();
      return;
    }
    stopPreview();
    const audio = audioRef.current || new Audio();
    audioRef.current = audio;
    audio.src = sound.audioUrl;
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => {
      setPlayingId(null);
      setErrorMsg('Piste audio indisponible pour cette vidéo.');
    };
    setPlayingId(sound.id);
    void audio.play().catch(() => {
      setPlayingId(null);
      setErrorMsg('Lecture audio impossible.');
    });
  };

  const uploadAudioBlob = async (blob: Blob, titleFallback: string) => {
    if (!getAuthToken()) {
      setErrorMsg('Connectez-vous pour importer un son.');
      return;
    }
    setUploading(true);
    setErrorMsg('');
    try {
      const title = (uploadTitle.trim() || titleFallback).slice(0, 80);
      const params = new URLSearchParams({
        title,
        license: uploadLicense,
      });
      const res = await apiFetch(`/api/sounds/upload?${params.toString()}`, {
        method: 'POST',
        headers: { 'Content-Type': blob.type || 'audio/webm' },
        body: blob,
      });
      const data = (await res.json().catch(() => ({}))) as { sound?: SoundTrack; error?: string };
      if (!res.ok || !data.sound) {
        setErrorMsg(data.error || "Échec de l'import audio.");
        return;
      }
      setUploadTitle('');
      setUploadPanelOpen(false);
      setSounds((prev) => [data.sound!, ...prev]);
      onSelectSound(data.sound);
      stopPreview();
      onClose();
    } catch {
      setErrorMsg("Erreur réseau pendant l'import audio.");
    } finally {
      setUploading(false);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Fichier audio trop lourd (max 15 Mo).');
      return;
    }
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    void uploadAudioBlob(file, cleanName || 'Son importé');
  };

  const handleStartMicRecord = async () => {
    if (!getAuthToken()) {
      setErrorMsg('Connectez-vous pour enregistrer un son.');
      return;
    }
    setErrorMsg('');
    stopPreview();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recStreamRef.current = stream;
      recChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 200) {
          void uploadAudioBlob(blob, 'Enregistrement original');
        }
      };
      recorder.start(250);
      setRecording(true);
      setRecordSec(0);
      recTimerRef.current = window.setInterval(() => {
        setRecordSec((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg("Accès au microphone refusé. Autorisez le micro dans votre navigateur.");
    }
  };

  const handleDeleteSound = async (soundId: string) => {
    try {
      const res = await apiFetch(`/api/sounds/${encodeURIComponent(soundId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (playingId === soundId) stopPreview();
        setSounds((prev) => prev.filter((s) => s.id !== soundId));
      }
    } catch {}
  };

  if (!open) return null;

  const normHandle = (currentUserHandle || '').trim().toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={() => {
        stopPreview();
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] bg-[#0b0b0f] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden text-white animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle on mobile */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5" />

        {/* Header */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/10">
          <h3 className="font-display font-bold text-base">Sons et musiques</h3>
          <div className="flex items-center gap-2">
            {onClearSound && selectedSoundId && (
              <button
                type="button"
                onClick={() => {
                  onClearSound();
                  stopPreview();
                  onClose();
                }}
                className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
              >
                Retirer
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopPreview();
                onClose();
              }}
              aria-label="Fermer"
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search + Filter */}
        <div className="p-4 pb-3 space-y-3 border-b border-white/10">
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un son, artiste ou créateur..."
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-white/10 border border-white/10 text-sm text-white placeholder:text-neutral-400 focus:outline-none focus:border-[#FE2C55]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Effacer"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-white/5 flex-1">
              {(
                [
                  { id: 'all', label: 'Tous' },
                  { id: 'library', label: 'Bibliothèque' },
                  { id: 'video', label: 'Vidéos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSource(tab.id)}
                  className={`flex-1 h-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    source === tab.id ? 'bg-white text-black' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setUploadPanelOpen((v) => !v)}
              className="h-10 px-3 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          {/* Real Audio Import & Mic Record Panel */}
          {uploadPanelOpen && (
            <div className="p-3 rounded-2xl bg-neutral-900 border border-white/10 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Titre du son (ex: Afro beat studio)"
                  maxLength={80}
                  className="h-10 px-3 rounded-xl bg-black border border-white/15 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#FE2C55]"
                />
                <select
                  value={uploadLicense}
                  onChange={(e) => setUploadLicense(e.target.value as SoundTrack['license'])}
                  className="h-10 px-3 rounded-xl bg-black border border-white/15 text-xs text-white focus:outline-none focus:border-[#FE2C55]"
                >
                  <option value="original">Son original</option>
                  <option value="cc">Libre de droits (CC)</option>
                  <option value="licensed">Usage autorisé</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="h-10 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer">
                  {uploading ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#25F4EE]" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span>Importer MP3 / WAV</span>
                  <input
                    type="file"
                    accept="audio/*,.mp3,.m4a,.wav,.ogg,.aac"
                    disabled={uploading || recording}
                    onChange={handleFileImport}
                    className="hidden"
                  />
                </label>

                {recording ? (
                  <button
                    type="button"
                    onClick={() => stopMicRecording(false)}
                    className="h-10 rounded-xl bg-[#FE2C55] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer tabular-nums"
                  >
                    <Square className="w-3.5 h-3.5 fill-white" />
                    <span>Arrêter ({fmtDur(recordSec)})</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleStartMicRecord()}
                    className="h-10 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Mic className="w-4 h-4 text-[#FE2C55]" />
                    <span>Enregistrer un son</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs font-medium text-[#FE2C55] px-1">{errorMsg}</p>
          )}
        </div>

        {/* Real Sounds List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-neutral-400">
              <Loader2 className="w-6 h-6 animate-spin text-[#FE2C55]" />
              <span className="text-xs">Chargement des sons…</span>
            </div>
          ) : sounds.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2.5">
              <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center mx-auto">
                <Music className="w-6 h-6 text-[#FE2C55]" />
              </div>
              <p className="text-sm font-semibold text-white">
                {query.trim()
                  ? 'Aucun son trouvé'
                  : 'Aucun son disponible pour le moment'}
              </p>
              <p className="text-xs text-neutral-400 max-w-xs mx-auto leading-relaxed">
                Importez un fichier audio autorisé (MP3, M4A, WAV) ou enregistrez votre propre son pour l’utiliser dans vos vidéos.
              </p>
              <button
                type="button"
                onClick={() => setUploadPanelOpen(true)}
                className="mt-1 h-10 px-4 rounded-xl bg-[#FE2C55] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importer ou enregistrer un son</span>
              </button>
            </div>
          ) : (
            sounds.map((sound) => {
              const isPlaying = playingId === sound.id;
              const isSelected =
                sound.id === selectedSoundId ||
                (!selectedSoundId &&
                  selectedSoundTitle &&
                  sound.title === selectedSoundTitle);
              const canDelete =
                sound.source === 'library' &&
                normHandle &&
                sound.authorHandle.toLowerCase() === normHandle;

              return (
                <div
                  key={sound.id}
                  className={`p-2.5 rounded-2xl flex items-center gap-3 transition-colors ${
                    isSelected
                      ? 'bg-[#FE2C55]/15 border border-[#FE2C55]/45'
                      : 'hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePlaySound(sound)}
                    aria-label={isPlaying ? 'Pause' : 'Écouter'}
                    className="w-12 h-12 rounded-xl bg-neutral-900 border border-white/15 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                  >
                    {isPlaying ? (
                      <Pause className="w-5 h-5 text-[#FE2C55] fill-[#FE2C55]" />
                    ) : (
                      <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                    )}
                  </button>

                  <div
                    className="flex-1 min-w-0 cursor-pointer"
                    onClick={() => togglePlaySound(sound)}
                  >
                    <p className="text-[13.5px] font-semibold text-white truncate">
                      {sound.title}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-neutral-400 truncate mt-0.5">
                      {sound.source === 'video' ? (
                        <Video className="w-3 h-3 shrink-0" />
                      ) : (
                        <Music className="w-3 h-3 shrink-0" />
                      )}
                      <span className="truncate">{sound.artist}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{fmtDur(sound.durationSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{LICENSE_LABELS[sound.license]}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteSound(sound.id)}
                        aria-label="Supprimer ce son"
                        className="w-8 h-8 rounded-lg hover:bg-white/10 text-neutral-400 hover:text-[#FE2C55] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        stopPreview();
                        onSelectSound(sound);
                        onClose();
                      }}
                      className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-white text-black'
                          : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                      <span>{isSelected ? 'Choisi' : 'Utiliser'}</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
