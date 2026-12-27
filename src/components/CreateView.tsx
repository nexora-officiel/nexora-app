import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignLeft,
  ArrowUpCircle,
  AtSign,
  BookmarkPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Columns2,
  Copy,
  Download,
  FileArchive,
  Gamepad2,
  Gauge,
  Globe,
  Grid3X3,
  Hash,
  Home,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Play,
  Plus,
  PlusSquare,
  RectangleVertical,
  RefreshCw,
  Scissors,
  Scan,
  Send,
  Settings,
  Share2,
  Shield,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Square,
  SunMedium,
  Target,
  Timer,
  BadgeDollarSign,
  Upload,
  UserRound,
  Users,
  Video,
  Volume2,
  VolumeX,
  Wand2,
  X,
  Zap,
  ZapOff,
} from 'lucide-react';
import { CreateMode, DraftPost, LiveLaunchConfig, LiveMode, VideoPost } from '../types/nexora';
import { SOUND_LIBRARY } from '../data/initialFeed';
import { GAME_CATEGORIES, getLiveModeDef } from '../data/livePresets';
import { SvgLayerEditor } from './SvgLayerEditor';
import { NexoraAvatarCrest } from './NexoraLogo';
import {
  captureVideoThumbnailBlob,
  ensureActiveSession,
  getAuthToken,
  inferMediaMimeType,
  uploadMediaWithProgress,
} from '../utils/apiClient';
import {
  clampVerticalCrop,
  DEFAULT_VERTICAL_CROP,
  getMediaFitMode,
  getVerticalCropStyle,
  renderVertical916ImageBlob,
  VerticalCropState,
} from '../utils/mediaFit';
import { useBackHandler } from '../utils/backNavigation';
import { TTDraftStackIcon, TTPublishArrowIcon } from './TikTokIcons';
import { COVER_STYLES, StudioCoverPicker } from './StudioCoverPicker';
import {
  buildGradingCss,
  ColorGradingState,
  DEFAULT_GRADING,
  StudioGradingTray,
  StudioTrimBar,
} from './StudioEditorBar';
import { StudioFeedPreview } from './StudioFeedPreview';
import { LiveLaunchStudio } from './LiveLaunchStudio';
import {
  buildScaledFilterCss,
  STUDIO_EFFECTS,
  STUDIO_FILTERS,
  STUDIO_TEMPLATES,
  type StudioTemplatePreset,
} from '../data/videoStudioPresets';
import { StudioFiltersGallery, StudioTemplatesGallery } from './StudioLooksPanel';

interface CreateViewProps {
  drafts: DraftPost[];
  initialDraft?: DraftPost | null;
  initialMode?: CreateMode;
  duetSource?: { mode: 'duo' | 'collage'; video: VideoPost } | null;
  onClearDuetSource?: () => void;
  currentUserAvatar?: string;
  currentUserName?: string;
  currentUserHandle?: string;
  currentUserVerified?: boolean;
  suggestedHandles?: string[];
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onSessionExpired?: () => void;
  onStartLive: (config: LiveLaunchConfig | string) => void;
  onPublish: (payload: {
    mode: CreateMode;
    title?: string;
    description: string;
    hashtags?: string[];
    musicTitle: string;
    imageUrl?: string;
    videoUrl?: string;
    thumbnailUrl?: string;
    videoWidth?: number;
    videoHeight?: number;
    svgMarkup?: string;
    textOverlay?: string;
    filterCss?: string;
    templateLabel?: string;
    stickers?: string[];
    playbackSpeed?: number;
    visibility?: 'everyone' | 'friends' | 'private';
    allowComments?: boolean;
    allowDuet?: boolean;
    allowStitch?: boolean;
    coverLabel?: string;
    effectLabel?: string;
    duetFromHandle?: string;
    locationLabel?: string;
    externalLink?: string;
    isSponsored?: boolean;
    durationSec: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onPublishStory: (payload: {
    mediaType: 'image' | 'video' | 'text';
    imageUrl?: string;
    videoUrl?: string;
    textOverlay?: string;
    filterCss?: string;
    bgGradient?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onSaveDraft: (draft: Omit<DraftPost, 'id' | 'savedAt'>) => void;
  onLoadDraft: (draft: DraftPost) => void;
  onClose: () => void;
}

const MAIN_TABS: Array<{ id: 'LIVE' | 'CAMÉRA' | 'CRÉER'; label: string }> = [
  { id: 'LIVE', label: 'LIVE' },
  { id: 'CAMÉRA', label: 'CAMÉRA' },
  { id: 'CRÉER', label: 'CRÉER' },
];

const CAMERA_SUB_STRIP: Array<{
  id: string;
  label: string;
  mode: CreateMode;
  sec?: number;
}> = [
  { id: '3m', label: '3 min', mode: 'CAMÉRA', sec: 180 },
  { id: '60s', label: '60 s', mode: 'CAMÉRA', sec: 60 },
  { id: '15s', label: '15 s', mode: 'CAMÉRA', sec: 15 },
  { id: 'photo', label: 'PHOTO', mode: 'PHOTO' },
  { id: 'texte', label: 'TEXTE', mode: 'TEXTE' },
];

const QUICK_EFFECT_CIRCLES: Array<{
  id: string;
  label: string;
  image: string;
  objectPos: string;
  css: string;
  filterId?: string;
}> = [
  {
    id: 'none',
    label: 'Normal',
    image: '/assets/images/creator-filming.jpg',
    objectPos: '58% 22%',
    css: '',
  },
  {
    id: 'golden-halo',
    label: 'Noir & Blanc',
    image: '/assets/images/creator-filming.jpg',
    objectPos: '58% 22%',
    css: 'grayscale(1) contrast(1.18) brightness(1.04)',
    filterId: 'cinema-35mm',
  },
  {
    id: 'studio-glow',
    label: 'Doré',
    image: '/assets/images/creators-collab.jpg',
    objectPos: '42% 28%',
    css: 'brightness(1.08) sepia(0.24) saturate(1.3)',
    filterId: 'afro-luxe',
  },
  {
    id: 'prism-cyan',
    label: 'Éclat',
    image: '/assets/images/creators-collab.jpg',
    objectPos: '63% 26%',
    css: 'brightness(1.14) contrast(1.08) saturate(1.18)',
    filterId: 'eclat-peau',
  },
  {
    id: 'retro-grain',
    label: 'Néon',
    image: '/assets/images/video-quality.jpg',
    objectPos: '50% 30%',
    css: 'hue-rotate(14deg) saturate(1.45) contrast(1.12)',
    filterId: 'neon-abidjan',
  },
];


const STICKER_OPTIONS = ['⚽', '🔥', '🏆', '⚡', '🎯', '👑', '🎶', '💯'];

const PUBLISH_HASHTAGS = ['#NEXORA', '#PourToi', '#Creation', '#Tendance', '#Musique', '#Viral'];
const TEXT_COLORS = ['#FFFFFF', '#000000', '#25F4EE', '#FE2C55', '#FACC15'] as const;

const SPEEDS = [0.5, 1, 1.5, 2] as const;

export function CreateView({
  drafts,
  initialDraft,
  initialMode,
  duetSource,
  onClearDuetSource,
  currentUserAvatar,
  currentUserName,
  currentUserHandle,
  currentUserVerified,
  suggestedHandles = [],
  isAuthenticated,
  onRequireAuth,
  onSessionExpired,
  onStartLive,
  onPublish,
  onPublishStory,
  onSaveDraft,
  onLoadDraft,
  onClose,
}: CreateViewProps) {
  const [mode, setMode] = useState<CreateMode>(
    initialDraft?.mode ?? initialMode ?? 'CAMÉRA'
  );
  const [durationSec, setDurationSec] = useState<number>(
    initialDraft?.durationSec ?? 60
  );
  const [liveMode, setLiveMode] = useState<LiveMode>('cam');
  const [liveGameCategory, setLiveGameCategory] = useState<string>(GAME_CATEGORIES[0].label);
  const [liveGoalUsd, setLiveGoalUsd] = useState<number>(0);
  const [liveGoalLabel, setLiveGoalLabel] = useState<string>('Objectif de la communauté');
  const [liveQuality, setLiveQuality] = useState<'720p' | '1080p'>('720p');
  const [liveGoalTrigger, setLiveGoalTrigger] = useState<number>(0);
  const [liveSafetyTipOpen, setLiveSafetyTipOpen] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [selectedFilterId, setSelectedFilterId] = useState('none');
  const [filterIntensity, setFilterIntensity] = useState<number>(90);
  const [selectedEffectId, setSelectedEffectId] = useState('none');
  const [beautyEnabled, setBeautyEnabled] = useState(false);
  const [retouchIntensity, setRetouchIntensity] = useState(65);
  const [gridEnabled, setGridEnabled] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'off' | 'grid' | 'split'>('off');
  const [captureRatio, setCaptureRatio] = useState<'9:16' | '3:4' | '1:1'>('9:16');
  const [flashOn, setFlashOn] = useState(false);
  const [teleprompterOpen, setTeleprompterOpen] = useState(false);
  const [teleprompterPlaying, setTeleprompterPlaying] = useState(false);
  const [teleprompterEditing, setTeleprompterEditing] = useState(false);
  const [teleprompterText, setTeleprompterText] = useState(
    'Salut la communauté Nexora !\nAujourd’hui je vous montre mon astuce préférée.\nRegardez jusqu’à la fin et dites-moi ce que vous en pensez en commentaire.'
  );
  const [audioMix, setAudioMix] = useState<'original' | 'music' | 'mix'>('mix');
  const [selectedStickers, setSelectedStickers] = useState<string[]>(
    initialDraft?.stickers ?? []
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [timerSec, setTimerSec] = useState<0 | 3 | 10>(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('user');

  const [title, setTitle] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState<string | undefined>(undefined);
  const [description, setDescription] = useState(
    initialDraft?.description ??
      (duetSource
        ? `#${duetSource.mode === 'duo' ? 'Duo' : 'Collage'} avec ${duetSource.video.authorHandle} #NEXORA`
        : '')
  );
  const [textOverlay, setTextOverlay] = useState(
    initialDraft?.textOverlay ?? ''
  );
  const [selectedSound, setSelectedSound] = useState(
    initialDraft?.musicTitle ??
      duetSource?.video.musicTitle ??
      SOUND_LIBRARY[0].title
  );

  // TikTok Publish Sheet Settings
  const [visibility, setVisibility] = useState<'everyone' | 'friends' | 'private'>(
    initialDraft?.visibility ?? 'everyone'
  );
  const [allowComments, setAllowComments] = useState<boolean>(
    initialDraft?.allowComments ?? true
  );
  const [allowDuet, setAllowDuet] = useState<boolean>(
    initialDraft?.allowDuet ?? true
  );
  const [allowStitch, setAllowStitch] = useState<boolean>(
    initialDraft?.allowStitch ?? true
  );
  const [saveToDevice, setSaveToDevice] = useState<boolean>(false);
  const [coverLabel, setCoverLabel] = useState<string>(COVER_STYLES[0]);
  const [coverTimeSec, setCoverTimeSec] = useState<number>(0);
  const [coverFrameUrl, setCoverFrameUrl] = useState<string | undefined>(undefined);

  // Pro Studio Editor Controls
  const [grading, setGrading] = useState<ColorGradingState>(DEFAULT_GRADING);
  const [gradingTrayOpen, setGradingTrayOpen] = useState(false);
  const [trimTrayOpen, setTrimTrayOpen] = useState(false);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [photoCrop, setPhotoCrop] = useState<VerticalCropState>(DEFAULT_VERTICAL_CROP);
  const [hasAdjustedCrop, setHasAdjustedCrop] = useState(false);
  const cropStageRef = useRef<HTMLDivElement | null>(null);
  const cropDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const cropPinchRef = useRef<{
    startDist: number;
    startZoom: number;
  } | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(true);
  const [previewMuted, setPreviewMuted] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [videoDurationReal, setVideoDurationReal] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [mediaMeta, setMediaMeta] = useState<{
    width: number;
    height: number;
    duration: number;
    sizeBytes?: number;
  } | null>(null);
  const [textPosition, setTextPosition] = useState<'top' | 'center' | 'bottom'>('center');
  const [textStyle, setTextStyle] = useState<'box' | 'plain' | 'accent'>('box');
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [zoomLevel, setZoomLevel] = useState<number>(0.5);
  const [hwZoomRange, setHwZoomRange] = useState<{ min: number; max: number } | null>(null);
  const [hwZoomActive, setHwZoomActive] = useState<boolean>(false);
  const [screenTorch, setScreenTorch] = useState(false);
  const [isPausedRecording, setIsPausedRecording] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [soundPickerOpen, setSoundPickerOpen] = useState(false);
  const [draftsDrawerOpen, setDraftsDrawerOpen] = useState(false);
  const [filtersTrayOpen, setFiltersTrayOpen] = useState(false);
  const [templatesTrayOpen, setTemplatesTrayOpen] = useState(false);
  const [effectsTrayOpen, setEffectsTrayOpen] = useState(false);
  const [stickersTrayOpen, setStickersTrayOpen] = useState(false);
  const [publishSheetOpen, setPublishSheetOpen] = useState(false);
  const [publishPanel, setPublishPanel] = useState<'none' | 'cover' | 'hashtags' | 'mentions' | 'disclosure' | 'location' | 'link' | 'visibility' | 'options' | 'share'>('none');
  const [locationLabel, setLocationLabel] = useState('');
  const [externalLink, setExternalLink] = useState('');
  const [disclosureOn, setDisclosureOn] = useState(false);
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);
  const [savedEffectIds, setSavedEffectIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('nexora_saved_effects_v1');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [textEditorOpen, setTextEditorOpen] = useState(false);
  const [liveTitle, setLiveTitle] = useState('');

  useBackHandler(publishSheetOpen, () => setPublishSheetOpen(false));
  useBackHandler(soundPickerOpen, () => setSoundPickerOpen(false));
  useBackHandler(draftsDrawerOpen, () => setDraftsDrawerOpen(false));
  useBackHandler(filtersTrayOpen, () => setFiltersTrayOpen(false));
  useBackHandler(templatesTrayOpen, () => setTemplatesTrayOpen(false));
  useBackHandler(effectsTrayOpen, () => setEffectsTrayOpen(false));
  useBackHandler(stickersTrayOpen, () => setStickersTrayOpen(false));
  useBackHandler(textEditorOpen, () => setTextEditorOpen(false));
  useBackHandler(gradingTrayOpen, () => setGradingTrayOpen(false));
  useBackHandler(trimTrayOpen, () => setTrimTrayOpen(false));

  const [uploadedImage, setUploadedImage] = useState<string | undefined>(
    initialDraft?.imageUrl
  );
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | undefined>(
    initialDraft?.videoUrl
  );
  const [localPreviewVideo, setLocalPreviewVideo] = useState<string | undefined>(
    undefined
  );
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadFailed, setUploadFailed] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [svgMarkup, setSvgMarkup] = useState<string>(
    initialDraft?.svgMarkup ?? ''
  );
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'info' | 'error' | 'success'>('info');
  const statusTimerRef = useRef<number | null>(null);
  const lastUploadRef = useRef<{ blob: Blob; contentType: string } | null>(null);
  const localPreviewVideoRef = useRef<string | undefined>(undefined);
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const uploadedPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const bottomModesRef = useRef<HTMLDivElement | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const modeSwipeStartXRef = useRef<number | null>(null);
  const teleprompterScrollRef = useRef<HTMLDivElement | null>(null);
  const autoStartAttemptedRef = useRef(false);

  const showStatus = (
    msg: string | null,
    tone: 'info' | 'error' | 'success' = 'info',
    autoClearMs = 0
  ) => {
    if (statusTimerRef.current !== null) {
      window.clearTimeout(statusTimerRef.current);
      statusTimerRef.current = null;
    }
    setStatusTone(tone);
    setStatusMsg(msg);
    if (msg && autoClearMs > 0) {
      statusTimerRef.current = window.setTimeout(() => {
        setStatusMsg(null);
        statusTimerRef.current = null;
      }, autoClearMs);
    }
  };

  const [cameraError, setCameraError] = useState<boolean>(false);
  const startingCameraRef = useRef<Promise<boolean> | null>(null);
  const cameraStageRef = useRef<HTMLDivElement | null>(null);
  const ambientPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(0.5);
  const zoomLevelRef = useRef<number>(0.5);
  const hwZoomRangeRef = useRef<{ min: number; max: number } | null>(null);

  const activeFilter =
    STUDIO_FILTERS.find((f) => f.id === selectedFilterId) ?? STUDIO_FILTERS[0];
  const activeEffect =
    STUDIO_EFFECTS.find((e) => e.id === selectedEffectId) ?? STUDIO_EFFECTS[0];
  const activeTemplate = STUDIO_TEMPLATES.find((t) => t.id === selectedTemplateId);

  const stopCamera = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setIsRecording(false);
    setRecordingSec(0);
  };

  useEffect(() => {
    localPreviewVideoRef.current = localPreviewVideo;
  }, [localPreviewVideo]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current !== null) {
        window.clearTimeout(statusTimerRef.current);
      }
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      const url = localPreviewVideoRef.current;
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  // Re-attach active live stream whenever the <video> mounts or switches back from TEXTE/preview.
  useEffect(() => {
    if (cameraActive && streamRef.current && videoPreviewRef.current) {
      if (videoPreviewRef.current.srcObject !== streamRef.current) {
        videoPreviewRef.current.srcObject = streamRef.current;
      }
      void videoPreviewRef.current.play().catch(() => {});
    }
  }, [cameraActive, mode]);

  // Auto-start the real full-screen phone camera immediately when entering CreateView (like TikTok),
  // remembering granted state and keeping the stream warm while switching durations/PHOTO/TEXTE.
  useEffect(() => {
    const isMediaLoaded = Boolean(uploadedVideoUrl || localPreviewVideo || uploadedImage);
    if (mode === 'CRÉER' || isMediaLoaded) {
      if (cameraActive) stopCamera();
      return;
    }
    if (!streamRef.current && !cameraActive) {
      void startCameraStream(facingMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, uploadedVideoUrl, localPreviewVideo, uploadedImage]);

  // Smooth auto-scroll when Teleprompter is playing
  useEffect(() => {
    if (!teleprompterOpen || !teleprompterPlaying || teleprompterEditing) return;
    const id = window.setInterval(() => {
      const el = teleprompterScrollRef.current;
      if (!el) return;
      el.scrollTop += 1.2;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        setTeleprompterPlaying(false);
      }
    }, 45);
    return () => window.clearInterval(id);
  }, [teleprompterOpen, teleprompterPlaying, teleprompterEditing]);

  useEffect(() => {
    if (!isRecording || isPausedRecording) return;
    const id = window.setInterval(() => {
      setRecordingSec((s) => {
        const next = s + 1;
        if (durationSec > 0 && next >= durationSec && recorderRef.current?.state === 'recording') {
          recorderRef.current.stop();
          setIsRecording(false);
          setIsPausedRecording(false);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecording, isPausedRecording, durationSec]);

  useEffect(() => {
    if (uploadedPreviewVideoRef.current) {
      uploadedPreviewVideoRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, uploadedVideoUrl, localPreviewVideo]);

  const uploadBinaryMedia = async (blob: Blob, contentType: string, silentIfUnauth = false) => {
    const hasLocalAuth = isAuthenticated || Boolean(getAuthToken());
    if (!hasLocalAuth) {
      const sessionCheck = await ensureActiveSession();
      if (!sessionCheck.authenticated && !sessionCheck.networkError) {
        lastUploadRef.current = { blob, contentType };
        setUploadFailed(false);
        if (!silentIfUnauth) {
          onRequireAuth();
        }
        return;
      }
    } else {
      // Silently keep session fresh without ever falsely blocking a logged-in user
      void ensureActiveSession().catch(() => {});
    }

    if (blob.size === 0) {
      showStatus('Fichier vide. Veuillez réessayer.', 'error');
      return;
    }

    const isVideoUpload = contentType.startsWith('video/');
    const targetBucket = isVideoUpload ? 'videos' : 'thumbnails';

    lastUploadRef.current = { blob, contentType };
    setUploadFailed(false);
    setUploadingMedia(true);
    setUploadProgress(5);
    showStatus(
      isVideoUpload && blob.size > 10 * 1024 * 1024
        ? 'Envoi de votre vidéo (compression automatique activée)...'
        : 'Envoi du média vers NEXORA...',
      'info'
    );
    try {
      const { status, ok, isProxyRedirect, data } = await uploadMediaWithProgress(
        blob,
        contentType,
        (pct) => setUploadProgress(Math.max(5, pct)),
        { bucket: targetBucket }
      );

      if (isProxyRedirect) {
        setUploadFailed(true);
        showStatus(
          'Envoi bloqué par une redirection navigateur (cookie de prévisualisation). Rechargez dans AI Studio ou déployez sur Render.',
          'error'
        );
        return;
      }

      if (status === 401) {
        // One silent session refresh retry before asking user to sign in
        const refreshed = await ensureActiveSession(true);
        if (refreshed.authenticated) {
          const retryRes = await uploadMediaWithProgress(
            blob,
            contentType,
            (pct) => setUploadProgress(Math.max(5, pct)),
            { bucket: targetBucket }
          );
          if (retryRes.ok && retryRes.data?.url) {
            const rData = retryRes.data;
            lastUploadRef.current = null;
            setUploadFailed(false);
            setUploadProgress(100);
            if (rData.mediaType === 'video') {
              setUploadedVideoUrl(rData.url);
              setUploadedImage(undefined);
              if (rData.durationSec && rData.durationSec > 0) {
                setDurationSec(rData.durationSec);
                setVideoDurationReal((prev) => prev || rData.durationSec!);
              }
              if (rData.thumbnailUrl) {
                setThumbnailUrl(rData.thumbnailUrl);
              } else {
                void captureVideoThumbnailBlob(blob).then(async (thumbBlob) => {
                  if (!thumbBlob) return;
                  const thumbRes = await uploadMediaWithProgress(
                    thumbBlob,
                    'image/jpeg',
                    undefined,
                    { bucket: 'thumbnails' }
                  ).catch(() => null);
                  if (thumbRes?.ok && thumbRes.data?.url) {
                    setThumbnailUrl(thumbRes.data.url);
                  }
                });
              }
              setMediaMeta((prev) => ({
                width: rData.width || prev?.width || 0,
                height: rData.height || prev?.height || 0,
                duration: rData.durationSec || prev?.duration || durationSec,
                sizeBytes: blob.size,
              }));
              if (rData.width && rData.height) {
                setFitMode(getMediaFitMode(rData.width, rData.height));
              }
              showStatus('Vidéo prête ! Ajustez le montage puis publiez.', 'success', 2600);
            } else {
              setUploadedImage(rData.url);
              setThumbnailUrl(rData.url);
              setUploadedVideoUrl(undefined);
              setMediaMeta((prev) => (prev ? { ...prev, sizeBytes: blob.size } : null));
              showStatus('Photo prête à être publiée !', 'success', 2600);
            }
            return;
          }
          if (retryRes.status !== 401) {
            setUploadFailed(true);
            showStatus(
              retryRes.data?.error || 'Échec de l’envoi du fichier. Appuyez sur Réessayer.',
              'error'
            );
            return;
          }
        }
        if (refreshed.networkError) {
          setUploadFailed(true);
          showStatus('Connexion interrompue pendant l’envoi. Appuyez sur Réessayer.', 'error');
          return;
        }
        setUploadFailed(true);
        showStatus('Session expirée : reconnectez-vous pour finaliser l’envoi (votre vidéo est conservée).', 'error');
        onSessionExpired?.();
        onRequireAuth();
        return;
      }

      if (status === 413) {
        setUploadFailed(false);
        lastUploadRef.current = null;
        showStatus('Fichier trop volumineux (maximum 250 Mo pour une vidéo).', 'error');
        return;
      }

      if (!ok || !data?.url) {
        setUploadFailed(true);
        showStatus(
          data?.error || 'Échec de l’envoi du fichier. Vérifiez le format (MP4, WebM, MOV, JPG, PNG).',
          'error'
        );
        return;
      }

      lastUploadRef.current = null;
      setUploadFailed(false);
      setUploadProgress(100);
      if (data.mediaType === 'video') {
        setUploadedVideoUrl(data.url);
        setUploadedImage(undefined);
        if (data.durationSec && data.durationSec > 0) {
          setDurationSec(data.durationSec);
          setVideoDurationReal((prev) => prev || data.durationSec!);
        }
        if (data.thumbnailUrl) {
          setThumbnailUrl(data.thumbnailUrl);
        } else {
          // Client-side JPEG fallback thumbnail uploaded to thumbnails bucket
          void captureVideoThumbnailBlob(blob).then(async (thumbBlob) => {
            if (!thumbBlob) return;
            const thumbRes = await uploadMediaWithProgress(
              thumbBlob,
              'image/jpeg',
              undefined,
              { bucket: 'thumbnails' }
            ).catch(() => null);
            if (thumbRes?.ok && thumbRes.data?.url) {
              setThumbnailUrl(thumbRes.data.url);
            }
          });
        }
        setMediaMeta((prev) => ({
          width: data.width || prev?.width || 0,
          height: data.height || prev?.height || 0,
          duration: data.durationSec || prev?.duration || durationSec,
          sizeBytes: blob.size,
        }));
        if (data.width && data.height) {
          setFitMode(getMediaFitMode(data.width, data.height));
        }
        showStatus('Vidéo prête ! Ajustez le montage puis publiez.', 'success', 2600);
      } else {
        setUploadedImage(data.url);
        setThumbnailUrl(data.url);
        setUploadedVideoUrl(undefined);
        setMediaMeta((prev) => (prev ? { ...prev, sizeBytes: blob.size } : null));
        showStatus('Photo prête à être publiée !', 'success', 2600);
      }
    } catch (err) {
      setUploadFailed(true);
      const isTimeout = err instanceof Error && err.message === 'upload_timeout';
      showStatus(
        isTimeout
          ? 'Délai dépassé : vérifiez votre connexion puis appuyez sur Réessayer.'
          : 'Erreur réseau pendant l’envoi du fichier. Appuyez sur Réessayer.',
        'error'
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleRetryUpload = () => {
    if (uploadingMedia || !lastUploadRef.current) return;
    void uploadBinaryMedia(lastUploadRef.current.blob, lastUploadRef.current.contentType, false);
  };

  // Auto-clear any stale auth error and upload pending captured media once user signs in
  useEffect(() => {
    if (isAuthenticated && lastUploadRef.current && !uploadingMedia && !uploadedVideoUrl && !uploadedImage?.startsWith('/api/')) {
      setUploadFailed(false);
      setStatusMsg(null);
      void uploadBinaryMedia(lastUploadRef.current.blob, lastUploadRef.current.contentType, true);
    } else if (isAuthenticated && statusTone === 'error' && statusMsg?.toLowerCase().includes('connectez')) {
      setStatusMsg(null);
      setUploadFailed(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const applyHardwareTorch = async (stream: MediaStream | null, enabled: boolean) => {
    const track = stream?.getVideoTracks?.()[0];
    if (!track || typeof track.applyConstraints !== 'function') return false;
    try {
      await track.applyConstraints({
        advanced: [{ torch: enabled } as MediaTrackConstraintSet],
      });
      return true;
    } catch {
      return false;
    }
  };

  const handleToggleFlash = async () => {
    const next = !flashOn;
    setFlashOn(next);
    if (facingMode === 'environment' && streamRef.current) {
      const ok = await applyHardwareTorch(streamRef.current, next);
      if (!ok) {
        setScreenTorch(next);
      } else {
        setScreenTorch(false);
      }
    } else {
      setScreenTorch(next);
    }
  };

  const startCameraStream = async (
    nextFacing: 'environment' | 'user' = facingMode,
    forceRestart = false
  ): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(true);
      return false;
    }
    if (!forceRestart && streamRef.current && streamRef.current.active) {
      if (videoPreviewRef.current && videoPreviewRef.current.srcObject !== streamRef.current) {
        videoPreviewRef.current.srcObject = streamRef.current;
        void videoPreviewRef.current.play().catch(() => {});
      }
      setCameraActive(true);
      setCameraError(false);
      return true;
    }
    if (startingCameraRef.current) {
      return startingCameraRef.current;
    }

    const runner = (async () => {
      try {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        // Request native portrait 3:4 first so mobile camera sensors deliver their widest
        // full field of view (head, shoulders, background) instead of cropping into the face.
        const widePortrait: MediaTrackConstraints = {
          facingMode: { ideal: nextFacing },
          width: { ideal: 960 },
          height: { ideal: 1280 },
          frameRate: { ideal: 30, max: 60 },
        };
        const hdVertical: MediaTrackConstraints = {
          facingMode: { ideal: nextFacing },
          width: { ideal: 720 },
          height: { ideal: 1280 },
          frameRate: { ideal: 30, max: 60 },
        };
        const simpleFacing: MediaTrackConstraints = {
          facingMode: { ideal: nextFacing },
        };

        // Check permission API once so we remember previous grants cleanly
        let micAllowed = true;
        try {
          if (navigator.permissions?.query) {
            const camPerm = await navigator.permissions.query({
              name: 'camera' as PermissionName,
            });
            if (camPerm.state === 'granted') {
              try {
                window.localStorage.setItem('nexora_camera_granted_v1', '1');
              } catch {}
            }
            const micPerm = await navigator.permissions.query({
              name: 'microphone' as PermissionName,
            });
            if (micPerm.state === 'denied') micAllowed = false;
          }
        } catch {
          // Permissions API not supported on all browsers (e.g. Safari)
        }

        const attempts: MediaStreamConstraints[] = [
          ...(micAllowed ? [{ video: widePortrait, audio: true }] : []),
          { video: widePortrait, audio: false },
          ...(micAllowed ? [{ video: hdVertical, audio: true }] : []),
          { video: hdVertical, audio: false },
          ...(micAllowed ? [{ video: simpleFacing, audio: true }] : []),
          { video: simpleFacing, audio: false },
          { video: true, audio: false },
        ];

        let stream: MediaStream | null = null;
        for (const constraints of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(constraints);
            if (stream) break;
          } catch {
            // Try next less-strict constraint set
          }
        }

        if (!stream) {
          setCameraError(true);
          return false;
        }

        try {
          window.localStorage.setItem('nexora_camera_granted_v1', '1');
        } catch {}

        streamRef.current = stream;
        // Start at widest available lens (0.5x ultra-wide or sensor minimum) so framing matches TikTok
        const videoTrack = stream.getVideoTracks?.()[0];
        let detectedRange: { min: number; max: number } | null = null;
        let hwApplied = false;
        if (videoTrack) {
          try {
            const caps = (
              typeof videoTrack.getCapabilities === 'function'
                ? videoTrack.getCapabilities()
                : {}
            ) as { zoom?: { min?: number; max?: number } };
            if (
              caps?.zoom &&
              typeof caps.zoom.min === 'number' &&
              typeof caps.zoom.max === 'number' &&
              caps.zoom.max > caps.zoom.min
            ) {
              detectedRange = { min: caps.zoom.min, max: caps.zoom.max };
              const initialHwZoom = Math.min(
                caps.zoom.max,
                Math.max(caps.zoom.min, 0.5)
              );
              await videoTrack.applyConstraints({
                advanced: [{ zoom: initialHwZoom } as MediaTrackConstraintSet],
              });
              hwApplied = true;
            }
          } catch {
            // Hardware zoom not supported on this device/browser
          }
        }
        hwZoomRangeRef.current = detectedRange;
        setHwZoomRange(detectedRange);
        setHwZoomActive(hwApplied);
        zoomLevelRef.current = 0.5;
        setZoomLevel(0.5);

        setCameraError(false);
        setCameraActive(true);
        setUploadedVideoUrl(undefined);
        if (flashOn) {
          if (nextFacing === 'environment') {
            const ok = await applyHardwareTorch(stream, true);
            setScreenTorch(!ok);
          } else {
            setScreenTorch(true);
          }
        }
        const attach = () => {
          if (videoPreviewRef.current && streamRef.current === stream) {
            videoPreviewRef.current.srcObject = stream;
            void videoPreviewRef.current.play().catch(() => {});
          }
        };
        attach();
        window.setTimeout(attach, 60);
        return true;
      } catch {
        setCameraError(true);
        return false;
      } finally {
        startingCameraRef.current = null;
      }
    })();

    startingCameraRef.current = runner;
    return runner;
  };

  const capturePhotoFromCamera = async () => {
    const vid = videoPreviewRef.current;
    if (!vid || !cameraActive || vid.videoWidth === 0) {
      setPublishSheetOpen(true);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (activeFilterCss) ctx.filter = activeFilterCss;
    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopCamera();
        const dataPreview = canvas.toDataURL('image/jpeg', 0.92);
        setUploadedImage(dataPreview);
        void uploadBinaryMedia(blob, 'image/jpeg', true);
      },
      'image/jpeg',
      0.92
    );
  };

  const beginRecordingNow = () => {
    if (!streamRef.current) return;
    try {
      chunksRef.current = [];
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(streamRef.current, {
          videoBitsPerSecond: 1_500_000,
          audioBitsPerSecond: 96_000,
        });
      } catch {
        recorder = new MediaRecorder(streamRef.current);
      }
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const rawMime = (recorder.mimeType || 'video/webm').split(';')[0].trim().toLowerCase();
        const blobMime =
          rawMime === 'video/mp4' || rawMime === 'video/webm' || rawMime === 'video/quicktime'
            ? rawMime
            : 'video/webm';
        const blob = new Blob(chunksRef.current, { type: blobMime });
        if (blob.size === 0) {
          showStatus('Enregistrement vide. Filmez au moins 1 seconde.', 'error');
          stopCamera();
          return;
        }
        if (localPreviewVideo && localPreviewVideo.startsWith('blob:')) {
          URL.revokeObjectURL(localPreviewVideo);
        }
        const previewUrl = URL.createObjectURL(blob);
        setLocalPreviewVideo(previewUrl);
        stopCamera();
        void uploadBinaryMedia(blob, blobMime, true);
      };
      recorderRef.current = recorder;
      recorder.start(1000);
      setIsRecording(true);
      setIsPausedRecording(false);
      setRecordingSec(0);
    } catch {
      showStatus('Enregistrement non supporté sur ce navigateur.', 'error');
      stopCamera();
    }
  };

  const handleTogglePauseRecording = () => {
    const rec = recorderRef.current;
    if (!rec || !isRecording) return;
    try {
      if (rec.state === 'recording' && typeof rec.pause === 'function') {
        rec.pause();
        setIsPausedRecording(true);
      } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
        rec.resume();
        setIsPausedRecording(false);
      }
    } catch {
      // Browser may not support pause/resume on MediaRecorder
    }
  };

  const applyCameraZoom = (requested: number) => {
    const minVal = hwZoomRangeRef.current && hwZoomRangeRef.current.min < 1 ? 0.5 : 0.5;
    const maxVal = hwZoomRangeRef.current ? Math.min(4, Math.max(2, hwZoomRangeRef.current.max)) : 3;
    const clamped = Math.round(Math.max(minVal, Math.min(maxVal, requested)) * 10) / 10;
    zoomLevelRef.current = clamped;
    setZoomLevel(clamped);

    const track = streamRef.current?.getVideoTracks?.()[0];
    const range = hwZoomRangeRef.current;
    if (track && range && typeof track.applyConstraints === 'function') {
      const targetHw = Math.max(range.min, Math.min(range.max, clamped));
      track
        .applyConstraints({
          advanced: [{ zoom: targetHw } as MediaTrackConstraintSet],
        })
        .then(() => setHwZoomActive(true))
        .catch(() => setHwZoomActive(false));
    } else {
      setHwZoomActive(false);
    }
  };

  useEffect(() => {
    const el = cameraStageRef.current;
    const hasPreview = Boolean(uploadedVideoUrl || localPreviewVideo || uploadedImage);
    if (!el || mode === 'LIVE' || mode === 'CRÉER' || mode === 'TEXTE' || hasPreview) {
      return;
    }

    const getTouchDist = (t1: Touch, t2: Touch) =>
      Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        pinchStartDistRef.current = getTouchDist(e.touches[0], e.touches[1]);
        pinchStartZoomRef.current = zoomLevelRef.current;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchStartDistRef.current && pinchStartDistRef.current > 10) {
        e.preventDefault();
        const dist = getTouchDist(e.touches[0], e.touches[1]);
        const ratio = dist / pinchStartDistRef.current;
        applyCameraZoom(pinchStartZoomRef.current * ratio);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchStartDistRef.current = null;
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, uploadedVideoUrl, localPreviewVideo, uploadedImage]);

  const runWithOptionalTimer = (action: () => void) => {
    if (countdown !== null) {
      if (countdownTimerRef.current !== null) {
        window.clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      return;
    }
    if (timerSec > 0) {
      setCountdown(timerSec);
      let remaining = timerSec;
      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdown(null);
          action();
        } else {
          setCountdown(remaining);
        }
      }, 1000);
    } else {
      action();
    }
  };

  const handleShutterClick = async () => {
    if (mode === 'LIVE') {
      handleLaunchRealLive();
      return;
    }
    if (mode === 'MODÈLES' || mode === 'TEXTE' || mode === 'CRÉER') {
      setPublishSheetOpen(true);
      return;
    }

    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      setIsPausedRecording(false);
      return;
    }

    if (!streamRef.current || !streamRef.current.active) {
      const ok = await startCameraStream(facingMode, true);
      if (!ok) return;
    }

    if (mode === 'PHOTO') {
      runWithOptionalTimer(() => void capturePhotoFromCamera());
      return;
    }

    runWithOptionalTimer(() => beginRecordingNow());
  };

  const handleFlipCamera = async () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    await startCameraStream(next, true);
  };

  const getCurrentSubIndex = () => {
    return CAMERA_SUB_STRIP.findIndex((sub) =>
      sub.mode === 'CAMÉRA'
        ? mode === 'CAMÉRA' && durationSec === sub.sec
        : mode === sub.mode
    );
  };

  const selectSubIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(CAMERA_SUB_STRIP.length - 1, idx));
    const sub = CAMERA_SUB_STRIP[clamped];
    setMode(sub.mode);
    if (sub.sec) setDurationSec(sub.sec);
  };

  const handleModeSwipeStart = (clientX: number) => {
    modeSwipeStartXRef.current = clientX;
  };

  const handleModeSwipeEnd = (clientX: number) => {
    if (modeSwipeStartXRef.current === null) return;
    const dx = clientX - modeSwipeStartXRef.current;
    modeSwipeStartXRef.current = null;
    if (Math.abs(dx) < 35) return;
    const cur = getCurrentSubIndex();
    const base = cur >= 0 ? cur : 1;
    selectSubIndex(dx < 0 ? base + 1 : base - 1);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size === 0) {
      showStatus('Ce fichier est vide. Choisissez une autre vidéo ou photo.', 'error');
      return;
    }
    const detectedMime = inferMediaMimeType(file);
    const isVideo = detectedMime.startsWith('video/');
    if (isVideo && file.size > 250 * 1024 * 1024) {
      showStatus('Vidéo trop volumineuse (maximum 250 Mo).', 'error');
      return;
    }
    if (!isVideo && file.size > 15 * 1024 * 1024) {
      showStatus('Image trop volumineuse (maximum 15 Mo).', 'error');
      return;
    }
    stopCamera();
    setThumbnailUrl(undefined);
    setPhotoCrop(DEFAULT_VERTICAL_CROP);
    setHasAdjustedCrop(false);
    setFitMode('cover');
    if (localPreviewVideo && localPreviewVideo.startsWith('blob:')) {
      URL.revokeObjectURL(localPreviewVideo);
      setLocalPreviewVideo(undefined);
    }
    if (detectedMime.startsWith('video/')) {
      const previewUrl = URL.createObjectURL(file);
      setLocalPreviewVideo(previewUrl);
    }
    void uploadBinaryMedia(file, detectedMime);
  };

  const handleSelectTemplate = (tpl: StudioTemplatePreset) => {
    setSelectedTemplateId(tpl.id);
    setSelectedFilterId(tpl.filterId);
    setFilterIntensity(tpl.filterIntensity);
    setSelectedEffectId(tpl.effectId);
    setGrading(tpl.grading);
    setCoverLabel(tpl.coverLabel);
    setPlaybackSpeed(tpl.speed);
    const sound = SOUND_LIBRARY[tpl.soundIndex] ?? SOUND_LIBRARY[0];
    setSelectedSound(sound.title);
    setDurationSec(tpl.durationSec);
    showStatus(`Modèle « ${tpl.label} » appliqué.`, 'info', 2000);
  };

  const handleResetTemplate = () => {
    setSelectedTemplateId(null);
    setSelectedFilterId('none');
    setFilterIntensity(90);
    setSelectedEffectId('none');
    setGrading(DEFAULT_GRADING);
    setPlaybackSpeed(1);
    setCoverLabel(COVER_STYLES[0]);
  };

  const handlePublishClick = async () => {
    if (uploadingMedia || publishing) return;
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated && !check.networkError) {
        showStatus('Veuillez vous connecter avant de publier.', 'error');
        onRequireAuth();
        return;
      }
    }

    if (mode === 'LIVE') {
      setPublishSheetOpen(false);
      handleLaunchRealLive();
      return;
    }

    if (mode === 'STORY') {
      if (!uploadedVideoUrl && !uploadedImage && !textOverlay.trim() && !description.trim()) {
        showStatus('Filmez, importez une image/vidéo ou saisissez un texte pour votre Story.', 'error');
        return;
      }
      setPublishing(true);
      showStatus(null);
      try {
        const mediaType: 'image' | 'video' | 'text' = uploadedVideoUrl
          ? 'video'
          : uploadedImage
            ? 'image'
            : 'text';
        let finalStoryImageUrl = mediaType === 'image' ? uploadedImage : undefined;
        if (mediaType === 'image' && uploadedImage) {
          const baked = await bakeVerticalPhotoIfNeeded(uploadedImage);
          if (baked) finalStoryImageUrl = baked.url;
        }
        const result = await onPublishStory({
          mediaType,
          imageUrl: finalStoryImageUrl,
          videoUrl: mediaType === 'video' ? uploadedVideoUrl : undefined,
          textOverlay: textOverlay.trim() || description.trim() || undefined,
          filterCss: activeFilterCss,
        });
        if (!result.ok) {
          showStatus(result.error || 'Publication de story impossible.', 'error');
        } else {
          setPublishSheetOpen(false);
        }
      } finally {
        setPublishing(false);
      }
      return;
    }

    if (uploadFailed && lastUploadRef.current) {
      showStatus(
        'L’envoi du média a échoué. Appuyez sur « Réessayer » avant de publier.',
        'error'
      );
      return;
    }

    if (
      (mode === 'CAMÉRA' || mode === 'MONTAGE' || mode === 'PHOTO' || mode === 'MODÈLES') &&
      !uploadedVideoUrl &&
      !uploadedImage
    ) {
      showStatus(
        localPreviewVideo
          ? lastUploadRef.current
            ? 'L’envoi de votre vidéo n’a pas abouti. Appuyez sur « Réessayer ».'
            : 'L’envoi de votre vidéo n’a pas abouti. Réimportez le fichier avant de publier.'
          : 'Filmez une vidéo, prenez une photo ou importez un fichier depuis votre appareil.',
        'error'
      );
      return;
    }

    if (mode === 'TEXTE' && !textOverlay.trim()) {
      showStatus('Écrivez votre texte avant de publier.', 'error');
      return;
    }

    if (mode === 'CRÉER' && !svgMarkup.trim()) {
      showStatus('Créez ou générez un visuel avant de publier.', 'error');
      return;
    }

    const cleanLink = externalLink.trim();
    if (cleanLink) {
      try {
        const parsed = new URL(/^https?:\/\//i.test(cleanLink) ? cleanLink : `https://${cleanLink}`);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          showStatus('Le lien externe doit commencer par https:// ou http://.', 'error');
          return;
        }
      } catch {
        showStatus('Lien externe invalide. Exemple : https://exemple.com', 'error');
        return;
      }
    }

    const finalDescription =
      description.trim() ||
      (mode === 'TEXTE' ? textOverlay.trim() : 'Publication NEXORA');

    if (saveToDevice && (localPreviewVideo || uploadedVideoUrl || uploadedImage)) {
      try {
        const a = document.createElement('a');
        a.href = localPreviewVideo || uploadedVideoUrl || uploadedImage!;
        a.download = `nexora-creation-${Date.now()}`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch {
        // Ignore download fallback errors
      }
    }

    setPublishing(true);
    showStatus(null);
    try {
      const effectiveDurationSec =
        videoDurationReal > 0 && trimEnd > trimStart
          ? Math.max(1, Math.round(trimEnd - trimStart))
          : durationSec;
      const extractedHashtags = Array.from(
        new Set(
          (`${title} ${finalDescription}`.match(/#[\p{L}\p{N}_]{2,40}/gu) || []).slice(0, 12)
        )
      );
      let finalImageUrl =
        mode === 'TEXTE' || mode === 'CRÉER' ? undefined : uploadedImage;
      let finalThumbnailUrl =
        mode === 'TEXTE' || mode === 'CRÉER' ? undefined : thumbnailUrl;
      let finalWidth =
        mode === 'TEXTE' || mode === 'CRÉER' ? undefined : mediaMeta?.width || undefined;
      let finalHeight =
        mode === 'TEXTE' || mode === 'CRÉER' ? undefined : mediaMeta?.height || undefined;

      // Bake any horizontal/non-9:16 or user-framed photo into a real vertical 720x1280 JPEG before publishing
      if (finalImageUrl && !uploadedVideoUrl && mode !== 'TEXTE' && mode !== 'CRÉER') {
        const baked = await bakeVerticalPhotoIfNeeded(finalImageUrl);
        if (baked) {
          finalImageUrl = baked.url;
          finalThumbnailUrl = baked.url;
          finalWidth = baked.width;
          finalHeight = baked.height;
        }
      }

      const result = await onPublish({
        mode,
        title: title.trim() || undefined,
        description: finalDescription,
        hashtags: extractedHashtags.length > 0 ? extractedHashtags : undefined,
        musicTitle:
          audioMix === 'original'
            ? 'Son original · NEXORA'
            : selectedSound,
        imageUrl: finalImageUrl,
        videoUrl: mode === 'TEXTE' || mode === 'CRÉER' ? undefined : uploadedVideoUrl,
        thumbnailUrl: finalThumbnailUrl,
        videoWidth: finalWidth,
        videoHeight: finalHeight,
        svgMarkup: mode === 'CRÉER' ? svgMarkup : undefined,
        textOverlay: textOverlay.trim() || undefined,
        filterCss: activeFilterCss,
        templateLabel: activeTemplate?.label,
        stickers: selectedStickers.length > 0 ? selectedStickers : undefined,
        playbackSpeed,
        visibility,
        allowComments,
        allowDuet,
        allowStitch,
        coverLabel,
        effectLabel: activeEffect.id !== 'none' ? activeEffect.label : undefined,
        duetFromHandle: duetSource?.video.authorHandle,
        locationLabel: locationLabel.trim() || undefined,
        externalLink: cleanLink || undefined,
        isSponsored: disclosureOn,
        durationSec: effectiveDurationSec,
      });
      if (!result.ok) {
        showStatus(result.error || 'Publication impossible. Vérifiez votre connexion.', 'error');
      } else {
        onClearDuetSource?.();
        setPublishSheetOpen(false);
      }
    } finally {
      setPublishing(false);
    }
  };

  async function bakeVerticalPhotoIfNeeded(
    srcUrl: string
  ): Promise<{ url: string; width: number; height: number } | null> {
    const natW = mediaMeta?.width || 0;
    const natH = mediaMeta?.height || 0;
    const ratio = natW > 0 && natH > 0 ? natW / natH : 0;
    const alreadyVertical916 = ratio > 0 && Math.abs(ratio - 9 / 16) <= 0.04;
    const userAdjusted =
      Math.abs(photoCrop.panX) > 0.01 ||
      Math.abs(photoCrop.panY) > 0.01 ||
      photoCrop.zoom > 1.01;
    if (alreadyVertical916 && !userAdjusted) {
      return null;
    }
    const cropped = await renderVertical916ImageBlob(srcUrl, photoCrop, {
      width: 720,
      height: 1280,
      quality: 0.9,
    });
    if (!cropped) return null;
    let uploadRes = await uploadMediaWithProgress(
      cropped.blob,
      'image/jpeg',
      undefined,
      { bucket: 'thumbnails' }
    ).catch(() => null);
    if (uploadRes?.status === 401) {
      const refreshed = await ensureActiveSession(true);
      if (refreshed.authenticated) {
        uploadRes = await uploadMediaWithProgress(
          cropped.blob,
          'image/jpeg',
          undefined,
          { bucket: 'thumbnails' }
        ).catch(() => null);
      }
    }
    if (uploadRes?.ok && uploadRes.data?.url) {
      setUploadedImage(uploadRes.data.url);
      setThumbnailUrl(uploadRes.data.url);
      setMediaMeta((prev) => ({
        width: cropped.width,
        height: cropped.height,
        duration: prev?.duration || 0,
        sizeBytes: cropped.blob.size,
      }));
      setPhotoCrop(DEFAULT_VERTICAL_CROP);
      return { url: uploadRes.data.url, width: cropped.width, height: cropped.height };
    }
    return null;
  }

  const handleQuickPublishStory = async () => {
    if (uploadingMedia || publishing) return;
    if (!isAuthenticated && !getAuthToken()) {
      const check = await ensureActiveSession(true);
      if (!check.authenticated && !check.networkError) {
        showStatus('Connectez-vous pour publier votre Story.', 'error');
        onRequireAuth();
        return;
      }
    }
    if (!uploadedVideoUrl && !uploadedImage && !textOverlay.trim()) {
      showStatus('Ajoutez une photo, une vidéo ou un texte pour votre Story.', 'error');
      return;
    }
    setPublishing(true);
    showStatus(null);
    try {
      const mediaType: 'image' | 'video' | 'text' = uploadedVideoUrl
        ? 'video'
        : uploadedImage
          ? 'image'
          : 'text';
      let finalStoryImageUrl = mediaType === 'image' ? uploadedImage : undefined;
      if (mediaType === 'image' && uploadedImage) {
        const baked = await bakeVerticalPhotoIfNeeded(uploadedImage);
        if (baked) finalStoryImageUrl = baked.url;
      }
      const result = await onPublishStory({
        mediaType,
        imageUrl: finalStoryImageUrl,
        videoUrl: mediaType === 'video' ? uploadedVideoUrl : undefined,
        textOverlay: textOverlay.trim() || undefined,
        filterCss: activeFilterCss,
      });
      if (!result.ok) {
        showStatus(result.error || 'Publication de story impossible.', 'error');
      } else {
        showStatus('Story publiée pour 24h !', 'success', 2000);
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleClearPreview = () => {
    if (localPreviewVideo && localPreviewVideo.startsWith('blob:')) {
      URL.revokeObjectURL(localPreviewVideo);
    }
    setLocalPreviewVideo(undefined);
    setUploadedVideoUrl(undefined);
    setUploadedImage(undefined);
    autoStartAttemptedRef.current = false;
    setCameraError(false);
    setTextEditorOpen(false);
    setTemplatesTrayOpen(false);
    setGradingTrayOpen(false);
    setTrimTrayOpen(false);
    setGrading(DEFAULT_GRADING);
    setVideoDurationReal(0);
    setTrimStart(0);
    setTrimEnd(0);
    setPreviewCurrentTime(0);
    setMediaMeta(null);
    setCoverFrameUrl(undefined);
    setCoverTimeSec(0);
    setFitMode('cover');
    setPhotoCrop(DEFAULT_VERTICAL_CROP);
    setHasAdjustedCrop(false);
    setUploadProgress(0);
    setUploadFailed(false);
    lastUploadRef.current = null;
  };

  const handleLaunchRealLive = (config?: LiveLaunchConfig) => {
    const startNow = () => {
      stopCamera();
      if (config) {
        onStartLive(config);
        return;
      }
      const modeDef = getLiveModeDef(liveMode);
      onStartLive({
        title: liveTitle.trim() || description.trim() || modeDef.defaultTitle,
        liveMode,
        gameCategory: liveMode === 'gaming' ? liveGameCategory : undefined,
        goalUsd: liveGoalUsd > 0 ? liveGoalUsd : undefined,
        goalLabel: liveGoalUsd > 0 ? liveGoalLabel.trim() || 'Objectif de la communauté' : undefined,
        quality: liveQuality,
      });
    };
    if (!isAuthenticated && !getAuthToken()) {
      void ensureActiveSession(true).then((check) => {
        if (!check.authenticated && !check.networkError) {
          showStatus('Connectez-vous pour démarrer un LIVE en direct.', 'error');
          onRequireAuth();
          return;
        }
        startNow();
      });
      return;
    }
    startNow();
  };

  const handleSaveDraftClick = () => {
    onSaveDraft({
      mode,
      description: description.trim() || 'Brouillon NEXORA',
      musicTitle: selectedSound,
      imageUrl: mode === 'TEXTE' || mode === 'CRÉER' ? undefined : uploadedImage,
      videoUrl: mode === 'TEXTE' || mode === 'CRÉER' ? undefined : uploadedVideoUrl,
      svgMarkup: mode === 'CRÉER' ? svgMarkup : undefined,
      textOverlay: mode === 'TEXTE' || mode === 'MONTAGE' ? textOverlay : undefined,
      filterCss: activeFilterCss,
      stickers: selectedStickers.length > 0 ? selectedStickers : undefined,
      visibility,
      allowComments,
      allowDuet,
      allowStitch,
      durationSec,
    });
    showStatus('Brouillon sauvegardé !', 'success', 2200);
    setPublishSheetOpen(false);
  };

  const toggleSticker = (stk: string) => {
    setSelectedStickers((prev) =>
      prev.includes(stk)
        ? prev.filter((item) => item !== stk)
        : prev.length < 6
          ? [...prev, stk]
          : prev
    );
  };

  const activeVideoPreview = uploadedVideoUrl || localPreviewVideo;
  const beautyCss = beautyEnabled
    ? `brightness(${(1 + 0.14 * (retouchIntensity / 100)).toFixed(2)}) contrast(${(1 + 0.05 * (retouchIntensity / 100)).toFixed(2)}) saturate(${(1 + 0.14 * (retouchIntensity / 100)).toFixed(2)})`
    : '';
  const gradingCss = buildGradingCss(grading);
  const scaledFilterCss = buildScaledFilterCss(activeFilter, filterIntensity);
  const combinedFilterParts = [
    scaledFilterCss,
    activeEffect.css || '',
    beautyCss,
    gradingCss,
  ].filter(Boolean);
  const activeFilterCss =
    combinedFilterParts.length > 0 ? combinedFilterParts.join(' ') : undefined;

  const effectiveDurationSec =
    videoDurationReal > 0 && trimEnd > trimStart
      ? Math.max(1, Math.round(trimEnd - trimStart))
      : durationSec;

  const resolutionLabel =
    mediaMeta && mediaMeta.width > 0 && mediaMeta.height > 0
      ? `${mediaMeta.width}×${mediaMeta.height}`
      : undefined;

  const isPreviewStage = Boolean(
    (activeVideoPreview || uploadedImage) && mode !== 'CRÉER' && mode !== 'LIVE'
  );
  const activeMainTab: 'LIVE' | 'CAMÉRA' | 'CRÉER' =
    mode === 'LIVE' ? 'LIVE' : mode === 'CRÉER' ? 'CRÉER' : 'CAMÉRA';

  const switchMainTab = (tab: 'LIVE' | 'CAMÉRA' | 'CRÉER') => {
    if (tab === 'CRÉER') {
      stopCamera();
      setMode('CRÉER');
    } else if (tab === 'LIVE') {
      setMode('LIVE');
    } else {
      setMode('CAMÉRA');
      if (!cameraActive && !uploadedVideoUrl && !localPreviewVideo && !uploadedImage) {
        void startCameraStream(facingMode);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-40 w-full h-dvh bg-black text-white flex flex-col overflow-hidden select-none">
      {/* Status Toast (hidden when Publish Sheet shows its own inline banner) */}
      {statusMsg && !publishSheetOpen && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[60] px-4 max-w-sm w-full pointer-events-none">
          <div
            className={`pointer-events-auto py-2 px-3.5 rounded-xl bg-neutral-900/95 border text-xs font-semibold text-white flex items-center justify-center gap-2 shadow-lg ${
              statusTone === 'error'
                ? 'border-[#FE2C55]/80'
                : statusTone === 'success'
                  ? 'border-emerald-400/70'
                  : 'border-[#25F4EE]/50'
            }`}
          >
            {uploadingMedia && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#25F4EE] shrink-0" />
            )}
            {statusTone === 'error' && !uploadingMedia && (
              <AlertCircle className="w-3.5 h-3.5 text-[#FE2C55] shrink-0" />
            )}
            <span className="flex-1 text-center">{statusMsg}</span>
            {uploadFailed && lastUploadRef.current && !uploadingMedia && (
              <button
                type="button"
                onClick={handleRetryUpload}
                className="shrink-0 px-2.5 py-1 rounded-lg bg-[#FE2C55] hover:bg-[#e8244b] text-white text-[11px] font-bold cursor-pointer"
              >
                Réessayer
              </button>
            )}
            {!uploadingMedia && (
              <button
                type="button"
                onClick={() => setStatusMsg(null)}
                aria-label="Fermer le message"
                className="shrink-0 w-5 h-5 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* =================================================================
          1. PREVIEW / EDITOR STAGE (after capture or import) — TikTok 19:44
          ================================================================= */}
      {isPreviewStage ? (
        <div className="relative flex-1 min-h-0 flex flex-col bg-black overflow-hidden">
          {/* Full-screen 9:16 Edge-to-Edge Studio Viewport (ZERO gray bands) */}
          <div className="relative flex-1 min-h-0 w-full h-full overflow-hidden bg-black">
            <div
              ref={cropStageRef}
              className={`relative w-full h-full overflow-hidden bg-black flex items-center justify-center ${
                !activeVideoPreview && uploadedImage ? 'touch-none select-none cursor-grab active:cursor-grabbing' : ''
              }`}
              onClick={() => {
                if (cropDragRef.current?.moved) return;
                const v = uploadedPreviewVideoRef.current;
                if (!activeVideoPreview || !v) return;
                if (v.paused) {
                  void v.play().catch(() => {});
                  setPreviewPlaying(true);
                } else {
                  v.pause();
                  setPreviewPlaying(false);
                }
              }}
              onPointerDown={(e) => {
                if (activeVideoPreview || !uploadedImage) return;
                if (e.pointerType === 'touch') return; // Handled via touch events to support 2-finger pinch
                cropDragRef.current = {
                  pointerId: e.pointerId,
                  startX: e.clientX,
                  startY: e.clientY,
                  startPanX: photoCrop.panX,
                  startPanY: photoCrop.panY,
                  moved: false,
                };
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore capture error
                }
              }}
              onPointerMove={(e) => {
                const drag = cropDragRef.current;
                if (!drag || drag.pointerId !== e.pointerId) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const dx = e.clientX - drag.startX;
                const dy = e.clientY - drag.startY;
                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
                const sensX = Math.max(120, rect.width * 0.55);
                const sensY = Math.max(180, rect.height * 0.55);
                setHasAdjustedCrop(true);
                setPhotoCrop((prev) =>
                  clampVerticalCrop({
                    ...prev,
                    panX: drag.startPanX - dx / sensX,
                    panY: drag.startPanY - dy / sensY,
                  })
                );
              }}
              onPointerUp={(e) => {
                if (cropDragRef.current?.pointerId === e.pointerId) {
                  cropDragRef.current = null;
                }
              }}
              onPointerCancel={() => {
                cropDragRef.current = null;
              }}
              onTouchStart={(e) => {
                if (activeVideoPreview || !uploadedImage) return;
                if (e.touches.length === 2) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  cropPinchRef.current = {
                    startDist: Math.max(10, Math.hypot(dx, dy)),
                    startZoom: photoCrop.zoom,
                  };
                  cropDragRef.current = null;
                } else if (e.touches.length === 1) {
                  cropPinchRef.current = null;
                  cropDragRef.current = {
                    pointerId: -1,
                    startX: e.touches[0].clientX,
                    startY: e.touches[0].clientY,
                    startPanX: photoCrop.panX,
                    startPanY: photoCrop.panY,
                    moved: false,
                  };
                }
              }}
              onTouchMove={(e) => {
                if (activeVideoPreview || !uploadedImage) return;
                if (e.touches.length === 2 && cropPinchRef.current) {
                  const dx = e.touches[0].clientX - e.touches[1].clientX;
                  const dy = e.touches[0].clientY - e.touches[1].clientY;
                  const dist = Math.hypot(dx, dy);
                  const nextZoom =
                    cropPinchRef.current.startZoom * (dist / cropPinchRef.current.startDist);
                  setHasAdjustedCrop(true);
                  setPhotoCrop((prev) => clampVerticalCrop({ ...prev, zoom: nextZoom }));
                  return;
                }
                const drag = cropDragRef.current;
                if (e.touches.length === 1 && drag && drag.pointerId === -1) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const dx = e.touches[0].clientX - drag.startX;
                  const dy = e.touches[0].clientY - drag.startY;
                  if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
                  const sensX = Math.max(120, rect.width * 0.55);
                  const sensY = Math.max(180, rect.height * 0.55);
                  setHasAdjustedCrop(true);
                  setPhotoCrop((prev) =>
                    clampVerticalCrop({
                      ...prev,
                      panX: drag.startPanX - dx / sensX,
                      panY: drag.startPanY - dy / sensY,
                    })
                  );
                }
              }}
              onTouchEnd={(e) => {
                if (e.touches.length < 2) cropPinchRef.current = null;
                if (e.touches.length === 0) cropDragRef.current = null;
              }}
              onWheel={(e) => {
                if (activeVideoPreview || !uploadedImage) return;
                if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
                const factor = e.deltaY < 0 ? 1.08 : 0.92;
                setHasAdjustedCrop(true);
                setPhotoCrop((prev) =>
                  clampVerticalCrop({ ...prev, zoom: prev.zoom * factor })
                );
              }}
            >
              {activeVideoPreview ? (
                <>
                  <video
                    ref={uploadedPreviewVideoRef}
                    src={activeVideoPreview}
                    autoPlay
                    loop
                    muted={previewMuted}
                    playsInline
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget;
                      const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
                      if (dur > 0) {
                        setVideoDurationReal(dur);
                        setTrimStart(0);
                        setTrimEnd(dur);
                        setDurationSec(Math.max(1, Math.round(dur)));
                      }
                      setMediaMeta((prev) => ({
                        width: v.videoWidth || prev?.width || 0,
                        height: v.videoHeight || prev?.height || 0,
                        duration: dur || prev?.duration || 0,
                        sizeBytes: prev?.sizeBytes,
                      }));
                      if (v.videoWidth > 0 && v.videoHeight > 0) {
                        setFitMode(getMediaFitMode(v.videoWidth, v.videoHeight));
                      }
                    }}
                    onTimeUpdate={(e) => {
                      const v = e.currentTarget;
                      const t = v.currentTime;
                      if (trimEnd > trimStart + 0.5 && t >= trimEnd) {
                        v.currentTime = trimStart;
                        setPreviewCurrentTime(trimStart);
                        return;
                      }
                      setPreviewCurrentTime(t);
                    }}
                    onPlay={() => setPreviewPlaying(true)}
                    onPause={() => setPreviewPlaying(false)}
                    style={{ filter: activeFilterCss }}
                    className="relative z-0 w-full h-full object-cover object-center"
                  />
                  {!previewPlaying && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none bg-black/20">
                      <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-sm border border-white/25 flex items-center justify-center">
                        <Play className="w-6 h-6 fill-white text-white ml-0.5" />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                uploadedImage && (
                  <>
                    <img
                      src={uploadedImage}
                      alt="Aperçu création"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      onLoad={(e) => {
                        const img = e.currentTarget;
                        setMediaMeta((prev) => ({
                          width: img.naturalWidth || prev?.width || 0,
                          height: img.naturalHeight || prev?.height || 0,
                          duration: prev?.duration || 0,
                          sizeBytes: prev?.sizeBytes,
                        }));
                        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                          setFitMode(getMediaFitMode(img.naturalWidth, img.naturalHeight));
                        }
                      }}
                      style={{
                        filter: activeFilterCss,
                        ...getVerticalCropStyle(photoCrop),
                      }}
                      className="relative z-0 w-full h-full object-cover pointer-events-none select-none"
                    />
                    {mediaMeta && mediaMeta.width > mediaMeta.height && !hasAdjustedCrop && (
                      <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-black/65 backdrop-blur-xs text-[11px] font-medium text-white whitespace-nowrap">
                        Glisse pour cadrer · Pince pour zoomer
                      </div>
                    )}
                    {(Math.abs(photoCrop.panX) > 0.02 ||
                      Math.abs(photoCrop.panY) > 0.02 ||
                      photoCrop.zoom > 1.02) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhotoCrop(DEFAULT_VERTICAL_CROP);
                        }}
                        className="absolute bottom-20 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-full bg-black/75 hover:bg-black/90 text-[11px] font-semibold text-white whitespace-nowrap cursor-pointer"
                      >
                        Recentrer ({photoCrop.zoom.toFixed(1)}x)
                      </button>
                    )}
                  </>
                )
              )}
            </div>

            {/* Active text overlay preview with real positioning & style */}
            {textOverlay.trim() && (
              <div
                className={`absolute inset-x-6 z-20 pointer-events-none text-center ${
                  textPosition === 'top'
                    ? 'top-[18%]'
                    : textPosition === 'bottom'
                      ? 'bottom-[28%]'
                      : 'top-[36%]'
                }`}
              >
                <span
                  style={{ color: textStyle === 'accent' ? '#FFFFFF' : textColor }}
                  className={`inline-block px-3.5 py-1.5 rounded-lg font-display font-extrabold text-xl max-w-[90%] break-words ${
                    textStyle === 'box'
                      ? 'bg-black/65 backdrop-blur-xs'
                      : textStyle === 'accent'
                        ? 'bg-[#FE2C55]'
                        : 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]'
                  }`}
                >
                  {textOverlay}
                </span>
              </div>
            )}

            {/* Active Stickers Overlay */}
            {selectedStickers.length > 0 && (
              <div className="absolute top-20 left-4 z-20 flex flex-wrap gap-2 max-w-[220px]">
                {selectedStickers.map((stk) => (
                  <button
                    key={stk}
                    type="button"
                    onClick={() => toggleSticker(stk)}
                    title="Cliquer pour retirer le sticker"
                    className="text-3xl drop-shadow-lg hover:scale-110 transition-transform cursor-pointer"
                  >
                    {stk}
                  </button>
                ))}
              </div>
            )}

            {/* Real Upload Progress Overlay */}
            {uploadingMedia && (
              <div className="absolute top-16 inset-x-4 max-w-sm mx-auto z-40 rounded-xl bg-black/85 backdrop-blur-md border border-white/15 px-3.5 py-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#25F4EE]" />
                    <span>Envoi de votre vidéo...</span>
                  </span>
                  <span className="tabular-nums text-[#25F4EE]">{uploadProgress} %</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#25F4EE] transition-all duration-150"
                    style={{ width: `${Math.max(5, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Top bar: < back left + real Sound selector center + Mute toggle right */}
            <header className="absolute top-0 left-0 right-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] px-3.5 flex items-center justify-between bg-gradient-to-b from-black/65 to-transparent pb-4">
              <button
                type="button"
                onClick={handleClearPreview}
                aria-label="Revenir à la caméra"
                className="w-10 h-10 flex items-center justify-center text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]"
              >
                <ChevronLeft className="w-7 h-7" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => setSoundPickerOpen(true)}
                className="h-9 px-3.5 rounded-full bg-black/65 backdrop-blur-sm border border-white/15 text-white text-[12.5px] font-semibold inline-flex items-center gap-2 max-w-[230px] cursor-pointer"
              >
                <Music className="w-3.5 h-3.5 text-[#25F4EE] shrink-0" />
                <span className="truncate">
                  {audioMix === 'original' ? 'Son original' : selectedSound || 'Ajouter un son'}
                </span>
              </button>

              {activeVideoPreview ? (
                <button
                  type="button"
                  onClick={() => setPreviewMuted((m) => !m)}
                  aria-label={previewMuted ? 'Activer le son' : 'Couper le son'}
                  className="w-10 h-10 flex items-center justify-center text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.8)]"
                >
                  {previewMuted ? (
                    <VolumeX className="w-5 h-5 text-white/80" />
                  ) : (
                    <Volume2 className="w-5 h-5 text-[#25F4EE]" />
                  )}
                </button>
              ) : (
                <div className="w-10 h-10" aria-hidden="true" />
              )}
            </header>

            {/* Right Vertical Pro Studio Rail — overlaid directly over the 9:16 video */}
            <div className="absolute right-3 top-18 bottom-20 z-20 flex flex-col items-center gap-3 overflow-y-auto no-scrollbar py-1">
              <button
                type="button"
                onClick={() => setPublishSheetOpen(true)}
                aria-label="Paramètres de publication"
                className="shrink-0 flex flex-col items-center gap-0.5 text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform"
              >
                <Settings className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium text-white/90">Param.</span>
              </button>

              {activeVideoPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setTrimTrayOpen((v) => !v);
                    setGradingTrayOpen(false);
                    setFiltersTrayOpen(false);
                    setEffectsTrayOpen(false);
                    setStickersTrayOpen(false);
                    setTextEditorOpen(false);
                  }}
                  aria-label="Couper et timeline"
                  className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                    trimTrayOpen || trimStart > 0.2 || (videoDurationReal > 0 && trimEnd < videoDurationReal - 0.2)
                      ? 'text-[#FE2C55]'
                      : 'text-white'
                  }`}
                >
                  <Scissors className="w-[21px] h-[21px]" strokeWidth={2} />
                  <span className="text-[10px] font-medium opacity-90">Couper</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setTextEditorOpen((v) => !v);
                  setTrimTrayOpen(false);
                  setTemplatesTrayOpen(false);
                  setGradingTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setStickersTrayOpen(false);
                }}
                aria-label="Ajouter du texte"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  textEditorOpen || textOverlay.trim() ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                <span className="font-display font-extrabold text-[17px] leading-[21px]">
                  Aa
                </span>
                <span className="text-[10px] font-medium opacity-90">Texte</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTemplatesTrayOpen((v) => !v);
                  setTrimTrayOpen(false);
                  setGradingTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setStickersTrayOpen(false);
                  setTextEditorOpen(false);
                }}
                aria-label="Modèles de vidéos"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  templatesTrayOpen || selectedTemplateId ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                <LayoutTemplate className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium opacity-90">Modèles</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGradingTrayOpen((v) => !v);
                  setTemplatesTrayOpen(false);
                  setTrimTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setStickersTrayOpen(false);
                  setTextEditorOpen(false);
                }}
                aria-label="Étalonnage couleur"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  gradingTrayOpen || gradingCss ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                <SunMedium className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium opacity-90">Lumière</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFiltersTrayOpen((v) => !v);
                  setTrimTrayOpen(false);
                  setTemplatesTrayOpen(false);
                  setGradingTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setStickersTrayOpen(false);
                  setTextEditorOpen(false);
                }}
                aria-label="Filtres"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  selectedFilterId !== 'none' ? 'text-[#FE2C55]' : 'text-white'
                }`}
              >
                <SlidersHorizontal className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium opacity-90">Filtres</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEffectsTrayOpen((v) => !v);
                  setTrimTrayOpen(false);
                  setTemplatesTrayOpen(false);
                  setGradingTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setStickersTrayOpen(false);
                  setTextEditorOpen(false);
                }}
                aria-label="Effets"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  selectedEffectId !== 'none' ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                <Sparkles className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium opacity-90">Effets</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStickersTrayOpen((v) => !v);
                  setTrimTrayOpen(false);
                  setTemplatesTrayOpen(false);
                  setGradingTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setTextEditorOpen(false);
                }}
                aria-label="Stickers"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  selectedStickers.length > 0 ? 'text-amber-400' : 'text-white'
                }`}
              >
                <Smile className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium opacity-90">Stickers</span>
              </button>

              <button
                type="button"
                onClick={() => setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
                aria-label={fitMode === 'cover' ? 'Distance normale' : 'Remplir 9:16'}
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  fitMode === 'contain' ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                {fitMode === 'contain' ? (
                  <Minimize2 className="w-[21px] h-[21px]" strokeWidth={2} />
                ) : (
                  <Maximize2 className="w-[21px] h-[21px]" strokeWidth={2} />
                )}
                <span className="text-[10px] font-medium">
                  {fitMode === 'contain' ? 'Normal' : '9:16'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const idx = SPEEDS.indexOf(playbackSpeed);
                  const nextSpeed = SPEEDS[(idx + 1) % SPEEDS.length];
                  setPlaybackSpeed(nextSpeed);
                  showStatus(`Vitesse : ${nextSpeed}x`, 'info', 1300);
                }}
                aria-label="Vitesse de lecture"
                className="shrink-0 flex flex-col items-center gap-0.5 text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform"
              >
                <Gauge className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-semibold tabular-nums text-white/90">
                  {playbackSpeed}x
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setAudioMix((prev) =>
                    prev === 'mix' ? 'original' : prev === 'original' ? 'music' : 'mix'
                  );
                  showStatus(
                    audioMix === 'mix'
                      ? 'Audio : Original'
                      : audioMix === 'original'
                        ? 'Audio : Musique'
                        : 'Audio : Mix équilibré',
                    'info',
                    1400
                  );
                }}
                aria-label="Mix Audio"
                className="shrink-0 flex flex-col items-center gap-0.5 text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform"
              >
                <Mic className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium text-white/90">
                  {audioMix === 'mix' ? 'Mix' : audioMix === 'original' ? 'Voix' : 'Son'}
                </span>
              </button>
            </div>

            {/* Trim / Timeline Studio Tray */}
            {trimTrayOpen && activeVideoPreview && (
              <div className="absolute bottom-18 left-3 right-3 z-30 max-w-md mx-auto">
                <StudioTrimBar
                  duration={videoDurationReal || durationSec}
                  currentTime={previewCurrentTime}
                  trimStart={trimStart}
                  trimEnd={trimEnd || videoDurationReal || durationSec}
                  isPlaying={previewPlaying}
                  isMuted={previewMuted}
                  fitMode={fitMode}
                  onTogglePlay={() => {
                    const v = uploadedPreviewVideoRef.current;
                    if (!v) return;
                    if (v.paused) void v.play().catch(() => {});
                    else v.pause();
                  }}
                  onToggleMute={() => setPreviewMuted((m) => !m)}
                  onToggleFit={() => setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
                  onSeek={(sec) => {
                    const v = uploadedPreviewVideoRef.current;
                    if (v) v.currentTime = sec;
                    setPreviewCurrentTime(sec);
                  }}
                  onChangeTrimStart={(sec) => {
                    setTrimStart(sec);
                    const v = uploadedPreviewVideoRef.current;
                    if (v) v.currentTime = sec;
                    setPreviewCurrentTime(sec);
                  }}
                  onChangeTrimEnd={(sec) => setTrimEnd(sec)}
                  onResetTrim={() => {
                    setTrimStart(0);
                    setTrimEnd(videoDurationReal || durationSec);
                  }}
                />
              </div>
            )}

            {/* Color Grading Studio Tray */}
            {gradingTrayOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 max-w-md mx-auto">
                <StudioGradingTray
                  grading={grading}
                  onChange={setGrading}
                  onReset={() => setGrading(DEFAULT_GRADING)}
                />
              </div>
            )}

            {/* Pro Text Studio Tray */}
            {textEditorOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 p-3 rounded-2xl bg-black/90 backdrop-blur-md border border-white/15 space-y-2.5 max-w-md mx-auto">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={textOverlay}
                    onChange={(e) => setTextOverlay(e.target.value)}
                    placeholder="Écrire un titre sur la vidéo..."
                    autoFocus
                    className="flex-1 h-10 px-3 rounded-xl bg-neutral-900 text-sm text-white placeholder:text-neutral-400 focus:outline-none focus:ring-1 focus:ring-[#25F4EE]"
                  />
                  <button
                    type="button"
                    onClick={() => setTextEditorOpen(false)}
                    className="h-10 px-3.5 rounded-xl bg-[#25F4EE] text-black text-xs font-extrabold cursor-pointer"
                  >
                    OK
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1">
                    {(['top', 'center', 'bottom'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setTextPosition(pos)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                          textPosition === pos ? 'bg-white text-black' : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {pos === 'top' ? 'Haut' : pos === 'center' ? 'Centre' : 'Bas'}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {(['box', 'accent', 'plain'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTextStyle(st)}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                          textStyle === st ? 'bg-[#FE2C55] text-white' : 'bg-neutral-800 text-neutral-300'
                        }`}
                      >
                        {st === 'box' ? 'Fond' : st === 'accent' ? 'Rose' : 'Pur'}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {TEXT_COLORS.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setTextColor(col)}
                        aria-label={`Couleur ${col}`}
                        style={{ backgroundColor: col }}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${
                          textColor === col ? 'border-white scale-110 ring-1 ring-[#25F4EE]' : 'border-white/30'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Chic Video Templates Gallery */}
            {templatesTrayOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 max-w-md mx-auto">
                <StudioTemplatesGallery
                  selectedTemplateId={selectedTemplateId}
                  previewImageUrl={uploadedImage}
                  previewVideoUrl={activeVideoPreview}
                  onSelectTemplate={handleSelectTemplate}
                  onReset={handleResetTemplate}
                  onClose={() => setTemplatesTrayOpen(false)}
                />
              </div>
            )}

            {/* Chic Categorized Video Filters Gallery with Intensity Slider */}
            {filtersTrayOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 max-w-md mx-auto">
                <StudioFiltersGallery
                  selectedFilterId={selectedFilterId}
                  filterIntensity={filterIntensity}
                  previewImageUrl={uploadedImage}
                  previewVideoUrl={activeVideoPreview}
                  onSelectFilter={(id) => {
                    setSelectedFilterId(id);
                    if (id !== selectedFilterId) setFilterIntensity(id === 'none' ? 0 : 90);
                  }}
                  onChangeIntensity={setFilterIntensity}
                  onClose={() => setFiltersTrayOpen(false)}
                />
              </div>
            )}

            {/* Quick Effects Pop-up Tray */}
            {effectsTrayOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 p-2.5 rounded-2xl bg-neutral-950/94 backdrop-blur-xl border border-white/15 flex items-center gap-2 overflow-x-auto no-scrollbar max-w-md mx-auto shadow-2xl">
                {STUDIO_EFFECTS.map((eff) => (
                  <button
                    key={eff.id}
                    type="button"
                    onClick={() => {
                      setSelectedEffectId(eff.id);
                      setEffectsTrayOpen(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
                      eff.id === selectedEffectId
                        ? 'bg-[#25F4EE] border-[#25F4EE] text-black'
                        : 'bg-white/[0.06] border-white/10 text-neutral-200 hover:bg-white/[0.12]'
                    }`}
                  >
                    {eff.label}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Stickers Pop-up Tray */}
            {stickersTrayOpen && (
              <div className="absolute bottom-18 left-3 right-3 z-30 p-2.5 rounded-2xl bg-black/90 backdrop-blur-md border border-white/15 flex items-center gap-2 overflow-x-auto no-scrollbar max-w-md mx-auto">
                {STICKER_OPTIONS.map((stk) => (
                  <button
                    key={stk}
                    type="button"
                    onClick={() => toggleSticker(stk)}
                    className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center shrink-0 cursor-pointer ${
                      selectedStickers.includes(stk)
                        ? 'bg-[#FE2C55]/30 border border-[#FE2C55]'
                        : 'bg-neutral-900'
                    }`}
                  >
                    {stk}
                  </button>
                ))}
              </div>
            )}

            {/* Compact Media Strip & Metadata */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
              {resolutionLabel && (
                <span className="hidden sm:inline px-2 py-1 rounded-md bg-black/65 text-[10px] font-medium text-white/80 tabular-nums">
                  {resolutionLabel}
                </span>
              )}
              <div className="w-10 h-10 rounded-lg overflow-hidden border-2 border-white bg-black">
                {activeVideoPreview ? (
                  <video
                    src={activeVideoPreview}
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  uploadedImage && (
                    <img
                      src={uploadedImage}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  )
                )}
              </div>
              <label
                title="Remplacer le média"
                className="w-10 h-10 rounded-lg bg-black/65 border border-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <input
                  type="file"
                  accept="image/*,video/*"
                  disabled={uploadingMedia}
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Bottom Dual Actions: Ta Story | Suivant — overlaid on pure black bar */}
          <footer className="relative z-30 bg-black px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="max-w-md mx-auto grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={uploadingMedia || publishing}
                onClick={() => void handleQuickPublishStory()}
                className="h-12 rounded-xl bg-white hover:bg-neutral-100 disabled:opacity-60 text-neutral-950 text-[15px] font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span className="w-6 h-6 rounded-full overflow-hidden border border-[#25F4EE] bg-black flex items-center justify-center shrink-0">
                  {currentUserAvatar ? (
                    <img
                      src={currentUserAvatar}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <NexoraAvatarCrest size={22} />
                  )}
                </span>
                <span>Ta Story</span>
              </button>

              <button
                type="button"
                onClick={() => setPublishSheetOpen(true)}
                className="h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e52349] text-white text-[15px] font-bold inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                Suivant
              </button>
            </div>
          </footer>
        </div>
      ) : (
        /* =================================================================
           2. FULL-SCREEN TIKTOK CAMERA / LIVE / CRÉER STAGE
           ================================================================= */
        <>
          {/* Full-screen Edge-to-Edge Live Camera Frame (zero margins, zero black corner cutouts) */}
          <div className="relative flex-1 min-h-0 w-full h-full overflow-hidden bg-black">
            {mode === 'CRÉER' ? (
              <div className="w-full h-full overflow-y-auto px-3 sm:px-6 pt-16 pb-4 bg-black">
                <div className="max-w-3xl mx-auto rounded-2xl bg-neutral-950 border border-neutral-800 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-bold text-sm sm:text-base">
                        Studio de calques SVG
                      </h2>
                      <p className="text-xs text-neutral-400">
                        Modifiez les calques ou générez un visuel puis appuyez sur Suivant.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPublishSheetOpen(true)}
                      className="h-9 px-4 rounded-full bg-[#FE2C55] text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Suivant
                    </button>
                  </div>
                  <SvgLayerEditor value={svgMarkup} onChange={setSvgMarkup} />
                </div>
              </div>
            ) : mode === 'TEXTE' ? (
              <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-black to-[#FE2C55]/35 px-6 flex flex-col items-center justify-center text-center gap-4">
                <p className="font-display font-extrabold text-3xl text-white max-w-sm break-words">
                  {textOverlay || 'Écrivez votre texte'}
                </p>
                <input
                  type="text"
                  value={textOverlay}
                  onChange={(e) => setTextOverlay(e.target.value)}
                  placeholder="Écrivez votre texte..."
                  autoFocus
                  className="w-full max-w-xs h-12 px-4 rounded-xl bg-black/55 backdrop-blur-md border border-white/25 text-center text-base text-white placeholder:text-white/50 focus:outline-none focus:border-white"
                />
              </div>
            ) : (
              /* Real full-bleed live camera — auto-adapts to prevent forehead zoom while keeping zero black bands */
              <div
                ref={cameraStageRef}
                className="relative w-full h-full overflow-hidden bg-black touch-pan-y"
              >
                <video
                  ref={(el) => {
                    videoPreviewRef.current = el;
                    if (el && streamRef.current && el.srcObject !== streamRef.current) {
                      el.srcObject = streamRef.current;
                      void el.play().catch(() => {});
                    }
                  }}
                  autoPlay
                  muted
                  playsInline
                  style={{
                    filter: activeFilterCss,
                    transform: (() => {
                      const mirror = facingMode === 'user' ? 'scaleX(-1) ' : '';
                      const hasTrueUltraWide = Boolean(hwZoomRange && hwZoomRange.min < 1);
                      let cssScale = 1;
                      if (hwZoomActive && hasTrueUltraWide) {
                        cssScale = hwZoomRange && zoomLevel > hwZoomRange.max ? zoomLevel / hwZoomRange.max : 1;
                      } else if (zoomLevel <= 1) {
                        cssScale = 1;
                      } else {
                        cssScale = zoomLevel;
                      }
                      const scaleStr = cssScale > 1.001 ? `scale(${cssScale.toFixed(3)})` : '';
                      return `${mirror}${scaleStr}`.trim() || undefined;
                    })(),
                  }}
                  className="absolute inset-0 w-full h-full min-w-full min-h-full z-[1] object-cover object-center m-0 max-h-none transition-transform duration-150 opacity-100 pointer-events-none"
                />

                {/* Soft full-screen front-camera flash fill when active */}
                {screenTorch && (
                  <div className="absolute inset-0 pointer-events-none border-[18px] border-white/90 shadow-[inset_0_0_80px_rgba(255,255,255,0.55)] z-10" />
                )}

                {/* Subtle edge-only legibility gradients over the full-screen live video */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-28 z-[5] bg-gradient-to-b from-black/45 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 z-[5] bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                {/* LIVE mode subtle overlay when no camera stream */}
                {mode === 'LIVE' && !cameraActive && (
                  <img
                    src="/assets/images/live-backdrop.jpg"
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                  />
                )}

                {/* Disposition overlays: 3x3 Grid or Split 2-frame */}
                {layoutMode === 'grid' && (
                  <div className="absolute inset-0 z-10 pointer-events-none grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/25" />
                    ))}
                  </div>
                )}
                {layoutMode === 'split' && (
                  <div className="absolute inset-0 z-10 pointer-events-none flex flex-col">
                    <div className="flex-1 border-b-2 border-white/45" />
                    <div className="flex-1" />
                  </div>
                )}

                {/* Format visual framing guides (non-destructive: recorded video is never cropped) */}
                {captureRatio === '3:4' && (
                  <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between">
                    <div className="h-[11%] bg-black/45 border-b border-white/30" />
                    <div className="h-[11%] bg-black/45 border-t border-white/30" />
                  </div>
                )}
                {captureRatio === '1:1' && (
                  <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between">
                    <div className="h-[22%] bg-black/50 border-b border-white/35" />
                    <div className="h-[22%] bg-black/50 border-t border-white/35" />
                  </div>
                )}

                {/* Duet / Collage badge */}
                {duetSource && (
                  <div className="absolute top-16 left-3 right-28 z-20 p-2 rounded-2xl bg-black/65 backdrop-blur-md border border-[#25F4EE]/45 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Columns2 className="w-4 h-4 text-[#25F4EE] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {duetSource.mode === 'duo' ? 'Duo' : 'Collage'} · {duetSource.video.authorHandle}
                        </div>
                      </div>
                    </div>
                    {onClearDuetSource && (
                      <button
                        type="button"
                        onClick={onClearDuetSource}
                        aria-label="Quitter le mode Duo"
                        className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Teleprompter floating panel */}
                {teleprompterOpen && mode !== 'LIVE' && (
                  <div className="absolute top-20 left-4 right-28 z-20 rounded-2xl bg-black/60 backdrop-blur-md border border-white/20 p-3 space-y-2 shadow-xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#25F4EE] uppercase tracking-wide">
                        Téléprompteur
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTeleprompterEditing((v) => !v)}
                          className="px-2 py-0.5 rounded-md bg-white/15 text-[10.5px] font-semibold text-white cursor-pointer"
                        >
                          {teleprompterEditing ? 'OK' : 'Modifier'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeleprompterPlaying((v) => !v)}
                          aria-label={teleprompterPlaying ? 'Pause' : 'Défiler'}
                          className="w-6 h-6 rounded-full bg-[#FE2C55] flex items-center justify-center text-white cursor-pointer"
                        >
                          {teleprompterPlaying ? (
                            <Pause className="w-3 h-3 fill-white" />
                          ) : (
                            <Play className="w-3 h-3 fill-white ml-0.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTeleprompterPlaying(false);
                            setTeleprompterOpen(false);
                          }}
                          aria-label="Fermer le téléprompteur"
                          className="w-6 h-6 rounded-full bg-white/15 flex items-center justify-center text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {teleprompterEditing ? (
                      <textarea
                        value={teleprompterText}
                        onChange={(e) => setTeleprompterText(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg bg-black/60 border border-white/20 p-2 text-xs text-white focus:outline-none focus:border-[#25F4EE] resize-none"
                      />
                    ) : (
                      <div
                        ref={teleprompterScrollRef}
                        className="max-h-24 overflow-y-auto no-scrollbar text-[13px] font-semibold leading-relaxed text-white whitespace-pre-line"
                      >
                        {teleprompterText}
                      </div>
                    )}
                  </div>
                )}

                {/* Countdown overlay */}
                {countdown !== null && (
                  <div className="absolute inset-0 z-30 bg-black/35 flex items-center justify-center pointer-events-none">
                    <span className="font-display font-extrabold text-8xl text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] animate-pulse">
                      {countdown}
                    </span>
                  </div>
                )}

                {/* Recording Top Progress Bar */}
                {isRecording && (
                  <div className="absolute top-[max(0.65rem,env(safe-area-inset-top))] left-14 right-14 z-30 space-y-1.5">
                    <div className="relative h-1 rounded-full bg-white/30 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          isPausedRecording ? 'bg-amber-400' : 'bg-[#FE2C55]'
                        }`}
                        style={{
                          width: `${Math.min(100, (recordingSec / Math.max(15, durationSec)) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-center">
                      <div className="px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-sm text-white text-[11px] tabular-nums font-semibold flex items-center gap-1.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isPausedRecording ? 'bg-amber-400' : 'bg-[#FE2C55] animate-pulse'
                          }`}
                        />
                        <span>
                          {String(Math.floor(recordingSec / 60)).padStart(2, '0')}:
                          {String(recordingSec % 60).padStart(2, '0')}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Retouche Intensity Slider (only when Retouche active & no tray covering) */}
                {beautyEnabled && mode !== 'LIVE' && !filtersTrayOpen && !effectsTrayOpen && !stickersTrayOpen && !isRecording && (
                  <div className="absolute bottom-[calc(14.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-20 w-[68%] max-w-[260px] flex items-center gap-2.5 px-3 py-1.5 rounded-full bg-black/50 backdrop-blur-md">
                    <span className="text-[11px] font-semibold text-white shrink-0">Retouche</span>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      value={retouchIntensity}
                      onChange={(e) => setRetouchIntensity(Number(e.target.value))}
                      aria-label="Intensité retouche"
                      className="flex-1 accent-[#FE2C55] h-1"
                    />
                    <span className="text-[11px] font-mono-num text-white/90 w-7 text-right">
                      {retouchIntensity}
                    </span>
                  </div>
                )}

                {/* Chic Templates Gallery when user chooses Modèles from ^ menu */}
                {mode === 'MODÈLES' && (
                  <div className="absolute bottom-[calc(14.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-30">
                    <StudioTemplatesGallery
                      selectedTemplateId={selectedTemplateId}
                      previewImageUrl={uploadedImage}
                      previewVideoUrl={activeVideoPreview}
                      onSelectTemplate={handleSelectTemplate}
                      onReset={handleResetTemplate}
                    />
                  </div>
                )}

                {/* Chic Filters Gallery */}
                {filtersTrayOpen && (
                  <div className="absolute bottom-[calc(14.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-30">
                    <StudioFiltersGallery
                      selectedFilterId={selectedFilterId}
                      filterIntensity={filterIntensity}
                      previewImageUrl={uploadedImage}
                      previewVideoUrl={activeVideoPreview}
                      onSelectFilter={(id) => {
                        setSelectedFilterId(id);
                        if (id !== selectedFilterId) setFilterIntensity(id === 'none' ? 0 : 90);
                      }}
                      onChangeIntensity={setFilterIntensity}
                      onClose={() => setFiltersTrayOpen(false)}
                    />
                  </div>
                )}

                {/* Quick Effects Pop-up Tray */}
                {effectsTrayOpen && (
                  <div className="absolute bottom-[calc(14.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-30 p-2.5 rounded-2xl bg-neutral-950/90 backdrop-blur-xl border border-white/15 flex items-center gap-2 overflow-x-auto no-scrollbar shadow-2xl">
                    {STUDIO_EFFECTS.map((eff) => (
                      <button
                        key={eff.id}
                        type="button"
                        onClick={() => {
                          setSelectedEffectId(eff.id);
                          setEffectsTrayOpen(false);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border cursor-pointer ${
                          eff.id === selectedEffectId
                            ? 'bg-[#25F4EE] border-[#25F4EE] text-black'
                            : 'bg-white/[0.08] border-white/15 text-white hover:bg-white/[0.16]'
                        }`}
                      >
                        {eff.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Stickers Pop-up Tray */}
                {stickersTrayOpen && (
                  <div className="absolute bottom-[calc(14.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-30 p-2.5 rounded-2xl bg-neutral-950/90 backdrop-blur-xl border border-white/15 flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {STICKER_OPTIONS.map((stk) => (
                      <button
                        key={stk}
                        type="button"
                        onClick={() => toggleSticker(stk)}
                        className={`w-10 h-10 rounded-xl text-xl flex items-center justify-center shrink-0 cursor-pointer ${
                          selectedStickers.includes(stk)
                            ? 'bg-[#FE2C55]/30 border border-[#FE2C55]'
                            : 'bg-neutral-900'
                        }`}
                      >
                        {stk}
                      </button>
                    ))}
                  </div>
                )}

                {/* LIVE Launch Studio overlay panel */}
                {mode === 'LIVE' && (
                  <div className="absolute inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 max-w-md mx-auto">
                    <LiveLaunchStudio
                      currentUserAvatar={currentUserAvatar}
                      liveTitle={liveTitle}
                      onChangeTitle={setLiveTitle}
                      liveMode={liveMode}
                      onChangeLiveMode={setLiveMode}
                      gameCategory={liveGameCategory}
                      onChangeGameCategory={setLiveGameCategory}
                      goalUsd={liveGoalUsd}
                      onChangeGoalUsd={setLiveGoalUsd}
                      goalLabel={liveGoalLabel}
                      onChangeGoalLabel={setLiveGoalLabel}
                      quality={liveQuality}
                      onChangeQuality={setLiveQuality}
                      beautyEnabled={beautyEnabled}
                      onToggleBeauty={() => setBeautyEnabled((v) => !v)}
                      onFlipCamera={() => void handleFlipCamera()}
                      onToggleEffects={() => setEffectsTrayOpen((v) => !v)}
                      activeStream={streamRef.current}
                      onLaunch={(cfg) => handleLaunchRealLive(cfg)}
                      externalGoalTrigger={liveGoalTrigger}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Floating Top Header: [X]   [♪ Ajouter un son / $ Revenus évolutifs]   [Right controls] */}
            <header className="absolute top-0 inset-x-0 z-30 pt-[max(0.875rem,env(safe-area-inset-top))] px-4 flex items-start justify-between pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                aria-label="Fermer la caméra"
                className="pointer-events-auto w-9 h-9 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.65)] cursor-pointer active:scale-90 transition-transform"
              >
                <X className="w-7 h-7" strokeWidth={2.2} />
              </button>

              {mode === 'LIVE' ? (
                <button
                  type="button"
                  onClick={() => setLiveGoalTrigger((n) => n + 1)}
                  className="pointer-events-auto mt-0.5 h-9 px-3.5 rounded-full bg-black/38 hover:bg-black/55 backdrop-blur-md text-[13px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow-sm"
                >
                  <BadgeDollarSign className="w-4 h-4 text-white shrink-0" strokeWidth={2.2} />
                  <span className="truncate max-w-[155px]">
                    {liveGoalUsd > 0 ? `Objectif $${liveGoalUsd}` : 'Revenus évolutifs'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/75 shrink-0" strokeWidth={2.4} />
                </button>
              ) : mode !== 'CRÉER' && !isRecording ? (
                <button
                  type="button"
                  onClick={() => setSoundPickerOpen(true)}
                  className="pointer-events-auto h-10 px-4 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md text-white text-[14px] font-semibold inline-flex items-center gap-2 max-w-[215px] shadow-md cursor-pointer"
                >
                  <Music className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2.4} />
                  <span className="truncate">
                    {selectedSound === SOUND_LIBRARY[0].title ? 'Ajouter un son' : selectedSound}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {/* Top-Right: LIVE circular Shield + Home buttons matching Screenshot 1, or Camera column */}
              {mode === 'LIVE' ? (
                <div className="pointer-events-auto flex items-center gap-2 mt-0.5">
                  <button
                    type="button"
                    onClick={() => setLiveSafetyTipOpen((v) => !v)}
                    aria-label="Règles de sécurité LIVE"
                    className={`w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform ${
                      liveSafetyTipOpen ? 'bg-[#20D5EC]/40' : 'bg-black/38 hover:bg-black/55'
                    }`}
                  >
                    <Shield className="w-[18px] h-[18px]" strokeWidth={2} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      stopCamera();
                      onClose();
                    }}
                    aria-label="Retour à l'accueil"
                    className="w-9 h-9 rounded-full bg-black/38 hover:bg-black/55 backdrop-blur-md flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    <Home className="w-[18px] h-[18px]" strokeWidth={2} />
                  </button>
                </div>
              ) : mode !== 'CRÉER' ? (
                <div className="pointer-events-auto flex flex-col items-center gap-4 pt-0.5 max-h-[68vh] overflow-y-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    aria-label="Retourner la caméra"
                    title="Retourner la caméra"
                    className="shrink-0 w-9 h-9 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform"
                  >
                    <RefreshCw className="w-[26px] h-[26px]" strokeWidth={2} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFlash()}
                    aria-label={flashOn ? 'Désactiver le flash' : 'Activer le flash'}
                    title="Flash"
                    className={`shrink-0 w-9 h-9 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform ${
                      flashOn ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {flashOn ? (
                      <Zap className="w-[25px] h-[25px] fill-amber-300" strokeWidth={2} />
                    ) : (
                      <ZapOff className="w-[25px] h-[25px]" strokeWidth={2} />
                    )}
                  </button>

                  {mode !== 'TEXTE' && (
                    <>
                      <div className="shrink-0 w-5 h-px bg-white/35" aria-hidden="true" />

                      <button
                        type="button"
                        onClick={() =>
                          setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))
                        }
                        aria-label="Minuterie"
                        title="Minuterie"
                        className={`shrink-0 relative w-9 h-9 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform ${
                          timerSec > 0 ? 'text-[#25F4EE]' : 'text-white'
                        }`}
                      >
                        <Timer className="w-[25px] h-[25px]" strokeWidth={2} />
                        {timerSec > 0 && (
                          <span className="absolute -bottom-1 right-0 text-[9px] font-extrabold bg-[#25F4EE] text-black px-1 rounded-full leading-tight">
                            {timerSec}s
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLayoutMode((m) => {
                            const next = m === 'off' ? 'grid' : m === 'grid' ? 'split' : 'off';
                            setGridEnabled(next === 'grid');
                            return next;
                          });
                        }}
                        aria-label="Disposition"
                        title="Disposition"
                        className={`shrink-0 w-9 h-9 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform ${
                          layoutMode !== 'off' ? 'text-[#25F4EE]' : 'text-white'
                        }`}
                      >
                        <LayoutGrid className="w-[24px] h-[24px]" strokeWidth={2} />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setCaptureRatio((r) => (r === '9:16' ? '3:4' : r === '3:4' ? '1:1' : '9:16'))
                        }
                        aria-label="Format"
                        title="Format"
                        className={`shrink-0 w-9 h-9 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform ${
                          captureRatio !== '9:16' ? 'text-[#25F4EE]' : 'text-white'
                        }`}
                      >
                        <Minimize2 className="w-[24px] h-[24px]" strokeWidth={2} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setBeautyEnabled((v) => !v)}
                        aria-label="Retouche"
                        title="Retouche"
                        className="shrink-0 relative w-9 h-9 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform"
                      >
                        <UserRound className="w-[25px] h-[25px]" strokeWidth={2} />
                        <span
                          className={`absolute bottom-0.5 right-0 w-4 h-4 rounded-full flex items-center justify-center border border-black/25 ${
                            beautyEnabled ? 'bg-[#25F4EE]' : 'bg-[#FE2C55]'
                          }`}
                        >
                          <Check className={`w-2.5 h-2.5 stroke-[3.5] ${beautyEnabled ? 'text-black' : 'text-white'}`} />
                        </span>
                      </button>

                      {moreToolsOpen && (
                        <div className="flex flex-col items-end gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setBeautyEnabled((v) => !v)}
                            className={`shrink-0 h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              beautyEnabled
                                ? 'bg-[#25F4EE]/20 border-[#25F4EE]/60 text-[#25F4EE]'
                                : 'bg-black/70 border-white/15 text-white'
                            }`}
                          >
                            <span>Retouche</span>
                            <Sparkles className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setTeleprompterOpen((v) => !v)}
                            className={`shrink-0 h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              teleprompterOpen
                                ? 'bg-[#25F4EE]/20 border-[#25F4EE]/60 text-[#25F4EE]'
                                : 'bg-black/70 border-white/15 text-white'
                            }`}
                          >
                            <span>Téléprompteur</span>
                            <AlignLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setStickersTrayOpen((v) => !v);
                              setFiltersTrayOpen(false);
                              setEffectsTrayOpen(false);
                            }}
                            className={`shrink-0 h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              selectedStickers.length > 0
                                ? 'bg-amber-400/20 border-amber-300/60 text-amber-300'
                                : 'bg-black/70 border-white/15 text-white'
                            }`}
                          >
                            <span>Stickers</span>
                            <Smile className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setFiltersTrayOpen((v) => !v);
                              setEffectsTrayOpen(false);
                              setStickersTrayOpen(false);
                            }}
                            className={`shrink-0 h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              selectedFilterId !== 'none'
                                ? 'bg-[#25F4EE]/20 border-[#25F4EE]/60 text-[#25F4EE]'
                                : 'bg-black/70 border-white/15 text-white'
                            }`}
                          >
                            <span>Filtres</span>
                            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const idx = SPEEDS.indexOf(playbackSpeed);
                              setPlaybackSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
                            }}
                            className="shrink-0 h-8 px-2.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white text-[11px] font-semibold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <span>Vitesse</span>
                            <span>{playbackSpeed}×</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setMode(mode === 'MODÈLES' ? 'CAMÉRA' : 'MODÈLES')}
                            className={`shrink-0 h-8 px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                              mode === 'MODÈLES'
                                ? 'bg-[#25F4EE]/20 border-[#25F4EE]/60 text-[#25F4EE]'
                                : 'bg-black/70 border-white/15 text-white'
                            }`}
                          >
                            <span>Modèles</span>
                            <LayoutTemplate className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>

                          <button
                            type="button"
                            onClick={() => setDraftsDrawerOpen(true)}
                            className="shrink-0 h-8 px-2.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                          >
                            <span>Brouillons</span>
                            <FileArchive className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setMoreToolsOpen((v) => !v)}
                        aria-label="Plus d'options"
                        title="Plus d'options"
                        className="shrink-0 w-8 h-8 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.7)] cursor-pointer active:scale-90 transition-transform"
                      >
                        {moreToolsOpen ? (
                          <ChevronUp className="w-6 h-6" strokeWidth={2.4} />
                        ) : (
                          <ChevronDown className="w-6 h-6" strokeWidth={2.4} />
                        )}
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <div className="w-9" />
              )}
            </header>

            {mode === 'LIVE' && liveSafetyTipOpen && (
              <div className="absolute top-[calc(max(0.875rem,env(safe-area-inset-top))+48px)] inset-x-4 max-w-md mx-auto z-30 rounded-2xl bg-black/75 backdrop-blur-xl border border-white/15 px-4 py-3 text-white shadow-2xl flex items-start gap-3">
                <Shield className="w-4 h-4 text-[#25F4EE] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0 text-[12px] leading-relaxed">
                  <p className="font-bold text-white">Règles du LIVE NEXORA</p>
                  <p className="text-white/75 mt-0.5">
                    Reste respectueux, ne partage pas de données personnelles et respecte la communauté pendant ton direct.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveSafetyTipOpen(false)}
                  aria-label="Fermer les règles"
                  className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Floating Bottom Controls over Live Camera — EXACT match to both screenshots:
                Mode Strip [10 min  60 s  15 s  PHOTO  TEXTE] + Shutter Row (normal OR effect-centered!) */}
            {mode !== 'LIVE' && mode !== 'CRÉER' && (
              <div
                className="absolute inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex flex-col items-center gap-4 px-2"
                onTouchStart={(e) => handleModeSwipeStart(e.touches[0].clientX)}
                onTouchEnd={(e) => handleModeSwipeEnd(e.changedTouches[0].clientX)}
              >
                {/* Swipeable Duration / Mode Strip */}
                <div className="w-full max-w-md flex items-center justify-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar px-2">
                  {CAMERA_SUB_STRIP.map((sub) => {
                    const isSel =
                      sub.mode === 'CAMÉRA'
                        ? mode === 'CAMÉRA' && durationSec === sub.sec
                        : mode === sub.mode;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => {
                          setMode(sub.mode);
                          if (sub.sec) setDurationSec(sub.sec);
                        }}
                        className={`px-3.5 py-1 rounded-full text-[13.5px] whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                          isSel
                            ? 'bg-white text-black font-extrabold shadow-md'
                            : 'text-white/95 font-bold drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] hover:text-white'
                        }`}
                      >
                        {sub.label}
                      </button>
                    );
                  })}
                </div>

                {/* Shutter Row */}
                {selectedEffectId !== 'none' && !isRecording && mode !== 'TEXTE' ? (
                  /* Screenshot 1 (5a9e1015): [White Camera btn] [Left effect] [SELECTED EFFECT inside BIG RING] [Right effect] */
                  <div className="w-full max-w-md flex items-center justify-center gap-3 px-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEffectId('none');
                        setSelectedFilterId('none');
                      }}
                      aria-label="Retirer l'effet"
                      className="w-12 h-12 rounded-full bg-white text-neutral-700 flex items-center justify-center shadow-lg shrink-0 cursor-pointer active:scale-90 transition-transform"
                    >
                      <Camera className="w-6 h-6" strokeWidth={2.2} />
                    </button>

                    {(() => {
                      const effectList = QUICK_EFFECT_CIRCLES.slice(1);
                      const activeIdx = Math.max(
                        0,
                        effectList.findIndex((fx) => fx.id === selectedEffectId)
                      );
                      const activeFx = effectList[activeIdx] ?? effectList[0];
                      const prevFx =
                        effectList[(activeIdx - 1 + effectList.length) % effectList.length];
                      const nextFx = effectList[(activeIdx + 1) % effectList.length];
                      const afterNextFx = effectList[(activeIdx + 2) % effectList.length];

                      const selectFx = (fx: (typeof effectList)[number]) => {
                        setSelectedEffectId(fx.id);
                        if (fx.filterId) {
                          setSelectedFilterId(fx.filterId);
                          setFilterIntensity(75);
                        }
                      };

                      return (
                        <>
                          <button
                            type="button"
                            onClick={() => selectFx(prevFx)}
                            aria-label={`Effet ${prevFx.label}`}
                            className="w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 border-white/75 cursor-pointer active:scale-90 transition-transform shadow-md"
                          >
                            <img
                              src={prevFx.image}
                              alt={prevFx.label}
                              style={{
                                objectPosition: prevFx.objectPos,
                                filter: prevFx.css || undefined,
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>

                          {/* Active effect enlarged inside big white capture ring */}
                          <button
                            type="button"
                            onClick={() => void handleShutterClick()}
                            aria-label={
                              mode === 'PHOTO'
                                ? 'Prendre une photo avec cet effet'
                                : 'Filmer avec cet effet'
                            }
                            className="relative w-[84px] h-[84px] rounded-full p-1 bg-white/95 shadow-xl shrink-0 cursor-pointer active:scale-95 transition-transform"
                          >
                            <span className="block w-full h-full rounded-full overflow-hidden border-2 border-black/10">
                              <img
                                src={activeFx.image}
                                alt={activeFx.label}
                                style={{
                                  objectPosition: activeFx.objectPos,
                                  filter: activeFx.css || undefined,
                                }}
                                className="w-full h-full object-cover"
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => selectFx(nextFx)}
                            aria-label={`Effet ${nextFx.label}`}
                            className="w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 border-white/75 cursor-pointer active:scale-90 transition-transform shadow-md"
                          >
                            <img
                              src={nextFx.image}
                              alt={nextFx.label}
                              style={{
                                objectPosition: nextFx.objectPos,
                                filter: nextFx.css || undefined,
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => selectFx(afterNextFx)}
                            aria-label={`Effet ${afterNextFx.label}`}
                            className="hidden sm:block w-11 h-11 rounded-full overflow-hidden shrink-0 border-2 border-white/60 opacity-85 cursor-pointer active:scale-90 transition-transform"
                          >
                            <img
                              src={afterNextFx.image}
                              alt={afterNextFx.label}
                              style={{
                                objectPosition: afterNextFx.objectPos,
                                filter: afterNextFx.css || undefined,
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        </>
                      );
                    })()}
                  </div>
                ) : (
                  /* Default TikTok Shutter Row: [2 circular effects] [BIG SHUTTER] [2 circular effects] */
                  <div className="w-full max-w-md flex items-center justify-center gap-3.5 px-2">
                    {/* Left Slot: 2 circular effects (or Zoom pill while recording) */}
                    <div className="flex-1 flex items-center justify-end gap-3 min-w-0">
                      {isRecording && mode !== 'TEXTE' ? (
                        <button
                          type="button"
                          onClick={() =>
                            applyCameraZoom(
                              zoomLevel < 0.85 ? 1 : zoomLevel < 1.5 ? 2 : 0.5
                            )
                          }
                          aria-label="Zoom caméra"
                          className="px-2.5 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/25 text-white text-[11px] font-bold tabular-nums flex items-center justify-center cursor-pointer"
                        >
                          {String(zoomLevel).replace('.', ',')}x
                        </button>
                      ) : mode !== 'TEXTE' ? (
                        QUICK_EFFECT_CIRCLES.slice(1, 3).map((fx) => (
                          <button
                            key={fx.id}
                            type="button"
                            onClick={() => {
                              setSelectedEffectId(fx.id);
                              if (fx.filterId) {
                                setSelectedFilterId(fx.filterId);
                                setFilterIntensity(75);
                              }
                            }}
                            aria-label={`Effet ${fx.label}`}
                            title={fx.label}
                            className="w-[46px] h-[46px] rounded-full overflow-hidden shrink-0 ring-1 ring-white/30 shadow-lg cursor-pointer transition-transform active:scale-90"
                          >
                            <img
                              src={fx.image}
                              alt={fx.label}
                              style={{
                                objectPosition: fx.objectPos,
                                filter: fx.css || undefined,
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))
                      ) : null}
                    </div>

                    {/* Center Big Round Shutter Button */}
                    <button
                      type="button"
                      onClick={() => void handleShutterClick()}
                      aria-label={
                        mode === 'PHOTO'
                          ? 'Prendre une photo'
                          : isRecording
                            ? 'Arrêter la vidéo'
                            : mode === 'TEXTE'
                              ? 'Continuer'
                              : 'Filmer la vidéo'
                      }
                      className="relative w-[84px] h-[84px] rounded-full flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
                    >
                      <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 84 84">
                        <circle
                          cx="42"
                          cy="42"
                          r="39"
                          fill="none"
                          stroke="rgba(255,255,255,0.95)"
                          strokeWidth="3.5"
                        />
                        {isRecording && (
                          <circle
                            cx="42"
                            cy="42"
                            r="39"
                            fill="none"
                            stroke="#FE2C55"
                            strokeWidth="3.5"
                            strokeLinecap="round"
                            strokeDasharray={2 * Math.PI * 39}
                            strokeDashoffset={
                              2 *
                              Math.PI *
                              39 *
                              (1 - Math.min(1, recordingSec / Math.max(15, durationSec)))
                            }
                          />
                        )}
                      </svg>
                      {isRecording ? (
                        <span className="w-7 h-7 rounded-md bg-[#FE2C55] shadow-md" />
                      ) : mode === 'PHOTO' || mode === 'TEXTE' ? (
                        <span className="w-[66px] h-[66px] rounded-full bg-white shadow-inner" />
                      ) : (
                        <span className="w-[66px] h-[66px] rounded-full bg-[#FE2C55] shadow-inner" />
                      )}
                    </button>

                    {/* Right Slot: 2 circular effects (or Pause / Suivant when recording or text) */}
                    <div className="flex-1 flex items-center justify-start gap-3 min-w-0">
                      {isRecording ? (
                        <button
                          type="button"
                          onClick={handleTogglePauseRecording}
                          aria-label={isPausedRecording ? 'Reprendre' : 'Mettre en pause'}
                          className={`w-11 h-11 rounded-full backdrop-blur-md border flex items-center justify-center cursor-pointer shrink-0 ${
                            isPausedRecording
                              ? 'border-amber-400 text-amber-400 bg-black/60'
                              : 'border-white/35 text-white bg-black/50'
                          }`}
                        >
                          {isPausedRecording ? (
                            <Play className="w-5 h-5 fill-current ml-0.5" />
                          ) : (
                            <Pause className="w-5 h-5 fill-current" />
                          )}
                        </button>
                      ) : mode === 'TEXTE' && textOverlay.trim() ? (
                        <button
                          type="button"
                          onClick={() => setPublishSheetOpen(true)}
                          className="h-10 px-3.5 rounded-full bg-[#FE2C55] text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          Suivant
                        </button>
                      ) : mode !== 'TEXTE' ? (
                        QUICK_EFFECT_CIRCLES.slice(3, 5).map((fx) => (
                          <button
                            key={fx.id}
                            type="button"
                            onClick={() => {
                              setSelectedEffectId(fx.id);
                              if (fx.filterId) {
                                setSelectedFilterId(fx.filterId);
                                setFilterIntensity(75);
                              }
                            }}
                            aria-label={`Effet ${fx.label}`}
                            title={fx.label}
                            className="w-[46px] h-[46px] rounded-full overflow-hidden shrink-0 ring-1 ring-white/30 shadow-lg cursor-pointer transition-transform active:scale-90"
                          >
                            <img
                              src={fx.image}
                              alt={fx.label}
                              style={{
                                objectPosition: fx.objectPos,
                                filter: fx.css || undefined,
                              }}
                              className="w-full h-full object-cover"
                            />
                          </button>
                        ))
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom navigation bar: floating over full-screen camera, solid in SVG studio */}
          <footer
            className={
              mode === 'CRÉER'
                ? 'relative z-30 shrink-0 bg-black pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] px-5'
                : 'absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/75 via-black/35 to-transparent pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] px-5'
            }
          >
            {selectedEffectId !== 'none' && mode !== 'LIVE' && mode !== 'CRÉER' && !isRecording ? (
              /* Screenshot 1 (5a9e1015): [Gallery]  [Bookmark | Effets | Scan pill]  [White X close] */
              <div className="max-w-md mx-auto flex items-center justify-between gap-3">
                <label
                  title="Importer depuis la galerie"
                  aria-label="Importer depuis la galerie"
                  className="relative w-10 h-10 rounded-lg overflow-hidden border-2 border-white/85 bg-neutral-900 flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                >
                  {uploadingMedia ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#25F4EE]" />
                  ) : (
                    <img
                      src={currentUserAvatar || '/assets/images/creator-filming.jpg'}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  )}
                  <input
                    type="file"
                    accept="image/*,video/*"
                    disabled={uploadingMedia}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <div className="flex-1 h-11 rounded-full bg-neutral-900 border border-white/10 px-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSavedEffectIds((prev) => {
                        const next = prev.includes(selectedEffectId)
                          ? prev.filter((id) => id !== selectedEffectId)
                          : [...prev, selectedEffectId];
                        try {
                          window.localStorage.setItem('nexora_saved_effects_v1', JSON.stringify(next));
                        } catch {}
                        return next;
                      });
                    }}
                    aria-label="Enregistrer l'effet"
                    className={`w-8 h-8 flex items-center justify-center cursor-pointer active:scale-90 transition-transform ${
                      savedEffectIds.includes(selectedEffectId) ? 'text-[#25F4EE]' : 'text-white'
                    }`}
                  >
                    <BookmarkPlus className="w-5 h-5" strokeWidth={2} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setEffectsTrayOpen((v) => !v);
                      setFiltersTrayOpen(false);
                      setStickersTrayOpen(false);
                    }}
                    className="text-[15px] font-bold text-white cursor-pointer"
                  >
                    Effets
                  </button>

                  <button
                    type="button"
                    onClick={() => setEffectsTrayOpen(true)}
                    aria-label="Explorer tous les effets"
                    className="w-8 h-8 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    <Scan className="w-5 h-5" strokeWidth={2} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedEffectId('none');
                    setSelectedFilterId('none');
                    setEffectsTrayOpen(false);
                  }}
                  aria-label="Fermer les effets"
                  className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                >
                  <X className="w-5 h-5" strokeWidth={2.6} />
                </button>
              </div>
            ) : (
              /* TikTok bottom bar: [Stacked Gallery]   LIVE   CAMÉRA   CRÉER */
              <div className="max-w-md mx-auto grid grid-cols-[44px_1fr_44px] items-center">
                <label
                  title="Importer depuis la galerie"
                  aria-label="Importer depuis la galerie"
                  className="relative w-10 h-10 cursor-pointer active:scale-90 transition-transform"
                >
                  {/* Subtle stacked back card peek */}
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 top-1 w-9 h-8 rounded-[7px] bg-neutral-700/80 border border-white/30 rotate-6"
                  />
                  <span className="relative block w-9 h-9 rounded-[8px] overflow-hidden border-[1.75px] border-white bg-neutral-900 flex items-center justify-center shadow-md">
                    {uploadingMedia ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#25F4EE]" />
                    ) : (
                      <img
                        src={currentUserAvatar || '/assets/images/creator-filming.jpg'}
                        alt=""
                        className="w-full h-full object-cover object-center"
                      />
                    )}
                  </span>
                  <input
                    type="file"
                    accept="image/*,video/*"
                    disabled={uploadingMedia}
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                <div
                  ref={bottomModesRef}
                  className="flex items-center justify-center gap-7"
                >
                  {MAIN_TABS.map((tab) => {
                    const isActive = activeMainTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => switchMainTab(tab.id)}
                        className={`text-[14.5px] font-bold tracking-wide whitespace-nowrap cursor-pointer transition-colors ${
                          isActive ? 'text-white' : 'text-neutral-500 hover:text-neutral-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                <div aria-hidden="true" />
              </div>
            )}
          </footer>
        </>
      )}

      {/* Publish Details Screen — NEXORA Pro Studio */}
      {publishSheetOpen && (
        <div className="fixed inset-0 z-50 bg-white text-neutral-950 flex flex-col">
          {/* Clean Top Bar */}
          <header className="shrink-0 h-14 px-4 sm:px-6 pt-[env(safe-area-inset-top)] border-b border-neutral-200/80 flex items-center justify-between bg-white">
            <button
              type="button"
              onClick={() => {
                setPublishPanel('none');
                setPublishSheetOpen(false);
              }}
              aria-label="Retour"
              className="w-10 h-10 -ml-2 rounded-full hover:bg-neutral-100 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-6 h-6 text-neutral-950" strokeWidth={2.2} />
            </button>
            <h2 className="font-display font-bold text-[16px] text-neutral-950 truncate">
              {mode === 'STORY' ? 'Publier en Story' : 'Publier la vidéo'}
            </h2>
            <button
              type="button"
              onClick={() => setPublishSheetOpen(false)}
              className="text-xs font-semibold text-neutral-500 hover:text-neutral-900 whitespace-nowrap shrink-0 cursor-pointer px-2 py-1"
            >
              Éditer
            </button>
          </header>

          {/* Scrollable Body — Balanced 2-Column Studio on Desktop */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-32 pt-5">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
              {/* Left Column (Desktop): Live Interactive 9:16 Feed Preview */}
              <div className="hidden lg:block lg:sticky lg:top-2">
                <StudioFeedPreview
                  videoUrl={activeVideoPreview}
                  imageUrl={uploadedImage}
                  svgMarkup={mode === 'CRÉER' ? svgMarkup : undefined}
                  filterCss={activeFilterCss}
                  fitMode={fitMode}
                  coverFrameUrl={coverFrameUrl}
                  coverLabel={coverLabel}
                  authorName={currentUserName || 'Créateur'}
                  authorHandle={currentUserHandle || '@createur'}
                  authorAvatar={currentUserAvatar}
                  authorVerified={currentUserVerified}
                  description={mode === 'STORY' ? textOverlay : description}
                  musicTitle={audioMix === 'original' ? 'Son original · NEXORA' : selectedSound}
                  textOverlay={textOverlay}
                  textPosition={textPosition}
                  textStyle={textStyle}
                  textColor={textColor}
                  stickers={selectedStickers}
                  durationSec={effectiveDurationSec}
                  resolutionLabel={resolutionLabel}
                  isStory={mode === 'STORY'}
                />
              </div>

              {/* Right Column: Clean Structured Publish Controls */}
              <div className="max-w-2xl w-full mx-auto lg:mx-0 space-y-5">
                {/* Description + 9:16 Vertical Cover Thumbnail */}
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-neutral-100">
                  <div className="flex-1 min-w-0 space-y-2.5">
                    {mode !== 'STORY' && (
                      <input
                        type="text"
                        maxLength={120}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Titre de la vidéo (ex : Mon nouveau son)"
                        className="w-full h-10 px-3 rounded-xl bg-neutral-100 text-[14px] font-semibold text-neutral-950 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                      />
                    )}
                    {mode === 'STORY' ? (
                      <textarea
                        rows={5}
                        maxLength={2200}
                        value={textOverlay}
                        onChange={(e) => setTextOverlay(e.target.value)}
                        placeholder="Ajouter une légende à votre Story..."
                        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
                      />
                    ) : (
                      <textarea
                        rows={4}
                        maxLength={2200}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Écrivez une description accrocheuse, ajoutez des #hashtags ou @mentions..."
                        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-neutral-950 placeholder:text-neutral-400 focus:outline-none"
                      />
                    )}
                    <div className="pt-1 flex items-center justify-between text-[11px] text-neutral-400 tabular-nums">
                      <span>
                        {audioMix === 'original' ? 'Son original' : selectedSound}
                      </span>
                      <span>
                        {(mode === 'STORY' ? textOverlay : description).length} / 2 200
                      </span>
                    </div>
                  </div>

                  {/* Exact 9:16 Vertical Thumbnail Preview + Cover Trigger */}
                  <div className="relative aspect-[9/16] w-[96px] sm:w-[112px] rounded-xl overflow-hidden bg-neutral-950 border border-neutral-200 shrink-0 shadow-xs">
                    {coverFrameUrl || thumbnailUrl ? (
                      <img
                        src={coverFrameUrl || thumbnailUrl}
                        alt="Vignette vidéo"
                        style={{ filter: activeFilterCss }}
                        className="w-full h-full object-cover"
                      />
                    ) : activeVideoPreview ? (
                      <video
                        src={activeVideoPreview}
                        muted
                        playsInline
                        style={{ filter: activeFilterCss }}
                        className="w-full h-full object-cover"
                      />
                    ) : uploadedImage ? (
                      <img
                        src={uploadedImage}
                        alt="Aperçu"
                        referrerPolicy="no-referrer"
                        style={{
                          filter: activeFilterCss,
                          ...getVerticalCropStyle(photoCrop),
                        }}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1 p-2 text-center">
                        <ImageIcon className="w-5 h-5 text-neutral-500" />
                        <span className="text-[10px] text-neutral-500">9:16</span>
                      </div>
                    )}
                    <div className="absolute inset-x-0 top-0 p-1.5 bg-gradient-to-b from-black/70 to-transparent flex items-center justify-between text-[10px] font-semibold text-white tabular-nums">
                      <span>9:16</span>
                      <span>
                        {Math.floor(effectiveDurationSec / 60)}:
                        {String(effectiveDurationSec % 60).padStart(2, '0')}
                      </span>
                    </div>
                    {mode !== 'STORY' && (
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'cover' ? 'none' : 'cover'))
                        }
                        className="absolute inset-x-0 bottom-0 py-2 px-1 bg-black/75 hover:bg-black/90 text-white text-[10.5px] font-semibold leading-tight text-center cursor-pointer transition-colors"
                      >
                        Couverture
                      </button>
                    )}
                  </div>
                </div>

                {/* Unboxed Technical Quality & Eligibility Summary */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-500 tabular-nums">
                  <span className="font-medium text-neutral-800">
                    Ratio {fitMode === 'cover' ? '9:16 plein écran' : 'adapté'}
                  </span>
                  {resolutionLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{resolutionLabel}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {Math.floor(effectiveDurationSec / 60)}:
                    {String(effectiveDurationSec % 60).padStart(2, '0')}
                  </span>
                  {mediaMeta?.sizeBytes && mediaMeta.sizeBytes > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{(mediaMeta.sizeBytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo</span>
                    </>
                  )}
                  {mode !== 'STORY' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className={effectiveDurationSec >= 60 ? 'text-emerald-700 font-semibold' : 'text-neutral-500'}>
                        {effectiveDurationSec >= 60 ? 'Éligible +1 min' : 'Format court (< 1 min)'}
                      </span>
                    </>
                  )}
                </div>

                {/* Real Frame Cover Picker */}
                {mode !== 'STORY' && publishPanel === 'cover' && (
                  <StudioCoverPicker
                    videoUrl={activeVideoPreview}
                    imageUrl={uploadedImage}
                    filterCss={activeFilterCss}
                    durationSec={videoDurationReal || effectiveDurationSec}
                    selectedStyle={coverLabel}
                    coverTimeSec={coverTimeSec}
                    onSelectStyle={setCoverLabel}
                    onSelectTime={(sec, dataUrl) => {
                      setCoverTimeSec(sec);
                      if (dataUrl) setCoverFrameUrl(dataUrl);
                    }}
                    onDone={() => setPublishPanel('none')}
                  />
                )}

                {/* Quick # Hashtags / @ Mentions / Couverture Controls */}
                {mode !== 'STORY' && (
                  <div className="space-y-3 pb-4 border-b border-neutral-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'hashtags' ? 'none' : 'hashtags'))
                        }
                        className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          publishPanel === 'hashtags'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-950'
                        }`}
                      >
                        <Hash className="w-3.5 h-3.5" />
                        <span>Hashtags</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'mentions' ? 'none' : 'mentions'))
                        }
                        className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          publishPanel === 'mentions'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-950'
                        }`}
                      >
                        <AtSign className="w-3.5 h-3.5" />
                        <span>Mentionner</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'cover' ? 'none' : 'cover'))
                        }
                        className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          publishPanel === 'cover'
                            ? 'bg-neutral-950 text-white'
                            : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-950'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Couverture</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSoundPickerOpen(true)}
                        className="h-9 px-3.5 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-950 text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Music className="w-3.5 h-3.5" />
                        <span>Son</span>
                      </button>
                    </div>

                    {publishPanel === 'hashtags' && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {PUBLISH_HASHTAGS.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setDescription((prev) =>
                                prev.includes(tag)
                                  ? prev
                                  : prev.trim()
                                    ? `${prev.trim()} ${tag}`
                                    : tag
                              )
                            }
                            className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                          >
                            {tag}
                          </button>
                        ))}
                      </div>
                    )}

                    {publishPanel === 'mentions' && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {suggestedHandles.length === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setDescription((prev) =>
                                prev.endsWith(' ') || prev === '' ? `${prev}@` : `${prev} @`
                              )
                            }
                            className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                          >
                            Insérer @
                          </button>
                        ) : (
                          suggestedHandles.slice(0, 8).map((handle) => (
                            <button
                              key={handle}
                              type="button"
                              onClick={() =>
                                setDescription((prev) =>
                                  prev.includes(handle)
                                    ? prev
                                    : prev.trim()
                                      ? `${prev.trim()} ${handle}`
                                      : handle
                                )
                              }
                              className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-xs font-semibold text-neutral-800 cursor-pointer"
                            >
                              {handle}
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Structured Settings List with Clean Toggle Switches */}
                {mode !== 'STORY' && (
                  <div className="divide-y divide-neutral-100">
                    {/* Row 1: Visibilité */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'visibility' ? 'none' : 'visibility'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          {visibility === 'everyone' ? (
                            <Globe className="w-5 h-5 text-neutral-900 shrink-0" />
                          ) : visibility === 'friends' ? (
                            <Users className="w-5 h-5 text-neutral-900 shrink-0" />
                          ) : (
                            <Lock className="w-5 h-5 text-neutral-900 shrink-0" />
                          )}
                          <span>
                            <span className="block text-[14.5px] font-semibold text-neutral-950">
                              Visibilité
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5">
                              {visibility === 'everyone'
                                ? 'Tout le monde peut voir cette publication'
                                : visibility === 'friends'
                                  ? 'Tes amis uniquement'
                                  : 'Moi seul (privé)'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'visibility' && (
                        <div className="mb-3 grid grid-cols-3 gap-2">
                          {[
                            { id: 'everyone' as const, label: 'Tout le monde', icon: Globe },
                            { id: 'friends' as const, label: 'Amis', icon: Users },
                            { id: 'private' as const, label: 'Privé', icon: Lock },
                          ].map((opt) => {
                            const Icon = opt.icon;
                            const active = visibility === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setVisibility(opt.id);
                                  setPublishPanel('none');
                                }}
                                className={`h-10 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-neutral-950 text-white'
                                    : 'bg-neutral-100 text-neutral-800 hover:bg-neutral-200'
                                }`}
                              >
                                <Icon className="w-3.5 h-3.5" />
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Row 2: Localisation */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'location' ? 'none' : 'location'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <MapPin className="w-5 h-5 text-neutral-900 shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-neutral-950">
                              Localisation
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5">
                              {locationLabel.trim() || 'Ajouter une ville ou un lieu'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'location' && (
                        <div className="mb-3">
                          <input
                            type="text"
                            value={locationLabel}
                            onChange={(e) => setLocationLabel(e.target.value)}
                            placeholder="Ville ou lieu (ex : Abidjan, Dakar, Paris)"
                            className="w-full h-10 px-3.5 rounded-xl bg-neutral-100 text-sm text-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
                          />
                        </div>
                      )}
                    </div>

                    {/* Row 3: Ajouter un lien */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'link' ? 'none' : 'link'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5 min-w-0">
                          <PlusSquare className="w-5 h-5 text-neutral-900 shrink-0" />
                          <span className="truncate">
                            <span className="block text-[14.5px] font-semibold text-neutral-950">
                              Lien externe
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5 truncate">
                              {externalLink.trim() || 'Optionnel (https://...)'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'link' && (
                        <div className="mb-3">
                          <input
                            type="url"
                            value={externalLink}
                            onChange={(e) => setExternalLink(e.target.value)}
                            placeholder="https://..."
                            className="w-full h-10 px-3.5 rounded-xl bg-neutral-100 text-sm text-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
                          />
                        </div>
                      )}
                    </div>

                    {/* Row 4: Divulgation commerciale */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'disclosure' ? 'none' : 'disclosure'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <Clapperboard className="w-5 h-5 text-neutral-900 shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-neutral-950">
                              Divulgation de contenu
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5">
                              {disclosureOn ? 'Contenu sponsorisé signalé' : 'Contenu original non sponsorisé'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'disclosure' && (
                        <div className="mb-3 px-4 py-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-neutral-800">
                            Contenu sponsorisé ou commercial
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={disclosureOn}
                            onClick={() => setDisclosureOn((v) => !v)}
                            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                              disclosureOn ? 'bg-[#FE2C55]' : 'bg-neutral-300'
                            }`}
                          >
                            <span
                              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                disclosureOn ? 'translate-x-5.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Row 5: Plus d'options (Always clean modern toggle switches) */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'options' ? 'none' : 'options'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <Settings className="w-5 h-5 text-neutral-900 shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-neutral-950">
                              Options avancées
                            </span>
                            <span className="block text-xs text-neutral-500 mt-0.5">
                              Commentaires, Duo, Collage, téléchargement
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'options' && (
                        <div className="mb-3 rounded-2xl bg-neutral-50 border border-neutral-200 divide-y divide-neutral-200/70">
                          {[
                            {
                              label: 'Autoriser les commentaires',
                              checked: allowComments,
                              toggle: () => setAllowComments((v) => !v),
                            },
                            {
                              label: 'Autoriser le Duo',
                              checked: allowDuet,
                              toggle: () => setAllowDuet((v) => !v),
                            },
                            {
                              label: 'Autoriser le Collage',
                              checked: allowStitch,
                              toggle: () => setAllowStitch((v) => !v),
                            },
                            {
                              label: 'Enregistrer une copie sur l’appareil',
                              checked: saveToDevice,
                              toggle: () => setSaveToDevice((v) => !v),
                              icon: Download,
                            },
                            {
                              label: 'Déclarer en format long (+1 min)',
                              sub: 'Éligible au Programme Récompenses (15 pays)',
                              checked: effectiveDurationSec >= 60,
                              toggle: () => {
                                if (videoDurationReal >= 60) return;
                                setDurationSec(effectiveDurationSec >= 60 ? 28 : 68);
                              },
                            },
                          ].map((row) => (
                            <div
                              key={row.label}
                              className="flex items-center justify-between gap-3 px-4 py-3"
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-semibold text-neutral-900 inline-flex items-center gap-1.5">
                                  {row.icon && <row.icon className="w-3.5 h-3.5 text-neutral-500" />}
                                  <span>{row.label}</span>
                                </span>
                                {row.sub && (
                                  <p className="text-[11px] text-neutral-500 mt-0.5">{row.sub}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={row.checked}
                                onClick={row.toggle}
                                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                                  row.checked ? 'bg-[#FE2C55]' : 'bg-neutral-300'
                                }`}
                              >
                                <span
                                  className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                                    row.checked ? 'translate-x-5.5' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Row 6: Partager sur */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'share' ? 'none' : 'share'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <Share2 className="w-5 h-5 text-neutral-900 shrink-0" />
                          <span className="text-[14.5px] font-semibold text-neutral-950">
                            Partager après publication
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-400 shrink-0" />
                      </button>
                      {publishPanel === 'share' && (
                        <div className="mb-3 p-3 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(window.location.origin);
                                  showStatus('Lien NEXORA copié !', 'success', 2000);
                                } catch {
                                  showStatus('Copie impossible sur ce navigateur.', 'error');
                                }
                              }}
                              className="h-10 rounded-xl bg-white border border-neutral-200 text-xs font-semibold text-neutral-900 inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-neutral-100"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copier le lien</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (navigator.share) {
                                  try {
                                    await navigator.share({
                                      title: 'NEXORA',
                                      text: description.trim() || 'Découvre ma publication sur NEXORA !',
                                      url: window.location.origin,
                                    });
                                  } catch {
                                    // User cancelled share sheet
                                  }
                                } else {
                                  showStatus('Partage système indisponible sur cet appareil.', 'info', 2200);
                                }
                              }}
                              className="h-10 rounded-xl bg-neutral-950 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-neutral-800"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              <span>Partager</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sticky Bottom Dual Actions: Brouillon | Publier + Real Upload Progress */}
          <div className="shrink-0 bg-white border-t border-neutral-200/80 px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {uploadingMedia && (
              <div className="max-w-5xl mx-auto mb-2.5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-neutral-700">
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FE2C55]" />
                    <span>Envoi de la vidéo vers le serveur...</span>
                  </span>
                  <span className="tabular-nums">{uploadProgress} %</span>
                </div>
                <div className="h-1.5 rounded-full bg-neutral-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#FE2C55] transition-all duration-150"
                    style={{ width: `${Math.max(5, uploadProgress)}%` }}
                  />
                </div>
              </div>
            )}

            {statusMsg && !uploadingMedia && (
              <div
                className={`max-w-5xl mx-auto mb-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  statusTone === 'error'
                    ? 'bg-rose-50 text-[#d91e43] border border-rose-200'
                    : statusTone === 'success'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-neutral-100 text-neutral-800 border border-neutral-200'
                }`}
              >
                {statusTone === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                ) : (
                  <Check className="w-4 h-4 shrink-0" />
                )}
                <span className="flex-1">{statusMsg}</span>
                {uploadFailed && lastUploadRef.current && (
                  <button
                    type="button"
                    onClick={handleRetryUpload}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#FE2C55] hover:bg-[#e8244b] text-white text-[11px] font-bold cursor-pointer"
                  >
                    Réessayer
                  </button>
                )}
              </div>
            )}

            <div className={`max-w-5xl mx-auto grid ${mode === 'STORY' ? 'grid-cols-1' : 'grid-cols-2'} gap-3`}>
              {mode !== 'STORY' && (
                <button
                  type="button"
                  onClick={handleSaveDraftClick}
                  className="h-12 rounded-xl bg-white hover:bg-neutral-50 border border-neutral-200 text-neutral-950 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <TTDraftStackIcon className="w-[18px] h-[18px]" />
                  <span>Brouillons</span>
                </button>
              )}

              <button
                type="button"
                disabled={uploadingMedia || publishing}
                onClick={() => void handlePublishClick()}
                className="h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
              >
                {publishing || uploadingMedia ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <TTPublishArrowIcon className="w-[18px] h-[18px]" />
                )}
                <span>
                  {uploadingMedia
                    ? `Envoi (${uploadProgress} %)`
                    : publishing
                      ? 'Publication...'
                      : mode === 'STORY'
                        ? 'Publier en Story'
                        : 'Publier'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sound Picker Modal */}
      {soundPickerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Ajouter un son
              </h3>
              <button
                type="button"
                onClick={() => setSoundPickerOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              {SOUND_LIBRARY.map((s) => {
                const isSel = s.title === selectedSound;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setSelectedSound(s.title);
                      setSoundPickerOpen(false);
                    }}
                    className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-3 cursor-pointer ${
                      isSel
                        ? 'border-[#FE2C55] bg-[#FE2C55]/10'
                        : 'border-neutral-800 hover:bg-neutral-900'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {s.title}
                      </div>
                      <div className="text-[11px] text-neutral-400">
                        Durée : {s.duration}
                      </div>
                    </div>
                    {isSel && <Check className="w-4 h-4 text-[#FE2C55] shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Drafts Modal */}
      {draftsDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Mes Brouillons ({drafts.length})
              </h3>
              <button
                type="button"
                onClick={() => setDraftsDrawerOpen(false)}
                className="w-9 h-9 rounded-full hover:bg-neutral-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {drafts.length === 0 ? (
                <p className="text-xs text-neutral-400 py-4 text-center">
                  Aucun brouillon sauvegardé.
                </p>
              ) : (
                drafts.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      onLoadDraft(d);
                      setMode(d.mode);
                      setDescription(d.description);
                      setSelectedSound(d.musicTitle);
                      setDurationSec(d.durationSec);
                      if (d.imageUrl) setUploadedImage(d.imageUrl);
                      if (d.videoUrl) setUploadedVideoUrl(d.videoUrl);
                      if (d.svgMarkup) setSvgMarkup(d.svgMarkup);
                      if (d.textOverlay) setTextOverlay(d.textOverlay);
                      if (d.stickers) setSelectedStickers(d.stickers);
                      if (d.visibility) setVisibility(d.visibility);
                      if (typeof d.allowComments === 'boolean') setAllowComments(d.allowComments);
                      if (typeof d.allowDuet === 'boolean') setAllowDuet(d.allowDuet);
                      if (typeof d.allowStitch === 'boolean') setAllowStitch(d.allowStitch);
                      setDraftsDrawerOpen(false);
                    }}
                    className="w-full p-3 rounded-xl border border-neutral-800 hover:border-[#FE2C55] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold text-white">
                      {d.mode} · {d.savedAt}
                    </div>
                    <div className="text-xs text-neutral-400 truncate mt-0.5">
                      {d.description}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
