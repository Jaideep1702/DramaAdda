import React, { useState, useEffect, useRef } from 'react';
import { wsService } from '../services/websocket';
import type { GameRoomState, DrawPoint } from '../types/game';
import { Leaderboard } from './Leaderboard';
import { ChatBox } from './ChatBox';
import { PlayerAvatar } from './PlayerAvatar';
import { DrawingCanvas } from './DrawingCanvas';
import { ActorView } from './ActorView';

interface GameRoomProps {
  roomId: string;
  userName: string;
  userAvatar: string;
  userAvatarStyle: string;
}

export const GameRoom: React.FC<GameRoomProps> = ({ roomId, userName, userAvatar, userAvatarStyle }) => {
  const [state, setState] = useState<GameRoomState>({
    roomId,
    userName,
    userId: '',
    userAvatar,
    userAvatarStyle,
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
  const [remoteStrokes, setRemoteStrokes] = useState<any[]>([]);
  const [remoteShapes, setRemoteShapes] = useState<any[]>([]);
  const [activeRemoteStrokes, setActiveRemoteStrokes] = useState<Map<string, any>>(new Map());
  const [availableGenres, setAvailableGenres] = useState<string[]>([]);
  const [isSelectingGenre, setIsSelectingGenre] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const strokeTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    // Connect to WebSocket with avatar information
    wsService.connect(roomId, userName, userAvatar, userAvatarStyle).catch(error => {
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
  }, [roomId, userName, userAvatar, userAvatarStyle]);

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
        handleDrawBatch(message);
        break;
      case 'draw_clear':
        handleDrawClear();
        break;
      case 'draw_shape':
        handleDrawShape(message);
        break;
      case 'genre_list':
        setAvailableGenres(message.genres || []);
        setIsSelectingGenre(true);
        addMessage('system', '🎬 Choose your genre for this round!');
        break;
      case 'genre_selected':
        if (message.genre) {
          addMessage('system', message.message);
        }
        setIsSelectingGenre(false);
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
    const isActor = message.actor_name === userName;
    setState(prev => ({
      ...prev,
      gameState: 'PLAYING',
      isActor,
      actorName: message.actor_name,
      timeLeft: message.duration,
    }));
    setCurrentHint(''); // Reset hint for new turn
    setRemoteStrokes([]); // Clear canvas for new turn
    setRemoteShapes([]); // Clear shapes for new turn
    setActiveRemoteStrokes(new Map()); // Clear active strokes
    setIsSelectingGenre(false); // Reset genre selection
    // Clear all timers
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
    
    // Show alert after a short delay
    setTimeout(() => {
      alert('🎮 Game Over!\n\nCheck the final leaderboard below.\n\nThe room will return to lobby in 10 seconds.');
    }, 500);
  };

  const handlePlayAgain = () => {
    // Reset ready state and wait for new game
    setState(prev => ({ ...prev, isReady: false }));
    addMessage('system', 'Waiting for host to start a new game...');
  };

  const handleDrawBatch = (message: any) => {
    // Accumulate points into active stroke for this player
    const points = message.points as DrawPoint[];
    const flatPoints = points.flatMap((p: DrawPoint) => [p.x, p.y]);
    const playerId = message.playerId;
    
    setActiveRemoteStrokes((prevStrokes) => {
      const newStrokes = new Map(prevStrokes);
      const existingStroke = newStrokes.get(playerId);
      
      if (existingStroke) {
        // Append points to existing stroke
        newStrokes.set(playerId, {
          ...existingStroke,
          points: [...existingStroke.points, ...flatPoints],
        });
      } else {
        // Start new stroke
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
    
    // Clear existing timer for this player
    const existingTimer = strokeTimersRef.current.get(playerId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    
    // Set new timer to finalize stroke after 200ms of no activity
    const timer = window.setTimeout(() => {
      setActiveRemoteStrokes((prevStrokes) => {
        const stroke = prevStrokes.get(playerId);
        if (stroke) {
          // Move to completed strokes
          setRemoteStrokes((prev) => [...prev, stroke]);
          // Remove from active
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
    // Clear all timers
    strokeTimersRef.current.forEach((timer) => clearTimeout(timer));
    strokeTimersRef.current.clear();
  };

  const handleDrawShape = (message: any) => {
    const shape = message.shape;
    if (shape) {
      setRemoteShapes((prev) => [...prev, shape]);
    }
  };

  const handleStrokeBatch = (points: DrawPoint[]) => {
    wsService.send({
      type: 'draw_batch',
      points: points,
    });
  };

  const handleShapeAdd = (shape: any) => {
    wsService.send({
      type: 'draw_shape',
      shape: shape,
    });
  };

  const handleCanvasClear = () => {
    setRemoteStrokes([]);
    setRemoteShapes([]);
    wsService.send({
      type: 'clear_canvas',
    });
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
    wsService.send({ type: 'start_game' });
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

  const handleGenreSelect = (genre: string) => {
    wsService.send({ type: 'genre_select', genre });
    setIsSelectingGenre(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-600 p-2">
      <div className="max-w-7xl mx-auto">
        {/* Header - Sleek & Compact */}
        <div className="bg-white/95 backdrop-blur-sm rounded-xl shadow-lg mb-2 py-2 px-4 border border-white/20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="relative">
                <PlayerAvatar 
                  seed={`${userAvatar}-${userAvatarStyle}`}
                  size={48}
                  className="ring-4 ring-purple-500 ring-offset-2"
                />
                <div className="absolute -bottom-1 -right-1 bg-green-500 w-4 h-4 rounded-full border-2 border-white"></div>
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-800 tracking-tight">🎭 DamSharas</h1>
                <p className="text-xs text-gray-600 flex items-center gap-2">
                  <span className="font-semibold text-purple-600">{roomId}</span>
                  <span className="text-gray-400">|</span>
                  <span className="font-semibold">{userName}</span>
                  <span className="text-gray-400">|</span>
                  <span className="font-bold text-green-600">{state.userScore} pts</span>
                  <span className="text-gray-400">|</span>
                  <span>{state.playerCount} 👥</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${state.isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></div>
              <span className="text-xs font-medium text-gray-600">
                {state.isConnected ? 'Live' : 'Offline'}
              </span>
            </div>
          </div>
        </div>

        {/* Game Controls (Lobby) */}
        {state.gameState === 'LOBBY' && (
          <div className="bg-white/95 backdrop-blur-sm rounded-xl shadow-lg p-6 mb-2">
            <div className="text-center space-y-4">
              <div>
                <h2 className="text-2xl font-bold text-gray-800 mb-2">Waiting for players...</h2>
                <p className="text-sm text-gray-500">Get ready for an epic charades battle!</p>
              </div>
              <div className="flex justify-center gap-4">
                <button
                  onClick={handleToggleReady}
                  className={`${
                    state.isReady 
                      ? 'bg-green-500 hover:bg-green-600 text-white' 
                      : 'bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white'
                  } min-w-[140px] py-3 px-6 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all transform hover:scale-105`}
                >
                  {state.isReady ? '✓ Ready!' : 'Ready Up'}
                </button>
                {state.isHost && (
                  <button
                    onClick={handleStartGame}
                    className="bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white min-w-[140px] py-3 px-6 rounded-xl font-bold shadow-lg hover:shadow-xl transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                    disabled={!state.isReady || state.playerCount < 2}
                  >
                    🎮 Start Game
                  </button>
                )}
              </div>
              {state.playerCount < 2 && (
                <p className="text-sm text-orange-600 font-medium">⚠️ Need at least 2 players to start</p>
              )}
            </div>
          </div>
        )}

        {/* Actor View - Genre Selection or Drawing */}
        {state.gameState === 'PLAYING' && state.isActor && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
            <div className="lg:col-span-2">
              {isSelectingGenre ? (
                <ActorView
                  word=""
                  timeLeft={state.timeLeft}
                  onGenreSelect={handleGenreSelect}
                  availableGenres={availableGenres}
                  isSelectingGenre={true}
                />
              ) : state.currentWord ? (
                <>
                  <div className="bg-gradient-to-r from-purple-500 to-pink-500 rounded-xl shadow-lg p-4 mb-2">
                    <div className="text-center text-white">
                      <div className="text-xs font-semibold mb-1 uppercase tracking-wider">🎬 Your Word</div>
                      <div className="text-3xl font-black mb-1 tracking-tight drop-shadow-lg">{state.currentWord}</div>
                      <div className="text-sm font-medium flex items-center justify-center gap-2">
                        <span>⏱️</span>
                        <span className="font-bold text-lg">{state.timeLeft}s</span>
                        <span>remaining</span>
                      </div>
                    </div>
                  </div>
                  <DrawingCanvas
                    width={Math.min(800, window.innerWidth - 40)}
                    height={450}
                    isDrawer={true}
                    onStrokeBatch={handleStrokeBatch}
                    onShapeAdd={handleShapeAdd}
                    onClear={handleCanvasClear}
                    remoteStrokes={[...remoteStrokes, ...Array.from(activeRemoteStrokes.values())]}
                    remoteShapes={remoteShapes}
                  />
                </>
              ) : (
                <div className="bg-white/95 backdrop-blur-sm rounded-xl shadow-lg p-6">
                  <p className="text-center text-gray-600">Waiting for your word...</p>
                </div>
              )}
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

        {/* Guesser View with Drawing Canvas - Compact Layout */}
        {state.gameState === 'PLAYING' && !state.isActor && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
            {/* Left: Hint + Canvas */}
            <div className="lg:col-span-2">
              <div className="bg-gradient-to-r from-indigo-500 to-purple-500 rounded-xl shadow-lg p-4 mb-2">
                <div className="text-center text-white">
                  <div className="text-sm font-medium mb-1">
                    🎭 <span className="font-bold">{state.actorName}</span> is acting!
                  </div>
                  <div className="text-2xl font-black mb-1 tracking-wide drop-shadow-lg">
                    {currentHint || '🤔 Watch carefully and guess!'}
                  </div>
                  <div className="text-sm font-medium flex items-center justify-center gap-2">
                    <span>⏱️</span>
                    <span className="font-bold text-lg">{state.timeLeft}s</span>
                    <span>remaining</span>
                  </div>
                </div>
              </div>
              <DrawingCanvas
                width={Math.min(800, window.innerWidth - 40)}
                height={450}
                isDrawer={false}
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

