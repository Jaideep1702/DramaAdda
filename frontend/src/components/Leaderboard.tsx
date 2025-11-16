import React from 'react';
import type { LeaderboardEntry } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE } from '../utils/avatar';

interface LeaderboardProps {
  leaderboard: LeaderboardEntry[];
  gameOver: boolean;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ leaderboard, gameOver }) => {
  return (
    <div className="card-yellow overflow-hidden rounded-xl mb-2 animate-bounce-in">
      <div className="comic-header px-4 py-5">
        <h2 className="text-3xl font-bang text-center text-black tracking-tight uppercase transform -rotate-1">
          {gameOver ? '🏆 FINAL SCORES! 🏆' : '📊 LEADERBOARD'}
        </h2>
      </div>

        <div className="p-4 space-y-3">
        {leaderboard.map((entry, index) => {
          const isWinner = gameOver && index === 0;
          const avatarStyle = entry.avatarStyle || DEFAULT_AVATAR_STYLE;
          const avatarBaseSeed = entry.avatar || entry.name || DEFAULT_AVATAR_SEED;
          const avatarSeed = `${avatarStyle}-${avatarBaseSeed}`;
          
          return (
            <div
              key={entry.id || `${entry.name}-${index}`}
              className={`flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl transition-all border-4 border-black comic-zoom ${
                index === 0 
                  ? 'bg-comic-yellow shadow-comic-xl ring-4 ring-black' 
                  : index === 1
                  ? 'bg-blue-200 shadow-comic-lg'
                  : index === 2
                  ? 'bg-red-200 shadow-comic-lg'
                  : 'bg-white shadow-comic'
              } ${isWinner ? 'animate-pulse' : ''}`}
            >
              <div className="flex items-center gap-3 sm:gap-4 w-full">
                <div className="text-3xl font-bang min-w-[50px] text-center text-black">
                  {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                </div>
                <PlayerAvatar 
                  seed={avatarSeed}
                  size={52}
                  className="ring-4 ring-black shadow-comic flex-shrink-0"
                />
                <div className="flex flex-col">
                  <div className="font-bang text-lg sm:text-xl tracking-tight text-black uppercase break-words">{entry.name}</div>
                  {isWinner && <div className="text-sm font-comic font-bold text-black">👑 CHAMPION!</div>}
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-2 sm:flex-col text-right w-full sm:w-auto">
                <div className="text-3xl sm:text-4xl font-bang tracking-tight text-black">{entry.score}</div>
                <div className="text-xs sm:text-sm font-bang text-black uppercase tracking-wider">PTS</div>
              </div>
            </div>
          );
        })}
      </div>

      {gameOver && (
        <div className="p-5 text-center space-y-3 animate-bounce-in card-red">
          <p className="text-4xl font-bang text-black transform -rotate-2">
            🎉 GAME OVER! 🎉
          </p>
          <p className="text-lg text-black font-comic font-bold">Thanks for playing DAMSHARAS!</p>
        </div>
      )}
    </div>
  );
};

