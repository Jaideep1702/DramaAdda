import React, { useState } from 'react';
import { PlayerAvatar } from './PlayerAvatar';
import { DEFAULT_AVATAR_SEED, DEFAULT_AVATAR_STYLE } from '../utils/avatar';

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
    <div className="card h-full flex flex-col">
      <div className="comic-header px-4 py-3 rounded-t-xl">
        <h3 className="text-lg font-bang text-black tracking-wide uppercase">
          {isActor ? '💬 CHAT (VIEW)' : '💬 CHAT & GUESS'}
        </h3>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto bg-yellow-50 p-3 space-y-2 max-h-[500px]">
        {messages.map((msg) => (
          <div key={msg.id} className={getMessageClassName(msg)}>
              {msg.senderName && !msg.isOwn && (
              <div className="flex items-center gap-2 mb-1">
                <PlayerAvatar 
                    seed={msg.senderAvatar || msg.senderName || DEFAULT_AVATAR_SEED}
                    style={msg.senderAvatarStyle || DEFAULT_AVATAR_STYLE}
                  size={28}
                  className="ring-2 ring-black"
                />
                <span className="font-bang text-sm text-black uppercase">{msg.senderName}</span>
                {typeof msg.senderScore === 'number' && (
                  <span className="text-xs bg-comic-red text-white px-2 py-1 rounded-full font-bang border-2 border-black">
                    {msg.senderScore}
                  </span>
                )}
              </div>
            )}
              {msg.isOwn && (
              <div className="flex items-center gap-2 mb-1 justify-end">
                {typeof msg.senderScore === 'number' && (
                  <span className="text-xs bg-comic-yellow text-black px-2 py-1 rounded-full font-bang border-2 border-black">
                    {msg.senderScore}
                  </span>
                )}
                <PlayerAvatar 
                    seed={msg.senderAvatar || msg.senderName || DEFAULT_AVATAR_SEED}
                    style={msg.senderAvatarStyle || DEFAULT_AVATAR_STYLE}
                  size={28}
                  className="ring-2 ring-black"
                />
              </div>
            )}
            <div className="text-sm leading-relaxed text-black font-comic font-bold">{msg.content}</div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2 p-3 bg-yellow-50 rounded-b-xl border-t-4 border-black">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isActor ? "Watching only..." : "Type guess here..."}
          className="flex-1 px-4 py-2 text-base bg-white border-4 border-black rounded-lg focus:ring-4 focus:ring-red-200 focus:border-comic-red transition-all text-black placeholder-gray-500 font-comic font-bold shadow-comic"
          disabled={isActor}
          autoComplete="off"
          maxLength={100}
        />
        <button
          type="submit"
          className="btn-primary px-6 py-2 text-base disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={!input.trim() || isActor}
        >
          SEND!
        </button>
      </form>
    </div>
  );
};

