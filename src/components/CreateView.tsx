import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignLeft,
  ArrowUpCircle,
  AtSign,
  BarChart2,
  BookmarkPlus,
  Camera,
  Check,
  HelpCircle,
  Subtitles,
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
import { CreateMode, DraftPost, LiveLaunchConfig, LiveMode, SoundTrack, VideoPost } from '../types/nexora';
import { GAME_CATEGORIES, getLiveModeDef } from '../data/livePresets';
import { NexoraAvatarCrest } from './NexoraLogo';
import { SoundPickerSheet } from './SoundPickerSheet';
import { VoiceoverMixerSheet } from './VoiceoverMixerSheet';
import {
  apiFetch,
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

export interface BackgroundPublishJob {
  mode: CreateMode;
  title?: string;
  description: string;
  hashtags?: string[];
  musicTitle: string;
  soundId?: string;
  soundUrl?: string;
  originalVolume?: number;
  musicVolume?: number;
  voiceoverVolume?: number;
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
  replyToComment?: {
    commentId: string;
    authorHandle: string;
    text: string;
  };
  autoCaptions?: string;
  poll?: {
    question: string;
    options: string[];
    votes: number[];
  };
  questionSticker?: {
    prompt: string;
  };
  durationSec: number;
  rawBlob?: Blob;
  rawContentType?: string;
  initialProgress?: number;
  activeUploadPromise?: Promise<{
    ok: boolean;
    url?: string;
    thumbnailUrl?: string;
    durationSec?: number;
    width?: number;
    height?: number;
    mediaType?: 'video' | 'image';
    error?: string;
  }>;
  attachProgressListener?: (cb: (pct: number) => void) => void;
  studioProcessPayload?: {
    isTrimmed: boolean;
    trimStart: number;
    trimEnd?: number;
    extraClips: Array<{ url: string }>;
    speed: number;
    originalVolume: number;
    musicUrl?: string;
    musicVolume: number;
    voiceoverUrl?: string;
    voiceoverVolume: number;
    duetMode?: 'duo' | 'collage';
    duetVideoUrl?: string;
  };
}

interface CreateViewProps {
  drafts: DraftPost[];
  initialDraft?: DraftPost | null;
  initialMode?: CreateMode;
  initialSound?: SoundTrack | null;
  onClearInitialSound?: () => void;
  initialHashtag?: string | null;
  onClearInitialHashtag?: () => void;
  duetSource?: { mode: 'duo' | 'collage'; video: VideoPost } | null;
  onClearDuetSource?: () => void;
  initialReplyComment?: { commentId: string; authorHandle: string; text: string } | null;
  onClearInitialReplyComment?: () => void;
  currentUserAvatar?: string;
  currentUserName?: string;
  currentUserHandle?: string;
  currentUserVerified?: boolean;
  currentUserFollowers?: number;
  currentUserIsOwner?: boolean;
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
    soundId?: string;
    soundUrl?: string;
    originalVolume?: number;
    musicVolume?: number;
    voiceoverVolume?: number;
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
    replyToComment?: {
      commentId: string;
      authorHandle: string;
      text: string;
    };
    autoCaptions?: string;
    poll?: {
      question: string;
      options: string[];
      votes: number[];
    };
    questionSticker?: {
      prompt: string;
    };
    durationSec: number;
  }) => Promise<{ ok: boolean; error?: string }>;
  onQueueBackgroundPublish?: (job: BackgroundPublishJob) => void;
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

const MAIN_TABS: Array<{ id: 'LIVE' | 'CAMÉRA'; label: string }> = [
  { id: 'LIVE', label: 'LIVE' },
  { id: 'CAMÉRA', label: 'CAMÉRA' },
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
  short: string;
  swatchClass: string;
  css: string;
  filterId?: string;
}> = [
  {
    id: 'none',
    label: 'Normal',
    short: 'Off',
    swatchClass: 'bg-neutral-800',
    css: '',
  },
  {
    id: 'golden-halo',
    label: 'Noir & Blanc',
    short: 'N&B',
    swatchClass: 'bg-gradient-to-br from-neutral-100 via-neutral-500 to-black',
    css: 'grayscale(1) contrast(1.18) brightness(1.04)',
    filterId: 'cinema-35mm',
  },
  {
    id: 'studio-glow',
    label: 'Doré',
    short: 'Doré',
    swatchClass: 'bg-gradient-to-br from-amber-200 via-amber-500 to-orange-700',
    css: 'brightness(1.08) sepia(0.24) saturate(1.3)',
    filterId: 'afro-luxe',
  },
  {
    id: 'prism-cyan',
    label: 'Éclat',
    short: 'Éclat',
    swatchClass: 'bg-gradient-to-br from-[#25F4EE] via-sky-500 to-indigo-700',
    css: 'brightness(1.14) contrast(1.08) saturate(1.18)',
    filterId: 'eclat-peau',
  },
  {
    id: 'retro-grain',
    label: 'Néon',
    short: 'Néon',
    swatchClass: 'bg-gradient-to-br from-[#FE2C55] via-fuchsia-600 to-violet-800',
    css: 'hue-rotate(14deg) saturate(1.45) contrast(1.12)',
    filterId: 'neon-abidjan',
  },
];


const STICKER_OPTIONS = ['⚽', '🔥', '🏆', '⚡', '🎯', '👑', '🎶', '💯'];

const PUBLISH_HASHTAGS = ['#NEXORA', '#PourToi', '#Creation', '#Tendance', '#Musique', '#Viral'];
const TEXT_COLORS = ['#FFFFFF', '#000000', '#25F4EE', '#FE2C55', '#FACC15'] as const;

const SPEEDS = [0.3, 0.5, 1, 2, 3] as const;
const formatSpeedFr = (s: number) => `${String(s).replace('.', ',')}x`;

export function CreateView({
  drafts,
  initialDraft,
  initialMode,
  initialSound,
  onClearInitialSound,
  initialHashtag,
  onClearInitialHashtag,
  duetSource,
  onClearDuetSource,
  initialReplyComment,
  onClearInitialReplyComment,
  currentUserAvatar,
  currentUserName,
  currentUserHandle,
  currentUserVerified,
  currentUserFollowers = 0,
  currentUserIsOwner = false,
  suggestedHandles = [],
  isAuthenticated,
  onRequireAuth,
  onSessionExpired,
  onStartLive,
  onPublish,
  onQueueBackgroundPublish,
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
  const [minLiveFollowers, setMinLiveFollowers] = useState<number>(1000);
  useEffect(() => {
    fetch('/api/rules')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { minFollowersForLive?: number } | null) => {
        if (d && typeof d.minFollowersForLive === 'number' && d.minFollowersForLive >= 0) {
          setMinLiveFollowers(d.minFollowersForLive);
        }
      })
      .catch(() => {});
  }, []);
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
        : initialHashtag
          ? `${initialHashtag.startsWith('#') ? initialHashtag : `#${initialHashtag}`} `
          : '')
  );
  const [textOverlay, setTextOverlay] = useState(
    initialDraft?.textOverlay ?? ''
  );
  const [selectedSoundTrack, setSelectedSoundTrack] = useState<SoundTrack | null>(
    initialSound ?? null
  );
  const [selectedSound, setSelectedSound] = useState(
    initialDraft?.musicTitle ??
      initialSound?.title ??
      duetSource?.video.musicTitle ??
      'Son original'
  );
  const [originalVolume, setOriginalVolume] = useState<number>(1);
  const [musicVolume, setMusicVolume] = useState<number>(0.8);
  const [voiceoverVolume, setVoiceoverVolume] = useState<number>(1);
  const [voiceoverUrl, setVoiceoverUrl] = useState<string | undefined>(undefined);
  const [mixerSheetOpen, setMixerSheetOpen] = useState(false);
  const [extraClips, setExtraClips] = useState<Array<{ id: string; url: string; label: string }>>([]);
  const [addingClip, setAddingClip] = useState(false);
  const [processingVideo, setProcessingVideo] = useState(false);
  const previewMusicAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVoiceAudioRef = useRef<HTMLAudioElement | null>(null);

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
  const [zoomLevel, setZoomLevel] = useState<number>(1);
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
  const [interactiveTray, setInteractiveTray] = useState<'none' | 'captions' | 'poll' | 'question'>('none');
  const [autoCaptionsText, setAutoCaptionsText] = useState('');
  const [captionsListening, setCaptionsListening] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [questionPrompt, setQuestionPrompt] = useState('');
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
  const activeUploadPromiseRef = useRef<BackgroundPublishJob['activeUploadPromise'] | null>(null);
  const activeUploadProgressCbRef = useRef<((pct: number) => void) | null>(null);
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
  const [previewUseRemoteFallback, setPreviewUseRemoteFallback] = useState(false);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const startingCameraRef = useRef<Promise<boolean> | null>(null);
  const cameraStageRef = useRef<HTMLDivElement | null>(null);
  const ambientPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const zoomLevelRef = useRef<number>(1);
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

  // Auto-start the real full-screen phone camera immediately when entering CreateView,
  // keeping the stream warm while switching durations or tools.
  useEffect(() => {
    const isMediaLoaded = Boolean(uploadedVideoUrl || localPreviewVideo || uploadedImage);
    if (mode === 'CRÉER' || isMediaLoaded) {
      if (cameraActive) stopCamera();
      return;
    }
    if (!streamRef.current && !cameraActive) {
      void startCameraStream(facingMode);
    }
    const handleResumeCamera = () => {
      if (!document.hidden && !streamRef.current && !isMediaLoaded) {
        void startCameraStream(facingMode);
      }
    };
    document.addEventListener('visibilitychange', handleResumeCamera);
    window.addEventListener('focus', handleResumeCamera);
    return () => {
      document.removeEventListener('visibilitychange', handleResumeCamera);
      window.removeEventListener('focus', handleResumeCamera);
    };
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
      uploadedPreviewVideoRef.current.volume = Math.max(0, Math.min(1, originalVolume));
    }
  }, [playbackSpeed, originalVolume]);

  // Synchronize added music track and recorded voiceover live during video preview
  useEffect(() => {
    const musicUrl = selectedSoundTrack?.audioUrl;
    if (musicUrl && previewPlaying && !previewMuted && musicVolume > 0.01) {
      const mAudio = previewMusicAudioRef.current || new Audio();
      previewMusicAudioRef.current = mAudio;
      if (!mAudio.src.endsWith(musicUrl)) {
        mAudio.src = musicUrl;
        mAudio.loop = true;
      }
      mAudio.volume = Math.max(0, Math.min(1, musicVolume));
      void mAudio.play().catch(() => {});
    } else if (previewMusicAudioRef.current) {
      previewMusicAudioRef.current.pause();
    }

    if (voiceoverUrl && previewPlaying && !previewMuted && voiceoverVolume > 0.01) {
      const vAudio = previewVoiceAudioRef.current || new Audio();
      previewVoiceAudioRef.current = vAudio;
      if (!vAudio.src.endsWith(voiceoverUrl)) {
        vAudio.src = voiceoverUrl;
      }
      vAudio.volume = Math.max(0, Math.min(1, voiceoverVolume));
      void vAudio.play().catch(() => {});
    } else if (previewVoiceAudioRef.current) {
      previewVoiceAudioRef.current.pause();
    }

    return () => {
      previewMusicAudioRef.current?.pause();
      previewVoiceAudioRef.current?.pause();
    };
  }, [selectedSoundTrack?.audioUrl, voiceoverUrl, previewPlaying, previewMuted, musicVolume, voiceoverVolume]);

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
    const task = (async (): Promise<NonNullable<BackgroundPublishJob['activeUploadPromise']> extends Promise<infer T> ? T : never> => {
      try {
        const handlePct = (pct: number) => {
          const clamped = Math.max(5, pct);
          setUploadProgress(clamped);
          activeUploadProgressCbRef.current?.(clamped);
        };
        const { status, ok, isProxyRedirect, data } = await uploadMediaWithProgress(
          blob,
          contentType,
          handlePct,
          { bucket: targetBucket }
        );

      if (isProxyRedirect) {
        setUploadFailed(true);
        const msg =
          'Envoi bloqué par une redirection navigateur (cookie de prévisualisation). Rechargez dans AI Studio ou déployez sur Render.';
        showStatus(msg, 'error');
        return { ok: false, error: msg };
      }

      if (status === 401) {
        // One silent session refresh retry before asking user to sign in
        const refreshed = await ensureActiveSession(true);
        if (refreshed.authenticated) {
          const retryRes = await uploadMediaWithProgress(
            blob,
            contentType,
            handlePct,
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
              showStatus(null);
            } else {
              setUploadedImage(rData.url);
              setThumbnailUrl(rData.url);
              setUploadedVideoUrl(undefined);
              setMediaMeta((prev) => (prev ? { ...prev, sizeBytes: blob.size } : null));
              showStatus('Photo prête à être publiée !', 'success', 2000);
            }
            return {
              ok: true,
              url: rData.url,
              thumbnailUrl: rData.thumbnailUrl,
              durationSec: rData.durationSec,
              width: rData.width,
              height: rData.height,
              mediaType: rData.mediaType === 'video' ? 'video' : 'image',
            };
          }
          if (retryRes.status !== 401) {
            setUploadFailed(true);
            const msg = retryRes.data?.error || 'Échec de l’envoi du fichier.';
            showStatus(msg, 'error');
            return { ok: false, error: msg };
          }
        }
        if (refreshed.networkError) {
          setUploadFailed(true);
          const msg = 'Connexion interrompue pendant l’envoi.';
          showStatus(msg, 'error');
          return { ok: false, error: msg };
        }
        setUploadFailed(true);
        const msg = 'Session expirée : reconnectez-vous pour finaliser l’envoi.';
        showStatus(msg, 'error');
        onSessionExpired?.();
        onRequireAuth();
        return { ok: false, error: msg };
      }

      if (status === 413) {
        setUploadFailed(false);
        lastUploadRef.current = null;
        const msg = 'Fichier trop volumineux (maximum 250 Mo pour une vidéo).';
        showStatus(msg, 'error');
        return { ok: false, error: msg };
      }

      if (!ok || !data?.url) {
        setUploadFailed(true);
        const msg =
          data?.error || 'Échec de l’envoi du fichier. Vérifiez le format (MP4, WebM, MOV, JPG, PNG).';
        showStatus(msg, 'error');
        return { ok: false, error: msg };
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
        showStatus(null);
      } else {
        setUploadedImage(data.url);
        setThumbnailUrl(data.url);
        setUploadedVideoUrl(undefined);
        setMediaMeta((prev) => (prev ? { ...prev, sizeBytes: blob.size } : null));
        showStatus('Photo prête à être publiée !', 'success', 2000);
      }
      return {
        ok: true,
        url: data.url,
        thumbnailUrl: data.thumbnailUrl,
        durationSec: data.durationSec,
        width: data.width,
        height: data.height,
        mediaType: data.mediaType === 'video' ? 'video' : 'image',
      };
      } catch (err) {
        setUploadFailed(true);
        const isTimeout = err instanceof Error && err.message === 'upload_timeout';
        const message = isTimeout
          ? 'Délai dépassé : la vidéo sera enregistrée en Brouillons si vous publiez.'
          : 'Erreur réseau pendant l’envoi du fichier.';
        return { ok: false, error: message };
      } finally {
        setUploadingMedia(false);
      }
    })();
    activeUploadPromiseRef.current = task;
    await task;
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
        // Open the camera directly without blocking on permissions.query (faster on Android/iOS).
        const nativeFacing: MediaTrackConstraints = {
          facingMode: { ideal: nextFacing },
        };
        const hdVertical: MediaTrackConstraints = {
          facingMode: { ideal: nextFacing },
          width: { ideal: 1080 },
          height: { ideal: 1920 },
          frameRate: { ideal: 30 },
        };

        const attempts: MediaStreamConstraints[] = [
          { video: nativeFacing, audio: true },
          { video: nativeFacing, audio: false },
          { video: { facingMode: nextFacing }, audio: false },
          { video: hdVertical, audio: true },
          { video: hdVertical, audio: false },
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
        // Read zoom capabilities without overriding the phone camera's natural default lens (1x).
        const videoTrack = stream.getVideoTracks?.()[0];
        let detectedRange: { min: number; max: number } | null = null;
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
            }
          } catch {
            // Hardware zoom not supported on this device/browser
          }
        }
        hwZoomRangeRef.current = detectedRange;
        setHwZoomRange(detectedRange);
        setHwZoomActive(false);
        zoomLevelRef.current = 1;
        setZoomLevel(1);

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
        setPreviewUseRemoteFallback(false);
        setPreviewPlaying(true);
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
      if (!ok) {
        // Fallback directly to the phone's own camera app when browser camera is unavailable
        nativeCameraInputRef.current?.click();
        return;
      }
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
      setPreviewUseRemoteFallback(false);
      setPreviewPlaying(true);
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
    const closestSpeed = SPEEDS.reduce((best, cur) =>
      Math.abs(cur - tpl.speed) < Math.abs(best - tpl.speed) ? cur : best
    );
    setPlaybackSpeed(closestSpeed);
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
    const canBackgroundQueue =
      Boolean(onQueueBackgroundPublish) && mode !== 'STORY' && mode !== 'LIVE';
    if (!canBackgroundQueue && (uploadingMedia || publishing)) return;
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

    if (canBackgroundQueue && onQueueBackgroundPublish) {
      const hasAnyMedia = Boolean(
        uploadedVideoUrl ||
          localPreviewVideo ||
          uploadedImage ||
          lastUploadRef.current ||
          textOverlay.trim()
      );
      if (!hasAnyMedia) {
        showStatus(
          'Filmez une vidéo, prenez une photo ou importez un fichier depuis votre appareil.',
          'error'
        );
        return;
      }

      const cleanLinkBg = externalLink.trim();
      if (cleanLinkBg) {
        try {
          const parsed = new URL(/^https?:\/\//i.test(cleanLinkBg) ? cleanLinkBg : `https://${cleanLinkBg}`);
          if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
            showStatus('Le lien externe doit commencer par https:// ou http://.', 'error');
            return;
          }
        } catch {
          showStatus('Lien externe invalide. Exemple : https://exemple.com', 'error');
          return;
        }
      }

      const finalDescriptionBg =
        description.trim() ||
        (mode === 'TEXTE' ? textOverlay.trim() : 'Publication NEXORA');
      const extractedHashtagsBg = Array.from(
        new Set(
          (
            `${title} ${finalDescriptionBg}`.match(/#[\p{L}\p{N}_]{2,40}/gu) || []
          ).map((h) => h.trim())
        )
      );
      const effectiveDurationBg =
        videoDurationReal > 0 && trimEnd > trimStart
          ? Math.max(1, Math.round(trimEnd - trimStart))
          : durationSec;
      const isTrimmedBg =
        videoDurationReal > 0 &&
        (trimStart > 0.2 || (trimEnd > 0 && trimEnd < videoDurationReal - 0.3));
      const needsServerProcessingBg =
        Boolean(selectedSoundTrack?.audioUrl) ||
        Boolean(voiceoverUrl) ||
        Boolean(duetSource?.video.videoUrl) ||
        extraClips.length > 0 ||
        isTrimmedBg ||
        Math.abs(playbackSpeed - 1) > 0.02 ||
        originalVolume < 0.98;

      // Hand off immediately to App.tsx and return straight to Accueil (zero waiting!)
      onQueueBackgroundPublish({
        mode,
        title: title.trim() || undefined,
        description: finalDescriptionBg,
        hashtags: extractedHashtagsBg.length > 0 ? extractedHashtagsBg : undefined,
        musicTitle:
          selectedSoundTrack?.title ||
          (selectedSound !== 'Son original' ? selectedSound : 'Son original'),
        soundId: selectedSoundTrack?.id,
        soundUrl: selectedSoundTrack?.audioUrl,
        originalVolume,
        musicVolume: selectedSoundTrack ? musicVolume : undefined,
        voiceoverVolume: voiceoverUrl ? voiceoverVolume : undefined,
        imageUrl: mode === 'TEXTE' ? undefined : uploadedImage,
        videoUrl: mode === 'TEXTE' ? undefined : uploadedVideoUrl,
        thumbnailUrl: mode === 'TEXTE' ? undefined : thumbnailUrl,
        videoWidth: mode === 'TEXTE' ? undefined : mediaMeta?.width || undefined,
        videoHeight: mode === 'TEXTE' ? undefined : mediaMeta?.height || undefined,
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
        externalLink: cleanLinkBg || undefined,
        isSponsored: disclosureOn,
        replyToComment: initialReplyComment || undefined,
        autoCaptions: autoCaptionsText.trim() || undefined,
        poll:
          pollQuestion.trim() && pollOpt1.trim() && pollOpt2.trim()
            ? {
                question: pollQuestion.trim(),
                options: [pollOpt1.trim(), pollOpt2.trim()],
                votes: [0, 0],
              }
            : undefined,
        questionSticker: questionPrompt.trim() ? { prompt: questionPrompt.trim() } : undefined,
        durationSec: effectiveDurationBg,
        rawBlob: lastUploadRef.current?.blob,
        rawContentType: lastUploadRef.current?.contentType,
        initialProgress: uploadedVideoUrl || uploadedImage ? 92 : Math.max(8, uploadProgress),
        activeUploadPromise:
          !uploadedVideoUrl && !uploadedImage && activeUploadPromiseRef.current
            ? activeUploadPromiseRef.current
            : undefined,
        attachProgressListener: (cb) => {
          activeUploadProgressCbRef.current = cb;
        },
        studioProcessPayload:
          needsServerProcessingBg && mode !== 'TEXTE'
            ? {
                isTrimmed: isTrimmedBg,
                trimStart,
                trimEnd: isTrimmedBg ? trimEnd : undefined,
                extraClips: extraClips.map((c) => ({ url: c.url })),
                speed: playbackSpeed,
                originalVolume,
                musicUrl: selectedSoundTrack?.audioUrl,
                musicVolume: selectedSoundTrack?.audioUrl ? musicVolume : 0,
                voiceoverUrl,
                voiceoverVolume: voiceoverUrl ? voiceoverVolume : 0,
                duetMode: duetSource?.video.videoUrl ? duetSource.mode : undefined,
                duetVideoUrl: duetSource?.video.videoUrl || undefined,
              }
            : undefined,
      });
      onClearDuetSource?.();
      onClearInitialSound?.();
      onClearInitialHashtag?.();
      setPublishSheetOpen(false);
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
      let finalImageUrl = mode === 'TEXTE' ? undefined : uploadedImage;
      let finalThumbnailUrl = mode === 'TEXTE' ? undefined : thumbnailUrl;
      let finalWidth = mode === 'TEXTE' ? undefined : mediaMeta?.width || undefined;
      let finalHeight = mode === 'TEXTE' ? undefined : mediaMeta?.height || undefined;

      // Bake any horizontal/non-9:16 or user-framed photo into a real vertical 720x1280 JPEG before publishing
      if (finalImageUrl && !uploadedVideoUrl && mode !== 'TEXTE') {
        const baked = await bakeVerticalPhotoIfNeeded(finalImageUrl);
        if (baked) {
          finalImageUrl = baked.url;
          finalThumbnailUrl = baked.url;
          finalWidth = baked.width;
          finalHeight = baked.height;
        }
      }

      let finalVideoUrl = mode === 'TEXTE' ? undefined : uploadedVideoUrl;
      let finalDurationOut = effectiveDurationSec;

      // Real Server-Side FFmpeg Processing when user added music, voiceover, extra clips, trim, speed, or lowered original volume
      const isTrimmed = videoDurationReal > 0 && (trimStart > 0.2 || (trimEnd > 0 && trimEnd < videoDurationReal - 0.3));
      const needsServerProcessing =
        Boolean(finalVideoUrl) &&
        (Boolean(selectedSoundTrack?.audioUrl) ||
          Boolean(voiceoverUrl) ||
          Boolean(duetSource?.video.videoUrl) ||
          extraClips.length > 0 ||
          isTrimmed ||
          Math.abs(playbackSpeed - 1) > 0.02 ||
          originalVolume < 0.98);

      if (finalVideoUrl && needsServerProcessing) {
        setProcessingVideo(true);
        showStatus(
          duetSource
            ? duetSource.mode === 'duo'
              ? 'Assemblage du Duo en cours…'
              : 'Assemblage du Collage en cours…'
            : 'Montage et mixage audio en cours…',
          'info',
          120000
        );
        try {
          const clipsPayload = [
            {
              url: finalVideoUrl,
              trimStart: isTrimmed ? trimStart : 0,
              trimEnd: isTrimmed ? trimEnd : undefined,
            },
            ...extraClips.map((c) => ({ url: c.url })),
          ];
          const procRes = await apiFetch('/api/studio/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              clips: clipsPayload,
              speed: playbackSpeed,
              originalVolume,
              musicUrl: selectedSoundTrack?.audioUrl,
              musicVolume: selectedSoundTrack?.audioUrl ? musicVolume : 0,
              voiceoverUrl,
              voiceoverVolume: voiceoverUrl ? voiceoverVolume : 0,
              duetMode: duetSource?.video.videoUrl ? duetSource.mode : undefined,
              duetVideoUrl: duetSource?.video.videoUrl || undefined,
            }),
          });
          const procData = (await procRes.json().catch(() => ({}))) as {
            ok?: boolean;
            url?: string;
            thumbnailUrl?: string;
            durationSec?: number;
            width?: number;
            height?: number;
            error?: string;
          };
          if (!procRes.ok || !procData.url) {
            setProcessingVideo(false);
            showStatus(procData.error || 'Échec du montage vidéo serveur.', 'error');
            return;
          }
          finalVideoUrl = procData.url;
          if (procData.thumbnailUrl) finalThumbnailUrl = procData.thumbnailUrl;
          if (procData.durationSec && procData.durationSec > 0) finalDurationOut = procData.durationSec;
          if (procData.width && procData.width > 0) finalWidth = procData.width;
          if (procData.height && procData.height > 0) finalHeight = procData.height;
        } finally {
          setProcessingVideo(false);
        }
      }

      const result = await onPublish({
        mode,
        title: title.trim() || undefined,
        description: finalDescription,
        hashtags: extractedHashtags.length > 0 ? extractedHashtags : undefined,
        musicTitle: selectedSoundTrack?.title || (selectedSound !== 'Son original' ? selectedSound : 'Son original'),
        soundId: selectedSoundTrack?.id,
        soundUrl: selectedSoundTrack?.audioUrl,
        originalVolume,
        musicVolume: selectedSoundTrack ? musicVolume : undefined,
        voiceoverVolume: voiceoverUrl ? voiceoverVolume : undefined,
        imageUrl: finalImageUrl,
        videoUrl: finalVideoUrl,
        thumbnailUrl: finalThumbnailUrl,
        videoWidth: finalWidth,
        videoHeight: finalHeight,
        svgMarkup: undefined,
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
        replyToComment: initialReplyComment || undefined,
        autoCaptions: autoCaptionsText.trim() || undefined,
        poll:
          pollQuestion.trim() && pollOpt1.trim() && pollOpt2.trim()
            ? {
                question: pollQuestion.trim(),
                options: [pollOpt1.trim(), pollOpt2.trim()],
                votes: [0, 0],
              }
            : undefined,
        questionSticker: questionPrompt.trim() ? { prompt: questionPrompt.trim() } : undefined,
        durationSec: finalDurationOut,
      });
      if (!result.ok) {
        showStatus(result.error || 'Publication impossible. Vérifiez votre connexion.', 'error');
      } else {
        onClearDuetSource?.();
        onClearInitialSound?.();
        onClearInitialHashtag?.();
        onClearInitialReplyComment?.();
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
    if (!currentUserIsOwner && currentUserFollowers < minLiveFollowers) {
      showStatus(
        `Il faut au moins ${minLiveFollowers.toLocaleString('fr-FR')} abonnés pour faire un LIVE (${currentUserFollowers.toLocaleString('fr-FR')} / ${minLiveFollowers.toLocaleString('fr-FR')}).`,
        'error',
        4000
      );
      return;
    }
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
      imageUrl: mode === 'TEXTE' ? undefined : uploadedImage,
      videoUrl: mode === 'TEXTE' ? undefined : uploadedVideoUrl,
      svgMarkup: undefined,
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

  // Prefer instant local blob URL during editing to avoid black flashes when upload finishes.
  const activeVideoPreview = previewUseRemoteFallback
    ? uploadedVideoUrl || localPreviewVideo
    : localPreviewVideo || uploadedVideoUrl;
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
    (activeVideoPreview || uploadedImage) && mode !== 'LIVE'
  );
  const activeMainTab: 'LIVE' | 'CAMÉRA' = mode === 'LIVE' ? 'LIVE' : 'CAMÉRA';

  const switchMainTab = (tab: 'LIVE' | 'CAMÉRA') => {
    if (tab === 'LIVE') {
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
                    key={activeVideoPreview}
                    ref={uploadedPreviewVideoRef}
                    src={activeVideoPreview}
                    poster={thumbnailUrl || coverFrameUrl || undefined}
                    autoPlay
                    loop
                    muted={previewMuted}
                    playsInline
                    preload="auto"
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
                    onLoadedData={(e) => {
                      const v = e.currentTarget;
                      if (v.paused && previewPlaying) {
                        v.play().catch(() => {
                          v.muted = true;
                          setPreviewMuted(true);
                          v.play().catch(() => {});
                        });
                      }
                    }}
                    onError={() => {
                      if (!previewUseRemoteFallback && uploadedVideoUrl && uploadedVideoUrl !== activeVideoPreview) {
                        setPreviewUseRemoteFallback(true);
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
                    className="relative z-0 w-full h-full object-cover object-center bg-neutral-950"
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

            {/* Comment Video Reply Sticker Preview */}
            {initialReplyComment && (
              <div className="absolute top-24 left-3.5 z-20 max-w-[230px] bg-white text-black rounded-2xl px-3 py-2 shadow-xl border border-black/10">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="text-[10px] font-bold text-neutral-500">
                    Répondre à {initialReplyComment.authorHandle}
                  </span>
                  {onClearInitialReplyComment && (
                    <button
                      type="button"
                      onClick={onClearInitialReplyComment}
                      className="text-neutral-500 hover:text-black cursor-pointer"
                      aria-label="Retirer le commentaire"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <p className="text-[12px] font-semibold leading-snug line-clamp-3">
                  {initialReplyComment.text}
                </p>
              </div>
            )}

            {/* Interactive Poll Sticker Preview */}
            {pollQuestion.trim() && pollOpt1.trim() && pollOpt2.trim() && (
              <div className="absolute top-40 left-3.5 z-20 w-[205px] rounded-2xl bg-black/75 backdrop-blur-md border border-white/20 p-2.5 text-white shadow-xl">
                <p className="text-[11px] font-bold mb-1.5 leading-snug">{pollQuestion}</p>
                <div className="space-y-1">
                  <div className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold">{pollOpt1}</div>
                  <div className="px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold">{pollOpt2}</div>
                </div>
              </div>
            )}

            {/* Interactive Question Sticker Preview */}
            {questionPrompt.trim() && (
              <div className="absolute bottom-36 left-3.5 z-20 max-w-[220px] rounded-2xl bg-gradient-to-br from-[#FE2C55] to-[#b91c47] p-2.5 text-white shadow-xl">
                <p className="text-[10px] font-bold uppercase tracking-wider opacity-90">Question</p>
                <p className="text-[12px] font-bold leading-snug">{questionPrompt}</p>
              </div>
            )}

            {/* Auto-Captions Preview */}
            {autoCaptionsText.trim() && (
              <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 max-w-[82%] px-3 py-1 rounded-lg bg-black/75 text-white text-[13px] font-bold text-center shadow-lg">
                {autoCaptionsText}
              </div>
            )}

            {/* Upload runs silently in the background — no black box hiding the video */}

            {/* Top bar: < back left + Son original center + nothing else */}
            <header className="absolute top-0 left-0 right-0 z-30 pt-[max(0.75rem,env(safe-area-inset-top))] px-3.5 flex items-center justify-between bg-transparent pb-2">
              <button
                type="button"
                onClick={handleClearPreview}
                aria-label="Revenir à la caméra"
                className="w-10 h-10 flex items-center justify-center text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
              >
                <ChevronLeft className="w-7 h-7" strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => setSoundPickerOpen(true)}
                className="h-9 px-3.5 rounded-full bg-black/55 backdrop-blur-sm border border-white/15 text-white text-[13px] font-semibold inline-flex items-center gap-2 max-w-[230px] cursor-pointer"
              >
                <Music className="w-3.5 h-3.5 text-white shrink-0" />
                <span className="truncate">
                  {audioMix === 'original' ? 'Son original' : selectedSound || 'Ajouter un son'}
                </span>
              </button>

              <div className="w-10 h-10" aria-hidden="true" />
            </header>

            {/* Right Vertical Studio Rail — Couper, Texte, Stickers, Effets first */}
            <div className="absolute right-3 top-18 bottom-20 z-20 flex flex-col items-center gap-3 overflow-y-auto no-scrollbar py-1">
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
                onClick={() => setPublishSheetOpen(true)}
                aria-label="Paramètres de publication"
                className="shrink-0 flex flex-col items-center gap-0.5 text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform"
              >
                <Settings className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium text-white/90">Param.</span>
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
                  showStatus(`Vitesse : ${formatSpeedFr(nextSpeed)}`, 'info', 1300);
                }}
                aria-label="Vitesse de lecture"
                className="shrink-0 flex flex-col items-center gap-0.5 text-white cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform"
              >
                <Gauge className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-semibold tabular-nums text-white/90">
                  {formatSpeedFr(playbackSpeed)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMixerSheetOpen(true)}
                aria-label="Volume et voix off"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  voiceoverUrl || originalVolume < 0.99 || selectedSoundTrack
                    ? 'text-[#25F4EE]'
                    : 'text-white'
                }`}
              >
                <Mic className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium">
                  {voiceoverUrl ? 'Voix ✓' : 'Voix/Mix'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInteractiveTray((v) => (v === 'captions' ? 'none' : 'captions'));
                  setStickersTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setGradingTrayOpen(false);
                  setTrimTrayOpen(false);
                }}
                aria-label="Sous-titres automatiques"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  interactiveTray === 'captions' || autoCaptionsText.trim() ? 'text-[#25F4EE]' : 'text-white'
                }`}
              >
                <Subtitles className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium">Sous-titres</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInteractiveTray((v) => (v === 'poll' ? 'none' : 'poll'));
                  setStickersTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setGradingTrayOpen(false);
                  setTrimTrayOpen(false);
                }}
                aria-label="Ajouter un sondage"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  interactiveTray === 'poll' || (pollQuestion.trim() && pollOpt1.trim() && pollOpt2.trim())
                    ? 'text-[#FE2C55]'
                    : 'text-white'
                }`}
              >
                <BarChart2 className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium">Sondage</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInteractiveTray((v) => (v === 'question' ? 'none' : 'question'));
                  setStickersTrayOpen(false);
                  setFiltersTrayOpen(false);
                  setEffectsTrayOpen(false);
                  setGradingTrayOpen(false);
                  setTrimTrayOpen(false);
                }}
                aria-label="Ajouter une question"
                className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                  interactiveTray === 'question' || questionPrompt.trim() ? 'text-amber-400' : 'text-white'
                }`}
              >
                <HelpCircle className="w-[21px] h-[21px]" strokeWidth={2} />
                <span className="text-[10px] font-medium">Questions</span>
              </button>

              {activeVideoPreview && (
                <label
                  aria-label="Ajouter un clip"
                  className={`shrink-0 flex flex-col items-center gap-0.5 cursor-pointer drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] active:scale-95 transition-transform ${
                    extraClips.length > 0 ? 'text-[#FE2C55]' : 'text-white'
                  }`}
                >
                  {addingClip ? (
                    <Loader2 className="w-[21px] h-[21px] animate-spin" />
                  ) : (
                    <Plus className="w-[21px] h-[21px]" strokeWidth={2.3} />
                  )}
                  <span className="text-[10px] font-medium">
                    {extraClips.length > 0 ? `+${extraClips.length} clip${extraClips.length > 1 ? 's' : ''}` : 'Clip'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    disabled={addingClip}
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      if (!isAuthenticated && !getAuthToken()) {
                        onRequireAuth();
                        return;
                      }
                      setAddingClip(true);
                      try {
                        const res = await uploadMediaWithProgress(
                          file,
                          inferMediaMimeType(file) || 'video/mp4',
                          undefined,
                          { bucket: 'videos' }
                        );
                        if (res.ok && res.data?.url) {
                          setExtraClips((prev) => [
                            ...prev,
                            {
                              id: `clip-${Date.now()}`,
                              url: res.data!.url!,
                              label: file.name.slice(0, 20),
                            },
                          ]);
                          showStatus('Clip ajouté à la séquence.', 'success', 2000);
                        } else {
                          showStatus(res.data?.error || "Impossible d'ajouter ce clip.", 'error');
                        }
                      } finally {
                        setAddingClip(false);
                      }
                    }}
                  />
                </label>
              )}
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

            {/* Interactive Tray: Sous-titres auto, Sondage, Questions */}
            {interactiveTray !== 'none' && (
              <div className="absolute bottom-18 left-3 right-3 z-30 p-3 rounded-2xl bg-black/92 backdrop-blur-md border border-white/15 max-w-md mx-auto space-y-2.5 text-white">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-bold">
                    {interactiveTray === 'captions'
                      ? 'Sous-titres automatiques'
                      : interactiveTray === 'poll'
                        ? 'Sondage interactif'
                        : 'Autocollant Questions'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInteractiveTray('none')}
                    className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
                    aria-label="Fermer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {interactiveTray === 'captions' && (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const SR =
                            (window as unknown as {
                              SpeechRecognition?: new () => {
                                lang: string;
                                interimResults: boolean;
                                onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                                onerror: () => void;
                                onend: () => void;
                                start: () => void;
                              };
                              webkitSpeechRecognition?: new () => {
                                lang: string;
                                interimResults: boolean;
                                onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                                onerror: () => void;
                                onend: () => void;
                                start: () => void;
                              };
                            }).SpeechRecognition ||
                            (window as unknown as {
                              webkitSpeechRecognition?: new () => {
                                lang: string;
                                interimResults: boolean;
                                onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
                                onerror: () => void;
                                onend: () => void;
                                start: () => void;
                              };
                            }).webkitSpeechRecognition;
                          if (!SR) {
                            showStatus('Saisissez vos sous-titres ci-dessous (dictée non supportée par ce navigateur).', 'info', 2500);
                            return;
                          }
                          try {
                            const rec = new SR();
                            rec.lang = 'fr-FR';
                            rec.interimResults = false;
                            setCaptionsListening(true);
                            rec.onresult = (ev) => {
                              const spoken = ev.results?.[0]?.[0]?.transcript || '';
                              if (spoken) {
                                setAutoCaptionsText((prev) => (prev ? `${prev} ${spoken}` : spoken).slice(0, 400));
                              }
                            };
                            rec.onerror = () => setCaptionsListening(false);
                            rec.onend = () => setCaptionsListening(false);
                            rec.start();
                          } catch {
                            setCaptionsListening(false);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-[12px] font-bold cursor-pointer ${
                          captionsListening ? 'bg-[#FE2C55] text-white' : 'bg-white/15 text-white'
                        }`}
                      >
                        {captionsListening ? 'Écoute en cours...' : 'Dicter en français'}
                      </button>
                      {autoCaptionsText && (
                        <button
                          type="button"
                          onClick={() => setAutoCaptionsText('')}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 text-[11px] text-neutral-300 cursor-pointer"
                        >
                          Effacer
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={autoCaptionsText}
                      onChange={(e) => setAutoCaptionsText(e.target.value)}
                      placeholder="Ex. Bienvenue sur ma nouvelle vidéo !"
                      className="w-full rounded-lg bg-white/10 border border-white/15 px-3 py-2 text-[12px] text-white outline-none focus:border-[#25F4EE]"
                    />
                  </div>
                )}

                {interactiveTray === 'poll' && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      placeholder="Question du sondage..."
                      className="w-full rounded-lg bg-white/10 border border-white/15 px-3 py-2 text-[12px] text-white outline-none focus:border-[#FE2C55]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={pollOpt1}
                        onChange={(e) => setPollOpt1(e.target.value)}
                        placeholder="Option 1"
                        className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1.5 text-[12px] text-white outline-none focus:border-[#FE2C55]"
                      />
                      <input
                        type="text"
                        value={pollOpt2}
                        onChange={(e) => setPollOpt2(e.target.value)}
                        placeholder="Option 2"
                        className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1.5 text-[12px] text-white outline-none focus:border-[#FE2C55]"
                      />
                    </div>
                  </div>
                )}

                {interactiveTray === 'question' && (
                  <input
                    type="text"
                    value={questionPrompt}
                    onChange={(e) => setQuestionPrompt(e.target.value)}
                    placeholder="Posez une question à vos abonnés..."
                    className="w-full rounded-lg bg-white/10 border border-white/15 px-3 py-2 text-[12px] text-white outline-none focus:border-amber-400"
                  />
                )}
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
            {mode === 'TEXTE' ? (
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
                onClick={() => {
                  if (!cameraActive && mode !== 'LIVE') {
                    void startCameraStream(facingMode, true);
                  }
                }}
                className="relative w-full h-full overflow-hidden bg-gradient-to-b from-neutral-900 via-neutral-950 to-black touch-pan-y"
              >
                <video
                  ref={(el) => {
                    videoPreviewRef.current = el;
                    if (el) {
                      el.muted = true;
                      el.playsInline = true;
                      el.setAttribute('playsinline', 'true');
                      el.setAttribute('webkit-playsinline', 'true');
                      if (streamRef.current && el.srcObject !== streamRef.current) {
                        el.srcObject = streamRef.current;
                        void el.play().catch(() => {});
                      }
                    }
                  }}
                  onLoadedMetadata={(e) => {
                    void e.currentTarget.play().catch(() => {});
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
                  className={`absolute inset-y-0 z-[1] object-cover object-center m-0 max-h-none transition-transform duration-150 opacity-100 pointer-events-none ${
                    duetSource?.mode === 'duo' && duetSource.video.videoUrl
                      ? 'left-0 w-1/2 h-full'
                      : 'inset-0 w-full h-full min-w-full min-h-full'
                  }`}
                />

                {/* REAL 50/50 Split-Screen Duet Source Video */}
                {duetSource?.mode === 'duo' && duetSource.video.videoUrl && (
                  <div className="absolute inset-y-0 right-0 w-1/2 z-[2] bg-black border-l border-white/25 overflow-hidden pointer-events-none">
                    <video
                      src={duetSource.video.videoUrl}
                      autoPlay
                      loop
                      muted={!isRecording}
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-24 right-2 px-2 py-0.5 rounded-full bg-black/65 text-[10px] font-bold text-white truncate max-w-[90%]">
                      {duetSource.video.authorHandle}
                    </span>
                  </div>
                )}

                {/* Soft full-screen front-camera flash fill when active */}
                {screenTorch && (
                  <div className="absolute inset-0 pointer-events-none border-[18px] border-white/90 shadow-[inset_0_0_80px_rgba(255,255,255,0.55)] z-10" />
                )}

                {/* Subtle edge-only legibility gradients over the full-screen live video */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-28 z-[5] bg-gradient-to-b from-black/45 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 z-[5] bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                {/* Hidden native phone camera input — lets the phone itself film or shoot */}
                <input
                  ref={nativeCameraInputRef}
                  type="file"
                  accept={mode === 'PHOTO' ? 'image/*' : 'video/*,image/*'}
                  capture={facingMode === 'user' ? 'user' : 'environment'}
                  disabled={uploadingMedia}
                  onChange={handleFileChange}
                  className="hidden"
                />

                {/* No blocking "Ouvrir la caméra" overlay — camera opens automatically and shutter falls back seamlessly */}
                {cameraError && !cameraActive && mode !== 'LIVE' && (
                  <div className="pointer-events-none absolute inset-x-6 bottom-[176px] z-20 flex justify-center">
                    <span className="px-3 py-1 rounded-full bg-black/55 text-[11px] font-medium text-white/85 text-center">
                      Autorisez la caméra ou appuyez sur le déclencheur pour filmer
                    </span>
                  </div>
                )}

                {/* LIVE mode clean dark backdrop when no camera stream */}
                {mode === 'LIVE' && !cameraActive && (
                  <div className="absolute inset-0 bg-gradient-to-b from-neutral-950 via-black to-neutral-950 pointer-events-none" />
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

            {/* Floating Top Header: [X]   [♪ Ajouter un son]   [Flip | Flash | Minuteur] */}
            <header className="absolute top-0 inset-x-0 z-30 pt-[max(0.875rem,env(safe-area-inset-top))] px-3 flex items-center justify-between gap-2 pointer-events-none">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onClose();
                }}
                aria-label="Fermer la caméra"
                className="pointer-events-auto w-9 h-9 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.65)] cursor-pointer active:scale-90 transition-transform shrink-0"
              >
                <X className="w-7 h-7" strokeWidth={2.2} />
              </button>

              {mode === 'LIVE' ? (
                <button
                  type="button"
                  onClick={() => setLiveGoalTrigger((n) => n + 1)}
                  className="pointer-events-auto h-9 px-3.5 rounded-full bg-black/38 hover:bg-black/55 backdrop-blur-md text-[13px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow-sm"
                >
                  <BadgeDollarSign className="w-4 h-4 text-white shrink-0" strokeWidth={2.2} />
                  <span className="truncate max-w-[155px]">
                    {liveGoalUsd > 0 ? `Objectif $${liveGoalUsd}` : 'Revenus évolutifs'}
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 text-white/75 shrink-0" strokeWidth={2.4} />
                </button>
              ) : !isRecording ? (
                <button
                  type="button"
                  onClick={() => setSoundPickerOpen(true)}
                  className="pointer-events-auto h-9 px-3 sm:px-4 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md text-white text-[12.5px] sm:text-[14px] font-semibold inline-flex items-center gap-1.5 max-w-[155px] sm:max-w-[215px] shadow-md cursor-pointer"
                >
                  <Music className="w-3.5 h-3.5 text-white shrink-0" strokeWidth={2.4} />
                  <span className="truncate">
                    {selectedSoundTrack?.title || (selectedSound && selectedSound !== 'Son original' ? selectedSound : 'Ajouter un son')}
                  </span>
                </button>
              ) : (
                <div />
              )}

              {/* Top-Right: LIVE buttons or exact horizontal [Flip | Flash | Minuteur] */}
              {mode === 'LIVE' ? (
                <div className="pointer-events-auto flex items-center gap-2 shrink-0">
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
              ) : (
                <div className="pointer-events-auto flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    aria-label="Retourner la caméra"
                    title="Retourner la caméra"
                    className="w-8 h-8 flex items-center justify-center text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)] cursor-pointer active:scale-90 transition-transform"
                  >
                    <RefreshCw className="w-[22px] h-[22px]" strokeWidth={2} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleToggleFlash()}
                    aria-label={flashOn ? 'Désactiver le flash' : 'Activer le flash'}
                    title="Flash"
                    className={`w-8 h-8 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)] cursor-pointer active:scale-90 transition-transform ${
                      flashOn ? 'text-amber-300' : 'text-white'
                    }`}
                  >
                    {flashOn ? (
                      <Zap className="w-[21px] h-[21px] fill-amber-300" strokeWidth={2} />
                    ) : (
                      <ZapOff className="w-[21px] h-[21px]" strokeWidth={2} />
                    )}
                  </button>

                  {mode !== 'TEXTE' && (
                    <button
                      type="button"
                      onClick={() =>
                        setTimerSec((t) => (t === 0 ? 3 : t === 3 ? 10 : 0))
                      }
                      aria-label="Minuterie"
                      title="Minuterie"
                      className={`relative w-8 h-8 flex items-center justify-center drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)] cursor-pointer active:scale-90 transition-transform ${
                        timerSec > 0 ? 'text-[#25F4EE]' : 'text-white'
                      }`}
                    >
                      <Timer className="w-[21px] h-[21px]" strokeWidth={2} />
                      {timerSec > 0 && (
                        <span className="absolute -bottom-0.5 -right-0.5 text-[8.5px] font-extrabold bg-[#25F4EE] text-black px-1 rounded-full leading-tight">
                          {timerSec}s
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </header>

            {/* Secondary camera tools sit neatly below the top bar so top bar stays clean */}
            {mode !== 'LIVE' && mode !== 'TEXTE' && (
              <div className="pointer-events-auto absolute right-3 top-[calc(max(0.875rem,env(safe-area-inset-top))+52px)] z-30 flex flex-col items-center gap-3.5 max-h-[58vh] overflow-y-auto no-scrollbar">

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
                            <span>{formatSpeedFr(playbackSpeed)}</span>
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
              </div>
            )}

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
            {mode !== 'LIVE' && (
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
                            className={`w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 border-white/75 cursor-pointer active:scale-90 transition-transform shadow-md flex items-center justify-center ${prevFx.swatchClass}`}
                          >
                            <span className="text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {prevFx.short}
                            </span>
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
                            <span className={`w-full h-full rounded-full overflow-hidden border-2 border-black/15 flex items-center justify-center ${activeFx.swatchClass}`}>
                              <span className="text-xs font-extrabold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
                                {activeFx.short}
                              </span>
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => selectFx(nextFx)}
                            aria-label={`Effet ${nextFx.label}`}
                            className={`w-12 h-12 rounded-full overflow-hidden shrink-0 border-2 border-white/75 cursor-pointer active:scale-90 transition-transform shadow-md flex items-center justify-center ${nextFx.swatchClass}`}
                          >
                            <span className="text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {nextFx.short}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => selectFx(afterNextFx)}
                            aria-label={`Effet ${afterNextFx.label}`}
                            className={`hidden sm:flex w-11 h-11 rounded-full overflow-hidden shrink-0 border-2 border-white/60 opacity-85 cursor-pointer active:scale-90 transition-transform items-center justify-center ${afterNextFx.swatchClass}`}
                          >
                            <span className="text-[9.5px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {afterNextFx.short}
                            </span>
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
                            className={`w-[46px] h-[46px] rounded-full overflow-hidden shrink-0 ring-1 ring-white/35 shadow-lg cursor-pointer transition-transform active:scale-90 flex items-center justify-center ${fx.swatchClass}`}
                          >
                            <span className="text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {fx.short}
                            </span>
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
                            className={`w-[46px] h-[46px] rounded-full overflow-hidden shrink-0 ring-1 ring-white/35 shadow-lg cursor-pointer transition-transform active:scale-90 flex items-center justify-center ${fx.swatchClass}`}
                          >
                            <span className="text-[10px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
                              {fx.short}
                            </span>
                          </button>
                        ))
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom navigation bar floating over full-screen camera */}
          <footer className="absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/75 via-black/35 to-transparent pt-5 pb-[max(1rem,env(safe-area-inset-bottom))] px-5">
            {selectedEffectId !== 'none' && mode !== 'LIVE' && !isRecording ? (
              /* Screenshot 1 (5a9e1015): [Gallery]  [Bookmark | Effets | Scan pill]  [White X close] */
              <div className="max-w-md mx-auto flex items-center justify-between gap-3">
                <label
                  title="Importer depuis la galerie"
                  aria-label="Importer depuis la galerie"
                  className="relative w-10 h-10 rounded-lg overflow-hidden border-2 border-white/85 bg-neutral-900 flex items-center justify-center shrink-0 cursor-pointer active:scale-90 transition-transform"
                >
                  {uploadingMedia ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#25F4EE]" />
                  ) : currentUserAvatar ? (
                    <img
                      src={currentUserAvatar}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Upload className="w-4 h-4 text-white" />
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
                    ) : currentUserAvatar ? (
                      <img
                        src={currentUserAvatar}
                        alt=""
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <Upload className="w-4 h-4 text-white" />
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

                {mode !== 'LIVE' ? (
                  <button
                    type="button"
                    onClick={() => nativeCameraInputRef.current?.click()}
                    title="Caméra du téléphone"
                    aria-label="Ouvrir la caméra du téléphone"
                    className="justify-self-end w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 flex items-center justify-center text-white cursor-pointer active:scale-90 transition-transform"
                  >
                    <Camera className="w-5 h-5" strokeWidth={2} />
                  </button>
                ) : (
                  <div aria-hidden="true" />
                )}
              </div>
            )}
          </footer>
        </>
      )}

      {/* Publish Details Screen — NEXORA Pro Studio (Dark) */}
      {publishSheetOpen && (
        <div className="fixed inset-0 z-50 bg-black text-white flex flex-col">
          {/* Clean Top Bar */}
          <header className="shrink-0 h-14 px-4 sm:px-6 pt-[env(safe-area-inset-top)] border-b border-white/10 flex items-center justify-between bg-black">
            <button
              type="button"
              onClick={() => {
                setPublishPanel('none');
                setPublishSheetOpen(false);
              }}
              aria-label="Retour"
              className="w-10 h-10 -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-6 h-6 text-white" strokeWidth={2.2} />
            </button>
            <h2 className="font-display font-bold text-[16px] text-white truncate">
              {mode === 'STORY' ? 'Publier en Story' : 'Publier la vidéo'}
            </h2>
            <div className="w-10 h-10 shrink-0" aria-hidden="true" />
          </header>

          {/* Scrollable Body — Balanced 2-Column Studio on Desktop */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 pb-32 pt-5">
            <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
              {/* Left Column (Desktop): Live Interactive 9:16 Feed Preview */}
              <div className="hidden lg:block lg:sticky lg:top-2">
                <StudioFeedPreview
                  videoUrl={activeVideoPreview}
                  imageUrl={uploadedImage}
                  filterCss={activeFilterCss}
                  fitMode={fitMode}
                  coverFrameUrl={coverFrameUrl}
                  coverLabel={coverLabel}
                  authorName={currentUserName || 'Créateur'}
                  authorHandle={currentUserHandle || '@createur'}
                  authorAvatar={currentUserAvatar}
                  authorVerified={currentUserVerified}
                  description={mode === 'STORY' ? textOverlay : description}
                  musicTitle={
                    selectedSoundTrack?.title ||
                    (selectedSound && selectedSound !== 'Son original'
                      ? selectedSound
                      : 'Son original')
                  }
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
                <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/10">
                  <div className="flex-1 min-w-0 space-y-2.5">
                    {mode !== 'STORY' && (
                      <input
                        type="text"
                        maxLength={120}
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Titre de la vidéo (ex : Mon nouveau son)"
                        className="w-full h-10 px-3 rounded-xl bg-[#1c1c24] border border-white/10 text-[14px] font-semibold text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                      />
                    )}
                    {mode === 'STORY' ? (
                      <textarea
                        rows={5}
                        maxLength={2200}
                        value={textOverlay}
                        onChange={(e) => setTextOverlay(e.target.value)}
                        placeholder="Ajouter une légende à votre Story..."
                        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none"
                      />
                    ) : (
                      <textarea
                        rows={4}
                        maxLength={2200}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Écrivez une description accrocheuse, ajoutez des #hashtags ou @mentions..."
                        className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none"
                      />
                    )}
                    <div className="pt-1 flex items-center justify-between text-[11px] text-neutral-400 tabular-nums">
                      <span className="truncate pr-2">
                        {selectedSoundTrack?.title ||
                          (selectedSound && selectedSound !== 'Son original'
                            ? selectedSound
                            : 'Son original')}
                      </span>
                      <span className="shrink-0">
                        {(mode === 'STORY' ? textOverlay : description).length} / 2 200
                      </span>
                    </div>
                  </div>

                  {/* Exact 9:16 Vertical Thumbnail Preview + Cover Trigger */}
                  <div className="relative aspect-[9/16] w-[96px] sm:w-[112px] rounded-xl overflow-hidden bg-[#121216] border border-white/15 shrink-0 shadow-xs">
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
                    <div className="absolute inset-x-0 top-0 p-1.5 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between text-[10px] font-semibold text-white tabular-nums">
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
                        className="absolute inset-x-0 bottom-0 py-2 px-1 bg-black/80 hover:bg-black text-white text-[10.5px] font-semibold leading-tight text-center cursor-pointer transition-colors"
                      >
                        Couverture
                      </button>
                    )}
                  </div>
                </div>

                {/* Unboxed Technical Quality & Eligibility Summary */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-neutral-400 tabular-nums">
                  <span className="font-medium text-neutral-200">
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
                      <span className={effectiveDurationSec >= 60 ? 'text-emerald-400 font-semibold' : 'text-neutral-400'}>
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

                {/* Quick # Hashtags / @ Mentions / Couverture / Son Controls */}
                {mode !== 'STORY' && (
                  <div className="space-y-3 pb-4 border-b border-white/10">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'hashtags' ? 'none' : 'hashtags'))
                        }
                        className={`h-9 px-3.5 rounded-lg text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          publishPanel === 'hashtags'
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white'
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
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white'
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
                            ? 'bg-[#FE2C55] text-white'
                            : 'bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white'
                        }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Couverture</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSoundPickerOpen(true)}
                        className="h-9 px-3.5 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Music className="w-3.5 h-3.5 text-[#FE2C55]" />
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
                            className="h-8 px-3 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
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
                            className="h-8 px-3 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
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
                              className="h-8 px-3 rounded-lg bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-xs font-semibold text-neutral-200 cursor-pointer"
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
                  <div className="divide-y divide-white/10">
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
                            <Globe className="w-5 h-5 text-white shrink-0" />
                          ) : visibility === 'friends' ? (
                            <Users className="w-5 h-5 text-white shrink-0" />
                          ) : (
                            <Lock className="w-5 h-5 text-white shrink-0" />
                          )}
                          <span>
                            <span className="block text-[14.5px] font-semibold text-white">
                              Visibilité
                            </span>
                            <span className="block text-xs text-neutral-400 mt-0.5">
                              {visibility === 'everyone'
                                ? 'Tout le monde peut voir cette publication'
                                : visibility === 'friends'
                                  ? 'Tes amis uniquement'
                                  : 'Moi seul (privé)'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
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
                                    ? 'bg-[#FE2C55] text-white'
                                    : 'bg-[#1c1c24] border border-white/10 text-neutral-200 hover:bg-white/15'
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
                          <MapPin className="w-5 h-5 text-white shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-white">
                              Localisation
                            </span>
                            <span className="block text-xs text-neutral-400 mt-0.5">
                              {locationLabel.trim() || 'Ajouter une ville ou un lieu'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                      {publishPanel === 'location' && (
                        <div className="mb-3">
                          <input
                            type="text"
                            value={locationLabel}
                            onChange={(e) => setLocationLabel(e.target.value)}
                            placeholder="Ville ou lieu (ex : Abidjan, Dakar, Paris)"
                            className="w-full h-10 px-3.5 rounded-xl bg-[#1c1c24] border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-[#FE2C55]"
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
                          <PlusSquare className="w-5 h-5 text-white shrink-0" />
                          <span className="truncate">
                            <span className="block text-[14.5px] font-semibold text-white">
                              Lien externe
                            </span>
                            <span className="block text-xs text-neutral-400 mt-0.5 truncate">
                              {externalLink.trim() || 'Optionnel (https://...)'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                      {publishPanel === 'link' && (
                        <div className="mb-3">
                          <input
                            type="url"
                            value={externalLink}
                            onChange={(e) => setExternalLink(e.target.value)}
                            placeholder="https://..."
                            className="w-full h-10 px-3.5 rounded-xl bg-[#1c1c24] border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-1 focus:ring-[#FE2C55]"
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
                          <Clapperboard className="w-5 h-5 text-white shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-white">
                              Divulgation de contenu
                            </span>
                            <span className="block text-xs text-neutral-400 mt-0.5">
                              {disclosureOn ? 'Contenu sponsorisé signalé' : 'Contenu original non sponsorisé'}
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                      {publishPanel === 'disclosure' && (
                        <div className="mb-3 px-4 py-3 rounded-xl bg-[#121216] border border-white/10 flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-neutral-200">
                            Contenu sponsorisé ou commercial
                          </span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={disclosureOn}
                            onClick={() => setDisclosureOn((v) => !v)}
                            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                              disclosureOn ? 'bg-[#FE2C55]' : 'bg-white/20'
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

                    {/* Row 5: Plus d'options */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setPublishPanel((p) => (p === 'options' ? 'none' : 'options'))
                        }
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <span className="flex items-center gap-3.5">
                          <Settings className="w-5 h-5 text-white shrink-0" />
                          <span>
                            <span className="block text-[14.5px] font-semibold text-white">
                              Options avancées
                            </span>
                            <span className="block text-xs text-neutral-400 mt-0.5">
                              Commentaires, Duo, Collage, téléchargement
                            </span>
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                      {publishPanel === 'options' && (
                        <div className="mb-3 rounded-2xl bg-[#121216] border border-white/10 divide-y divide-white/10">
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
                              sub: 'Éligible au Programme Récompenses (tous les pays)',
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
                                <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5">
                                  {row.icon && <row.icon className="w-3.5 h-3.5 text-neutral-400" />}
                                  <span>{row.label}</span>
                                </span>
                                {row.sub && (
                                  <p className="text-[11px] text-neutral-400 mt-0.5">{row.sub}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={row.checked}
                                onClick={row.toggle}
                                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                                  row.checked ? 'bg-[#FE2C55]' : 'bg-white/20'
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
                          <Share2 className="w-5 h-5 text-white shrink-0" />
                          <span className="text-[14.5px] font-semibold text-white">
                            Partager après publication
                          </span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                      {publishPanel === 'share' && (
                        <div className="mb-3 p-3 rounded-2xl bg-[#121216] border border-white/10 space-y-2">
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
                              className="h-10 rounded-xl bg-[#1c1c24] border border-white/10 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/15"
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
                              className="h-10 rounded-xl bg-white text-black text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-neutral-200"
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

          {/* Sticky Bottom Dual Actions: Brouillons | Publier (always clickable, background upload) */}
          <div className="shrink-0 bg-black border-t border-white/10 px-4 sm:px-6 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">

            {statusMsg && !uploadingMedia && (
              <div
                className={`max-w-5xl mx-auto mb-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  statusTone === 'error'
                    ? 'bg-[#FE2C55]/15 text-[#ff708c] border border-[#FE2C55]/30'
                    : statusTone === 'success'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-[#1c1c24] text-neutral-200 border border-white/10'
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
                  className="h-12 rounded-xl bg-[#1c1c24] hover:bg-white/15 border border-white/10 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <TTDraftStackIcon className="w-[18px] h-[18px]" />
                  <span>Brouillons</span>
                </button>
              )}

              <button
                type="button"
                disabled={publishing || processingVideo}
                onClick={() => void handlePublishClick()}
                className="h-12 rounded-xl bg-[#FE2C55] hover:bg-[#e8244b] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors shadow-xs"
              >
                {publishing || processingVideo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <TTPublishArrowIcon className="w-[18px] h-[18px]" />
                )}
                <span>
                  {processingVideo
                    ? 'Montage audio/vidéo…'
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

      {/* Real Server-Backed Sound Library Picker */}
      <SoundPickerSheet
        open={soundPickerOpen}
        selectedSoundId={selectedSoundTrack?.id}
        selectedSoundTitle={selectedSound !== 'Son original' ? selectedSound : undefined}
        currentUserHandle={currentUserHandle}
        onSelectSound={(sound) => {
          setSelectedSoundTrack(sound);
          setSelectedSound(sound.title);
          setAudioMix('mix');
          showStatus(`Son ajouté : ${sound.title}`, 'success', 2000);
        }}
        onClearSound={() => {
          setSelectedSoundTrack(null);
          setSelectedSound('Son original');
          onClearInitialSound?.();
        }}
        onClose={() => setSoundPickerOpen(false)}
      />

      {/* Real Voiceover Recording & 3-Channel Audio Mixer */}
      <VoiceoverMixerSheet
        open={mixerSheetOpen}
        hasMusic={Boolean(selectedSoundTrack)}
        musicTitle={selectedSoundTrack?.title}
        originalVolume={originalVolume}
        musicVolume={musicVolume}
        voiceoverVolume={voiceoverVolume}
        voiceoverUrl={voiceoverUrl}
        videoDurationSec={videoDurationReal || durationSec}
        onChangeOriginalVolume={(v) => {
          setOriginalVolume(v);
          if (uploadedPreviewVideoRef.current) {
            uploadedPreviewVideoRef.current.volume = Math.max(0, Math.min(1, v));
          }
        }}
        onChangeMusicVolume={(v) => {
          setMusicVolume(v);
          if (previewMusicAudioRef.current) {
            previewMusicAudioRef.current.volume = Math.max(0, Math.min(1, v));
          }
        }}
        onChangeVoiceoverVolume={(v) => {
          setVoiceoverVolume(v);
          if (previewVoiceAudioRef.current) {
            previewVoiceAudioRef.current.volume = Math.max(0, Math.min(1, v));
          }
        }}
        onChangeVoiceoverUrl={setVoiceoverUrl}
        onOpenSoundPicker={() => setSoundPickerOpen(true)}
        onPreviewPlay={() => {
          const v = uploadedPreviewVideoRef.current;
          if (v) {
            v.currentTime = trimStart || 0;
            void v.play().catch(() => {});
          }
        }}
        onClose={() => setMixerSheetOpen(false)}
      />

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
