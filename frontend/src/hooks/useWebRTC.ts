// useWebRTC - React hook for managing WebRTC peer connections

import { useState, useEffect, useCallback, useRef } from 'react';
import { webrtcService } from '../services/webrtc';
import { wsService } from '../services/websocket';
import type { WSPeerTargetedMessage } from '../types/webrtc';

export type WebRTCRole = 'actor' | 'guesser';
export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'failed';

export interface UseWebRTCOptions {
  role: WebRTCRole;
  roomId: string;
  userId: string;
  targetId?: string;
  localStream?: MediaStream | null;
  enabled?: boolean;
  onRemoteStream?: (stream: MediaStream, peerId: string) => void;
  onConnectionStateChange?: (state: ConnectionState, peerId: string) => void;
  onError?: (error: Error, peerId: string) => void;
}

export interface UseWebRTCReturn {
  getRemoteStream: (peerId?: string) => MediaStream | null;
  getConnectionState: (peerId?: string) => ConnectionState;
  getIceConnectionState: (peerId?: string) => RTCIceConnectionState | null;
  startConnection: (peerId?: string) => Promise<void>;
  closeConnection: (peerId?: string) => void;
  isConnected: (peerId?: string) => boolean;
  error: Error | null;
}

export function useWebRTC(options: UseWebRTCOptions): UseWebRTCReturn {
  const {
    role,
    targetId,
    userId,
    localStream,
    enabled = true,
    onRemoteStream,
    onConnectionStateChange,
    onError,
  } = options;

  const [error, setError] = useState<Error | null>(null);

  const isMounted = useRef(true);
  const isInitializing = useRef<Set<string>>(new Set());

  type PeerState = {
    remoteStream: MediaStream | null;
    connectionState: ConnectionState;
    iceState: RTCIceConnectionState | null;
  };

  const peerStates = useRef<Map<string, PeerState>>(new Map());

  const ensurePeerState = useCallback((peerId: string): PeerState => {
    if (!peerStates.current.has(peerId)) {
      peerStates.current.set(peerId, {
        remoteStream: null,
        connectionState: 'disconnected',
        iceState: null,
      });
    }
    return peerStates.current.get(peerId)!;
  }, []);

  const updatePeerState = useCallback((peerId: string, partial: Partial<PeerState>) => {
    const next = { ...ensurePeerState(peerId), ...partial };
    peerStates.current.set(peerId, next);
  }, [ensurePeerState]);

  const handleConnectionStateChange = useCallback(
    (peerId: string, state: RTCPeerConnectionState) => {
      let mapped: ConnectionState;
      switch (state) {
        case 'connected':
          mapped = 'connected';
          break;
        case 'new':
        case 'connecting':
          mapped = 'connecting';
          break;
        case 'failed':
        case 'closed':
          mapped = 'failed';
          break;
        default:
          mapped = 'disconnected';
      }
      if (isMounted.current) {
        updatePeerState(peerId, { connectionState: mapped });
      }
      onConnectionStateChange?.(mapped, peerId);
    },
    [onConnectionStateChange, updatePeerState],
  );

  const handleICEConnectionStateChange = useCallback(
    (peerId: string, state: RTCIceConnectionState) => {
      if (isMounted.current) {
        updatePeerState(peerId, { iceState: state });
      }
    },
    [updatePeerState],
  );

  const handleRemoteStream = useCallback(
    (peerId: string, stream: MediaStream) => {
      console.log('[useWebRTC] Remote stream', stream.id, 'for peer', peerId);
      if (isMounted.current) {
        updatePeerState(peerId, { remoteStream: stream });
      }
      onRemoteStream?.(stream, peerId);
    },
    [onRemoteStream, updatePeerState],
  );

  const handleError = useCallback(
    (peerId: string, err: Error) => {
      console.error('[useWebRTC] Error for peer', peerId, err);
      if (isMounted.current) {
        setError(err);
        updatePeerState(peerId, { connectionState: 'failed' });
      }
      onError?.(err, peerId);
    },
    [onError, updatePeerState],
  );

  const webrtcByPeer = useRef<Map<string, typeof webrtcService>>(new Map());

  const getServiceForPeer = useCallback(
    (peerId: string) => {
      if (!webrtcByPeer.current.has(peerId)) {
        webrtcByPeer.current.set(peerId, webrtcService.createInstance());
      }
      return webrtcByPeer.current.get(peerId)!;
    },
    [],
  );

  const handleICECandidate = useCallback(
    (peerId: string, candidate: RTCIceCandidate) => {
      wsService.send({
        type: 'ice_candidate',
        candidate: {
          candidate: candidate.candidate,
          sdpMid: candidate.sdpMid,
          sdpMLineIndex: candidate.sdpMLineIndex,
        },
        to: peerId,
      });
    },
    [],
  );

  // Start WebRTC connection
  const startConnection = useCallback(
    async (peerId?: string) => {
      const target = peerId || targetId;
      if (!target) {
        console.warn('[useWebRTC] No target specified for startConnection');
        return;
      }
      if (!enabled) {
        console.log('[useWebRTC] WebRTC disabled');
        return;
      }
      if (isInitializing.current.has(target)) {
        console.log('[useWebRTC] Already starting connection for', target);
        return;
      }
      const service = getServiceForPeer(target);

      try {
        isInitializing.current.add(target);
        updatePeerState(target, { connectionState: 'connecting' });
        setError(null);

        service.setCallbacks({
          onRemoteStream: (stream) => handleRemoteStream(target, stream),
          onICECandidate: (candidate) => handleICECandidate(target, candidate),
          onConnectionStateChange: (state) => handleConnectionStateChange(target, state),
          onICEConnectionStateChange: (state) => handleICEConnectionStateChange(target, state),
          onError: (err) => handleError(target, err),
        });

        service.initializePeerConnection();

        if (role === 'actor') {
          if (!localStream) {
            throw new Error('Local stream required');
          }
          service.setLocalStream(localStream);
          service.addLocalStream();
          const offer = await service.createOffer();
          wsService.send({
            type: 'webrtc_offer',
            sdp: offer,
            to: target,
          });
        } else {
          console.log('[useWebRTC] Guesser waiting for offer', target);
        }
      } catch (err) {
        const errorObj = err instanceof Error ? err : new Error('Failed to start WebRTC connection');
        handleError(target, errorObj);
      } finally {
        isInitializing.current.delete(target);
      }
    },
    [
      enabled,
      role,
      localStream,
      targetId,
      getServiceForPeer,
      updatePeerState,
      handleRemoteStream,
      handleICECandidate,
      handleConnectionStateChange,
      handleICEConnectionStateChange,
      handleError,
    ],
  );

  // Close WebRTC connection
  const closeConnection = useCallback(
    (peerId?: string) => {
      const target = peerId || targetId;
      if (!target) {
        return;
      }
      console.log('[useWebRTC] Closing connection for', target);
      const service = webrtcByPeer.current.get(target);
      service?.closePeerConnection();
      service?.stopLocalStream();
      webrtcByPeer.current.delete(target);
      peerStates.current.delete(target);
      if (isMounted.current) {
        setError(null);
      }
    },
    [targetId],
  );

  // Handle incoming WebRTC messages from WebSocket
  useEffect(() => {
    const handleWebRTCMessage = async (message: any) => {
      try {
        const typed = message as WSPeerTargetedMessage;
        const addressMatches = !typed.to || typed.to === userId;
        if (!addressMatches) {
          return;
        }

        if (typed.type === 'webrtc_offer' && role === 'guesser' && typed.from) {
          const service = getServiceForPeer(typed.from);
          if (!typed.sdp) {
            throw new Error('Offer missing SDP');
          }
          const answer = await service.handleOffer(typed.sdp);
          wsService.send({
            type: 'webrtc_answer',
            sdp: answer,
            to: typed.from,
          });
        } else if (typed.type === 'webrtc_answer' && role === 'actor' && typed.from) {
          if (!typed.sdp) {
            throw new Error('Answer missing SDP');
          }
          const service = getServiceForPeer(typed.from);
          await service.handleAnswer(typed.sdp);
        } else if (typed.type === 'ice_candidate' && typed.from) {
          if (!typed.candidate) {
            throw new Error('ICE candidate missing payload');
          }
          const service = getServiceForPeer(typed.from);
          await service.handleICECandidate(typed.candidate);
        }
      } catch (err) {
        const peer = (message as any).from || targetId || 'unknown';
        const error = err instanceof Error ? err : new Error('Failed to handle WebRTC message');
        handleError(peer, error);
      }
    };

    // Subscribe to WebSocket messages
    const unsubscribe = wsService.onMessage(handleWebRTCMessage);
    return () => unsubscribe();
  }, [role, targetId, getServiceForPeer, handleError]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMounted.current = false;
      closeConnection();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    getRemoteStream: (peerId?: string) => (peerId ? peerStates.current.get(peerId)?.remoteStream || null : null),
    getConnectionState: (peerId?: string) =>
      peerId ? peerStates.current.get(peerId)?.connectionState || 'disconnected' : 'disconnected',
    getIceConnectionState: (peerId?: string) =>
      peerId ? peerStates.current.get(peerId)?.iceState || null : null,
    startConnection,
    closeConnection,
    isConnected: (peerId?: string) =>
      peerId ? peerStates.current.get(peerId)?.connectionState === 'connected' : false,
    error,
  };
}

