import React, { useState, useEffect } from 'react';
import { AvatarSelector } from './AvatarSelector';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE, getDeterministicAvatar } from '../utils/avatar';

interface LobbyProps {
  onJoin: (name: string, roomId: string, avatar: string, avatarStyle: string) => void;
  existingRoomId?: string;
}

export const Lobby: React.FC<LobbyProps> = ({ onJoin, existingRoomId }) => {
  const [name, setName] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState(DEFAULT_AVATAR_SEED);
  const [selectedAvatarStyle, setSelectedAvatarStyle] = useState(DEFAULT_AVATAR_STYLE);
  const [showJoinInput, setShowJoinInput] = useState(!!existingRoomId);
  const [manualRoomId, setManualRoomId] = useState(existingRoomId || '');
  const [hasManualAvatar, setHasManualAvatar] = useState(false);

  useEffect(() => {
    if (!name.trim() || hasManualAvatar) {
      return;
    }
    const { seed, style } = getDeterministicAvatar(name);
    setSelectedAvatar(seed);
    setSelectedAvatarStyle(style);
  }, [name, hasManualAvatar]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      alert('Please enter your name');
      return;
    }
    
    // If joining manually or via URL, use that room ID. Otherwise, generate new one.
    const finalRoomId = manualRoomId.trim() || existingRoomId || generateRoomId();
    onJoin(name.trim(), finalRoomId, selectedAvatar, selectedAvatarStyle);
  };

  const handleAvatarSelect = (seed: string, style: string) => {
    setHasManualAvatar(true);
    setSelectedAvatar(seed);
    setSelectedAvatarStyle(style);
  };

  const handleNameChange = (value: string) => {
    setName(value);
    if (!value.trim()) {
      setHasManualAvatar(false);
      setSelectedAvatar(DEFAULT_AVATAR_SEED);
      setSelectedAvatarStyle(DEFAULT_AVATAR_STYLE);
    }
  };

  const generateRoomId = (): string => {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-comic-white p-4 relative overflow-hidden">
      {/* Comic halftone background */}
      <div className="absolute inset-0 comic-bg opacity-10"></div>
      
      {/* Bollywood Action Words Decorations */}
      <div className="absolute top-10 left-10 action-word text-5xl animate-bounce hidden lg:block">
        धमाल!
      </div>
      
      <div className="absolute top-32 right-20 action-word text-4xl animate-pulse hidden lg:block" style={{color: '#0000ff'}}>
        MASTI!
      </div>
      
      <div className="absolute bottom-32 left-20 action-word text-5xl animate-pulse hidden lg:block" style={{color: '#ffff00', textShadow: '3px 3px 0 #000000, -1px -1px 0 #000000, 1px -1px 0 #000000, -1px 1px 0 #000000, 1px 1px 0 #000000'}}>
        नटरंग!
      </div>
      
      <div className="absolute bottom-10 right-10 action-word text-6xl animate-bounce hidden lg:block" style={{color: '#ff0000'}}>
        DHAMAKA!
      </div>
      
      <div className="absolute top-1/3 left-5 action-word text-4xl animate-pulse hidden lg:block" style={{color: '#0000ff'}}>
        झकास!
      </div>
      
      <div className="absolute top-2/3 right-5 action-word text-4xl animate-pulse hidden lg:block" style={{color: '#ffff00', textShadow: '3px 3px 0 #000000, -1px -1px 0 #000000, 1px -1px 0 #000000, -1px 1px 0 #000000, 1px 1px 0 #000000'}}>
        फटाफट!
      </div>
      
      {/* Main container - Single screen, no scroll */}
      <div className="w-full max-w-6xl relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-4">
        
        {/* LEFT SIDE - Multi-language Title */}
        <div className="lg:col-span-2 card flex flex-col justify-center h-full">
          <div className="text-center mb-4">
            {/* Multi-language title stack with animation */}
            <div className="space-y-1 mb-3">
              <h1 className="text-4xl md:text-6xl font-bang font-bold text-comic-red transform -rotate-2 animate-bounce-in">
                DAMSHARAS!
              </h1>
              <h2 className="text-xl md:text-3xl font-bang font-bold text-comic-blue transform rotate-1 animate-fade-in">
                दमशरस (हिंदी) • ದಮಶರಾಸ್ (ಕನ್ನಡ)
              </h2>
              <h2 className="text-xl md:text-2xl font-bang font-bold text-black transform -rotate-1 animate-slide-up">
                தமாஷா (தமிழ்) • ਦਮਸ਼ਰਸ (ਪੰਜਾਬੀ)
              </h2>
              <h2 className="text-lg md:text-2xl font-bang font-bold text-gray-700 transform rotate-1 animate-fade-in">
                দামশারাস (বাংলা) • दमशराश (मराठी)
              </h2>
            </div>
            <p className="text-black text-base md:text-lg font-comic font-bold border-4 border-black bg-comic-yellow inline-block px-4 py-2 transform rotate-1 shadow-comic animate-pop">
              Real-Time Multiplayer Charades!
            </p>
          </div>

          <form onSubmit={handleJoin} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-base font-bang font-bold text-black mb-2 uppercase tracking-wider">
                Your Name
              </label>
                <input
                id="name"
                type="text"
                value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                placeholder="Enter your name"
                className="input-field font-bold"
                autoComplete="off"
                maxLength={20}
                required
              />
            </div>

            {/* Show room ID input if manually joining */}
            {showJoinInput && (
              <div>
                <label htmlFor="roomId" className="block text-base font-bang font-bold text-black mb-2 uppercase tracking-wider">
                  Room Code
                </label>
                <input
                  id="roomId"
                  type="text"
                  value={manualRoomId}
                  onChange={(e) => setManualRoomId(e.target.value.toUpperCase())}
                  placeholder="Enter room code"
                  className="input-field tracking-widest font-bold"
                  autoComplete="off"
                  maxLength={10}
                  required
                />
              </div>
            )}

            {/* Show room ID badge if joining via URL */}
            {existingRoomId && !showJoinInput && (
              <div className="p-4 card-yellow rounded-xl">
                <p className="text-sm font-bang text-black uppercase mb-1">Joining Room:</p>
                <p className="text-2xl font-bang text-comic-red tracking-widest">{existingRoomId}</p>
              </div>
            )}

            {/* Toggle between Create and Join */}
            {!existingRoomId && (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowJoinInput(false);
                    setManualRoomId('');
                  }}
                  className={`flex-1 py-3 rounded-xl font-bang text-lg uppercase border-4 border-black transition-all ${
                    !showJoinInput
                      ? 'bg-comic-yellow text-black shadow-comic'
                      : 'bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  ✨ Create
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinInput(true)}
                  className={`flex-1 py-3 rounded-xl font-bang text-lg uppercase border-4 border-black transition-all ${
                    showJoinInput
                      ? 'bg-comic-blue text-white shadow-comic'
                      : 'bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  🚪 Join
                </button>
              </div>
            )}

            <button type="submit" className="btn-primary w-full comic-zoom text-2xl py-5 font-bold">
              {showJoinInput || existingRoomId ? '🚪 JOIN ROOM!' : '✨ CREATE ROOM!'}
            </button>
          </form>

          {/* Compact How to Play */}
          <div className="mt-4 p-4 card-blue rounded-xl">
            <h3 className="font-bang font-bold text-black mb-2 text-center text-xl uppercase">How to Play</h3>
            <ul className="text-sm text-black space-y-1 font-comic font-bold">
              <li className="flex items-start">
                <span className="mr-2 text-xl font-bold">💥</span>
                <span className="font-bold">
                  {showJoinInput || existingRoomId
                    ? 'Enter name & code • Join room • Play!' 
                    : 'Create room • Copy Room ID • Share link!'}
                </span>
              </li>
            </ul>
          </div>
        </div>

        {/* RIGHT SIDE - Optional Avatar Selection */}
        <div className="lg:col-span-1 card flex flex-col">
          <h3 className="text-xl font-bang font-bold text-black mb-3 text-center uppercase tracking-wider">
            Pick Avatar (Optional)
          </h3>
          <div className="flex-1 overflow-hidden">
            <AvatarSelector 
              onSelect={handleAvatarSelect}
              initialSeed={selectedAvatar}
              initialStyle={selectedAvatarStyle}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

