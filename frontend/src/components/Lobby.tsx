import React, { useState } from 'react';
import { AvatarSelector } from './AvatarSelector';

interface LobbyProps {
  onJoin: (name: string, roomId: string, avatar: string, avatarStyle: string) => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onJoin }) => {
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState('happy');
  const [selectedAvatarStyle, setSelectedAvatarStyle] = useState('Human');

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Please enter your name');
      return;
    }
    const finalRoomId = roomId.trim() || generateRoomId();
    onJoin(name.trim(), finalRoomId, selectedAvatar, selectedAvatarStyle);
  };

  const handleAvatarSelect = (seed: string, style: string) => {
    setSelectedAvatar(seed);
    setSelectedAvatarStyle(style);
  };

  const generateRoomId = (): string => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 p-4">
      <div className="card w-full max-w-md shadow-2xl">
        <div className="text-center mb-6">
          <h1 className="text-5xl font-bold text-gray-800 mb-3 tracking-tight">
            🎭 DamSharas Online
          </h1>
          <p className="text-gray-600 text-lg font-medium">Real-time Multiplayer Charades</p>
        </div>

        <form onSubmit={handleJoin} className="space-y-5">
          <div>
            <label htmlFor="name" className="block text-sm font-semibold text-gray-700 mb-2">
              Your Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter your name"
              className="input-field text-lg"
              autoComplete="off"
              maxLength={20}
              required
            />
          </div>

          {/* Avatar Selection */}
          <AvatarSelector 
            onSelect={handleAvatarSelect}
            initialSeed={selectedAvatar}
            initialStyle={selectedAvatarStyle}
          />

          <div>
            <label htmlFor="roomId" className="block text-sm font-semibold text-gray-700 mb-2">
              Room ID
              <span className="text-gray-500 text-xs ml-2 font-normal">(leave empty to create new)</span>
            </label>
            <input
              id="roomId"
              type="text"
              value={roomId}
              onChange={(e) => setRoomId(e.target.value.toUpperCase())}
              placeholder="Enter room ID or leave empty"
              className="input-field text-lg tracking-wider"
              autoComplete="off"
              maxLength={10}
            />
          </div>

          <button type="submit" className="btn-primary w-full text-lg py-3 font-semibold shadow-lg hover:shadow-xl transition-all transform hover:scale-105">
            {roomId ? '🚪 Join Room' : '✨ Create Room'}
          </button>
        </form>

        <div className="mt-6 p-4 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl border border-purple-200">
          <h3 className="font-bold text-gray-800 mb-2 text-center">🎮 How to Play</h3>
          <ul className="text-sm text-gray-700 space-y-1.5">
            <li className="flex items-start">
              <span className="mr-2">🎯</span>
              <span>Create or join a room with friends</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">🎨</span>
              <span>Draw the word on canvas (or act it out!)</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">🤔</span>
              <span>Guess what others are acting</span>
            </li>
            <li className="flex items-start">
              <span className="mr-2">🏆</span>
              <span>Most points wins the game!</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
};

