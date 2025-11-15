import React, { useState, useEffect } from 'react';
import { VideoStream } from './VideoStream';
import { CameraPermission } from './CameraPermission';
import { VideoControls } from './VideoControls';
import { DrawingCanvas } from './DrawingCanvas';
import { useMediaStream } from '../hooks/useMediaStream';
import { useWebRTC } from '../hooks/useWebRTC';
import { wsService } from '../services/websocket';

interface ActorViewProps {
  word: string;
  timeLeft: number;
  onGenreSelect?: (genre: string) => void;
  availableGenres?: string[];
  isSelectingGenre?: boolean;
  roomId: string;
  userId: string;
  gameMode: 'canvas' | 'video' | 'both';
}

export const ActorView: React.FC<ActorViewProps> = ({ 
  word, 
  timeLeft, 
  onGenreSelect,
  availableGenres = [],
  isSelectingGenre = false,
  roomId,
  userId,
  gameMode = 'both'
}) => {
  const [selectedGenre, setSelectedGenre] = useState<string>('');
  const [genreTimeout, setGenreTimeout] = useState<number>(10);
  const [isVideoMode, setIsVideoMode] = useState<boolean>(false);
  const isWarning = timeLeft <= 10;

  // Camera and video stream management
  const {
    localStream,
    isLoading: isCameraLoading,
    error: cameraError,
    permissionState,
    startCamera,
    stopCamera,
  } = useMediaStream();

  // WebRTC connection management (actor → guessers)
  const {
    connectionState,
    startConnection: startWebRTC,
    closeConnection: closeWebRTC,
    isConnected,
  } = useWebRTC({
    role: 'actor',
    roomId,
    userId,
    localStream,
    enabled: isVideoMode && !!localStream,
  });

  useEffect(() => {
    if (isSelectingGenre && genreTimeout > 0) {
      const timer = setTimeout(() => {
        setGenreTimeout(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
    
    if (isSelectingGenre && genreTimeout <= 0 && onGenreSelect) {
      // Auto-select random if no selection made
      onGenreSelect('');
    }
  }, [isSelectingGenre, genreTimeout, onGenreSelect]);

  const handleGenreClick = (genre: string) => {
    setSelectedGenre(genre);
    if (onGenreSelect) {
      onGenreSelect(genre);
    }
  };

  const handleRandomGenre = () => {
    setSelectedGenre('');
    if (onGenreSelect) {
      onGenreSelect('');
    }
  };

  // Handle mode toggle (video <-> drawing)
  const handleToggleMode = async (wantsVideo: boolean) => {
    if (wantsVideo) {
      // Switch to video mode
      setIsVideoMode(true);
      if (!localStream) {
        await startCamera();
      }
      
      // Notify backend that video mode is enabled
      wsService.send({
        type: 'video_mode_toggle',
        enabled: true,
      });
    } else {
      // Switch to drawing mode
      setIsVideoMode(false);
      stopCamera();
      closeWebRTC();
      
      // Notify backend that video mode is disabled
      wsService.send({
        type: 'video_mode_toggle',
        enabled: false,
      });
    }
  };

  // Start WebRTC when video mode is enabled and camera is ready
  useEffect(() => {
    if (isVideoMode && localStream && !isConnected) {
      console.log('[ActorView] Starting WebRTC connection');
      startWebRTC();
    }
  }, [isVideoMode, localStream, isConnected]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      closeWebRTC();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const genreEmojis: Record<string, string> = {
    action: '💥',
    comedy: '😂',
    drama: '🎭',
    thriller: '🔪',
    horror: '👻',
    romance: '❤️',
    animation: '🎨',
    classic: '🎬',
    recent: '🆕'
  };

  if (isSelectingGenre) {
    return (
      <div className="card mb-4">
        <h2 className="text-4xl font-bang text-center text-black mb-4 uppercase transform -rotate-1">
          🎬 CHOOSE YOUR GENRE!
        </h2>
        
        <div className="card-blue rounded-xl p-5 mb-6">
          <p className="text-center text-black font-comic font-bold text-lg">
            Pick a movie genre, or hit RANDOM!
          </p>
          <p className="text-center text-base text-black font-bang mt-2">
            AUTO-PICK IN {genreTimeout}s...
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-4">
          {availableGenres.map((genre) => (
            <button
              key={genre}
              onClick={() => handleGenreClick(genre)}
              className={`bg-white border-4 border-black rounded-xl p-5 hover:scale-105 transform transition-all shadow-comic hover:shadow-comic-lg comic-zoom ${
                selectedGenre === genre ? 'ring-4 ring-comic-red scale-105 bg-comic-yellow' : ''
              }`}
            >
              <div className="text-5xl mb-2">{genreEmojis[genre] || '🎥'}</div>
              <div className="text-xl font-bang capitalize text-black uppercase">{genre}</div>
            </button>
          ))}
        </div>

        <button
          onClick={handleRandomGenre}
          className="w-full bg-comic-red text-white border-4 border-black rounded-xl p-6 hover:scale-105 transform transition-all shadow-comic-lg hover:shadow-comic-xl comic-zoom"
        >
          <div className="text-5xl mb-2">🎲</div>
          <div className="text-2xl font-bang uppercase">Random Genre</div>
          <div className="text-lg font-comic font-bold">Let fate decide!</div>
        </button>
      </div>
    );
  }

  return (
    <div className="card mb-4">
      <h2 className="text-4xl font-bang text-center text-black mb-6 uppercase transform -rotate-1">
        🎬 YOUR TURN!
      </h2>
      
      {/* Word Display */}
      <div className="card-red rounded-xl p-8 mb-6 relative overflow-hidden">
        <div className="absolute top-2 left-2 action-word text-2xl opacity-20">धमाल!</div>
        <div className="absolute bottom-2 right-2 action-word text-2xl opacity-20" style={{color: '#0000ff'}}>झकास!</div>
        <p className="text-center text-xl mb-3 text-black font-bang uppercase tracking-wider">Act Out This Word:</p>
        <div className="text-6xl font-bang text-center tracking-wider text-black transform -rotate-2">
          {word}
        </div>
      </div>

      {/* Video Controls - Show only if video is allowed */}
      {(gameMode === 'video' || gameMode === 'both') && (
        <VideoControls
          isVideoMode={isVideoMode}
          onToggleMode={handleToggleMode}
          isConnected={isConnected}
          connectionState={connectionState}
          canUseVideo={true}
          className="mb-4"
        />
      )}

      {/* Main Content Area - Side by Side or Single */}
      <div className="mb-4">
        {gameMode === 'both' ? (
          /* Both Mode: Side by Side Layout */
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left: Video */}
            <div className="space-y-3">
              <h3 className="text-2xl font-bang text-black text-center uppercase">📹 Video</h3>
              {isVideoMode ? (
                <div>
                  {(!localStream || cameraError) && (
                    <CameraPermission
                      permissionState={permissionState}
                      error={cameraError}
                      isLoading={isCameraLoading}
                      onRequestPermission={startCamera}
                    />
                  )}

                  {localStream && !cameraError && (
                    <VideoStream
                      stream={localStream}
                      muted={true}
                      mirror={true}
                      label="Your Video"
                      showLabel={false}
                      className="w-full"
                    />
                  )}
                </div>
              ) : (
                <div className="w-full h-64 card-blue rounded-xl flex items-center justify-center border-4 border-dashed border-black">
                  <p className="text-black text-center px-4 font-comic font-bold">
                    📹 Video Off<br />
                    <span className="text-sm">Click "Enable Video" above</span>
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
                isDrawer={true}
                onStrokeBatch={(points) => {
                  wsService.send({
                    type: 'draw_batch',
                    points: points,
                  });
                }}
                onShapeAdd={(shape) => {
                  wsService.send({
                    type: 'draw_shape',
                    shape: shape,
                  });
                }}
                onClear={() => {
                  wsService.send({
                    type: 'clear_canvas',
                  });
                }}
              />
            </div>
          </div>
        ) : gameMode === 'video' ? (
          /* Video Only Mode */
          <div>
            {isVideoMode ? (
              <div>
                {(!localStream || cameraError) && (
                  <CameraPermission
                    permissionState={permissionState}
                    error={cameraError}
                    isLoading={isCameraLoading}
                    onRequestPermission={startCamera}
                  />
                )}

                {localStream && !cameraError && (
                  <VideoStream
                    stream={localStream}
                    muted={true}
                    mirror={true}
                    label="Your Video (Actor)"
                    showLabel={true}
                    className="w-full max-w-2xl mx-auto"
                  />
                )}
              </div>
            ) : (
              <div className="w-full h-96 bg-gray-100 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300">
                <p className="text-gray-500 text-center px-4">
                  📹 Video Off<br />
                  <span className="text-sm">Click "Enable Video" above to start streaming</span>
                </p>
              </div>
            )}
          </div>
        ) : (
          /* Canvas Only Mode */
          <DrawingCanvas
            width={Math.min(800, window.innerWidth - 80)}
            height={450}
            isDrawer={true}
            onStrokeBatch={(points) => {
              wsService.send({
                type: 'draw_batch',
                points: points,
              });
            }}
            onShapeAdd={(shape) => {
              wsService.send({
                type: 'draw_shape',
                shape: shape,
              });
            }}
            onClear={() => {
              wsService.send({
                type: 'clear_canvas',
              });
            }}
          />
        )}
      </div>

      {/* Timer */}
      <div className={`text-7xl font-bang text-center my-6 ${isWarning ? 'text-comic-red animate-pulse' : 'text-black'}`}>
        {timeLeft}s
      </div>

      {/* Instructions */}
      <div className="mt-6 p-5 card-blue rounded-xl">
        <p className="text-base text-black text-center font-comic font-bold">
          💡 {
            gameMode === 'both' 
              ? 'Use video AND/OR drawing! NO TALKING or mouthing words!'
              : gameMode === 'video'
              ? 'Act it out on camera! NO TALKING or mouthing words!' 
              : 'Draw it out! NO WORDS or letters allowed!'
          }
        </p>
      </div>
    </div>
  );
};

