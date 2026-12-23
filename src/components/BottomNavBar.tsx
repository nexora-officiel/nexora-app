import React from 'react';
import { Home, MessageCircle, Plus, User, Users, Wallet } from 'lucide-react';
import { AppTab } from '../types/nexora';

interface BottomNavBarProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  unreadMessagesCount: number;
  isDarkTheme: boolean;
  isOwner?: boolean;
}

export function BottomNavBar({
  activeTab,
  onSelectTab,
  unreadMessagesCount,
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
          <Home className="w-[21px] h-[21px]" strokeWidth={activeTab === 'home' ? 2.4 : 1.8} />
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Accueil
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('friends')}
          className={tabClass(activeTab === 'friends')}
        >
          <Users className="w-[21px] h-[21px]" strokeWidth={activeTab === 'friends' ? 2.4 : 1.8} />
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
              aria-label="Créer une vidéo"
              className="relative w-[46px] h-[30px] flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <span className="absolute left-0 w-[38px] h-[30px] rounded-[9px] bg-[#25F4EE]" />
              <span className="absolute right-0 w-[38px] h-[30px] rounded-[9px] bg-[#FE2C55]" />
              <span
                className={`relative z-10 w-[38px] h-[30px] rounded-[9px] flex items-center justify-center shadow-sm ${
                  isDarkTheme ? 'bg-white text-black' : 'bg-neutral-950 text-white'
                }`}
              >
                <Plus className="w-[19px] h-[19px]" strokeWidth={2.8} />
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
            <MessageCircle
              className="w-[21px] h-[21px]"
              strokeWidth={activeTab === 'messages' ? 2.4 : 1.8}
            />
            {unreadMessagesCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[16px] px-1 rounded-full bg-[#FE2C55] text-white text-[9.5px] font-bold flex items-center justify-center leading-none tabular-nums">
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
          <User className="w-[21px] h-[21px]" strokeWidth={isProfileGroup ? 2.4 : 1.8} />
          <span className="text-[10.5px] leading-none tracking-tight whitespace-nowrap">
            Profil
          </span>
        </button>
      </div>
    </nav>
  );
}
