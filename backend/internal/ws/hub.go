package ws

import (
	"context"
	"encoding/json"
	"log"
	"sync"
	"time"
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

	// ctx is used for graceful shutdown
	ctx context.Context

	// cancel is used to signal shutdown
	cancel context.CancelFunc

	// done signals when hub has completely shut down
	done chan struct{}

	// roomCleanupTicker periodically cleans up inactive rooms
	roomCleanupTicker *time.Ticker
}

// NewHub creates and initializes a new Hub
func NewHub() *Hub {
	ctx, cancel := context.WithCancel(context.Background())
	return &Hub{
		Rooms:             make(map[string]*Room),
		Clients:           make(map[string]*Client),
		Register:          make(chan *Client),
		Unregister:        make(chan *Client),
		Broadcast:         make(chan Message, 256), // Buffered to handle bursts
		ctx:               ctx,
		cancel:            cancel,
		done:              make(chan struct{}),
		roomCleanupTicker: time.NewTicker(5 * time.Minute), // Cleanup every 5 minutes
	}
}

// Shutdown gracefully shuts down the hub
func (h *Hub) Shutdown() {
	log.Println("[HUB] Initiating graceful shutdown...")

	// Stop accepting new connections
	h.cancel()

	// Stop the cleanup ticker
	if h.roomCleanupTicker != nil {
		h.roomCleanupTicker.Stop()
	}

	// Close all client connections
	h.mu.Lock()
	for _, client := range h.Clients {
		close(client.Send)
		client.Conn.Close()
	}
	h.mu.Unlock()

	// Wait for hub to finish processing
	<-h.done

	log.Println("[HUB] Shutdown complete")
}

// Run starts the Hub's main loop
// This runs in a single goroutine and handles all client/room operations
// This ensures thread-safety without complex locking
func (h *Hub) Run() {
	log.Println("[HUB] Starting main loop")
	defer close(h.done)

	for {
		select {
		case <-h.ctx.Done():
			// Shutdown signal received
			log.Println("[HUB] Context cancelled, stopping main loop")
			return

		case client := <-h.Register:
			// A new client wants to join
			h.handleRegister(client)

		case client := <-h.Unregister:
			// A client disconnected
			h.handleUnregister(client)

		case message := <-h.Broadcast:
			// Someone sent a message
			h.handleBroadcast(message)

		case <-h.roomCleanupTicker.C:
			// Periodic cleanup of inactive rooms
			h.cleanupInactiveRooms()
		}
	}
}

// cleanupInactiveRooms removes rooms that have been empty for too long
func (h *Hub) cleanupInactiveRooms() {
	h.mu.Lock()
	defer h.mu.Unlock()

	// In production, you might want to track room creation/last activity time
	// For now, we just clean up empty rooms
	emptyRooms := make([]string, 0)
	for roomID, room := range h.Rooms {
		room.mu.RLock()
		isEmpty := len(room.Clients) == 0
		room.mu.RUnlock()

		if isEmpty {
			emptyRooms = append(emptyRooms, roomID)
		}
	}

	// Delete empty rooms
	for _, roomID := range emptyRooms {
		room := h.Rooms[roomID]

		// Cancel any active timers
		room.mu.Lock()
		if room.TurnTimer != nil {
			room.TurnTimer()
			room.TurnTimer = nil
		}
		room.mu.Unlock()

		delete(h.Rooms, roomID)
		log.Printf("[HUB] Cleaned up empty room: %s", roomID)
	}

	if len(emptyRooms) > 0 {
		log.Printf("[HUB] Cleanup completed: removed %d empty rooms", len(emptyRooms))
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

	// Send full player roster to the newly joined client
	roomClients := room.GetClients()
	playerList := make([]map[string]interface{}, 0, len(roomClients))
	for _, c := range roomClients {
		playerList = append(playerList, map[string]interface{}{
			"id":          c.ID,
			"name":        c.Name,
			"avatar":      c.Avatar,
			"avatarStyle": c.AvatarStyle,
		})
	}

	rosterMessage := map[string]interface{}{
		"type":    "system",
		"action":  "player_list",
		"players": playerList,
	}

	if rosterBytes, err := json.Marshal(rosterMessage); err == nil {
		client.Send <- rosterBytes
	} else {
		log.Printf("[HUB] Error marshaling roster message: %v", err)
	}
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
			// Cancel any active timers before deleting room
			room.mu.Lock()
			if room.TurnTimer != nil {
				room.TurnTimer()
				room.TurnTimer = nil
			}
			room.mu.Unlock()

			delete(h.Rooms, client.RoomID)
			shouldDeleteRoom = true
			log.Printf("[HUB] Deleted empty room: %s", client.RoomID)
		}
	}

	// IMPORTANT: Unlock BEFORE broadcasting to avoid deadlock
	h.mu.Unlock()

	// Close the client's send channel safely
	// Check if channel is already closed to prevent panic
	select {
	case <-client.Send:
		// Channel already closed
	default:
		close(client.Send)
	}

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

// ===== WebRTC Signaling Methods =====

// relayWebRTCOffer sends actor's offer to all guessers
func (h *Hub) relayWebRTCOffer(room *Room, actorID string, sdp map[string]interface{}) {
	payload := map[string]interface{}{
		"type": MsgTypeWebRTCOffer,
		"sdp":  sdp,
		"from": actorID,
	}

	h.broadcastToRoomExcept(room.ID, actorID, payload)
	log.Printf("[HUB] Relayed broadcast offer from %s to room %s", actorID, room.ID)
}

func (h *Hub) relayWebRTCOfferTo(room *Room, actorID string, targetID string, sdp map[string]interface{}) {
	h.mu.RLock()
	target, exists := h.Clients[targetID]
	h.mu.RUnlock()

	if !exists {
		log.Printf("[HUB] Cannot relay offer: target %s not found", targetID)
		return
	}

	payload := map[string]interface{}{
		"type": MsgTypeWebRTCOffer,
		"sdp":  sdp,
		"from": actorID,
		"to":   targetID,
	}

	messageBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("[HUB] Error marshaling targeted offer: %v", err)
		return
	}

	select {
	case target.Send <- messageBytes:
		log.Printf("[HUB] Relayed targeted offer from %s to %s", actorID, targetID)
	default:
		log.Printf("[HUB] Could not send targeted offer to %s, channel full", targetID)
	}
}

// relayWebRTCAnswer sends guesser's answer to actor
func (h *Hub) relayWebRTCAnswer(room *Room, guesserID string, actorID string, sdp map[string]interface{}) {
	h.mu.RLock()
	actor, exists := h.Clients[actorID]
	h.mu.RUnlock()

	if !exists {
		log.Printf("[HUB] Cannot relay answer: actor %s not found", actorID)
		return
	}

	payload := map[string]interface{}{
		"type": MsgTypeWebRTCAnswer,
		"sdp":  sdp,
		"from": guesserID,
	}

	messageBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("[HUB] Error marshaling answer: %v", err)
		return
	}

	select {
	case actor.Send <- messageBytes:
		log.Printf("[HUB] Relayed WebRTC answer from %s to actor %s", guesserID, actorID)
	default:
		log.Printf("[HUB] Could not send answer to actor %s, channel full", actorID)
	}
}

// relayICECandidate sends ICE candidate to specific peer
func (h *Hub) relayICECandidate(room *Room, fromID string, toID string, candidate map[string]interface{}) {
	h.mu.RLock()
	targetClient, exists := h.Clients[toID]
	h.mu.RUnlock()

	if !exists {
		log.Printf("[HUB] Cannot relay ICE: client %s not found", toID)
		return
	}

	payload := map[string]interface{}{
		"type":      MsgTypeICECandidate,
		"candidate": candidate,
		"from":      fromID,
	}

	messageBytes, err := json.Marshal(payload)
	if err != nil {
		log.Printf("[HUB] Error marshaling ICE candidate: %v", err)
		return
	}

	select {
	case targetClient.Send <- messageBytes:
		log.Printf("[HUB] Relayed ICE candidate from %s to %s", fromID, toID)
	default:
		log.Printf("[HUB] Could not send ICE to %s, channel full", toID)
	}
}
