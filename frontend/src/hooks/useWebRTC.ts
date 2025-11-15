// useWebRTC - React hook for managing WebRTC peer connections

import { useState, useEffect, useCallback, useRef } from 'react';
import { webrtcService } from '../services/webrtc';
import { wsService } from '../services/websocket';

export type WebRTCRole = 'actor' | 'guesser';
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'failed';

export interface UseWebRTCOptions {
  role: WebRTCRole;
  roomId: string;
  userId: string;
  actorId?: string; // Required for guesser, specifies who to connect to
  localStream?: MediaStream | null; // For actor
  enabled?: boolean; // Enable/disable WebRTC
  onRemoteStream?: (stream: MediaStream) => void;
  onConnectionStateChange?: (state: ConnectionState) => void;
  onError?: (error: Error) => void;
}

export interface UseWebRTCReturn {
  remoteStream: MediaStream | null;
  connectionState: ConnectionState;
  iceConnectionState: RTCIceConnectionState | null;
  error: Error | null;
  startConnection: () => Promise<void>;
  closeConnection: () => void;
  isConnected: boolean;
}

export function useWebRTC(options: UseWebRTCOptions): UseWebRTCReturn {
  const {
    role,
    actorId,
    localStream,
    enabled = true,
    onRemoteStream,
    onConnectionStateChange,
    onError,
  } = options;

  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [iceConnectionState, setICEConnectionState] = useState<RTCIceConnectionState | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const isMounted = useRef(true);
  const isInitializing = useRef(false);
  const actorIdRef = useRef<string>(actorId || ''); // Track actorId in ref

  // Update actorId ref when prop changes
  useEffect(() => {
    actorIdRef.current = actorId || '';
    console.log('[useWebRTC] actorId updated to:', actorIdRef.current);
  }, [actorId]);

  // Handle connection state changes
  const handleConnectionStateChange = useCallback((state: RTCPeerConnectionState) => {
    let mappedState: ConnectionState;

    switch (state) {
      case 'connected':
        mappedState = 'connected';
        break;
      case 'connecting':
      case 'new':
        mappedState = 'connecting';
        break;
      case 'failed':
      case 'closed':
        mappedState = 'failed';
        break;
      case 'disconnected':
      default:
        mappedState = 'disconnected';
        break;
    }

    if (isMounted.current) {
      setConnectionState(mappedState);
    }

    if (onConnectionStateChange) {
      onConnectionStateChange(mappedState);
    }
  }, [onConnectionStateChange]);

  // Handle ICE connection state changes
  const handleICEConnectionStateChange = useCallback((state: RTCIceConnectionState) => {
    if (isMounted.current) {
      setICEConnectionState(state);
    }
  }, []);

  // Handle remote stream
  const handleRemoteStream = useCallback((stream: MediaStream) => {
    console.log('[useWebRTC] Remote stream received:', stream.id);

    if (isMounted.current) {
      setRemoteStream(stream);
    }

    if (onRemoteStream) {
      onRemoteStream(stream);
    }
  }, [onRemoteStream]);

  // Handle errors
  const handleError = useCallback((err: Error) => {
    console.error('[useWebRTC] Error:', err);

    if (isMounted.current) {
      setError(err);
      setConnectionState('failed');
    }

    if (onError) {
      onError(err);
    }
  }, [onError]);

  // Handle ICE candidate
  const handleICECandidate = useCallback((candidate: RTCIceCandidate) => {
    console.log('[useWebRTC] Sending ICE candidate via WebSocket, actorId:', actorIdRef.current);

    // Send ICE candidate to peer via WebSocket
    wsService.send({
      type: 'ice_candidate',
      candidate: {
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid,
        sdpMLineIndex: candidate.sdpMLineIndex,
      },
      to: role === 'actor' ? undefined : actorIdRef.current, // Actor broadcasts, guesser sends to actor
    });
  }, [role]);

  // Start WebRTC connection
  const startConnection = useCallback(async () => {
    if (!enabled) {
      console.log('[useWebRTC] WebRTC disabled, not starting');
      return;
    }

    if (isInitializing.current) {
      console.log('[useWebRTC] Already initializing, skipping');
      return;
    }

    try {
      isInitializing.current = true;
      setError(null);
      setConnectionState('connecting');

      console.log('[useWebRTC] Starting WebRTC connection as:', role);

      // Set up callbacks
      webrtcService.setCallbacks({
        onRemoteStream: handleRemoteStream,
        onICECandidate: handleICECandidate,
        onConnectionStateChange: handleConnectionStateChange,
        onICEConnectionStateChange: handleICEConnectionStateChange,
        onError: handleError,
      });

      // Initialize peer connection
      webrtcService.initializePeerConnection();

      if (role === 'actor') {
        // Actor: Add local stream and create offer
        if (!localStream) {
          throw new Error('Local stream is required for actor role');
        }

        console.log('[useWebRTC] Actor: Adding local stream and creating offer');
        webrtcService.addLocalStream();

        const offer = await webrtcService.createOffer();

        console.log('[useWebRTC] Actor: Sending offer via WebSocket');
        // Send offer to all guessers via WebSocket
        wsService.send({
          type: 'webrtc_offer',
          sdp: offer,
        });

      } else if (role === 'guesser') {
        // Guesser: Wait for offer from actor (handled in WebSocket message handler)
        console.log('[useWebRTC] Guesser: Waiting for offer from actor');
      }

    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to start WebRTC connection');
      handleError(error);
    } finally {
      isInitializing.current = false;
    }
  }, [
    enabled,
    role,
    localStream,
    handleRemoteStream,
    handleICECandidate,
    handleConnectionStateChange,
    handleICEConnectionStateChange,
    handleError,
  ]);

  // Close WebRTC connection
  const closeConnection = useCallback(() => {
    console.log('[useWebRTC] Closing WebRTC connection');
    webrtcService.closePeerConnection();

    if (isMounted.current) {
      setRemoteStream(null);
      setConnectionState('disconnected');
      setICEConnectionState(null);
      setError(null);
    }
  }, []);

  // Handle incoming WebRTC messages from WebSocket
  useEffect(() => {
    const handleWebRTCMessage = async (message: any) => {
      try {
        if (message.type === 'webrtc_offer' && role === 'guesser') {
          // Guesser receives offer from actor
          console.log('[useWebRTC] Guesser: Received offer from actor:', message.from);

          // Save the actorId from the offer message
          if (message.from) {
            actorIdRef.current = message.from;
            console.log('[useWebRTC] Guesser: Updated actorId to:', actorIdRef.current);
          }

          const answer = await webrtcService.handleOffer(message.sdp);

          console.log('[useWebRTC] Guesser: Sending answer to actor');
          wsService.send({
            type: 'webrtc_answer',
            sdp: answer,
            to: message.from, // Send answer back to actor
          });

        } else if (message.type === 'webrtc_answer' && role === 'actor') {
          // Actor receives answer from guesser
          console.log('[useWebRTC] Actor: Received answer from guesser:', message.from);

          await webrtcService.handleAnswer(message.sdp);

        } else if (message.type === 'ice_candidate') {
          // Both actor and guesser can receive ICE candidates
          console.log('[useWebRTC] Received ICE candidate from peer');

          await webrtcService.handleICECandidate(message.candidate);
        }
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Failed to handle WebRTC message');
        handleError(error);
      }
    };

    // Subscribe to WebSocket messages
    const unsubscribe = wsService.onMessage(handleWebRTCMessage);

    return () => {
      unsubscribe();
    };
  }, [role, handleError]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMounted.current = false;
      closeConnection();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    remoteStream,
    connectionState,
    iceConnectionState,
    error,
    startConnection,
    closeConnection,
    isConnected: connectionState === 'connected',
  };
}

