import React, { useState, useEffect } from 'react';

interface ActorViewProps {
  word: string;
  timeLeft: number;
  onGenreSelect?: (genre: string) => void;
  availableGenres?: string[];
  isSelectingGenre?: boolean;
}

export const ActorView: React.FC<ActorViewProps> = ({ 
  word, 
  timeLeft, 
  onGenreSelect,
  availableGenres = [],
  isSelectingGenre = false
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string>('');
  const [genreTimeout, setGenreTimeout] = useState<number>(10);
  const isWarning = timeLeft <= 10;

  useEffect(() => {
    if (isSelectingGenre && genreTimeout > 0) {
      const timer = setTimeout(() => {
        setGenreTimeout(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
    
    if (isSelectingGenre && genreTimeout <= 0 && onGenreSelect) {
      // Auto-select random if no selection made
      onGenreSelect('');
    }
  }, [isSelectingGenre, genreTimeout, onGenreSelect]);

  const handleGenreClick = (genre: string) => {
    setSelectedGenre(genre);
    if (onGenreSelect) {
      onGenreSelect(genre);
    }
  };

  const handleRandomGenre = () => {
    setSelectedGenre('');
    if (onGenreSelect) {
      onGenreSelect('');
    }
  };

  const genreEmojis: Record<string, string> = {
    action: '💥',
    comedy: '😂',
    drama: '🎭',
    thriller: '🔪',
    horror: '👻',
    romance: '❤️',
    animation: '🎨',
    classic: '🎬',
    recent: '🆕'
  };

  const genreColors: Record<string, string> = {
    action: 'from-red-500 to-orange-500',
    comedy: 'from-yellow-400 to-amber-500',
    drama: 'from-purple-500 to-pink-500',
    thriller: 'from-gray-700 to-gray-900',
    horror: 'from-purple-900 to-black',
    romance: 'from-pink-400 to-rose-500',
    animation: 'from-blue-400 to-cyan-500',
    classic: 'from-amber-600 to-yellow-700',
    recent: 'from-green-400 to-emerald-500'
  };

  if (isSelectingGenre) {
    return (
      <div className="card mb-4">
        <h2 className="text-2xl font-bold text-center text-primary-600 mb-4">
          🎬 Choose Your Movie Genre
        </h2>
        
        <div className="bg-blue-50 rounded-lg p-4 mb-6">
          <p className="text-center text-gray-700">
            Select a genre for your movie, or click "Random" for any genre
          </p>
          <p className="text-center text-sm text-gray-500 mt-2">
            Auto-selecting in {genreTimeout}s...
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-4">
          {availableGenres.map((genre) => (
            <button
              key={genre}
              onClick={() => handleGenreClick(genre)}
              className={`bg-gradient-to-r ${genreColors[genre] || 'from-gray-400 to-gray-600'} text-white rounded-lg p-4 hover:scale-105 transform transition-all duration-200 shadow-lg hover:shadow-xl ${
                selectedGenre === genre ? 'ring-4 ring-white scale-105' : ''
              }`}
            >
              <div className="text-4xl mb-2">{genreEmojis[genre] || '🎥'}</div>
              <div className="text-lg font-semibold capitalize">{genre}</div>
            </button>
          ))}
        </div>

        <button
          onClick={handleRandomGenre}
          className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg p-4 hover:scale-105 transform transition-all duration-200 shadow-lg hover:shadow-xl"
        >
          <div className="text-4xl mb-2">🎲</div>
          <div className="text-lg font-semibold">Random Genre</div>
          <div className="text-sm opacity-90">Let fate decide!</div>
        </button>
      </div>
    );
  }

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

