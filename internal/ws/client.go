package ws

import (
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
		ID:     id,
		Name:   name,
		RoomID: roomID,
		Conn:   conn,
		Send:   make(chan []byte, 256), // Buffered to prevent blocking
		Hub:    hub,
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

		// Create a message wrapper with metadata
		// We'll broadcast this to all clients in the same room
		broadcastMsg := Message{
			Type:    "chat",
			Payload: message,
			RoomID:  c.RoomID,
			SenderID: c.ID,
			SenderName: c.Name,
			Timestamp: time.Now().Unix(),
		}

		// Send to Hub for broadcasting
		c.Hub.Broadcast <- broadcastMsg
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

			// Get a writer for the WebSocket
			w, err := c.Conn.NextWriter(websocket.TextMessage)
			if err != nil {
				log.Printf("[CLIENT %s] Error getting writer: %v", c.ID, err)
				return
			}

			// Write the message
			w.Write(message)

			// Write any additional queued messages (batching for efficiency)
			n := len(c.Send)
			for i := 0; i < n; i++ {
				w.Write([]byte{'\n'})
				w.Write(<-c.Send)
			}

			if err := w.Close(); err != nil {
				log.Printf("[CLIENT %s] Error closing writer: %v", c.ID, err)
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

