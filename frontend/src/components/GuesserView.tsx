import React, { useEffect } from 'react';
import { VideoStream } from './VideoStream';
import { DrawingCanvas } from './DrawingCanvas';
import { useWebRTC } from '../hooks/useWebRTC';

interface GuesserViewProps {
  actorName: string;
  actorId: string;
  timeLeft: number;
  hint?: string;
  roomId: string;
  userId: string;
  isVideoMode?: boolean; // Whether actor is in video mode
  gameMode: 'canvas' | 'video' | 'both';
  remoteStrokes?: any[];
  remoteShapes?: any[];
}

export const GuesserView: React.FC<GuesserViewProps> = ({ 
  actorName, 
  actorId,
  timeLeft, 
  hint,
  roomId,
  userId,
  isVideoMode = false,
  gameMode = 'both',
  remoteStrokes = [],
  remoteShapes = []
}) => {
  const isWarning = timeLeft <= 10;

  // WebRTC connection management (guesser receives actor's video)
  const {
    getRemoteStream,
    getConnectionState,
    isConnected,
    startConnection,
  } = useWebRTC({
    role: 'guesser',
    roomId,
    userId,
    targetId: actorId,
    enabled: isVideoMode,
  });

  // Start WebRTC connection when video mode is enabled
  useEffect(() => {
    if (isVideoMode && actorId) {
      console.log('[GuesserView] Video mode enabled, starting WebRTC connection');
      startConnection(actorId);
    }
  }, [isVideoMode, actorId, startConnection]);

  return (
    <div className="card mb-4">
      <h2 className="text-4xl font-bang text-center text-black mb-6 uppercase transform -rotate-1">
        🤔 GUESS <span className="text-comic-red">{actorName}</span>'S ACT!
      </h2>

      {/* Main Content Area - Side by Side or Single */}
      <div className="mb-6">
        {gameMode === 'both' ? (
          /* Both Mode: Side by Side Layout */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: Video */}
            <div className="space-y-3">
              <h3 className="text-2xl font-bang text-black text-center uppercase">📹 Video</h3>
              {isVideoMode ? (
                <div>
                  {!isConnected(actorId) && (
                    <div className="mb-3 p-4 card-blue rounded-lg text-center">
                      <p className="text-sm text-black font-comic font-bold">
                        {getConnectionState(actorId) === 'connecting' ? (
                          <span className="flex items-center justify-center gap-2">
                            <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                            </svg>
                            Connecting...
                          </span>
                        ) : getConnectionState(actorId) === 'failed' ? (
                          <span className="text-comic-red">⚠️ Failed!</span>
                        ) : (
                          <span>Waiting...</span>
                        )}
                      </p>
                    </div>
                  )}

                  <VideoStream
                    stream={getRemoteStream(actorId)}
                    muted={false}
                    mirror={false}
                    label={`${actorName}'s Video`}
                    showLabel={false}
                    className="w-full"
                  />
                </div>
              ) : (
                <div className="w-full h-64 card-yellow rounded-xl flex items-center justify-center border-4 border-dashed border-black">
                  <p className="text-black text-center px-4 font-comic font-bold">
                    📹 No Video<br />
                    <span className="text-sm">Waiting for actor...</span>
                  </p>
                </div>
              )}
            </div>

            {/* Right: Canvas */}
            <div className="space-y-3">
              <h3 className="text-2xl font-bang text-black text-center uppercase">🎨 Canvas</h3>
              <DrawingCanvas
                width={400}
                height={300}
                isDrawer={false}
                remoteStrokes={remoteStrokes}
                remoteShapes={remoteShapes}
              />
            </div>
          </div>
        ) : gameMode === 'video' ? (
          /* Video Only Mode */
          <div>
            {isVideoMode ? (
              <div>
                {!isConnected(actorId) && (
                  <div className="mb-4 p-4 bg-blue-50 rounded-lg text-center">
                    <p className="text-sm text-blue-700">
                      {getConnectionState(actorId) === 'connecting' ? (
                        <span className="flex items-center justify-center gap-2">
                          <svg className="animate-spin h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                          </svg>
                          Connecting to {actorName}'s video...
                        </span>
                      ) : getConnectionState(actorId) === 'failed' ? (
                        <span className="text-red-600">
                          ⚠️ Video connection failed
                        </span>
                      ) : (
                        <span>Waiting for {actorName} to start video...</span>
                      )}
                    </p>
                  </div>
                )}

                <VideoStream
                  stream={getRemoteStream(actorId)}
                  muted={false}
                  mirror={false}
                  label={`${actorName}'s Video`}
                  showLabel={true}
                  className="w-full max-w-2xl mx-auto"
                />
              </div>
            ) : (
              <div className="w-full h-96 bg-gray-100 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300">
                <p className="text-gray-500 text-center px-4">
                  📹 No Video<br />
                  <span className="text-sm">Waiting for {actorName} to start video...</span>
                </p>
              </div>
            )}
          </div>
        ) : (
          /* Canvas Only Mode */
          <DrawingCanvas
            width={Math.min(800, window.innerWidth - 80)}
            height={450}
            isDrawer={false}
            remoteStrokes={remoteStrokes}
            remoteShapes={remoteShapes}
          />
        )}
      </div>

      {/* Progressive Hint Display */}
      {hint && (
        <div className="mb-6 p-6 card-yellow rounded-xl relative overflow-hidden">
          <div className="absolute top-1 right-1 text-2xl opacity-10">💡</div>
          <div className="text-center mb-3">
            <span className="text-lg font-bang text-black uppercase tracking-wider">💡 HINT</span>
          </div>
          <div className="text-4xl md:text-5xl font-bang text-center text-black tracking-widest">
            {hint.split('').map((char, idx) => (
              <span
                key={idx}
                className={char === '_' ? 'text-gray-400' : 'text-comic-red animate-bounce-in'}
              >
                {char === ' ' ? '\u00A0\u00A0' : char}
              </span>
            ))}
          </div>
          <div className="text-sm text-center mt-3 text-black font-comic font-bold">
            Letters reveal over time!
          </div>
        </div>
      )}

      {/* Timer */}
      <div className={`text-7xl font-bang text-center my-6 ${isWarning ? 'text-comic-red animate-pulse' : 'text-black'}`}>
        {timeLeft}s
      </div>

      {/* Instructions */}
      <div className="mt-6 p-5 card-blue rounded-xl">
        <p className="text-base text-black text-center font-comic font-bold">
          💭 {gameMode === 'video' && isVideoMode ? 
            'Watch the actor and TYPE your guess in chat!' : 
            gameMode === 'canvas' ?
            'Watch the drawing and TYPE your guess in chat!' :
            'Watch and TYPE your guess in chat!'}
        </p>
      </div>
    </div>
  );
};

