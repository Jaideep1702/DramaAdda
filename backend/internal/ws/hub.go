package ws

import (
	"encoding/json"
	"log"
	"sync"
)

// Hub maintains the set of active clients and rooms
// It acts as the central coordinator for all WebSocket connections
// This is the "post office" that routes messages between clients
type Hub struct {
	// Rooms is a map of all active rooms
	// Key: Room ID, Value: pointer to Room struct
	Rooms map[string]*Room

	// Clients is a map of all connected clients
	// Key: Client ID, Value: pointer to Client struct
	Clients map[string]*Client

	// Register is a channel for registering new clients
	// When a client connects, send them through this channel
	Register chan *Client

	// Unregister is a channel for removing clients
	// When a client disconnects, send them through this channel
	Unregister chan *Client

	// Broadcast is a channel for messages to be broadcast
	// Any message sent here will be distributed to the appropriate room
	Broadcast chan Message

	// mu protects concurrent access to Rooms and Clients maps
	mu sync.RWMutex
}

// NewHub creates and initializes a new Hub
func NewHub() *Hub {
	return &Hub{
		Rooms:      make(map[string]*Room),
		Clients:    make(map[string]*Client),
		Register:   make(chan *Client),
		Unregister: make(chan *Client),
		Broadcast:  make(chan Message, 256), // Buffered to handle bursts
	}
}

// Run starts the Hub's main loop
// This runs in a single goroutine and handles all client/room operations
// This ensures thread-safety without complex locking
func (h *Hub) Run() {
	log.Println("[HUB] Starting main loop")

	for {
		select {
		case client := <-h.Register:
			// A new client wants to join
			h.handleRegister(client)

		case client := <-h.Unregister:
			// A client disconnected
			h.handleUnregister(client)

		case message := <-h.Broadcast:
			// Someone sent a message
			h.handleBroadcast(message)
		}
	}
}

// handleRegister processes a new client registration
func (h *Hub) handleRegister(client *Client) {
	h.mu.Lock()

	// Add client to global clients map
	h.Clients[client.ID] = client
	log.Printf("[HUB] Registered client %s (%s) for room %s. Total clients: %d",
		client.ID, client.Name, client.RoomID, len(h.Clients))

	// Get or create the room
	room, exists := h.Rooms[client.RoomID]
	if !exists {
		// Room doesn't exist, create it
		room = NewRoom(client.RoomID)
		h.Rooms[client.RoomID] = room
		log.Printf("[HUB] Created new room: %s", client.RoomID)
	}

	// Add client to the room
	room.AddClient(client)

	// Get client count before unlocking
	clientCount := room.GetClientCount()

	// IMPORTANT: Unlock BEFORE broadcasting to avoid deadlock
	h.mu.Unlock()

	// Notify everyone in the room that someone joined
	joinMessage := map[string]interface{}{
		"type":         "system",
		"action":       "join",
		"user_id":      client.ID,
		"user_name":    client.Name,
		"avatar":       client.Avatar,
		"avatarStyle":  client.AvatarStyle,
		"timestamp":    0,
		"message":      client.Name + " joined the room",
		"room_id":      client.RoomID,
		"client_count": clientCount,
	}

	h.broadcastToRoom(client.RoomID, joinMessage)
}

// handleUnregister processes a client disconnection
func (h *Hub) handleUnregister(client *Client) {
	h.mu.Lock()

	// Check if client exists
	if _, exists := h.Clients[client.ID]; !exists {
		h.mu.Unlock()
		return
	}

	// Remove from global clients map
	delete(h.Clients, client.ID)
	log.Printf("[HUB] Unregistered client %s (%s). Remaining clients: %d",
		client.ID, client.Name, len(h.Clients))

	// Remove from room
	room, exists := h.Rooms[client.RoomID]
	var shouldBroadcast bool
	var clientCount int
	var shouldDeleteRoom bool

	if exists {
		room.RemoveClient(client)
		clientCount = room.GetClientCount()
		shouldBroadcast = true

		// If room is empty, clean it up
		if room.IsEmpty() {
			delete(h.Rooms, client.RoomID)
			shouldDeleteRoom = true
			log.Printf("[HUB] Deleted empty room: %s", client.RoomID)
		}
	}

	// IMPORTANT: Unlock BEFORE broadcasting to avoid deadlock
	h.mu.Unlock()

	// Close the client's send channel
	close(client.Send)

	// Broadcast leave message if needed
	if shouldBroadcast && !shouldDeleteRoom {
		leaveMessage := map[string]interface{}{
			"type":         "system",
			"action":       "leave",
			"user_id":      client.ID,
			"user_name":    client.Name,
			"timestamp":    0,
			"message":      client.Name + " left the room",
			"room_id":      client.RoomID,
			"client_count": clientCount,
		}

		h.broadcastToRoom(client.RoomID, leaveMessage)
	}
}

// handleBroadcast processes a message broadcast request
func (h *Hub) handleBroadcast(msg Message) {
	h.mu.RLock()
	_, exists := h.Rooms[msg.RoomID]
	h.mu.RUnlock()

	if !exists {
		log.Printf("[HUB] Cannot broadcast: room %s doesn't exist", msg.RoomID)
		return
	}

	log.Printf("[HUB] Broadcasting message from %s to room %s",
		msg.SenderName, msg.RoomID)

	// Create the message payload to send to clients
	broadcastPayload := map[string]interface{}{
		"type":        msg.Type,
		"message":     string(msg.Payload),
		"user_id":     msg.SenderID,
		"user_name":   msg.SenderName,
		"client_id":   msg.SenderID,
		"client_name": msg.SenderName,
		"timestamp":   msg.Timestamp,
		"room_id":     msg.RoomID,
	}

	// Add avatar if available
	h.mu.RLock()
	room, roomExists := h.Rooms[msg.RoomID]
	if client, exists := h.Clients[msg.SenderID]; exists {
		broadcastPayload["avatar"] = client.Avatar
		broadcastPayload["avatarStyle"] = client.AvatarStyle
		if roomExists {
			broadcastPayload["score"] = room.GetScore(client.ID)
		}
	}
	h.mu.RUnlock()

	h.broadcastToRoom(msg.RoomID, broadcastPayload)
}

// broadcastToRoom sends a message to all clients in a specific room
func (h *Hub) broadcastToRoom(roomID string, payload map[string]interface{}) {
	h.mu.RLock()
	room, exists := h.Rooms[roomID]
	h.mu.RUnlock()

	if !exists {
		return
	}

	// Convert payload to JSON
	messageBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("[HUB] Error marshaling message: %v", err)
		return
	}

	// Get clients list (this briefly holds room lock, then releases it immediately)
	// CRITICAL: We copy the clients BEFORE sending to channels to avoid deadlocks
	clients := room.GetClients()

	// Send to all clients WITHOUT holding any locks
	// This prevents deadlocks with HandleGuess which needs a write lock
	for _, client := range clients {
		select {
		case client.Send <- messageBytes:
			// Message queued successfully
		default:
			// Client's send channel is full or closed
			// This shouldn't happen if buffer is large enough
			log.Printf("[HUB] Could not send to client %s, channel full", client.ID)

			// Close the client connection
			close(client.Send)
			delete(h.Clients, client.ID)
			room.RemoveClient(client)
		}
	}

	log.Printf("[HUB] Sent message to %d clients in room %s", len(clients), roomID)
}

// broadcastToRoomExcept sends a message to all clients in a room EXCEPT the specified one
func (h *Hub) broadcastToRoomExcept(roomID string, excludeClientID string, payload map[string]interface{}) {
	h.mu.RLock()
	room, exists := h.Rooms[roomID]
	h.mu.RUnlock()

	if !exists {
		return
	}

	// Convert payload to JSON
	messageBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("[HUB] Error marshaling message: %v", err)
		return
	}

	// Get clients list
	clients := room.GetClients()

	// Send to all clients EXCEPT the excluded one
	sentCount := 0
	for _, client := range clients {
		if client.ID == excludeClientID {
			continue // Skip the excluded client
		}

		select {
		case client.Send <- messageBytes:
			sentCount++
		default:
			log.Printf("[HUB] Could not send to client %s, channel full", client.ID)
			close(client.Send)
			delete(h.Clients, client.ID)
			room.RemoveClient(client)
		}
	}

	log.Printf("[HUB] Sent message to %d clients in room %s (excluded %s)", sentCount, roomID, excludeClientID)
}

// GetRoomCount returns the number of active rooms (thread-safe)
func (h *Hub) GetRoomCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.Rooms)
}

// GetClientCount returns the total number of connected clients (thread-safe)
func (h *Hub) GetClientCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.Clients)
}

// GetRoom returns a room by ID (thread-safe)
func (h *Hub) GetRoom(roomID string) (*Room, bool) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	room, exists := h.Rooms[roomID]
	return room, exists
}
