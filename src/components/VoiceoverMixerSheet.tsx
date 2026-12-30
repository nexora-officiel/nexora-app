import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { apiFetch, getAuthToken } from '../utils/apiClient';
import { useBackHandler } from '../utils/backNavigation';

interface VoiceoverMixerSheetProps {
  open: boolean;
  hasMusic: boolean;
  musicTitle?: string;
  originalVolume: number;
  musicVolume: number;
  voiceoverVolume: number;
  voiceoverUrl?: string;
  videoDurationSec: number;
  onChangeOriginalVolume: (v: number) => void;
  onChangeMusicVolume: (v: number) => void;
  onChangeVoiceoverVolume: (v: number) => void;
  onChangeVoiceoverUrl: (url: string | undefined) => void;
  onOpenSoundPicker?: () => void;
  onPreviewPlay?: () => void;
  onClose: () => void;
}

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function VoiceoverMixerSheet({
  open,
  hasMusic,
  musicTitle,
  originalVolume,
  musicVolume,
  voiceoverVolume,
  voiceoverUrl,
  videoDurationSec,
  onChangeOriginalVolume,
  onChangeMusicVolume,
  onChangeVoiceoverVolume,
  onChangeVoiceoverUrl,
  onOpenSoundPicker,
  onPreviewPlay,
  onClose,
}: VoiceoverMixerSheetProps) {
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [playingVoice, setPlayingVoice] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  useBackHandler(open, onClose);

  const stopVoicePlayback = () => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
      } catch {}
    }
    setPlayingVoice(false);
  };

  const stopRecording = (discard = false) => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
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
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setRecording(false);
  };

  useEffect(() => {
    if (!open) {
      stopRecording(true);
      stopVoicePlayback();
      setErrorMsg('');
    }
  }, [open]);

  useEffect(() => {
    return () => {
      stopRecording(true);
      stopVoicePlayback();
    };
  }, []);

  const startVoiceoverRecord = async () => {
    if (!getAuthToken()) {
      setErrorMsg('Connectez-vous pour enregistrer une voix off.');
      return;
    }
    setErrorMsg('');
    stopVoicePlayback();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/mp4')
          ? 'audio/mp4'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        setUploading(true);
        try {
          const res = await apiFetch('/api/sounds/upload?purpose=voiceover', {
            method: 'POST',
            headers: { 'Content-Type': blob.type || 'audio/webm' },
            body: blob,
          });
          const data = (await res.json().catch(() => ({}))) as { audioUrl?: string; error?: string };
          if (!res.ok || !data.audioUrl) {
            setErrorMsg(data.error || "Impossible d'enregistrer la voix off.");
            return;
          }
          onChangeVoiceoverUrl(data.audioUrl);
          if (voiceoverVolume < 0.2) onChangeVoiceoverVolume(1);
        } catch {
          setErrorMsg('Erreur réseau pendant envoi de la voix off.');
        } finally {
          setUploading(false);
        }
      };

      onPreviewPlay?.();
      recorder.start(250);
      setRecording(true);
      setRecordSec(0);
      const maxSec = Math.max(5, Math.min(180, Math.round(videoDurationSec || 60)));
      timerRef.current = window.setInterval(() => {
        setRecordSec((s) => {
          const next = s + 1;
          if (next >= maxSec) {
            stopRecording(false);
          }
          return next;
        });
      }, 1000);
    } catch {
      setErrorMsg('Autorisez le microphone pour enregistrer votre voix off.');
    }
  };

  const togglePlayVoice = () => {
    if (!voiceoverUrl) return;
    if (playingVoice) {
      stopVoicePlayback();
      return;
    }
    const audio = previewAudioRef.current || new Audio();
    previewAudioRef.current = audio;
    audio.src = voiceoverUrl;
    audio.volume = Math.max(0, Math.min(1, voiceoverVolume));
    audio.onended = () => setPlayingVoice(false);
    audio.onerror = () => setPlayingVoice(false);
    setPlayingVoice(true);
    void audio.play().catch(() => setPlayingVoice(false));
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0b0b0f] border-t sm:border border-white/15 rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-5 text-white animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-white/20 mx-auto -mt-2 mb-1" />

        <div className="flex items-center justify-between">
          <h3 className="font-display font-bold text-base">Volume et voix off</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Voiceover Recording Section */}
        <div className="p-3.5 rounded-2xl bg-neutral-900 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Mic className="w-4 h-4 text-[#FE2C55]" />
              <span>Voix off</span>
            </div>
            {recording && (
              <span className="text-xs font-mono-num text-[#FE2C55] font-bold">
                {fmtSec(recordSec)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {recording ? (
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="flex-1 h-11 rounded-xl bg-[#FE2C55] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-white" />
                <span>Arrêter l’enregistrement</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void startVoiceoverRecord()}
                className="flex-1 h-11 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
                <span>
                  {uploading
                    ? 'Envoi de la voix…'
                    : voiceoverUrl
                      ? 'Réenregistrer la voix'
                      : 'Enregistrer ma voix'}
                </span>
              </button>
            )}

            {voiceoverUrl && !recording && (
              <>
                <button
                  type="button"
                  onClick={togglePlayVoice}
                  aria-label={playingVoice ? 'Pause' : 'Écouter la voix off'}
                  className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  {playingVoice ? (
                    <Pause className="w-4 h-4 fill-white" />
                  ) : (
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopVoicePlayback();
                    onChangeVoiceoverUrl(undefined);
                  }}
                  aria-label="Supprimer la voix off"
                  className="w-11 h-11 rounded-xl bg-white/10 hover:bg-[#FE2C55]/20 text-neutral-300 hover:text-[#FE2C55] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
          {errorMsg && <p className="text-xs text-[#FE2C55]">{errorMsg}</p>}
        </div>

        {/* 3 Real Volume Sliders */}
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-4 h-4 text-neutral-300" />
                Son original
              </span>
              <span className="tabular-nums text-neutral-300">
                {Math.round(originalVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={originalVolume}
              onChange={(e) => onChangeOriginalVolume(Number(e.target.value))}
              className="w-full accent-[#FE2C55] cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 truncate max-w-[75%]">
                <Music className="w-4 h-4 text-[#25F4EE] shrink-0" />
                <span className="truncate">
                  {hasMusic ? musicTitle || 'Son ajouté' : 'Musique / Son ajouté'}
                </span>
              </span>
              {hasMusic ? (
                <span className="tabular-nums text-neutral-300">
                  {Math.round(musicVolume * 100)}%
                </span>
              ) : (
                onOpenSoundPicker && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSoundPicker();
                    }}
                    className="text-[#FE2C55] hover:underline cursor-pointer"
                  >
                    Choisir
                  </button>
                )
              )}
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!hasMusic}
              value={hasMusic ? musicVolume : 0}
              onChange={(e) => onChangeMusicVolume(Number(e.target.value))}
              className="w-full accent-[#FE2C55] cursor-pointer disabled:opacity-35"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="w-4 h-4 text-[#FE2C55]" />
                Voix off
              </span>
              <span className="tabular-nums text-neutral-300">
                {voiceoverUrl ? `${Math.round(voiceoverVolume * 100)}%` : 'Aucune'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              disabled={!voiceoverUrl}
              value={voiceoverUrl ? voiceoverVolume : 0}
              onChange={(e) => onChangeVoiceoverVolume(Number(e.target.value))}
              className="w-full accent-[#FE2C55] cursor-pointer disabled:opacity-35"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full h-11 rounded-xl bg-white text-black font-bold text-sm cursor-pointer active:scale-[0.98] transition-transform"
        >
          Appliquer
        </button>
      </div>
    </div>
  );
}
