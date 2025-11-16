import React, { useState, useEffect, useRef } from 'react';
import { wsService } from '../services/websocket';
import type { GameRoomState, DrawPoint, GenreCatalogContent, GenreSelectionPayload } from '../types/game';
import { Leaderboard } from './Leaderboard';
import { ChatBox } from './ChatBox';
import { PlayerAvatar } from './PlayerAvatar';
import { ActorView } from './ActorView';
import { GuesserView } from './GuesserView';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE } from '../utils/avatar';

interface GameRoomProps {
  roomId: string;
  userName: string;
  userAvatar: string;
  userAvatarStyle: string;
}

export const GameRoom: React.FC<GameRoomProps> = ({ roomId, userName, userAvatar, userAvatarStyle }) => {
  const safeAvatar = userAvatar || DEFAULT_AVATAR_SEED;
  const safeAvatarStyle = userAvatarStyle || DEFAULT_AVATAR_STYLE;
  const [state, setState] = useState<GameRoomState>({
    roomId,
    userName,
    userId: '',
    userAvatar: safeAvatar,
    userAvatarStyle: safeAvatarStyle,
    userScore: 0,
    isConnected: false,
    isReady: false,
    isHost: false,
    gameState: 'LOBBY',
    playerCount: 0,
    currentWord: null,
    isActor: false,
    actorName: null,
    timeLeft: 60,
    leaderboard: [],
    players: [],
    messages: [],
  });

  const [currentHint, setCurrentHint] = useState<string>('');
  const [genreCatalog, setGenreCatalog] = useState<GenreCatalogContent[]>([]);
  const [isSelectingGenre, setIsSelectingGenre] = useState<boolean>(false);
  const [actorId, setActorId] = useState<string>('');
  const [isVideoMode, setIsVideoMode] = useState<boolean>(false);
  const [gameMode, setGameMode] = useState<'canvas' | 'video' | 'both'>('both');
  const [remoteStrokes, setRemoteStrokes] = useState<any[]>([]);
  const [remoteShapes, setRemoteShapes] = useState<any[]>([]);
  const [activeRemoteStrokes, setActiveRemoteStrokes] = useState<Map<string, any>>(new Map());

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const strokeTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    // Connect to WebSocket with avatar information
    wsService.connect(roomId, userName, safeAvatar, safeAvatarStyle).catch(error => {
      console.error('Failed to connect:', error);
      alert('Failed to connect to server');
    });

    // Setup message handler
    const unsubscribe = wsService.onMessage(handleMessage);

    // Cleanup on unmount
    return () => {
      unsubscribe();
      wsService.disconnect();
    };
  }, [roomId, userName, safeAvatar, safeAvatarStyle]);

  useEffect(() => {
    // Auto-scroll messages
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [state.messages]);

  const handleMessage = (message: any) => {
    console.log('[GameRoom] Received message:', message.type, message);
    
    switch (message.type) {
      case 'system':
        handleSystemMessage(message);
        break;
      case 'chat':
        addMessage('chat', message.message, message.client_name, message.client_name === userName, message.avatar, message.avatarStyle, message.score);
        break;
      case 'game':
        if ('action' in message && message.action === 'start_game') {
          addMessage('game', message.message);
          setState(prev => ({ ...prev, gameState: 'STARTING' }));
        }
        break;
      case 'turn_start':
        handleTurnStart(message);
        break;
      case 'word':
        setState(prev => ({ ...prev, currentWord: message.word }));
        break;
      case 'timer':
        setState(prev => ({ ...prev, timeLeft: message.seconds_left }));
        if (message.hint) {
          setCurrentHint(message.hint);
        }
        break;
      case 'correct_guess':
      case 'guess_correct':
        addMessage('game', message.message || `${message.client_name} guessed correctly!`);
        break;
      case 'guess_wrong':
        addMessage('chat', message.message, message.client_name);
        break;
      case 'turn_end':
        console.log('[GameRoom] Handling turn_end, leaderboard:', message.leaderboard);
        handleTurnEnd(message);
        break;
      case 'game_over':
        handleGameOver(message);
        break;
      case 'error':
        addMessage('system', message.message);
        break;
      case 'draw_batch':
        if (gameMode !== 'video') {
          handleDrawBatch(message);
        }
        break;
      case 'draw_clear':
        if (gameMode !== 'video') {
          handleDrawClear();
        }
        break;
      case 'draw_shape':
        if (gameMode !== 'video') {
          handleDrawShape(message);
        }
        break;
      case 'genre_list':
        setGenreCatalog(message.catalog || []);
        setIsSelectingGenre(true);
        addMessage('system', '🎬 Choose your genre for this round!');
        break;
      case 'genre_selected':
        if (message.genre) {
          addMessage('system', message.message);
        }
        setIsSelectingGenre(false);
        break;
      case 'video_mode_changed':
        console.log('[GameRoom] Video mode changed:', message);
        setIsVideoMode(message.enabled || false);
        setActorId(message.actorId || '');
        break;
      case 'game_config':
        console.log('[GameRoom] Game config received:', message);
        if (message.game_mode) {
          setGameMode(message.game_mode);
        }
        break;
    }
  };

  const handleSystemMessage = (message: any) => {
    if (message.action === 'join') {
      setState(prev => ({
        ...prev,
        playerCount: message.client_count || prev.playerCount,
        isConnected: true,
      }));
      // Check if I'm the host (first player)
      if (message.client_count === 1) {
        setState(prev => ({ ...prev, isHost: true }));
      }
      addMessage('system', message.message);
    } else if (message.action === 'ready') {
      addMessage('system', message.message);
    } else if (message.message && message.message.includes('returned to lobby')) {
      // Room has returned to lobby after game over
      console.log('[GameRoom] Room returned to lobby, resetting state');
      setState(prev => ({
        ...prev,
        gameState: 'LOBBY',
        isReady: false,
        currentWord: null,
        isActor: false,
        actorName: null,
        timeLeft: 60,
        leaderboard: [],
      }));
      addMessage('system', message.message);
    } else {
      // For any other system messages
      addMessage('system', message.message);
    }
  };

  const handleTurnStart = (message: any) => {
    console.log('[GameRoom] handleTurnStart:', message);
    const isActor = message.actor_name === userName;
    setState(prev => ({
      ...prev,
      gameState: 'PLAYING',
      isActor,
      actorName: message.actor_name,
      timeLeft: message.duration,
    }));
    setCurrentHint(''); // Reset hint for new turn
    setIsSelectingGenre(false); // Reset genre selection
    setIsVideoMode(false); // Reset video mode for new turn
    const newActorId = message.actor_id || '';
    console.log('[GameRoom] Setting actorId to:', newActorId);
    setActorId(newActorId); // Set actor ID for guessers
    setRemoteStrokes([]); // Clear canvas for new turn
    setRemoteShapes([]); // Clear shapes for new turn
    setActiveRemoteStrokes(new Map()); // Clear active strokes
    strokeTimersRef.current.forEach((timer) => clearTimeout(timer));
    strokeTimersRef.current.clear();
    addMessage('game', `Round ${message.round}/${message.total_rounds}: ${message.actor_name} is acting!`);
  };

  const handleTurnEnd = (message: any) => {
    console.log('[GameRoom] handleTurnEnd called, setting gameState to ROUND_END');
    console.log('[GameRoom] Leaderboard data:', message.leaderboard);
    
    // Update user score from leaderboard
    const myScore = message.leaderboard?.find((entry: any) => entry.name === userName)?.score || 0;
    
    setState(prev => ({
      ...prev,
      gameState: 'ROUND_END',
      leaderboard: message.leaderboard || [],
      userScore: myScore,
    }));
    
    console.log('[GameRoom] State updated to ROUND_END');
    
    addMessage('game', `🎯 Round ended! The word was "${message.word}"`);
    
    if (message.correct_guessers && message.correct_guessers.length > 0) {
      // Show guessers with their bonus info
      message.correct_guessers.forEach((g: any, idx: number) => {
        const rankEmoji = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '✓';
        const bonusText = g.bonus_points > 0 ? ` (+${g.bonus_points} bonus!)` : '';
        addMessage('game', `${rankEmoji} ${g.name}: ${g.points} points${bonusText}`);
      });
    } else {
      addMessage('game', '😅 No one guessed correctly this round!');
    }
  };

  const handleGameOver = (message: any) => {
    console.log('[GameRoom] Game Over! Final leaderboard:', message.leaderboard);
    setState(prev => ({
      ...prev,
      gameState: 'GAME_OVER',
      leaderboard: message.leaderboard || [],
    }));
    addMessage('game', message.message);
    // Removed alert() - now showing in-app UI with leaderboard
  };

  const handlePlayAgain = () => {
    // Reset ready state and wait for new game
    setState(prev => ({ ...prev, isReady: false }));
    addMessage('system', 'Waiting for host to start a new game...');
  };

  const handleDrawBatch = (message: any) => {
    const points = message.points as DrawPoint[];
    const flatPoints = points.flatMap((p: DrawPoint) => [p.x, p.y]);
    const playerId = message.playerId;
    
    setActiveRemoteStrokes((prevStrokes) => {
      const newStrokes = new Map(prevStrokes);
      const existingStroke = newStrokes.get(playerId);
      
      if (existingStroke) {
        newStrokes.set(playerId, {
          ...existingStroke,
          points: [...existingStroke.points, ...flatPoints],
        });
      } else {
        newStrokes.set(playerId, {
          id: playerId + '-' + Date.now(),
          points: flatPoints,
          color: message.color || '#000000',
          width: message.width || 3,
          playerId: message.playerId,
          playerName: message.playerName,
        });
      }
      
      return newStrokes;
    });
    
    const existingTimer = strokeTimersRef.current.get(playerId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    
    const timer = window.setTimeout(() => {
      setActiveRemoteStrokes((prevStrokes) => {
        const stroke = prevStrokes.get(playerId);
        if (stroke) {
          setRemoteStrokes((prev) => [...prev, stroke]);
          const newStrokes = new Map(prevStrokes);
          newStrokes.delete(playerId);
          strokeTimersRef.current.delete(playerId);
          return newStrokes;
        }
        return prevStrokes;
      });
    }, 200);
    
    strokeTimersRef.current.set(playerId, timer);
  };

  const handleDrawClear = () => {
    setRemoteStrokes([]);
    setRemoteShapes([]);
    setActiveRemoteStrokes(new Map());
    strokeTimersRef.current.forEach((timer) => clearTimeout(timer));
    strokeTimersRef.current.clear();
  };

  const handleDrawShape = (message: any) => {
    const shape = message.shape;
    if (shape) {
      setRemoteShapes((prev) => [...prev, shape]);
    }
  };

  const addMessage = (type: any, content: string, senderName?: string, isOwn?: boolean, senderAvatar?: string, senderAvatarStyle?: string, senderScore?: number) => {
    setState(prev => ({
      ...prev,
      messages: [
        ...prev.messages,
        {
          id: Date.now().toString() + Math.random(),
          type,
          content,
          senderName,
          isOwn,
          senderAvatar,
          senderAvatarStyle,
          senderScore,
        },
      ],
    }));
  };

  const handleToggleReady = () => {
    const newReadyState = !state.isReady;
    wsService.send({ type: newReadyState ? 'ready' : 'unready' });
    setState(prev => ({ ...prev, isReady: newReadyState }));
  };

  const handleStartGame = () => {
    wsService.send({ 
      type: 'start_game',
      game_mode: gameMode
    });
  };

  const handleSendMessage = (message: string) => {
    if (state.gameState === 'PLAYING' && !state.isActor) {
      // Send as guess
      wsService.send({ type: 'guess', guess: message });
    } else {
      // Send as chat - don't add locally, wait for backend broadcast
      wsService.send({ type: 'chat', message });
    }
  };

  const handleGenreSelect = (selection?: GenreSelectionPayload | null) => {
    wsService.send({ 
      type: 'genre_select', 
      genre: selection?.key || '',
      contentType: selection?.contentType,
      country: selection?.country,
    });
    setIsSelectingGenre(false);
  };

  const handleCopyRoomId = () => {
    navigator.clipboard.writeText(roomId).then(() => {
      addMessage('system', '📋 Room ID copied to clipboard!');
    }).catch(() => {
      addMessage('system', '❌ Failed to copy room ID');
    });
  };

  return (
    <div className="min-h-screen bg-comic-white p-2 relative overflow-hidden">
      {/* Comic halftone background */}
      <div className="absolute inset-0 comic-bg opacity-5"></div>
      
      {/* Bollywood Action Words scattered across screen */}
      <div className="absolute top-5 left-5 action-word text-3xl animate-bounce hidden xl:block" style={{color: '#ff0000'}}>
        जबरदस्त!
      </div>
      
      <div className="absolute top-20 right-10 action-word text-4xl animate-pulse hidden xl:block" style={{color: '#0000ff'}}>
        GOLMAAL!
      </div>
      
      <div className="absolute bottom-20 left-10 action-word text-3xl animate-pulse hidden xl:block" style={{color: '#ffff00', textShadow: '3px 3px 0 #000000, -1px -1px 0 #000000, 1px -1px 0 #000000, -1px 1px 0 #000000, 1px 1px 0 #000000'}}>
        धमाकेदार!
      </div>
      
      <div className="absolute bottom-5 right-5 action-word text-3xl animate-bounce hidden xl:block" style={{color: '#ff0000'}}>
        MASTI!
      </div>
      
      <div className="max-w-[95%] xl:max-w-[90%] mx-auto relative z-10">
        {/* Header - Comic Style */}
        <div className="comic-header rounded-xl mb-2 py-3 px-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="relative">
                  <PlayerAvatar 
                    seed={safeAvatar}
                    style={safeAvatarStyle}
                    size={52}
                    className="ring-4 ring-black"
                  />
                <div className="absolute -bottom-1 -right-1 bg-green-500 w-5 h-5 rounded-full border-2 border-black"></div>
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bang font-bold text-black tracking-tight">
                  <span className="text-comic-blue transform rotate-1 inline-block">DAMSHARAS!</span>
                </h1>
                <p className="text-sm text-black flex items-center gap-2 font-comic font-bold">
                  <span className="bg-white px-2 py-0.5 rounded border-2 border-black">{roomId}</span>
                  <button
                    onClick={handleCopyRoomId}
                    className="hover:bg-red-500 hover:text-white rounded px-2 py-0.5 transition-all border-2 border-black"
                    title="Copy Room ID"
                  >
                    📋
                  </button>
                  <span className="text-black">•</span>
                  <span>{userName}</span>
                  <span className="text-black">•</span>
                  <span className="bg-comic-red text-white px-2 py-0.5 rounded border-2 border-black">{state.userScore} PTS</span>
                  <span className="text-black">•</span>
                  <span>{state.playerCount} 👥</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 bg-white px-3 py-1 rounded-lg border-2 border-black shadow-comic">
              <div className={`w-3 h-3 rounded-full border-2 border-black ${state.isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span className="text-sm font-bang text-black uppercase">
                {state.isConnected ? 'LIVE!' : 'OFFLINE'}
              </span>
            </div>
          </div>
        </div>

        {/* Game Controls (Lobby) */}
        {state.gameState === 'LOBBY' && (
          <div className="card mb-2">
            <div className="text-center space-y-4">
              <div>
                <h2 className="text-4xl font-bang text-black mb-2 transform -rotate-2">WAITING FOR PLAYERS...</h2>
                <p className="text-lg text-black font-comic font-bold">Get ready for epic charades action! 💥</p>
              </div>
              
              {/* Game Mode Selection */}
              {state.isHost && (
                <div className="mb-4">
                  <h3 className="text-2xl font-bang text-black mb-3 uppercase tracking-wider">Choose Your Mode:</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button
                      onClick={() => setGameMode('canvas')}
                      className={`p-6 rounded-xl border-4 border-black transition-all comic-zoom ${
                        gameMode === 'canvas'
                          ? 'bg-comic-yellow shadow-comic-lg scale-105'
                          : 'bg-white shadow-comic hover:shadow-comic-lg'
                      }`}
                    >
                      <div className="text-5xl mb-3">🎨</div>
                      <div className="font-bang text-xl text-black mb-2 uppercase">Drawing Only</div>
                      <div className="text-sm text-black font-comic font-bold">Classic canvas action!</div>
                    </button>
                    
                    <button
                      onClick={() => setGameMode('video')}
                      className={`p-6 rounded-xl border-4 border-black transition-all comic-zoom ${
                        gameMode === 'video'
                          ? 'bg-comic-blue text-white shadow-comic-lg scale-105'
                          : 'bg-white shadow-comic hover:shadow-comic-lg'
                      }`}
                    >
                      <div className="text-5xl mb-3">📹</div>
                      <div className={`font-bang text-xl mb-2 uppercase ${gameMode === 'video' ? 'text-white' : 'text-black'}`}>Video Only</div>
                      <div className={`text-sm font-comic font-bold ${gameMode === 'video' ? 'text-white' : 'text-black'}`}>Act with camera!</div>
                    </button>
                    
                    <button
                      onClick={() => setGameMode('both')}
                      className={`p-6 rounded-xl border-4 border-black transition-all comic-zoom ${
                        gameMode === 'both'
                          ? 'bg-comic-red text-white shadow-comic-lg scale-105'
                          : 'bg-white shadow-comic hover:shadow-comic-lg'
                      }`}
                    >
                      <div className="text-5xl mb-3">🎬</div>
                      <div className={`font-bang text-xl mb-2 uppercase ${gameMode === 'both' ? 'text-white' : 'text-black'}`}>Both Modes!</div>
                      <div className={`text-sm font-comic font-bold ${gameMode === 'both' ? 'text-white' : 'text-black'}`}>Video + Drawing = BOOM!</div>
                    </button>
                  </div>
                </div>
              )}
              
              {!state.isHost && (
                <div className="p-5 card-yellow rounded-xl">
                  <p className="text-base text-black font-comic font-bold">
                    <span className="font-bang text-lg">CURRENT MODE:</span>{' '}
                    <span className="inline-flex items-center gap-2 font-bang text-xl">
                      {gameMode === 'canvas' && '🎨 DRAWING ONLY'}
                      {gameMode === 'video' && '📹 VIDEO ONLY'}
                      {gameMode === 'both' && '🎬 BOTH MODES!'}
                    </span>
                  </p>
                  <p className="text-sm text-black font-comic mt-2">Host will choose the acting mode</p>
                </div>
              )}
              
              <div className="flex justify-center gap-4">
                <button
                  onClick={handleToggleReady}
                  className={`${
                    state.isReady 
                      ? 'btn-blue' 
                      : 'btn-primary'
                  } min-w-[160px] comic-zoom`}
                >
                  {state.isReady ? '✓ READY!' : 'READY UP!'}
                </button>
                {state.isHost && (
                  <button
                    onClick={handleStartGame}
                    className="btn-secondary min-w-[160px] comic-zoom disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!state.isReady || state.playerCount < 2}
                  >
                    🎮 START!
                  </button>
                )}
              </div>
              {state.playerCount < 2 && (
                <div className="inline-block bg-comic-red text-white px-6 py-3 rounded-xl border-4 border-black shadow-comic-lg animate-bounce">
                  <p className="font-bang text-lg uppercase">⚠️ Need 2+ Players!</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Actor View - Genre Selection or Acting with Video/Drawing */}
        {state.gameState === 'PLAYING' && state.isActor && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
            <div className="lg:col-span-2">
              {isSelectingGenre ? (
                <ActorView
                  word=""
                  timeLeft={state.timeLeft}
                  onGenreSelect={handleGenreSelect}
                  genreCatalog={genreCatalog}
                  isSelectingGenre={true}
                  roomId={state.roomId}
                  userId={state.userId}
                  gameMode={gameMode}
                />
              ) : state.currentWord ? (
                <ActorView
                  word={state.currentWord}
                  timeLeft={state.timeLeft}
                  isSelectingGenre={false}
                  roomId={state.roomId}
                  userId={state.userId}
                  gameMode={gameMode}
                />
              ) : null}
            </div>
            
            {/* Right: Chat */}
            <div className="lg:col-span-1">
              <ChatBox
                messages={state.messages}
                onSendMessage={handleSendMessage}
                isActor={state.isActor && state.gameState === 'PLAYING'}
                messagesEndRef={messagesEndRef}
              />
            </div>
          </div>
        )}

        {/* Guesser View with Video/Drawing - Compact Layout */}
        {state.gameState === 'PLAYING' && !state.isActor && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
            {/* Left: GuesserView (with hint, timer, video/drawing) */}
            <div className="lg:col-span-2">
              <GuesserView
                actorName={state.actorName || ''}
                actorId={actorId}
                timeLeft={state.timeLeft}
                hint={currentHint}
                roomId={state.roomId}
                userId={state.userId}
                isVideoMode={isVideoMode}
                gameMode={gameMode}
                remoteStrokes={[...remoteStrokes, ...Array.from(activeRemoteStrokes.values())]}
                remoteShapes={remoteShapes}
              />
            </div>
            
            {/* Right: Chat */}
            <div className="lg:col-span-1">
              <ChatBox
                messages={state.messages}
                onSendMessage={handleSendMessage}
                isActor={state.isActor && state.gameState === 'PLAYING'}
                messagesEndRef={messagesEndRef}
              />
            </div>
          </div>
        )}

        {/* Leaderboard - Compact */}
        {(state.gameState === 'ROUND_END' || state.gameState === 'GAME_OVER') && state.leaderboard.length > 0 && (
          <div className="mb-2">
            <Leaderboard 
              leaderboard={state.leaderboard} 
              gameOver={state.gameState === 'GAME_OVER'} 
            />
            
            {/* Game Over Actions */}
            {state.gameState === 'GAME_OVER' && (
              <div className="card mt-2 text-center py-3">
                <div className="space-y-2">
                  <h2 className="text-xl font-bold text-gray-800">
                    🎮 Game Complete!
                  </h2>
                  <p className="text-sm text-gray-600">
                    The room will return to lobby in 10 seconds.
                  </p>
                  <button
                    onClick={handlePlayAgain}
                    className="btn-primary py-2"
                  >
                    🔄 Ready for Next Game
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Chat - Only show if not playing */}
        {(state.gameState === 'LOBBY' || state.gameState === 'ROUND_END' || state.gameState === 'GAME_OVER') && (
          <ChatBox
            messages={state.messages}
            onSendMessage={handleSendMessage}
            isActor={false}
            messagesEndRef={messagesEndRef}
          />
        )}
      </div>
    </div>
  );
};

