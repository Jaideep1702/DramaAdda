import React from 'react';
import type { LeaderboardEntry } from '../types/game';

interface LeaderboardProps {
  leaderboard: LeaderboardEntry[];
  gameOver: boolean;
}

export const Leaderboard: React.FC<LeaderboardProps> = ({ leaderboard, gameOver }) => {
  return (
    <div className="card mb-4 animate-fadeIn">
      <h2 className="text-2xl font-bold text-center text-gray-800 mb-6">
        🏆 {gameOver ? 'Final Standings' : 'Leaderboard'}
      </h2>

      <div className="space-y-3">
        {leaderboard.map((entry, index) => {
          const isWinner = gameOver && index === 0;
          return (
            <div
              key={entry.id}
              className={`flex items-center justify-between p-4 rounded-lg transition-all transform hover:scale-102 ${
                index === 0 
                  ? 'bg-gradient-to-r from-yellow-400 to-yellow-500 text-white shadow-lg scale-105' 
                  : index === 1
                  ? 'bg-gradient-to-r from-gray-300 to-gray-400 text-gray-800 shadow-md'
                  : index === 2
                  ? 'bg-gradient-to-r from-orange-300 to-orange-400 text-gray-800 shadow-md'
                  : 'bg-gray-100 text-gray-800'
              } ${isWinner ? 'animate-pulse' : ''}`}
            >
              <div className="flex items-center gap-4">
                <div className="text-3xl font-bold">
                  {index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`}
                </div>
                <div>
                  <div className="font-bold text-lg">{entry.name}</div>
                  {isWinner && <div className="text-sm opacity-90">Champion! 👑</div>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold">{entry.score}</div>
                <div className="text-sm opacity-80">points</div>
              </div>
            </div>
          );
        })}
      </div>

      {gameOver && (
        <div className="mt-6 text-center space-y-2 animate-slideUp">
          <p className="text-xl font-bold text-primary-600">🎉 Game Complete! 🎉</p>
          <p className="text-gray-600">Thanks for playing!</p>
        </div>
      )}
    </div>
  );
};

