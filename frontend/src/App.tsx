import { useState, useEffect } from 'react';
import { Lobby } from './components/Lobby';
import { GameRoom } from './components/GameRoom';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE } from './utils/avatar';

function App() {
  const [joined, setJoined] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [userName, setUserName] = useState('');
  const [userAvatar, setUserAvatar] = useState(DEFAULT_AVATAR_SEED);
  const [userAvatarStyle, setUserAvatarStyle] = useState(DEFAULT_AVATAR_STYLE);

  // Check for room ID in URL on mount
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomFromUrl = urlParams.get('room');
    if (roomFromUrl) {
      setRoomId(roomFromUrl);
    }
  }, []);

  const handleJoin = (name: string, room: string, avatar: string, avatarStyle: string) => {
    setUserName(name);
    setRoomId(room);
    setUserAvatar(avatar);
    setUserAvatarStyle(avatarStyle);
    setJoined(true);
    
    // Update URL with room ID (for sharing)
    window.history.pushState({}, '', `?room=${room}`);
  };

  return (
    <>
      {!joined ? (
        <Lobby onJoin={handleJoin} existingRoomId={roomId} />
      ) : (
        <GameRoom 
          roomId={roomId} 
          userName={userName} 
          userAvatar={userAvatar}
          userAvatarStyle={userAvatarStyle}
        />
      )}
    </>
  );
}

export default App;
