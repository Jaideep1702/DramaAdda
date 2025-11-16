import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VideoStream } from './VideoStream';
import { CameraPermission } from './CameraPermission';
import { VideoControls } from './VideoControls';
import { DrawingCanvas } from './DrawingCanvas';
import { useMediaStream } from '../hooks/useMediaStream';
import { useWebRTC } from '../hooks/useWebRTC';
import type { ConnectionState } from '../hooks/useWebRTC';
import { wsService } from '../services/websocket';
import type { GenreCatalogContent, GenreSelectionPayload, PlayerInfo } from '../types/game';

interface ActorViewProps {
  word: string;
  timeLeft: number;
  onGenreSelect?: (selection?: GenreSelectionPayload | null) => void;
  genreCatalog?: GenreCatalogContent[];
  isSelectingGenre?: boolean;
  roomId: string;
  userId: string;
  players: PlayerInfo[];
  gameMode: 'canvas' | 'video' | 'both';
}

export const ActorView: React.FC<ActorViewProps> = ({ 
  word, 
  timeLeft, 
  onGenreSelect,
  genreCatalog = [],
  isSelectingGenre = false,
  roomId,
  userId,
  players,
  gameMode = 'both'
}) => {
  const [genreTimeout, setGenreTimeout] = useState<number>(10);
  const [selectedContentType, setSelectedContentType] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string>('');
  const [selectedGenreKey, setSelectedGenreKey] = useState<string>('');
  const [isVideoMode, setIsVideoMode] = useState<boolean>(false);
  const isWarning = timeLeft <= 10;
  const autoSubmitRef = useRef(false);

  const activeContent = useMemo(() => {
    if (!genreCatalog.length) {
      return undefined;
    }
    return genreCatalog.find(content => content.contentType === selectedContentType) || genreCatalog[0];
  }, [genreCatalog, selectedContentType]);

  const activeCountry = useMemo(() => {
    if (!activeContent || !activeContent.countries.length) {
      return undefined;
    }
    return activeContent.countries.find(country => country.country === selectedCountry) || activeContent.countries[0];
  }, [activeContent, selectedCountry]);

  const activeGenres = activeCountry?.genres || [];
  const selectedGenreMeta = activeGenres.find(genre => genre.key === selectedGenreKey);

  const allSelections = useMemo<GenreSelectionPayload[]>(() => {
    if (!genreCatalog.length) {
      return [];
    }
    const combos: GenreSelectionPayload[] = [];
    genreCatalog.forEach(content => {
      content.countries.forEach(country => {
        country.genres.forEach(genre => {
          combos.push({
            contentType: content.contentType,
            country: country.country,
            genre: genre.genre,
            key: genre.key,
          });
        });
      });
    });
    return combos;
  }, [genreCatalog]);

  useEffect(() => {
    if (isSelectingGenre) {
      setGenreTimeout(10);
      autoSubmitRef.current = false;
    }
  }, [isSelectingGenre]);

  useEffect(() => {
    if (!genreCatalog.length) {
      if (selectedContentType) {
        setSelectedContentType('');
      }
      return;
    }
    if (!selectedContentType || !genreCatalog.some(content => content.contentType === selectedContentType)) {
      setSelectedContentType(genreCatalog[0].contentType);
    }
  }, [genreCatalog, selectedContentType]);

  useEffect(() => {
    if (!activeContent || !activeContent.countries.length) {
      if (selectedCountry) {
        setSelectedCountry('');
      }
      return;
    }
    if (!selectedCountry || !activeContent.countries.some(country => country.country === selectedCountry)) {
      setSelectedCountry(activeContent.countries[0].country);
    }
  }, [activeContent, selectedCountry]);

  useEffect(() => {
    if (!activeCountry || !activeCountry.genres.length) {
      if (selectedGenreKey) {
        setSelectedGenreKey('');
      }
      return;
    }
    if (!selectedGenreKey || !activeCountry.genres.some(genre => genre.key === selectedGenreKey)) {
      setSelectedGenreKey(activeCountry.genres[0].key);
    }
  }, [activeCountry, selectedGenreKey]);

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
    startConnection: startWebRTC,
    closeConnection: closeWebRTC,
    getConnectionState,
    isConnected,
  } = useWebRTC({
    role: 'actor',
    roomId,
    userId,
    localStream,
    enabled: isVideoMode && !!localStream,
  });

  const viewerIds = useMemo(
    () =>
      players
        .filter((player) => player.id && player.id !== userId)
        .map((player) => player.id!) ?? [],
    [players, userId],
  );

  const activePeersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isVideoMode || !localStream) {
      activePeersRef.current.forEach((peerId) => closeWebRTC(peerId));
      activePeersRef.current.clear();
      return;
    }

    const targetIds = new Set(viewerIds);

    viewerIds.forEach((peerId) => {
      if (!activePeersRef.current.has(peerId)) {
        activePeersRef.current.add(peerId);
        void startWebRTC(peerId);
      }
    });

    activePeersRef.current.forEach((peerId) => {
      if (!targetIds.has(peerId)) {
        closeWebRTC(peerId);
        activePeersRef.current.delete(peerId);
      }
    });
  }, [isVideoMode, localStream, viewerIds, startWebRTC, closeWebRTC]);

  useEffect(() => {
    return () => {
      activePeersRef.current.forEach((peerId) => closeWebRTC(peerId));
      activePeersRef.current.clear();
    };
  }, [closeWebRTC]);

  useEffect(() => {
    if (isSelectingGenre && genreTimeout > 0) {
      const timer = window.setTimeout(() => {
        setGenreTimeout(prev => prev - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }

    if (isSelectingGenre && genreTimeout <= 0 && onGenreSelect && !autoSubmitRef.current) {
      autoSubmitRef.current = true;
      const selection = allSelections.length
        ? allSelections[Math.floor(Math.random() * allSelections.length)]
        : null;
      if (selection) {
        setSelectedContentType(selection.contentType);
        setSelectedCountry(selection.country);
        setSelectedGenreKey(selection.key);
      }
      onGenreSelect(selection);
    }
  }, [isSelectingGenre, genreTimeout, onGenreSelect, allSelections]);

  const buildSelectionFromKey = (key: string): GenreSelectionPayload | null => {
    return allSelections.find(selection => selection.key === key) || null;
  };

  const handleGenreClick = (genreKey: string) => {
    setSelectedGenreKey(genreKey);
    if (onGenreSelect) {
      onGenreSelect(buildSelectionFromKey(genreKey));
    }
  };

  const handleRandomGenre = () => {
    if (!onGenreSelect) {
      return;
    }
    const selection = allSelections.length
      ? allSelections[Math.floor(Math.random() * allSelections.length)]
      : null;
    if (selection) {
      setSelectedContentType(selection.contentType);
      setSelectedCountry(selection.country);
      setSelectedGenreKey(selection.key);
    }
    onGenreSelect(selection);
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
      
      // Notify backend that video mode is disabled
      wsService.send({
        type: 'video_mode_toggle',
        enabled: false,
      });
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      activePeersRef.current.forEach((peerId) => closeWebRTC(peerId));
      activePeersRef.current.clear();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const genreEmojis: Record<string, string> = {
    masala_action: '💥',
    desi_comedy: '🤣',
    family_drama: '🎭',
    superhero_epics: '🦸',
    sci_fi_icons: '🚀',
    feelgood_hits: '🌈',
    neo_thrillers: '🕵️',
    romcom_magic: '💘',
    historical_epics: '🏯',
    crime_sagas: '🚓',
    slice_of_life: '📚',
    fantasy_lab: '🧪',
    superhero_series: '⚡',
    sitcom_wonders: '😂',
    mystery_obsessions: '🌀',
    k_thrillers: '🧟',
    k_romance: '💞',
    k_historical: '👑'
  };

  if (isSelectingGenre) {
    if (!genreCatalog.length) {
      return (
        <div className="card mb-4">
          <h2 className="text-4xl font-bang text-center text-black mb-4 uppercase transform -rotate-1">
            🎬 LOADING COMIC CATALOG...
          </h2>
          <div className="card-blue rounded-xl p-6 text-center">
            <p className="text-black font-comic font-bold text-lg">Fetching fresh clues from the multiverse!</p>
            <p className="text-base text-black font-bang mt-2">AUTO-PICK IN {genreTimeout}s...</p>
          </div>
        </div>
      );
    }

    return (
      <div className="card mb-4">
        <h2 className="text-4xl font-bang text-center text-black mb-4 uppercase transform -rotate-1">
          🎬 PICK YOUR STORY ARC!
        </h2>
        
        <div className="card-blue rounded-xl p-5 mb-5 text-center">
          <p className="text-black font-comic font-bold text-lg">
            Movies or Series ➜ Country ➜ Genre. All comic-ready!
          </p>
          <p className="text-base text-black font-bang mt-2">
            AUTO-PICK IN {genreTimeout}s...
          </p>
        </div>

        <div className="space-y-5">
          <div>
            <p className="text-xs font-bang text-black uppercase mb-2 tracking-widest">Step 1 · Format</p>
            <div className="flex flex-wrap gap-2">
              {genreCatalog.map((content) => (
                <button
                  key={content.contentType}
                  onClick={() => setSelectedContentType(content.contentType)}
                  className={`px-4 py-2 rounded-xl border-4 border-black text-sm font-bang uppercase shadow-comic transition-all ${
                    content.contentType === (activeContent?.contentType || selectedContentType)
                      ? 'bg-comic-yellow ring-4 ring-comic-red translate-y-0.5'
                      : 'bg-white hover:bg-yellow-50'
                  }`}
                >
                  {content.label}
                </button>
              ))}
            </div>
          </div>

          {activeContent && activeContent.countries.length > 0 && (
            <div>
              <p className="text-xs font-bang text-black uppercase mb-2 tracking-widest">Step 2 · Country</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {activeContent.countries.map((country) => (
                  <button
                    key={country.country}
                    onClick={() => setSelectedCountry(country.country)}
                    className={`px-3 py-3 rounded-xl border-4 border-black text-sm font-bang uppercase shadow-comic transition-all ${
                      country.country === (activeCountry?.country || selectedCountry)
                        ? 'bg-comic-blue text-white ring-4 ring-black'
                        : 'bg-white hover:bg-blue-50'
                    }`}
                  >
                    {country.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-bang text-black uppercase mb-2 tracking-widest">Step 3 · Genre</p>
            {activeGenres.length ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {activeGenres.map((genre) => (
                  <button
                    key={genre.key}
                    onClick={() => handleGenreClick(genre.key)}
                    className={`bg-white border-4 border-black rounded-2xl p-4 text-left shadow-comic transition-all comic-zoom ${
                      genre.key === selectedGenreKey ? 'ring-4 ring-comic-red bg-comic-yellow translate-y-0.5' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-5xl">{genreEmojis[genre.genre] || '🎥'}</div>
                      <div className="text-xs font-bang text-black bg-white px-2 py-1 rounded-full border-2 border-black">
                        ⭐ {genre.count} titles
                      </div>
                    </div>
                    <div className="mt-3 text-xl font-bang uppercase text-black">{genre.label}</div>
                    <p className="text-sm font-comic text-black opacity-70">Tap to lock this vibe in!</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="card-blue border-dashed border-4 border-black text-center py-6 font-comic font-bold text-black">
                No genres available for this combo (yet)!
              </div>
            )}
          </div>
        </div>

        <div className="card-blue rounded-xl p-4 mt-5 text-center border-dashed border-4 border-black bg-yellow-50">
          <p className="text-xs font-bang text-black tracking-widest">CURRENT PICK</p>
          <p className="text-lg sm:text-xl font-bang text-black mt-1">
            {(activeContent?.label || '---')} ➜ {(activeCountry?.label || '---')} ➜ {(selectedGenreMeta?.label || 'Random Surprise')}
          </p>
        </div>

        <button
          onClick={handleRandomGenre}
          className="mt-5 w-full bg-comic-red text-white border-4 border-black rounded-xl p-6 hover:scale-105 transform transition-all shadow-comic-lg hover:shadow-comic-xl comic-zoom"
        >
          <div className="text-5xl mb-2">🎲</div>
          <div className="text-2xl font-bang uppercase">Random Combo</div>
          <div className="text-lg font-comic font-bold">Spin the comic wheel!</div>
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
          isConnected={viewerIds.length > 0 && viewerIds.every((id) => isConnected(id))}
          connectionState={(() => {
            if (!isVideoMode || viewerIds.length === 0) {
              return 'disconnected' as ConnectionState;
            }
            const states = viewerIds.map((id) => getConnectionState(id));
            if (states.some((state) => state === 'failed')) {
              return 'failed';
            }
            if (states.every((state) => state === 'connected')) {
              return 'connected';
            }
            if (states.some((state) => state === 'connecting')) {
              return 'connecting';
            }
            return 'disconnected';
          })()}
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

