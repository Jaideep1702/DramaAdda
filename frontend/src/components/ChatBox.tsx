import React, { useState } from 'react';

interface Message {
  id: string;
  type: string;
  content: string;
  senderName?: string;
  senderAvatar?: string;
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
    <div className="card">
      <h3 className="text-xl font-bold text-gray-800 mb-4">
        {isActor ? '💬 Chat (You cannot guess!)' : '💬 Chat & Guesses'}
      </h3>

      {/* Messages */}
      <div className="h-64 overflow-y-auto bg-gray-50 rounded-lg p-4 mb-4 space-y-2">
        {messages.map((msg) => (
          <div key={msg.id} className={getMessageClassName(msg)}>
            {msg.senderName && !msg.isOwn && (
              <div className="flex items-center gap-2 mb-1">
                {msg.senderAvatar && <span className="text-lg">{msg.senderAvatar}</span>}
                <span className="font-semibold text-xs">{msg.senderName}</span>
              </div>
            )}
            {msg.isOwn && msg.senderAvatar && (
              <div className="flex items-center gap-2 mb-1 justify-end">
                <span className="text-lg">{msg.senderAvatar}</span>
              </div>
            )}
            <div>{msg.content}</div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isActor ? "Type a message..." : "Type your guess or message..."}
          className="input-field"
          disabled={isActor}
          autoComplete="off"
          maxLength={100}
        />
        <button
          type="submit"
          className="btn-primary px-8"
          disabled={!input.trim() || isActor}
        >
          Send
        </button>
      </form>
    </div>
  );
};

