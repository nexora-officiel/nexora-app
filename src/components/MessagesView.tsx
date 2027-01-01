import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  MessageCircle,
  Plus,
  Search,
  Send,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AppNotification,
  CreatorDirectoryItem,
  MessageThread,
  StoryItem,
} from '../types/nexora';
import { NexoraAvatarCrest, VerifiedBadge } from './NexoraLogo';
import { useBackHandler } from '../utils/backNavigation';

interface MessagesViewProps {
  threads: MessageThread[];
  unreadTotal: number;
  stories?: StoryItem[];
  people?: CreatorDirectoryItem[];
  currentUserHandle?: string;
  currentUserAvatar?: string;
  initialThreadId?: string | null;
  onConsumeInitialThread?: () => void;
  onOpenStory?: (storyId: string) => void;
  onAddStoryClick?: () => void;
  onSendMessage: (
    threadId: string,
    text: string,
    replyTo?: { id: string; text: string }
  ) => void;
  onReactMessage?: (threadId: string, msgId: string, emoji: string) => void;
  onMarkThreadRead: (threadId: string) => void;
  onToggleFollowHandle?: (handle: string, followed: boolean) => void;
  onToggleFriendHandle?: (handle: string, isFriend: boolean) => void;
  onStartChatWithPerson?: (person: CreatorDirectoryItem) => void;
  onOpenCreatorProfile?: (handle: string) => void;
  notifications?: AppNotification[];
  onMarkAllNotificationsRead?: () => void;
  onOpenNotificationVideo?: (videoId: string) => void;
}

type MessagesPanelTab = 'chats' | 'friends' | 'following' | 'notifications';

export function MessagesView({
  threads,
  unreadTotal,
  stories = [],
  people = [],
  currentUserHandle = '',
  currentUserAvatar,
  initialThreadId,
  onConsumeInitialThread,
  onOpenStory,
  onAddStoryClick,
  onSendMessage,
  onReactMessage,
  onMarkThreadRead,
  onToggleFollowHandle,
  onToggleFriendHandle,
  onStartChatWithPerson,
  onOpenCreatorProfile,
  notifications = [],
  onMarkAllNotificationsRead,
  onOpenNotificationVideo,
}: MessagesViewProps) {
  const [panelTab, setPanelTab] = useState<MessagesPanelTab>('chats');
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [draftMsg, setDraftMsg] = useState('');
  const [replyTargetMsg, setReplyTargetMsg] = useState<{ id: string; text: string } | null>(null);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);

  const formatLastMessagePreview = (text: string) => {
    if (!text) return '';
    if (text.includes('/?video=') || text.toLowerCase().includes('regarde cette vidéo')) {
      return 'a partagé une vidéo';
    }
    return text;
  };

  useBackHandler(Boolean(selectedThreadId), () => setSelectedThreadId(null));

  useEffect(() => {
    if (initialThreadId && threads.some((t) => t.id === initialThreadId)) {
      setPanelTab('chats');
      setSelectedThreadId(initialThreadId);
      onMarkThreadRead(initialThreadId);
      onConsumeInitialThread?.();
    }
  }, [initialThreadId, threads, onMarkThreadRead, onConsumeInitialThread]);

  const activeThread = threads.find((t) => t.id === selectedThreadId);

  const peopleByHandle = useMemo(() => {
    const map = new Map<string, CreatorDirectoryItem>();
    for (const p of people) {
      map.set(p.handle.toLowerCase(), p);
    }
    return map;
  }, [people]);

  const friendsList = useMemo(
    () => people.filter((p) => p.isFriend),
    [people]
  );
  const followingList = useMemo(
    () => people.filter((p) => p.isFollowing),
    [people]
  );
  const nonFriendSuggestions = useMemo(
    () => people.filter((p) => !p.isFriend),
    [people]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.handle.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
    );
  }, [threads, searchQuery]);

  const filteredFriends = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return friendsList;
    return friendsList.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
    );
  }, [friendsList, searchQuery]);

  const filteredSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return nonFriendSuggestions;
    return nonFriendSuggestions.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
    );
  }, [nonFriendSuggestions, searchQuery]);

  const filteredFollowing = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return followingList;
    return followingList.filter(
      (p) =>
        p.displayName.toLowerCase().includes(q) ||
        p.handle.toLowerCase().includes(q)
    );
  }, [followingList, searchQuery]);

  const uniqueStoryAuthors = useMemo(() => {
    const map = new Map<string, StoryItem>();
    for (const s of stories) {
      const key = s.authorHandle.toLowerCase();
      if (!map.has(key)) map.set(key, s);
    }
    return Array.from(map.values());
  }, [stories]);

  const handleOpenThread = (id: string) => {
    setSelectedThreadId(id);
    onMarkThreadRead(id);
  };

  const activeThreadPerson = activeThread
    ? peopleByHandle.get(activeThread.handle.toLowerCase())
    : undefined;
  const isActiveThreadCreator =
    Boolean(activeThread) &&
    activeThread!.category !== 'activity' &&
    activeThread!.handle.toLowerCase() !== currentUserHandle.toLowerCase();

  const renderPersonRow = (person: CreatorDirectoryItem) => (
    <div
      key={person.handle}
      className="px-4 py-3 flex items-center justify-between gap-2.5 hover:bg-neutral-50 transition-colors"
    >
      <button
        type="button"
        onClick={() => onOpenCreatorProfile?.(person.handle)}
        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-85 transition-opacity"
      >
        <div className="w-10 h-10 rounded-full overflow-hidden bg-black border border-neutral-200 flex items-center justify-center shrink-0">
          {person.avatarUrl ? (
            <img
              src={person.avatarUrl}
              alt={person.displayName}
              className="w-full h-full object-cover"
            />
          ) : person.isOwner ? (
            <NexoraAvatarCrest size={38} />
          ) : (
            <span className="font-display font-bold text-xs text-white">
              {person.displayName.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-neutral-950 truncate inline-flex items-center gap-1 max-w-full">
            <span className="truncate hover:underline">{person.displayName}</span>
            {person.isVerified && <VerifiedBadge size={12} />}
          </div>
          <div className="text-[11px] text-neutral-500 truncate">
            {person.handle}
          </div>
        </div>
      </button>

      <div className="flex items-center gap-1.5 shrink-0">
        {onToggleFollowHandle && (
          <button
            type="button"
            onClick={() =>
              onToggleFollowHandle(person.handle, !person.isFollowing)
            }
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
              person.isFollowing
                ? 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200'
                : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
            }`}
          >
            {person.isFollowing ? (
              <>
                <UserMinus className="w-3 h-3" />
                <span>Se désabonner</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" />
                <span>Suivre</span>
              </>
            )}
          </button>
        )}

        {onToggleFriendHandle && (
          <button
            type="button"
            onClick={() =>
              onToggleFriendHandle(person.handle, !person.isFriend)
            }
            aria-label={
              person.isFriend ? 'Retirer des amis' : 'Ajouter en ami'
            }
            className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
              person.isFriend
                ? 'bg-[#20D5EC]/20 text-[#25F4EE] border border-[#20D5EC]/40'
                : 'bg-[#1c1c24] border border-white/10 hover:bg-[#2a2a35] text-white'
            }`}
          >
            {person.isFriend ? (
              <>
                <UserCheck className="w-3 h-3" />
                <span>Ami</span>
              </>
            ) : (
              <>
                <UserPlus className="w-3 h-3" />
                <span>Ami</span>
              </>
            )}
          </button>
        )}

        {onStartChatWithPerson && (
          <button
            type="button"
            onClick={() => onStartChatWithPerson(person)}
            aria-label={`Message à ${person.displayName}`}
            className="w-8 h-8 rounded-lg bg-[#1c1c24] border border-white/10 hover:bg-[#2a2a35] text-white flex items-center justify-center cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-black text-white pb-20 flex flex-col">
      <header className="sticky top-0 z-20 bg-black/95 border-b border-white/10">
        <div className="max-w-5xl mx-auto h-14 px-3.5 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setSelectedThreadId(null);
              setPanelTab((prev) => (prev === 'friends' ? 'chats' : 'friends'));
            }}
            aria-label="Ajouter des amis"
            className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
              panelTab === 'friends'
                ? 'bg-[#FE2C55]/15 text-[#FE2C55]'
                : 'hover:bg-white/10 text-white'
            }`}
          >
            <UserPlus className="w-[21px] h-[21px]" strokeWidth={2} />
          </button>
          <h1 className="font-display font-bold text-[17px] text-white">
            Messages
          </h1>
          <button
            type="button"
            onClick={() => {
              setSelectedThreadId(null);
              setSearchOpen((v) => !v);
            }}
            aria-label="Rechercher une conversation"
            className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer"
          >
            <Search className="w-[21px] h-[21px]" strokeWidth={2} />
          </button>
        </div>

        {(onAddStoryClick || uniqueStoryAuthors.length > 0) && (
          <div className="max-w-5xl mx-auto px-4 pb-3 flex items-center gap-3.5 overflow-x-auto no-scrollbar">
            {onAddStoryClick && (
              <button
                type="button"
                onClick={onAddStoryClick}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
              >
                <div className="relative w-13 h-13 rounded-full border-2 border-dashed border-[#25F4EE] p-0.5 bg-[#16161e] flex items-center justify-center overflow-hidden">
                  {currentUserAvatar ? (
                    <img
                      src={currentUserAvatar}
                      alt="Créer une story"
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <NexoraAvatarCrest size={42} />
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#25F4EE] text-black border-2 border-black flex items-center justify-center">
                    <Plus className="w-3 h-3" strokeWidth={3} />
                  </span>
                </div>
                <span className="text-[11px] font-semibold text-neutral-300 max-w-[64px] truncate">
                  Votre story
                </span>
              </button>
            )}

            {uniqueStoryAuthors.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onOpenStory?.(st.id)}
                className="flex flex-col items-center gap-1 shrink-0 cursor-pointer"
              >
                <div className="w-13 h-13 rounded-full p-[2px] bg-gradient-to-tr from-[#25F4EE] via-[#FE2C55] to-amber-400">
                  <div className="w-full h-full rounded-full bg-black border-2 border-black overflow-hidden flex items-center justify-center">
                    {st.authorAvatar || st.imageUrl ? (
                      <img
                        src={st.authorAvatar || st.imageUrl}
                        alt={st.authorName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="font-display font-bold text-xs text-white">
                        {st.authorName.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-neutral-200 max-w-[66px] truncate">
                  {st.authorName}
                </span>
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="max-w-5xl w-full mx-auto flex-1 grid md:grid-cols-5 border-x border-white/10">
        {/* Left Column: Discussions / Activités / Amis / Abonnements */}
        <div
          className={`md:col-span-2 border-r border-white/10 flex flex-col ${
            selectedThreadId ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Sub-tabs & Search */}
          <div className="border-b border-white/10 bg-black">
            <div className="flex items-center overflow-x-auto no-scrollbar px-2">
              <button
                type="button"
                onClick={() => setPanelTab('chats')}
                className={`relative h-11 px-3 text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  panelTab === 'chats' ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Discussions</span>
                {panelTab === 'chats' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#FE2C55]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPanelTab('notifications');
                  onMarkAllNotificationsRead?.();
                }}
                className={`relative h-11 px-3 text-[13px] font-bold transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  panelTab === 'notifications' ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Activités</span>
                {unreadNotifCount > 0 && (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-[#FE2C55] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
                {panelTab === 'notifications' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#FE2C55]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('friends')}
                className={`relative h-11 px-3 text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  panelTab === 'friends' ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Amis ({friendsList.length})</span>
                {panelTab === 'friends' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#FE2C55]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setPanelTab('following')}
                className={`relative h-11 px-3 text-[13px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  panelTab === 'following' ? 'text-white' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <span>Abonnements ({followingList.length})</span>
                {panelTab === 'following' && (
                  <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-[#FE2C55]" />
                )}
              </button>
            </div>

            {(searchOpen || searchQuery.trim().length > 0) && (
              <div className="relative px-3 pb-3">
                <Search className="w-4 h-4 text-neutral-400 absolute left-6 top-[18px] -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus
                  placeholder={
                    panelTab === 'chats'
                      ? 'Rechercher une discussion...'
                      : 'Rechercher un ami ou @identifiant...'
                  }
                  className="w-full h-9 pl-9 pr-3 rounded-xl bg-[#1c1c24] border border-white/10 text-white placeholder:text-neutral-500 text-xs focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                />
              </div>
            )}
          </div>

          {panelTab === 'chats' && (
            <div className="divide-y divide-white/10 flex-1 overflow-y-auto bg-black">
              {/* Quick Friends strip inside Discussions */}
              {friendsList.length > 0 && (
                <div className="px-4 py-2.5 bg-[#0b0b0f]">
                  <div className="text-[11px] font-bold text-neutral-400 uppercase tracking-wide mb-2">
                    Vos amis · Message rapide
                  </div>
                  <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-0.5">
                    {friendsList.map((friend) => (
                      <button
                        key={friend.handle}
                        type="button"
                        onClick={() => onStartChatWithPerson?.(friend)}
                        className="flex flex-col items-center gap-1 shrink-0 cursor-pointer group"
                      >
                        <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#1c1c24] border-2 border-[#20D5EC] flex items-center justify-center group-hover:scale-105 transition-transform">
                          {friend.avatarUrl ? (
                            <img
                              src={friend.avatarUrl}
                              alt={friend.displayName}
                              className="w-full h-full object-cover"
                            />
                          ) : friend.isOwner ? (
                            <NexoraAvatarCrest size={40} />
                          ) : (
                            <span className="font-display font-bold text-xs text-white">
                              {friend.displayName.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-neutral-200 max-w-[60px] truncate">
                          {friend.displayName}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {filteredThreads.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400 space-y-2">
                  <p>Aucune conversation trouvée.</p>
                  <button
                    type="button"
                    onClick={() => setPanelTab('friends')}
                    className="px-3.5 py-2 rounded-xl bg-[#FE2C55] text-white text-xs font-bold cursor-pointer"
                  >
                    Voir mes amis
                  </button>
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const isSelected = thread.id === selectedThreadId;
                  const linkedPerson = peopleByHandle.get(
                    thread.handle.toLowerCase()
                  );
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => handleOpenThread(thread.id)}
                      className={`w-full px-4 py-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                        isSelected ? 'bg-[#1c1c24]' : 'hover:bg-white/5'
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-full overflow-hidden flex items-center justify-center shrink-0 font-display font-bold text-sm ${
                          thread.category === 'activity'
                            ? 'bg-sky-500 text-white'
                            : 'bg-[#1c1c24] border border-white/10 text-white'
                        }`}
                      >
                        {thread.category === 'activity' ? (
                          <Bell className="w-5 h-5" />
                        ) : linkedPerson?.avatarUrl ? (
                          <img
                            src={linkedPerson.avatarUrl}
                            alt={thread.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          thread.name.slice(0, 2).toUpperCase()
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-[15px] text-white truncate">
                            {thread.name}
                          </span>
                          {linkedPerson?.isVerified && (
                            <VerifiedBadge size={12} />
                          )}
                        </div>
                        <p className="text-[13px] text-neutral-400 truncate mt-0.5">
                          {formatLastMessagePreview(thread.lastMessage)}
                          {thread.timeAgo ? ` · ${thread.timeAgo}` : ''}
                        </p>
                      </div>

                      {thread.unreadCount > 0 && (
                        <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#FE2C55] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                          {thread.unreadCount > 99 ? '99+' : thread.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          )}

          {panelTab === 'friends' && (
            <div className="divide-y divide-white/10 flex-1 overflow-y-auto bg-black">
              {filteredFriends.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-neutral-400">
                  Aucun ami ajouté pour le moment. Ajoutez des personnes ci-dessous pour discuter rapidement.
                </div>
              ) : (
                <div>
                  <div className="px-4 py-2 bg-[#121216] text-[11px] font-bold text-neutral-400 uppercase tracking-wide">
                    Mes amis ({filteredFriends.length})
                  </div>
                  <div className="divide-y divide-white/10">
                    {filteredFriends.map(renderPersonRow)}
                  </div>
                </div>
              )}

              {filteredSuggestions.length > 0 && (
                <div>
                  <div className="px-4 py-2 bg-[#121216] text-[11px] font-bold text-neutral-400 uppercase tracking-wide">
                    Ajouter des amis ({filteredSuggestions.length})
                  </div>
                  <div className="divide-y divide-white/10">
                    {filteredSuggestions.map(renderPersonRow)}
                  </div>
                </div>
              )}
            </div>
          )}

          {panelTab === 'following' && (
            <div className="divide-y divide-white/10 flex-1 overflow-y-auto bg-black">
              {filteredFollowing.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400 space-y-2">
                  <p>Vous ne suivez encore personne.</p>
                  <button
                    type="button"
                    onClick={() => setPanelTab('friends')}
                    className="px-3.5 py-2 rounded-xl bg-[#FE2C55] text-white text-xs font-bold cursor-pointer"
                  >
                    Découvrir des créateurs
                  </button>
                </div>
              ) : (
                <div>
                  <div className="px-4 py-2 bg-[#121216] text-[11px] font-bold text-neutral-400 uppercase tracking-wide">
                    Comptes suivis · Appuyez pour vous désabonner
                  </div>
                  <div className="divide-y divide-white/10">
                    {filteredFollowing.map(renderPersonRow)}
                  </div>
                </div>
              )}
            </div>
          )}

          {panelTab === 'notifications' && (
            <div className="divide-y divide-white/10 flex-1 overflow-y-auto bg-black">
              {notifications.length === 0 ? (
                <div className="p-8 text-center text-xs text-neutral-400 space-y-1.5">
                  <Bell className="w-6 h-6 mx-auto text-neutral-600" />
                  <p className="font-semibold text-neutral-200">Aucune notification</p>
                  <p>Les likes, commentaires et nouveaux abonnés apparaîtront ici en direct.</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => {
                      if (n.videoId && onOpenNotificationVideo) {
                        onOpenNotificationVideo(n.videoId);
                      }
                    }}
                    className={`w-full px-4 py-3 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                      n.read ? 'bg-black hover:bg-white/5' : 'bg-[#FE2C55]/10 hover:bg-[#FE2C55]/15'
                    }`}
                  >
                    <div
                      onClick={(e) => {
                        if (onOpenCreatorProfile && n.actorHandle) {
                          e.stopPropagation();
                          onOpenCreatorProfile(n.actorHandle);
                        }
                      }}
                      className="w-9 h-9 rounded-full overflow-hidden bg-[#1c1c24] border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      {n.actorAvatar ? (
                        <img src={n.actorAvatar} alt={n.actorName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs font-bold text-white">
                          {n.actorName.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-white leading-snug">
                        <span
                          onClick={(e) => {
                            if (onOpenCreatorProfile && n.actorHandle) {
                              e.stopPropagation();
                              onOpenCreatorProfile(n.actorHandle);
                            }
                          }}
                          className="font-bold hover:underline cursor-pointer"
                        >
                          {n.actorName}
                        </span>{' '}
                        <span className="text-neutral-300">{n.message}</span>
                      </p>
                      <p className="text-[10px] text-neutral-500 mt-0.5">{n.actorHandle}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Conversation View */}
        <div
          className={`md:col-span-3 flex flex-col bg-[#0b0b0f] ${
            selectedThreadId ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeThread ? (
            <>
              <div className="min-h-14 px-3 sm:px-4 py-2 bg-black border-b border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedThreadId(null)}
                    aria-label="Retour aux discussions"
                    className="md:hidden w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-5 h-5 text-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isActiveThreadCreator && onOpenCreatorProfile) {
                        onOpenCreatorProfile(activeThread.handle);
                      }
                    }}
                    className={`min-w-0 text-left ${isActiveThreadCreator && onOpenCreatorProfile ? 'cursor-pointer hover:opacity-85' : 'cursor-default'}`}
                  >
                    <div className="font-bold text-sm text-white truncate inline-flex items-center gap-1 max-w-full">
                      <span className="truncate hover:underline">{activeThread.name}</span>
                      {activeThreadPerson?.isVerified && (
                        <VerifiedBadge size={13} />
                      )}
                    </div>
                    <div className="text-xs text-neutral-400 truncate">
                      {activeThread.handle}
                    </div>
                  </button>
                </div>

                {isActiveThreadCreator && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleFollowHandle && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFollowHandle(
                            activeThread.handle,
                            !(activeThreadPerson?.isFollowing ?? false)
                          )
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          activeThreadPerson?.isFollowing
                            ? 'bg-[#1c1c24] hover:bg-[#2a2a35] text-white border border-white/10'
                            : 'bg-[#FE2C55] hover:bg-[#e8244b] text-white'
                        }`}
                      >
                        {activeThreadPerson?.isFollowing ? (
                          <>
                            <UserMinus className="w-3 h-3" />
                            <span>Se désabonner</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            <span>Suivre</span>
                          </>
                        )}
                      </button>
                    )}

                    {onToggleFriendHandle && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFriendHandle(
                            activeThread.handle,
                            !(activeThreadPerson?.isFriend ?? false)
                          )
                        }
                        className={`h-8 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          activeThreadPerson?.isFriend
                            ? 'bg-[#20D5EC]/20 text-[#25F4EE] border border-[#20D5EC]/40'
                            : 'bg-[#1c1c24] border border-white/10 text-white hover:bg-[#2a2a35]'
                        }`}
                      >
                        {activeThreadPerson?.isFriend ? (
                          <>
                            <UserCheck className="w-3 h-3" />
                            <span>Ami</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3" />
                            <span>Ami</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 p-4 space-y-3 overflow-y-auto min-h-[300px]">
                {activeThread.messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-neutral-500 py-10">
                    <MessageCircle className="w-8 h-8 mb-2 opacity-60" />
                    <p>
                      Démarrez la discussion avec {activeThread.name}.
                    </p>
                  </div>
                ) : (
                  activeThread.messages.map((msg) => {
                    const reactionEntries = Object.entries(msg.reactions || {}).filter(
                      ([, handles]) => Array.isArray(handles) && handles.length > 0
                    );
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          msg.sender === 'me' ? 'items-end' : 'items-start'
                        }`}
                      >
                        <div
                          onClick={() =>
                            setReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm cursor-pointer ${
                            msg.sender === 'me'
                              ? 'bg-[#FE2C55] text-white rounded-br-sm'
                              : 'bg-[#1c1c24] border border-white/10 text-white rounded-bl-sm'
                          }`}
                        >
                          {msg.replyToText && (
                            <div
                              className={`mb-1.5 px-2.5 py-1 rounded-lg text-[11px] truncate border-l-2 ${
                                msg.sender === 'me'
                                  ? 'bg-black/20 border-white/70 text-white/90'
                                  : 'bg-black/30 border-[#FE2C55] text-neutral-300'
                              }`}
                            >
                              {msg.replyToText}
                            </div>
                          )}
                          {(() => {
                            const match = /video=([^&\s]+)/.exec(msg.text);
                            if (match?.[1] && onOpenNotificationVideo) {
                              const vidId = decodeURIComponent(match[1]);
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenNotificationVideo(vidId);
                                  }}
                                  className={`text-left font-semibold underline cursor-pointer ${
                                    msg.sender === 'me' ? 'text-white' : 'text-[#25F4EE]'
                                  }`}
                                >
                                  Vidéo partagée · Toucher pour regarder
                                </button>
                              );
                            }
                            return <p>{msg.text}</p>;
                          })()}
                          <span
                            className={`block text-[10px] mt-1 ${
                              msg.sender === 'me' ? 'text-white/75' : 'text-neutral-500'
                            }`}
                          >
                            {msg.time}
                          </span>
                        </div>

                        {reactionEntries.length > 0 && (
                          <div className="flex items-center gap-1 mt-1 px-1">
                            {reactionEntries.map(([emoji, handles]) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => onReactMessage?.(activeThread.id, msg.id, emoji)}
                                className="px-1.5 py-0.5 rounded-full bg-[#1c1c24] border border-white/10 text-white text-[11px] cursor-pointer"
                              >
                                {emoji} {handles.length > 1 ? handles.length : ''}
                              </button>
                            ))}
                          </div>
                        )}

                        {reactionPickerMsgId === msg.id && (
                          <div className="flex items-center gap-1 mt-1 px-2 py-1 rounded-full bg-[#1c1c24] border border-white/15 shadow-lg">
                            {(['❤️', '😂', '🔥', '👏', '😮'] as const).map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  onReactMessage?.(activeThread.id, msg.id, emoji);
                                  setReactionPickerMsgId(null);
                                }}
                                className="w-7 h-7 rounded-full hover:bg-white/10 text-sm flex items-center justify-center cursor-pointer"
                              >
                                {emoji}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setReplyTargetMsg({
                                  id: msg.id,
                                  text: msg.text.slice(0, 120),
                                });
                                setReactionPickerMsgId(null);
                              }}
                              className="px-2 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Répondre
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {replyTargetMsg && (
                <div className="px-3.5 py-2 bg-[#121216] border-t border-white/10 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 truncate text-neutral-400">
                    Réponse à : <span className="font-semibold text-white">{replyTargetMsg.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyTargetMsg(null)}
                    className="text-neutral-400 hover:text-[#FE2C55] font-bold cursor-pointer shrink-0"
                  >
                    Annuler
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!activeThread || !draftMsg.trim()) return;
                  onSendMessage(activeThread.id, draftMsg.trim(), replyTargetMsg || undefined);
                  setDraftMsg('');
                  setReplyTargetMsg(null);
                }}
                className="p-3 bg-black border-t border-white/10 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={draftMsg}
                  onChange={(e) => setDraftMsg(e.target.value)}
                  placeholder="Écrire un message..."
                  className="flex-1 h-11 px-4 rounded-xl bg-[#1c1c24] border border-white/10 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-[#FE2C55]"
                />
                <button
                  type="submit"
                  aria-label="Envoyer"
                  className="w-11 h-11 rounded-xl bg-[#FE2C55] text-white flex items-center justify-center cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-neutral-500">
              <MessageCircle className="w-10 h-10 mb-2" />
              <p className="text-sm">Sélectionnez une conversation ou un ami</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
