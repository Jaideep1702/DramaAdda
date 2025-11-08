import { useState } from 'react';
import { Lobby } from './components/Lobby';
import { GameRoom } from './components/GameRoom';

function App() {
  const [joined, setJoined] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [userName, setUserName] = useState('');
  const [userAvatar, setUserAvatar] = useState('happy');
  const [userAvatarStyle, setUserAvatarStyle] = useState('Human');

  const handleJoin = (name: string, room: string, avatar: string, avatarStyle: string) => {
    setUserName(name);
    setRoomId(room);
    setUserAvatar(avatar);
    setUserAvatarStyle(avatarStyle);
    setJoined(true);
  };

  return (
    <>
      {!joined ? (
        <Lobby onJoin={handleJoin} />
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
