import React, { useState, useEffect, useRef } from 'react';
import { wsService } from '../services/websocket';
import type { GameRoomState } from '../types/game';
import { ActorView } from './ActorView';
import { GuesserView } from './GuesserView';
import { Leaderboard } from './Leaderboard';
import { ChatBox } from './ChatBox';

interface GameRoomProps {
  roomId: string;
  userName: string;
  userAvatar: string;
}

export const GameRoom: React.FC<GameRoomProps> = ({ roomId, userName, userAvatar }) => {
  const [state, setState] = useState<GameRoomState>({
    roomId,
    userName,
    userId: '',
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
    messages: [],
  });

  const [currentHint, setCurrentHint] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Connect to WebSocket
    wsService.connect(roomId, userName).catch(error => {
      console.error('Failed to connect:', error);
      alert('Failed to connect to server');
    });

    // Setup message handler
    const unsubscribe = wsService.onMessage(handleMessage);

    // Send avatar after a small delay to ensure connection is established
    setTimeout(() => {
      wsService.send({ type: 'update_avatar', avatar: userAvatar });
    }, 500);

    // Cleanup on unmount
    return () => {
      unsubscribe();
      wsService.disconnect();
    };
  }, [roomId, userName, userAvatar]);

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
        addMessage('chat', message.message, message.client_name, message.client_name === userName, message.avatar);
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
    addMessage('game', `Round ${message.round}/${message.total_rounds}: ${message.actor_name} is acting!`);
  };

  const handleTurnEnd = (message: any) => {
    console.log('[GameRoom] handleTurnEnd called, setting gameState to ROUND_END');
    console.log('[GameRoom] Leaderboard data:', message.leaderboard);
    
    setState(prev => ({
      ...prev,
      gameState: 'ROUND_END',
      leaderboard: message.leaderboard || [],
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

  const addMessage = (type: any, content: string, senderName?: string, isOwn?: boolean, senderAvatar?: string) => {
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
      // Send as chat
      wsService.send({ type: 'chat', message });
      addMessage('chat', message, userName, true, userAvatar);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-500 via-purple-500 to-pink-500 p-4">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="card mb-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">🎭 DamSharas Online</h1>
              <p className="text-gray-600">
                Room: <span className="font-semibold text-primary-600">{roomId}</span> | 
                Name: <span className="font-semibold">{userName}</span> | 
                Players: <span className="font-semibold">{state.playerCount}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className={`w-3 h-3 rounded-full ${state.isConnected ? 'bg-green-500' : 'bg-red-500'}`}></span>
              <span className="text-sm text-gray-600">
                {state.isConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
          </div>
        </div>

        {/* Game Controls (Lobby) */}
        {state.gameState === 'LOBBY' && (
          <div className="card mb-4">
            <div className="text-center space-y-4">
              <h2 className="text-xl font-bold text-gray-800">Waiting for players...</h2>
              <div className="flex justify-center gap-4">
                <button
                  onClick={handleToggleReady}
                  className={`${state.isReady ? 'btn-secondary' : 'btn-primary'} min-w-[150px]`}
                >
                  {state.isReady ? '✓ Ready!' : 'Ready'}
                </button>
                {state.isHost && (
                  <button
                    onClick={handleStartGame}
                    className="btn-primary min-w-[150px]"
                    disabled={!state.isReady || state.playerCount < 2}
                  >
                    Start Game
                  </button>
                )}
              </div>
              {state.playerCount < 2 && (
                <p className="text-sm text-gray-600">Need at least 2 players to start</p>
              )}
            </div>
          </div>
        )}

        {/* Actor View */}
        {state.gameState === 'PLAYING' && state.isActor && state.currentWord && (
          <ActorView word={state.currentWord} timeLeft={state.timeLeft} />
        )}

        {/* Guesser View */}
        {state.gameState === 'PLAYING' && !state.isActor && (
          <GuesserView actorName={state.actorName || 'Someone'} timeLeft={state.timeLeft} hint={currentHint} />
        )}

        {/* Leaderboard */}
        {(state.gameState === 'ROUND_END' || state.gameState === 'GAME_OVER') && state.leaderboard.length > 0 && (
          <div className="mb-4">
            <Leaderboard 
              leaderboard={state.leaderboard} 
              gameOver={state.gameState === 'GAME_OVER'} 
            />
            
            {/* Game Over Actions */}
            {state.gameState === 'GAME_OVER' && (
              <div className="card mt-4 text-center">
                <div className="space-y-4">
                  <h2 className="text-2xl font-bold text-gray-800">
                    🎮 Game Complete!
                  </h2>
                  <p className="text-gray-600">
                    The room will return to lobby in 10 seconds.
                  </p>
                  <p className="text-gray-600 text-sm">
                    Get ready to play again!
                  </p>
                  <button
                    onClick={handlePlayAgain}
                    className="btn-primary"
                  >
                    🔄 Ready for Next Game
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Chat/Messages */}
        <ChatBox
          messages={state.messages}
          onSendMessage={handleSendMessage}
          isActor={state.isActor && state.gameState === 'PLAYING'}
          messagesEndRef={messagesEndRef}
        />
      </div>
    </div>
  );
};

