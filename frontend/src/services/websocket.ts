import type { WebSocketMessage } from '../types/game';

export type WebSocketCallback = (message: WebSocketMessage) => void;
export type ConnectionCallback = () => void;
export type ErrorCallback = (error: Event) => void;

class WebSocketService {
  private ws: WebSocket | null = null;
  private messageCallbacks: WebSocketCallback[] = [];
  private connectCallbacks: ConnectionCallback[] = [];
  private disconnectCallbacks: ConnectionCallback[] = [];
  private errorCallbacks: ErrorCallback[] = [];
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 2000;
  private reconnectTimer: number | null = null;

  // Connect to WebSocket server
  connect(roomId: string, userName: string, avatar?: string, avatarStyle?: string): Promise<void> {
    // Prevent duplicate connections
    if (this.ws && (this.ws.readyState === WebSocket.CONNECTING || this.ws.readyState === WebSocket.OPEN)) {
      console.log('[WebSocket] Already connected or connecting, skipping...');
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      try {
        // Get WebSocket URL from environment or construct from window location
        let wsUrl: string;
        
        // Check if we have an environment variable for the WebSocket URL
        const envWsUrl = import.meta.env.VITE_WS_URL;
        
        if (envWsUrl) {
          // Use the environment variable (for production)
          wsUrl = `${envWsUrl}?room=${encodeURIComponent(roomId)}&name=${encodeURIComponent(userName)}`;
        } else {
          // Construct URL based on current location (for development)
          const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
          const host = window.location.hostname;
          const port = window.location.hostname === 'localhost' ? ':8080' : '';
          wsUrl = `${protocol}//${host}${port}/ws?room=${encodeURIComponent(roomId)}&name=${encodeURIComponent(userName)}`;
        }
        
        // Add avatar parameters if provided
        if (avatar) {
          wsUrl += `&avatar=${encodeURIComponent(avatar)}`;
        }
        if (avatarStyle) {
          wsUrl += `&avatarStyle=${encodeURIComponent(avatarStyle)}`;
        }
        
        console.log('[WebSocket] Connecting to:', wsUrl);
        this.ws = new WebSocket(wsUrl);

        this.ws.onopen = () => {
          console.log('[WebSocket] Connected');
          this.reconnectAttempts = 0;
          this.connectCallbacks.forEach(callback => callback());
          resolve();
        };

        this.ws.onmessage = (event) => {
          try {
            const message: WebSocketMessage = JSON.parse(event.data);
            console.log('[WebSocket] Received:', message);
            this.messageCallbacks.forEach(callback => callback(message));
          } catch (error) {
            console.error('[WebSocket] Failed to parse message:', error, event.data);
          }
        };

        this.ws.onerror = (error) => {
          console.error('[WebSocket] Error:', error);
          this.errorCallbacks.forEach(callback => callback(error));
          reject(error);
        };

        this.ws.onclose = () => {
          console.log('[WebSocket] Disconnected');
          this.disconnectCallbacks.forEach(callback => callback());
          this.attemptReconnect(roomId, userName, avatar, avatarStyle);
        };
      } catch (error) {
        console.error('[WebSocket] Connection failed:', error);
        reject(error);
      }
    });
  }

  // Attempt to reconnect
  private attemptReconnect(roomId: string, userName: string, avatar?: string, avatarStyle?: string): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('[WebSocket] Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * this.reconnectAttempts;
    console.log(`[WebSocket] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts})`);

    this.reconnectTimer = window.setTimeout(() => {
      this.connect(roomId, userName, avatar, avatarStyle).catch(error => {
        console.error('[WebSocket] Reconnect failed:', error);
      });
    }, delay);
  }

  // Send a message
  send(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      const json = JSON.stringify(message);
      console.log('[WebSocket] Sending:', json);
      this.ws.send(json);
    } else {
      console.error('[WebSocket] Cannot send message - not connected');
    }
  }

  // Close connection
  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.reconnectAttempts = 0;
  }

  // Register callbacks
  onMessage(callback: WebSocketCallback): () => void {
    this.messageCallbacks.push(callback);
    // Return unsubscribe function
    return () => {
      this.messageCallbacks = this.messageCallbacks.filter(cb => cb !== callback);
    };
  }

  onConnect(callback: ConnectionCallback): () => void {
    this.connectCallbacks.push(callback);
    return () => {
      this.connectCallbacks = this.connectCallbacks.filter(cb => cb !== callback);
    };
  }

  onDisconnect(callback: ConnectionCallback): () => void {
    this.disconnectCallbacks.push(callback);
    return () => {
      this.disconnectCallbacks = this.disconnectCallbacks.filter(cb => cb !== callback);
    };
  }

  onError(callback: ErrorCallback): () => void {
    this.errorCallbacks.push(callback);
    return () => {
      this.errorCallbacks = this.errorCallbacks.filter(cb => cb !== callback);
    };
  }

  // Check if connected
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

// Export a singleton instance
export const wsService = new WebSocketService();

