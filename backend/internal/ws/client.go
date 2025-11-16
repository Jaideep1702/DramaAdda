package ws

import (
	"encoding/json"
	"log"
	"time"

	"github.com/gorilla/websocket"
)

const (
	// Time allowed to write a message to the peer
	writeWait = 10 * time.Second

	// Time allowed to read the next pong message from the peer
	pongWait = 60 * time.Second

	// Send pings to peer with this period (must be less than pongWait)
	pingPeriod = (pongWait * 9) / 10

	// Maximum message size allowed from peer (1 MB)
	maxMessageSize = 1024 * 1024
)

// Client represents a single WebSocket connection (one player)
// Each client has two goroutines: one for reading, one for writing
type Client struct {
	// ID is a unique identifier for this client (UUID)
	ID string

	// Name is the display name of the player (e.g., "Amit")
	Name string

	// Avatar is the emoji/icon representing the player (e.g., "😀", "🎭", "🚀")
	Avatar string

	// AvatarStyle is the style of the DiceBear avatar (e.g., "Human", "Robot")
	AvatarStyle string

	// RoomID is the ID of the room this client belongs to
	RoomID string

	// Conn is the actual WebSocket connection
	Conn *websocket.Conn

	// Send is a buffered channel for outgoing messages
	// The writer goroutine reads from this channel and sends to WebSocket
	Send chan []byte

	// Hub is a reference to the central hub for registration/unregistration
	Hub *Hub
}

// NewClient creates a new client with the given parameters
func NewClient(id, name, roomID string, conn *websocket.Conn, hub *Hub) *Client {
	return &Client{
		ID:          id,
		Name:        name,
		Avatar:      "happy", // Default DiceBear seed
		AvatarStyle: "Human", // Default DiceBear style
		RoomID:      roomID,
		Conn:        conn,
		Send:        make(chan []byte, 256), // Buffered to prevent blocking
		Hub:         hub,
	}
}

// NewClientWithAvatar creates a new Client with avatar parameters
func NewClientWithAvatar(id, name, roomID, avatar, avatarStyle string, conn *websocket.Conn, hub *Hub) *Client {
	return &Client{
		ID:          id,
		Name:        name,
		Avatar:      avatar,
		AvatarStyle: avatarStyle,
		RoomID:      roomID,
		Conn:        conn,
		Send:        make(chan []byte, 256),
		Hub:         hub,
	}
}

// ReadPump continuously reads messages from the WebSocket connection
// This runs in its own goroutine for each client
// It handles incoming messages and forwards them to the Hub
func (c *Client) ReadPump() {
	// When this function exits, clean up
	defer func() {
		c.Hub.Unregister <- c
		c.Conn.Close()
		log.Printf("[CLIENT %s] ReadPump stopped", c.ID)
	}()

	// Configure WebSocket read settings
	c.Conn.SetReadDeadline(time.Now().Add(pongWait))
	c.Conn.SetReadLimit(maxMessageSize)

	// Set up pong handler (responds to ping messages automatically)
	c.Conn.SetPongHandler(func(string) error {
		c.Conn.SetReadDeadline(time.Now().Add(pongWait))
		return nil
	})

	// Infinite loop: keep reading messages
	for {
		// ReadMessage blocks until a message arrives
		_, message, err := c.Conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("[CLIENT %s] WebSocket error: %v", c.ID, err)
			} else {
				log.Printf("[CLIENT %s] Connection closed", c.ID)
			}
			break
		}

		log.Printf("[CLIENT %s] Received message: %s", c.ID, string(message))

		// Try to parse as JSON for game commands
		var gameMsg map[string]interface{}
		if err := json.Unmarshal(message, &gameMsg); err == nil {
			// Check if it's a game command
			if msgType, ok := gameMsg["type"].(string); ok {
				c.handleGameMessage(msgType, gameMsg)
				continue // Don't broadcast game commands as chat
			}
		}

		// Regular chat message - create wrapper with metadata
		broadcastMsg := Message{
			Type:       "chat",
			Payload:    message,
			RoomID:     c.RoomID,
			SenderID:   c.ID,
			SenderName: c.Name,
			Timestamp:  time.Now().Unix(),
		}

		// Send to Hub for broadcasting
		c.Hub.Broadcast <- broadcastMsg
	}
}

// handleGameMessage processes game-specific messages
func (c *Client) handleGameMessage(msgType string, data map[string]interface{}) {
	log.Printf("[CLIENT %s] Game message type: %s", c.ID, msgType)

	room, exists := c.Hub.GetRoom(c.RoomID)
	if !exists {
		return
	}

	switch msgType {
	case "update_avatar":
		// Player changed their avatar
		if avatar, ok := data["avatar"].(string); ok && avatar != "" {
			c.Avatar = avatar
			log.Printf("[CLIENT %s] Updated avatar to: %s", c.ID, avatar)
		}
		if avatarStyle, ok := data["avatarStyle"].(string); ok && avatarStyle != "" {
			c.AvatarStyle = avatarStyle
			log.Printf("[CLIENT %s] Updated avatarStyle to: %s", c.ID, avatarStyle)
		}

	case "ready":
		// Player marked themselves as ready
		room.SetPlayerReady(c.ID, true)
		c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
			"type":        MsgTypeSystem,
			"action":      "ready",
			"client_id":   c.ID,
			"client_name": c.Name,
			"message":     c.Name + " is ready!",
		})

		// Check if all players are ready (check on every ready, not just host)
		if room.AreAllPlayersReady() {
			log.Printf("[GAME] All players ready in room %s, auto-starting game", c.RoomID)
			c.Hub.StartGame(room)
		}

	case "unready":
		// Player unmarked themselves as ready
		room.SetPlayerReady(c.ID, false)
		c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
			"type":        MsgTypeSystem,
			"action":      "unready",
			"client_id":   c.ID,
			"client_name": c.Name,
			"message":     c.Name + " is not ready",
		})

	case "start_game":
		// Any player can trigger start if all are ready
		if room.AreAllPlayersReady() {
			log.Printf("[GAME] Start game requested in room %s", c.RoomID)

			// Get game mode from request (default to "both")
			gameMode := "both"
			if mode, ok := data["game_mode"].(string); ok {
				gameMode = mode
			}

			// Set game mode in room
			room.mu.Lock()
			room.GameMode = gameMode
			room.mu.Unlock()

			log.Printf("[GAME] Game mode set to: %s for room %s", gameMode, c.RoomID)

			// Broadcast game configuration to all clients
			c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
				"type":      "game_config",
				"game_mode": gameMode,
			})

			c.Hub.StartGame(room)
		} else {
			log.Printf("[CLIENT %s] Tried to start game but not all players are ready", c.ID)
			c.Send <- []byte(`{"type":"error","message":"Not all players are ready!"}`)
		}

	case "guess":
		// Player submitted a guess
		if guessText, ok := data["guess"].(string); ok {
			c.Hub.HandleGuess(room, c.ID, guessText)
		}

	case "skip_turn":
		// Host or actor wants to skip current turn
		if room.IsHost(c.ID) || room.IsActing(c.ID) {
			c.Hub.EndTurn(room, "skipped")
		}

	case "draw_batch":
		// Player is drawing on canvas - relay to all other players
		points, _ := data["points"].([]interface{})
		log.Printf("[CLIENT %s] Drawing batch with %d points", c.ID, len(points))
		c.Hub.broadcastToRoomExcept(c.RoomID, c.ID, map[string]interface{}{
			"type":       "draw_batch",
			"points":     points,
			"color":      "#000000",
			"width":      3,
			"playerId":   c.ID,
			"playerName": c.Name,
		})

	case "clear_canvas":
		// Player cleared the canvas - relay to all other players
		log.Printf("[CLIENT %s] Clearing canvas", c.ID)
		c.Hub.broadcastToRoomExcept(c.RoomID, c.ID, map[string]interface{}{
			"type":       "draw_clear",
			"playerId":   c.ID,
			"playerName": c.Name,
		})

	case "draw_shape":
		// Player drew a shape - relay to all other players
		shape, _ := data["shape"].(map[string]interface{})
		log.Printf("[CLIENT %s] Drawing shape: %v", c.ID, shape)
		c.Hub.broadcastToRoomExcept(c.RoomID, c.ID, map[string]interface{}{
			"type":       "draw_shape",
			"shape":      shape,
			"playerId":   c.ID,
			"playerName": c.Name,
		})

	case "genre_select":
		// Actor selected a genre
		if genre, ok := data["genre"].(string); ok {
			c.Hub.HandleGenreSelection(room, c.ID, genre)
			// Notify all players about the genre selection
			c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
				"type":    "genre_selected",
				"genre":   genre,
				"message": c.Name + " selected genre: " + genre,
			})
		}

	case "chat":
		// Player sent a chat message
		if message, ok := data["message"].(string); ok {
			log.Printf("[CLIENT %s] Chat message: %s", c.ID, message)
			c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
				"type":        "chat",
				"client_id":   c.ID,
				"client_name": c.Name,
				"message":     message,
				"avatar":      c.Avatar,
				"avatarStyle": c.AvatarStyle,
				"score":       room.GetScore(c.ID),
			})
		}

	case "webrtc_offer":
		// Actor is sending WebRTC offer to guessers
		if room.IsActing(c.ID) {
			sdp, _ := data["sdp"].(map[string]interface{})
			target, _ := data["to"].(string)
			if target != "" {
				log.Printf("[CLIENT %s] Relaying targeted WebRTC offer to %s", c.ID, target)
				c.Hub.relayWebRTCOfferTo(room, c.ID, target, sdp)
			} else {
				log.Printf("[CLIENT %s] Relaying broadcast WebRTC offer", c.ID)
				c.Hub.relayWebRTCOffer(room, c.ID, sdp)
			}
		} else {
			log.Printf("[CLIENT %s] Non-actor tried to send offer, ignoring", c.ID)
		}

	case "webrtc_answer":
		// Guesser is sending WebRTC answer back to actor
		sdp, _ := data["sdp"].(map[string]interface{})
		to, _ := data["to"].(string)
		log.Printf("[CLIENT %s] Relaying WebRTC answer to actor %s", c.ID, to)
		c.Hub.relayWebRTCAnswer(room, c.ID, to, sdp)

	case "ice_candidate":
		// Either side is sending ICE candidate
		candidate, _ := data["candidate"].(map[string]interface{})
		to, _ := data["to"].(string)
		if to == "" {
			// No specific target - broadcast to everyone except sender (actor broadcasting to all guessers)
			log.Printf("[CLIENT %s] Broadcasting ICE candidate to room %s", c.ID, c.RoomID)
			c.Hub.broadcastToRoomExcept(c.RoomID, c.ID, map[string]interface{}{
				"type":      MsgTypeICECandidate,
				"candidate": candidate,
				"from":      c.ID,
			})
		} else {
			log.Printf("[CLIENT %s] Relaying ICE candidate to %s", c.ID, to)
			c.Hub.relayICECandidate(room, c.ID, to, candidate)
		}

	case "video_mode_toggle":
		// Actor toggling video mode on/off
		if room.IsActing(c.ID) {
			enabled, _ := data["enabled"].(bool)
			room.SetVideoMode(enabled)
			log.Printf("[CLIENT %s] Video mode: %v", c.ID, enabled)

			c.Hub.broadcastToRoom(c.RoomID, map[string]interface{}{
				"type":    "video_mode_changed",
				"enabled": enabled,
				"actorId": c.ID,
			})
		}

	default:
		log.Printf("[CLIENT %s] Unknown game message type: %s", c.ID, msgType)
	}
}

// WritePump continuously sends messages to the WebSocket connection
// This runs in its own goroutine for each client
// It reads from the Send channel and writes to WebSocket
func (c *Client) WritePump() {
	// Create a ticker for sending ping messages
	// Pings keep the connection alive and detect dead connections
	ticker := time.NewTicker(pingPeriod)

	defer func() {
		ticker.Stop()
		c.Conn.Close()
		log.Printf("[CLIENT %s] WritePump stopped", c.ID)
	}()

	for {
		select {
		case message, ok := <-c.Send:
			// Set write deadline before each write
			c.Conn.SetWriteDeadline(time.Now().Add(writeWait))

			if !ok {
				// The Hub closed the Send channel
				// Send close message to client
				c.Conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}

			// Send each message as a separate WebSocket frame
			// This ensures the client receives one JSON object per message
			err := c.Conn.WriteMessage(websocket.TextMessage, message)
			if err != nil {
				log.Printf("[CLIENT %s] Error writing message: %v", c.ID, err)
				return
			}

			log.Printf("[CLIENT %s] Sent message: %s", c.ID, string(message))

		case <-ticker.C:
			// Send a ping message to keep the connection alive
			c.Conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.Conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				log.Printf("[CLIENT %s] Ping failed: %v", c.ID, err)
				return
			}
		}
	}
}
