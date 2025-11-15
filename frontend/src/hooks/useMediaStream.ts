// useMediaStream - React hook for managing camera access and media streams

import { useState, useEffect, useCallback, useRef } from 'react';
import { webrtcService } from '../services/webrtc';
import type { CameraPermissionState } from '../services/webrtc';

export interface UseMediaStreamOptions {
  autoStart?: boolean; // Automatically request camera on mount
  onError?: (error: Error) => void;
}

export interface UseMediaStreamReturn {
  localStream: MediaStream | null;
  isLoading: boolean;
  error: Error | null;
  permissionState: CameraPermissionState;
  startCamera: () => Promise<void>;
  stopCamera: () => void;
  checkPermission: () => Promise<CameraPermissionState>;
}

export function useMediaStream(options: UseMediaStreamOptions = {}): UseMediaStreamReturn {
  const { autoStart = false, onError } = options;

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [permissionState, setPermissionState] = useState<CameraPermissionState>('prompt');

  const isMounted = useRef(true);

  // Check camera permission
  const checkPermission = useCallback(async (): Promise<CameraPermissionState> => {
    try {
      const state = await webrtcService.checkCameraPermission();
      if (isMounted.current) {
        setPermissionState(state);
      }
      return state;
    } catch (err) {
      console.error('[useMediaStream] Permission check error:', err);
      return 'error';
    }
  }, []);

  // Start camera
  const startCamera = useCallback(async (): Promise<void> => {
    if (isLoading || localStream) {
      console.log('[useMediaStream] Camera already started or loading');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      console.log('[useMediaStream] Starting camera...');
      const stream = await webrtcService.getLocalStream();

      if (isMounted.current) {
        setLocalStream(stream);
        setPermissionState('granted');
        console.log('[useMediaStream] Camera started successfully');
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to start camera');
      console.error('[useMediaStream] Camera start error:', error);

      if (isMounted.current) {
        setError(error);
        setPermissionState('denied');
      }

      if (onError) {
        onError(error);
      }
    } finally {
      if (isMounted.current) {
        setIsLoading(false);
      }
    }
  }, [isLoading, localStream, onError]);

  // Stop camera
  const stopCamera = useCallback((): void => {
    console.log('[useMediaStream] Stopping camera...');
    webrtcService.stopLocalStream();

    if (isMounted.current) {
      setLocalStream(null);
      setError(null);
    }
  }, []);

  // Auto-start on mount if enabled
  useEffect(() => {
    if (autoStart) {
      startCamera();
    }

    // Check initial permission state
    checkPermission();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isMounted.current = false;
      stopCamera();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    localStream,
    isLoading,
    error,
    permissionState,
    startCamera,
    stopCamera,
    checkPermission,
  };
}

