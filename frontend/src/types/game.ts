// WebSocket Message Types
export type MessageType = 
  | 'system' 
  | 'chat' 
  | 'game' 
  | 'turn_start' 
  | 'turn_end' 
  | 'word' 
  | 'timer' 
  | 'correct_guess'
  | 'guess_correct' 
  | 'guess_wrong' 
  | 'game_over' 
  | 'error';

export type GameAction = 
  | 'join' 
  | 'leave' 
  | 'ready' 
  | 'unready' 
  | 'start_game' 
  | 'guess' 
  | 'skip_turn';

export type GameState = 'LOBBY' | 'STARTING' | 'PLAYING' | 'ROUND_END' | 'GAME_OVER';

// Base Message Structure
export interface BaseMessage {
  type: MessageType;
  timestamp?: number;
}

// System Messages (join, leave, ready, etc.)
export interface SystemMessage extends BaseMessage {
  type: 'system';
  action: GameAction;
  client_id?: string;
  client_name?: string;
  message: string;
  client_count?: number;
  room_id?: string;
  user_id?: string;
  user_name?: string;
}

// Chat Messages
export interface ChatMessage extends BaseMessage {
  type: 'chat';
  client_id: string;
  client_name: string;
  message: string;
}

// Game Start Message
export interface GameStartMessage extends BaseMessage {
  type: 'game';
  action: 'start_game';
  message: string;
  total_rounds: number;
  players: number;
}

// Turn Start Message
export interface TurnStartMessage extends BaseMessage {
  type: 'turn_start';
  actor_id: string;
  actor_name: string;
  round: number;
  total_rounds: number;
  duration: number;
  category: string;
}

// Word Message (only sent to actor)
export interface WordMessage extends BaseMessage {
  type: 'word';
  word: string;
  category: string;
  duration: number;
}

// Timer Message
export interface TimerMessage extends BaseMessage {
  type: 'timer';
  seconds_left: number;
}

// Guess Result Messages
export interface GuessCorrectMessage extends BaseMessage {
  type: 'guess_correct';
  client_id: string;
  client_name: string;
  guess: string;
  message: string;
}

export interface GuessWrongMessage extends BaseMessage {
  type: 'guess_wrong';
  client_id: string;
  client_name: string;
  guess: string;
  message: string;
}

// Turn End Message
export interface TurnEndMessage extends BaseMessage {
  type: 'turn_end';
  reason: 'timeout' | 'all_guessed' | 'skipped';
  word: string;
  actor_id: string;
  actor_name: string;
  correct_guessers: Array<{
    id: string;
    name: string;
    score: number;
  }>;
  leaderboard: LeaderboardEntry[];
}

// Game Over Message
export interface GameOverMessage extends BaseMessage {
  type: 'game_over';
  message: string;
  leaderboard: LeaderboardEntry[];
}

// Error Message
export interface ErrorMessage extends BaseMessage {
  type: 'error';
  message: string;
}

// Leaderboard Entry
export interface LeaderboardEntry {
  id: string;
  name: string;
  score: number;
}

// Union type for all possible messages
export type WebSocketMessage = 
  | SystemMessage 
  | ChatMessage 
  | GameStartMessage 
  | TurnStartMessage 
  | WordMessage 
  | TimerMessage 
  | GuessCorrectMessage 
  | GuessWrongMessage 
  | TurnEndMessage 
  | GameOverMessage 
  | ErrorMessage;

// Outgoing message types (client -> server)
export interface ReadyMessage {
  type: 'ready';
}

export interface UnreadyMessage {
  type: 'unready';
}

export interface StartGameMessage {
  type: 'start_game';
}

export interface GuessMessage {
  type: 'guess';
  guess: string;
}

export interface SkipTurnMessage {
  type: 'skip_turn';
}

export interface OutgoingChatMessage {
  type: 'chat';
  message: string;
}

export type OutgoingMessage = 
  | ReadyMessage 
  | UnreadyMessage 
  | StartGameMessage 
  | GuessMessage 
  | SkipTurnMessage 
  | OutgoingChatMessage;

// Explicit re-export to ensure module resolution
export { OutgoingMessage as OutgoingMessageType };

// Game Room State
export interface GameRoomState {
  roomId: string;
  userName: string;
  userId: string;
  isConnected: boolean;
  isReady: boolean;
  isHost: boolean;
  gameState: GameState;
  playerCount: number;
  currentWord: string | null;
  isActor: boolean;
  actorName: string | null;
  timeLeft: number;
  leaderboard: LeaderboardEntry[];
  messages: Array<{
    id: string;
    type: MessageType;
    content: string;
    senderName?: string;
    isOwn?: boolean;
  }>;
}

