import React from 'react';

interface GuesserViewProps {
  actorName: string;
  timeLeft: number;
  hint?: string;
}

export const GuesserView: React.FC<GuesserViewProps> = ({ actorName, timeLeft, hint }) => {
  const isWarning = timeLeft <= 10;

  return (
    <div className="card mb-4">
      <h2 className="text-2xl font-bold text-center text-primary-600 mb-6">
        🤔 Guess what <span className="text-purple-600">{actorName}</span> is acting!
      </h2>

      {/* Progressive Hint Display */}
      {hint && (
        <div className="mb-6 p-6 bg-gradient-to-r from-purple-50 to-blue-50 rounded-xl border-2 border-purple-200 shadow-sm">
          <div className="text-center mb-2">
            <span className="text-sm font-semibold text-purple-700 uppercase tracking-wider">💡 Hint</span>
          </div>
          <div className="text-3xl md:text-4xl font-mono font-bold text-center text-gray-800 tracking-widest">
            {hint.split('').map((char, idx) => (
              <span
                key={idx}
                className={char === '_' ? 'text-gray-300' : 'text-purple-600 animate-fadeIn'}
              >
                {char === ' ' ? '\u00A0\u00A0' : char}
              </span>
            ))}
          </div>
          <div className="text-xs text-center mt-2 text-gray-500">
            Letters reveal over time
          </div>
        </div>
      )}

      <div className={`text-6xl font-bold text-center ${isWarning ? 'text-red-500 animate-pulse' : 'text-primary-600'}`}>
        {timeLeft}s
      </div>

      <div className="mt-6 p-4 bg-yellow-50 rounded-lg">
        <p className="text-sm text-gray-700 text-center">
          💭 Type your guess in the chat below!
        </p>
      </div>
    </div>
  );
};

