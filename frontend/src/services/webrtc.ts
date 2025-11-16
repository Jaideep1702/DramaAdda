// WebRTC Service - Manages peer-to-peer video connections
// Handles camera access, connection setup, and signaling

// Export all types at the top
export type CameraPermissionState = 'prompt' | 'granted' | 'denied' | 'error';

export interface WebRTCConfig {
  iceServers: RTCIceServer[];
}

export interface WebRTCCallbacks {
  onLocalStream?: (stream: MediaStream) => void;
  onRemoteStream?: (stream: MediaStream) => void;
  onICECandidate?: (candidate: RTCIceCandidate) => void;
  onConnectionStateChange?: (state: RTCPeerConnectionState) => void;
  onICEConnectionStateChange?: (state: RTCIceConnectionState) => void;
  onError?: (error: Error) => void;
}

export interface MediaConstraints {
  video: {
    width: { ideal: number };
    height: { ideal: number };
    facingMode: string;
    frameRate: { ideal: number; max: number };
  };
  audio: boolean;
}

class WebRTCService {
  private peerConnection: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private callbacks: WebRTCCallbacks = {};
  private config: WebRTCConfig;
  private pendingCandidates: RTCIceCandidateInit[] = [];

  constructor(config?: Partial<WebRTCConfig>) {
    // Default STUN server configuration (free Google STUN servers)
    this.config = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
      ],
      ...config,
    };
  }

  createInstance(config?: Partial<WebRTCConfig>) {
    return new WebRTCService(config);
  }

  // Set callbacks for WebRTC events
  setCallbacks(callbacks: WebRTCCallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  // Get local camera stream
  async getLocalStream(constraints?: Partial<MediaConstraints>): Promise<MediaStream> {
    try {
      const defaultConstraints: MediaConstraints = {
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user', // Front camera
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false, // Muted for charades game
      };

      const finalConstraints = {
        ...defaultConstraints,
        ...constraints,
      };

      console.log('[WebRTC] Requesting camera access with constraints:', finalConstraints);

      this.localStream = await navigator.mediaDevices.getUserMedia(finalConstraints);

      console.log('[WebRTC] Camera access granted:', {
        streamId: this.localStream.id,
        tracks: this.localStream.getTracks().length,
      });

      // Notify callback
      this.callbacks.onLocalStream?.(this.localStream);

      return this.localStream;
    } catch (error) {
      console.error('[WebRTC] Camera access error:', error);
      
      // Create a user-friendly error
      let userError: Error;
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          userError = new Error('Camera permission denied. Please allow camera access and try again.');
        } else if (error.name === 'NotFoundError') {
          userError = new Error('No camera device found on this computer.');
        } else if (error.name === 'NotReadableError') {
          userError = new Error('Camera is being used by another application.');
        } else if (error.name === 'OverconstrainedError') {
          userError = new Error('Camera does not support the requested settings.');
        } else {
          userError = error;
        }
      } else {
        userError = new Error('Failed to access camera');
      }

      if (this.callbacks.onError) {
        this.callbacks.onError(userError);
      }

      throw userError;
    }
  }

  // Check camera permission state
  async checkCameraPermission(): Promise<CameraPermissionState> {
    try {
      if (!navigator.permissions) {
        return 'prompt'; // Permissions API not supported
      }

      const result = await navigator.permissions.query({ name: 'camera' as PermissionName });
      
      switch (result.state) {
        case 'granted':
          return 'granted';
        case 'denied':
          return 'denied';
        case 'prompt':
        default:
          return 'prompt';
      }
    } catch (error) {
      console.warn('[WebRTC] Permission check failed:', error);
      return 'prompt';
    }
  }

  // Initialize peer connection (call this before creating offer/answer)
  initializePeerConnection(): RTCPeerConnection {
    console.log('[WebRTC] Initializing peer connection with config:', this.config);

    this.peerConnection = new RTCPeerConnection(this.config);
    this.pendingCandidates = [];

    // Handle ICE candidates
    this.peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        console.log('[WebRTC] ICE candidate found:', event.candidate.type);
        if (this.callbacks.onICECandidate) {
          this.callbacks.onICECandidate(event.candidate);
        }
      } else {
        console.log('[WebRTC] All ICE candidates gathered');
      }
    };

    // Handle connection state changes
    this.peerConnection.onconnectionstatechange = () => {
      const state = this.peerConnection!.connectionState;
      console.log('[WebRTC] Connection state:', state);
      
      if (this.callbacks.onConnectionStateChange) {
        this.callbacks.onConnectionStateChange(state);
      }

      if (state === 'connected') {
        console.log('[WebRTC] ✅ P2P connection established!');
      } else if (state === 'failed') {
        console.error('[WebRTC] ❌ P2P connection failed');
        if (this.callbacks.onError) {
          this.callbacks.onError(new Error('P2P connection failed'));
        }
      }
    };

    // Handle ICE connection state changes
    this.peerConnection.oniceconnectionstatechange = () => {
      const state = this.peerConnection!.iceConnectionState;
      console.log('[WebRTC] ICE connection state:', state);
      
      if (this.callbacks.onICEConnectionStateChange) {
        this.callbacks.onICEConnectionStateChange(state);
      }
    };

    // Handle remote stream (for guesser side)
    this.peerConnection.ontrack = (event) => {
      console.log('[WebRTC] Received remote track:', event.track.kind);
      
      if (event.streams && event.streams[0]) {
        console.log('[WebRTC] Remote stream received:', event.streams[0].id);
        
        if (this.callbacks.onRemoteStream) {
          this.callbacks.onRemoteStream(event.streams[0]);
        }
      }
    };

    return this.peerConnection;
  }

  // Add local stream to peer connection (actor side)
  addLocalStream(): void {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized. Call initializePeerConnection() first.');
    }

    if (!this.localStream) {
      throw new Error('Local stream not available. Call getLocalStream() first.');
    }

    console.log('[WebRTC] Adding local stream to peer connection');

    this.localStream.getTracks().forEach((track) => {
      console.log('[WebRTC] Adding track:', track.kind, track.label);
      this.peerConnection!.addTrack(track, this.localStream!);
    });
  }

  setLocalStream(stream: MediaStream) {
    this.localStream = stream;
  }

  // Create WebRTC offer (actor side)
  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized. Call initializePeerConnection() first.');
    }

    console.log('[WebRTC] Creating offer...');

    const offer = await this.peerConnection.createOffer();
    await this.peerConnection.setLocalDescription(offer);

    console.log('[WebRTC] Offer created and set as local description');

    // Wait for ICE gathering to complete (to include all ICE candidates in SDP)
    await this.waitForICEGathering();

    // Return the complete offer with all ICE candidates
    return this.peerConnection.localDescription!;
  }

  // Handle received offer and create answer (guesser side)
  async handleOffer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized. Call initializePeerConnection() first.');
    }

    console.log('[WebRTC] Setting remote description (offer)...');
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
    await this.flushPendingCandidates();

    console.log('[WebRTC] Creating answer...');
    const answer = await this.peerConnection.createAnswer();
    await this.peerConnection.setLocalDescription(answer);

    console.log('[WebRTC] Answer created and set as local description');

    // Wait for ICE gathering
    await this.waitForICEGathering();

    return this.peerConnection.localDescription!;
  }

  // Handle received answer (actor side)
  async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    console.log('[WebRTC] Setting remote description (answer)...');
    await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
    console.log('[WebRTC] Answer set successfully');
    await this.flushPendingCandidates();
  }

  // Handle received ICE candidate
  async handleICECandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.peerConnection) {
      throw new Error('Peer connection not initialized');
    }

    if (!this.peerConnection.remoteDescription) {
      console.log('[WebRTC] Remote description not set yet, queueing ICE candidate');
      this.pendingCandidates.push(candidate);
      return;
    }

    console.log('[WebRTC] Adding ICE candidate:', candidate.candidate);
    await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
  }

  // Wait for ICE gathering to complete
  private waitForICEGathering(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.peerConnection) {
        resolve();
        return;
      }

      if (this.peerConnection.iceGatheringState === 'complete') {
        console.log('[WebRTC] ICE gathering already complete');
        resolve();
        return;
      }

      console.log('[WebRTC] Waiting for ICE gathering to complete...');

      const checkState = () => {
        if (this.peerConnection?.iceGatheringState === 'complete') {
          console.log('[WebRTC] ICE gathering complete');
          this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
          resolve();
        }
      };

      this.peerConnection.addEventListener('icegatheringstatechange', checkState);

      // Timeout after 10 seconds
      setTimeout(() => {
        if (this.peerConnection) {
          this.peerConnection.removeEventListener('icegatheringstatechange', checkState);
        }
        console.warn('[WebRTC] ICE gathering timeout, proceeding anyway');
        resolve();
      }, 10000);
    });
  }

  // Get local stream (if already obtained)
  getLocalStreamInstance(): MediaStream | null {
    return this.localStream;
  }

  // Get peer connection instance
  getPeerConnection(): RTCPeerConnection | null {
    return this.peerConnection;
  }

  // Get connection state
  getConnectionState(): RTCPeerConnectionState | null {
    return this.peerConnection?.connectionState || null;
  }

  // Get ICE connection state
  getICEConnectionState(): RTCIceConnectionState | null {
    return this.peerConnection?.iceConnectionState || null;
  }

  // Stop local stream (turn off camera)
  stopLocalStream(): void {
    if (this.localStream) {
      console.log('[WebRTC] Stopping local stream...');
      this.localStream.getTracks().forEach((track) => {
        track.stop();
        console.log('[WebRTC] Stopped track:', track.kind);
      });
      this.localStream = null;
    }
  }

  // Close peer connection
  closePeerConnection(): void {
    if (this.peerConnection) {
      console.log('[WebRTC] Closing peer connection...');
      this.peerConnection.close();
      this.peerConnection = null;
    }
    this.pendingCandidates = [];
  }

  // Cleanup everything
  cleanup(): void {
    console.log('[WebRTC] Cleaning up...');
    this.stopLocalStream();
    this.closePeerConnection();
    this.callbacks = {};
    console.log('[WebRTC] Cleanup complete');
  }

  private async flushPendingCandidates(): Promise<void> {
    if (!this.peerConnection || !this.peerConnection.remoteDescription) {
      return;
    }

    if (this.pendingCandidates.length === 0) {
      return;
    }

    console.log('[WebRTC] Flushing queued ICE candidates:', this.pendingCandidates.length);
    while (this.pendingCandidates.length > 0) {
      const candidate = this.pendingCandidates.shift();
      if (candidate) {
        try {
          await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (err) {
          console.error('[WebRTC] Failed to add queued ICE candidate:', err);
        }
      }
    }
  }

  // Check if browser supports WebRTC
  static isSupported(): boolean {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') {
      return false;
    }
    return !!(
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.RTCPeerConnection === 'function'
    );
  }
}

// Export singleton instance
export const webrtcService = new WebRTCService();

// Export class for creating multiple instances if needed
export default WebRTCService;

