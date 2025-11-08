import React, { useState } from 'react';

interface LobbyProps {
  onJoin: (name: string, roomId: string, avatar: string) => void;
}

const AVATARS = [
  '😀', '😎', '🤩', '🥳', '😇', '🤓', '🧐', '🤠',
  '👻', '🤖', '👽', '🦄', '🐱', '🐶', '🦊', '🐼',
  '🎭', '🎮', '🎯', '🎪', '🎨', '🎬', '🎤', '🎸',
  '⚡', '🔥', '⭐', '💎', '🏆', '👑', '🚀', '🎲'
];

export const Lobby: React.FC<LobbyProps> = ({ onJoin }) => {
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState('🎭');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Please enter your name');
      return;
    }
    const finalRoomId = roomId.trim() || generateRoomId();
    onJoin(name.trim(), finalRoomId, selectedAvatar);
  };

  const generateRoomId = (): string => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-primary-500 via-purple-500 to-pink-500 p-4">
      <div className="card w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-800 mb-2">
            🎭 DamSharas Online
          </h1>
          <p className="text-gray-600">Real-time Multiplayer Charades</p>
        </div>

        <form onSubmit={handleJoin} className="space-y-6">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              Your Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="input-field"
              autoComplete="off"
              maxLength={20}
            />
          </div>

          {/* Avatar Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Choose Your Avatar
            </label>
            <div className="grid grid-cols-8 gap-2 p-4 bg-gray-50 rounded-lg max-h-48 overflow-y-auto">
              {AVATARS.map((avatar) => (
                <button
                  key={avatar}
                  type="button"
                  onClick={() => setSelectedAvatar(avatar)}
                  className={`text-3xl p-2 rounded-lg transition-all hover:scale-110 ${
                    selectedAvatar === avatar
                      ? 'bg-primary-500 ring-2 ring-primary-600 scale-110'
                      : 'bg-white hover:bg-gray-100'
                  }`}
                  title={`Select ${avatar}`}
                >
                  {avatar}
                </button>
              ))}
            </div>
            <div className="text-center mt-3">
              <span className="text-5xl">{selectedAvatar}</span>
            </div>
          </div>

          <div>
            <label htmlFor="roomId" className="block text-sm font-medium text-gray-700 mb-2">
              Room ID
              <span className="text-gray-500 text-xs ml-2">(leave empty to create new)</span>
            </label>
            <input
              id="roomId"
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value.toUpperCase())}
              placeholder="Enter room ID or leave empty"
              className="input-field"
              autoComplete="off"
              maxLength={10}
            />
          </div>

          <button type="submit" className="btn-primary w-full">
            {roomId ? 'Join Room' : 'Create Room'}
          </button>
        </form>

        <div className="mt-8 p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-lg">
          <h3 className="font-semibold text-gray-800 mb-2">How to Play:</h3>
          <ul className="text-sm text-gray-600 space-y-1">
            <li>• Create or join a room with friends</li>
            <li>• Take turns acting out movies/phrases</li>
            <li>• Guess what others are acting!</li>
            <li>• Most points wins! 🏆</li>
          </ul>
        </div>
      </div>
    </div>
  );
};

