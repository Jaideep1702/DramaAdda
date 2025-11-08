import React, { useState } from 'react';
import { PlayerAvatar } from './PlayerAvatar';

interface Message {
  id: string;
  type: string;
  content: string;
  senderName?: string;
  senderAvatar?: string;
  senderAvatarStyle?: string;
  senderScore?: number;
  isOwn?: boolean;
}

interface ChatBoxProps {
  messages: Message[];
  onSendMessage: (message: string) => void;
  isActor: boolean;
  messagesEndRef: React.RefObject<HTMLDivElement | null>;
}

export const ChatBox: React.FC<ChatBoxProps> = ({ messages, onSendMessage, isActor, messagesEndRef }) => {
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim()) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  const getMessageClassName = (msg: Message): string => {
    if (msg.type === 'system') return 'message message-system';
    if (msg.type === 'game') return 'message message-game';
    if (msg.isOwn) return 'message message-own';
    return 'message message-chat';
  };

  return (
    <div className="bg-white/95 backdrop-blur-sm rounded-xl shadow-lg h-full flex flex-col border border-white/20">
      <div className="bg-gradient-to-r from-purple-500 to-pink-500 px-4 py-3 rounded-t-xl">
        <h3 className="text-sm font-bold text-white tracking-wide">
          {isActor ? '💬 Chat (View Only)' : '💬 Chat & Guesses'}
        </h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto bg-gradient-to-b from-gray-50 to-white p-3 space-y-2 max-h-[500px]">
        {messages.map((msg) => (
          <div key={msg.id} className={getMessageClassName(msg)}>
            {msg.senderName && !msg.isOwn && msg.senderAvatar && msg.senderAvatarStyle && (
              <div className="flex items-center gap-2 mb-1">
                <PlayerAvatar 
                  seed={`${msg.senderAvatar}-${msg.senderAvatarStyle}`}
                  size={24}
                  className="ring-2 ring-purple-400"
                />
                <span className="font-bold text-xs text-gray-700">{msg.senderName}</span>
                {typeof msg.senderScore === 'number' && (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                    {msg.senderScore} pts
                  </span>
                )}
              </div>
            )}
            {msg.isOwn && msg.senderAvatar && msg.senderAvatarStyle && (
              <div className="flex items-center gap-2 mb-1 justify-end">
                {typeof msg.senderScore === 'number' && (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-bold">
                    {msg.senderScore} pts
                  </span>
                )}
                <PlayerAvatar 
                  seed={`${msg.senderAvatar}-${msg.senderAvatarStyle}`}
                  size={24}
                  className="ring-2 ring-purple-400"
                />
              </div>
            )}
            <div className="text-sm leading-relaxed text-gray-900 font-medium">{msg.content}</div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2 p-3 bg-gray-50 rounded-b-xl border-t border-gray-200">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isActor ? "Watching only..." : "Type your guess..."}
          className="flex-1 px-3 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all text-gray-900 placeholder-gray-500"
          disabled={isActor}
          autoComplete="off"
          maxLength={100}
        />
        <button
          type="submit"
          className="bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white px-6 py-2 text-sm font-bold rounded-lg shadow-md hover:shadow-lg transition-all transform hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          disabled={!input.trim() || isActor}
        >
          Send
        </button>
      </form>
    </div>
  );
};

