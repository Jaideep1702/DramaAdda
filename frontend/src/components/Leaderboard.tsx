import React from 'react';
import type { LeaderboardEntry } from '../types/game';
import { PlayerAvatar } from './PlayerAvatar';

interface LeaderboardProps {
  leaderboard: LeaderboardEntry[];
  gameOver: boolean;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ leaderboard, gameOver }) => {
  return (
    <div className="bg-white/95 backdrop-blur-sm rounded-xl shadow-lg mb-2 animate-fadeIn overflow-hidden border border-white/20">
      <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-4">
        <h2 className="text-xl font-black text-center text-white tracking-tight">
          🏆 {gameOver ? 'Final Standings' : 'Leaderboard'}
        </h2>
      </div>

      <div className="p-4 space-y-2">
        {leaderboard.map((entry, index) => {
          const isWinner = gameOver && index === 0;
          const avatarSeed = entry.avatar && entry.avatarStyle 
            ? `${entry.avatar}-${entry.avatarStyle}` 
            : entry.name;
          
          return (
            <div
              key={entry.id}
              className={`flex items-center justify-between p-3 rounded-xl transition-all transform hover:scale-102 ${
                index === 0 
                  ? 'bg-gradient-to-r from-yellow-400 via-yellow-500 to-amber-500 text-white shadow-xl scale-105 ring-4 ring-yellow-300' 
                  : index === 1
                  ? 'bg-gradient-to-r from-slate-300 via-gray-300 to-slate-400 text-gray-800 shadow-lg ring-2 ring-gray-300'
                  : index === 2
                  ? 'bg-gradient-to-r from-orange-300 via-orange-400 to-amber-400 text-gray-800 shadow-lg ring-2 ring-orange-300'
                  : 'bg-gradient-to-r from-gray-50 to-gray-100 text-gray-800 hover:shadow-md'
              } ${isWinner ? 'animate-pulse' : ''}`}
            >
              <div className="flex items-center gap-3">
                <div className="text-2xl font-black min-w-[40px] text-center">
                  {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                </div>
                <PlayerAvatar 
                  seed={avatarSeed}
                  size={44}
                  className={`${index < 3 ? 'ring-4' : 'ring-2'} ${
                    index === 0 ? 'ring-yellow-200' : 
                    index === 1 ? 'ring-gray-200' : 
                    index === 2 ? 'ring-orange-200' : 'ring-purple-300'
                  } shadow-lg`}
                />
                <div>
                  <div className="font-black text-base tracking-tight">{entry.name}</div>
                  {isWinner && <div className="text-xs opacity-90 font-bold">👑 Champion!</div>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-black tracking-tight">{entry.score}</div>
                <div className="text-xs opacity-80 font-bold uppercase tracking-wider">pts</div>
              </div>
            </div>
          );
        })}
      </div>

      {gameOver && (
        <div className="p-4 text-center space-y-2 animate-slideUp bg-gradient-to-br from-purple-50 to-pink-50 border-t border-purple-200">
          <p className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-purple-600 to-pink-600">
            🎉 Game Complete! 🎉
          </p>
          <p className="text-sm text-gray-600 font-medium">Thanks for playing DamSharas!</p>
        </div>
      )}
    </div>
  );
};

