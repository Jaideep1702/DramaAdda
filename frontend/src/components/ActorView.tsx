import React from 'react';

interface ActorViewProps {
  word: string;
  timeLeft: number;
}

export const ActorView: React.FC<ActorViewProps> = ({ word, timeLeft }) => {
  const isWarning = timeLeft <= 10;

  return (
    <div className="card mb-4">
      <h2 className="text-2xl font-bold text-center text-primary-600 mb-6">
        🎬 Your Turn to Act!
      </h2>
      
      <div className="bg-gradient-to-r from-primary-600 to-purple-600 text-white rounded-xl p-8 mb-6 shadow-xl">
        <p className="text-center text-lg mb-2 opacity-90">Act out this word:</p>
        <div className="text-5xl font-bold text-center tracking-wider">
          {word}
        </div>
      </div>

      <div className={`text-6xl font-bold text-center ${isWarning ? 'text-red-500 animate-pulse' : 'text-primary-600'}`}>
        {timeLeft}s
      </div>

      <div className="mt-6 p-4 bg-blue-50 rounded-lg">
        <p className="text-sm text-gray-700 text-center">
          💡 Act it out for others to guess! No talking or mouthing words.
        </p>
      </div>
    </div>
  );
};

