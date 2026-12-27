import React from 'react';
import { Wallet } from 'lucide-react';
import { AppTab } from '../types/nexora';
import {
  TTCreatePlusIcon,
  TTFriendsIcon,
  TTHomeIcon,
  TTMessagesIcon,
  TTProfileIcon,
} from './TikTokIcons';

interface BottomNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreadMessagesCount: number;
  hasNewFriendActivity?: boolean;
  isDarkTheme: boolean;
  isOwner?: boolean;
}

export function BottomNavBar({
  activeTab,
  onSelectTab,
  unreadMessagesCount,
  hasNewFriendActivity = false,
  isDarkTheme,
  isOwner = false,
}: BottomNavBarProps) {
  const badgeText = unreadMessagesCount > 99 ? '99+' : String(unreadMessagesCount);

  const isProfileGroup =
    activeTab === 'profile' ||
    activeTab === 'studio' ||
    activeTab === 'monetization' ||
    activeTab === 'payments' ||
    activeTab === 'creator_earnings' ||
    activeTab === 'settings';

  const tabClass = (active: boolean) =>
    `min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
      active
        ? isDarkTheme
          ? 'text-white font-semibold'
          : 'text-neutral-950 font-semibold'
        : isDarkTheme
          ? 'text-neutral-400 hover:text-neutral-200 font-medium'
          : 'text-neutral-500 hover:text-neutral-800 font-medium'
    }`;

  return (
    <nav
      aria-label="Navigation principale"
      className={`fixed bottom-0 left-0 right-0 z-40 border-t pb-[env(safe-area-inset-bottom)] transition-colors lg:hidden ${
        isDarkTheme
          ? 'bg-black border-white/10 text-white'
          : 'bg-white border-neutral-200/80 text-neutral-950'
      }`}
    >
      <div className="max-w-xl mx-auto h-15 px-1.5 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          className={tabClass(activeTab === 'home')}
        >
          <TTHomeIcon className="w-[24px] h-[24px]" active={activeTab === 'home'} />
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Accueil
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('friends')}
          className={tabClass(activeTab === 'friends')}
        >
          <div className="relative">
            <TTFriendsIcon className="w-[24px] h-[24px]" active={activeTab === 'friends'} />
            {hasNewFriendActivity && activeTab !== 'friends' && (
              <span
                aria-label="Nouvelles vidéos d'amis"
                className={`absolute -top-0.5 -right-1 w-[8px] h-[8px] rounded-full bg-[#FE2C55] ring-[1.5px] ${
                  isDarkTheme ? 'ring-black' : 'ring-white'
                }`}
              />
            )}
          </div>
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Amis
          </span>
        </button>

        <div className="flex items-center justify-center">
          {isOwner ? (
            <button
              type="button"
              onClick={() => onSelectTab('owner_earnings')}
              aria-label="Paiements et Gains"
              className={tabClass(
                activeTab === 'owner_earnings' || activeTab === 'owner_connect'
              )}
            >
              <Wallet
                className="w-[21px] h-[21px]"
                strokeWidth={
                  activeTab === 'owner_earnings' || activeTab === 'owner_connect' ? 2.4 : 1.8
                }
              />
              <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
                Paiements
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectTab('create')}
              aria-label="Publier une vidéo"
              className="relative w-[49px] h-[30px] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <span className="absolute left-0 w-[39px] h-[30px] rounded-[11px] bg-[#25F4EE]" />
              <span className="absolute right-0 w-[39px] h-[30px] rounded-[11px] bg-[#FE2C55]" />
              <span
                className={`relative z-10 w-[39px] h-[30px] rounded-[10px] flex items-center justify-center shadow-xs ${
                  isDarkTheme ? 'bg-white text-black' : 'bg-neutral-950 text-white'
                }`}
              >
                <TTCreatePlusIcon className="w-[18px] h-[18px]" />
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelectTab('messages')}
          className={`relative ${tabClass(activeTab === 'messages')}`}
        >
          <div className="relative">
            <TTMessagesIcon
              className="w-[24px] h-[24px]"
              active={activeTab === 'messages'}
              dark={isDarkTheme}
            />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1.5 -right-3 min-w-[18px] h-[16px] px-1 rounded-full bg-[#FE2C55] text-white text-[9.5px] font-bold flex items-center justify-center leading-none tabular-nums">
                {badgeText}
              </span>
            )}
          </div>
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Messages
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className={tabClass(isProfileGroup)}
        >
          <TTProfileIcon className="w-[24px] h-[24px]" active={isProfileGroup} />
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Profil
          </span>
        </button>
      </div>
    </nav>
  );
}
