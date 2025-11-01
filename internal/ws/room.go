package ws

import (
	"log"
	"sync"
)

// Room represents a game room where multiple clients can interact
// Think of it like a chat group or game lobby
type Room struct {
	// ID is the unique identifier for this room (e.g., "room-abc-123")
	ID string

	// State tracks the current phase of the room
	// Possible values: "CREATED", "LOBBY", "READY", "PLAYING", "FINISHED"
	State string

	// Clients is a map of all connected clients in this room
	// Key: Client ID, Value: pointer to Client struct
	// Using a map allows O(1) lookup and deletion
	Clients map[string]*Client

	// Broadcast is a channel for sending messages to all clients in this room
	// Any message sent to this channel will be distributed to all room members
	Broadcast chan []byte

	// mu protects concurrent access to the Clients map
	// When adding/removing clients, we need to lock to prevent race conditions
	mu sync.RWMutex
}

// NewRoom creates and initializes a new Room with the given ID
func NewRoom(id string) *Room {
	log.Printf("[ROOM] Creating new room: %s", id)

	return &Room{
		ID:        id,
		State:     "CREATED", // New rooms start in CREATED state
		Clients:   make(map[string]*Client),
		Broadcast: make(chan []byte, 256), // Buffered channel to prevent blocking
	}
}

// AddClient adds a new client to this room
// This is called when a player joins the room
func (r *Room) AddClient(client *Client) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.Clients[client.ID] = client
	log.Printf("[ROOM %s] Client %s (%s) joined. Total clients: %d",
		r.ID, client.ID, client.Name, len(r.Clients))
}

// RemoveClient removes a client from this room
// This is called when a player disconnects or leaves
func (r *Room) RemoveClient(client *Client) {
	r.mu.Lock()
	defer r.mu.Unlock()

	delete(r.Clients, client.ID)
	log.Printf("[ROOM %s] Client %s (%s) left. Remaining clients: %d",
		r.ID, client.ID, client.Name, len(r.Clients))
}

// GetClientCount returns the number of clients currently in the room
// Thread-safe read operation
func (r *Room) GetClientCount() int {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return len(r.Clients)
}

// GetClients returns a slice of all clients in the room
// Returns a copy to prevent external modification
func (r *Room) GetClients() []*Client {
	r.mu.RLock()
	defer r.mu.RUnlock()

	clients := make([]*Client, 0, len(r.Clients))
	for _, client := range r.Clients {
		clients = append(clients, client)
	}

	return clients
}

// IsEmpty checks if the room has no clients
func (r *Room) IsEmpty() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return len(r.Clients) == 0
}

// SetState updates the room's state
// This will be used later for game state transitions (LOBBY -> PLAYING -> FINISHED)
func (r *Room) SetState(state string) {
	r.mu.Lock()
	defer r.mu.Unlock()

	log.Printf("[ROOM %s] State changed: %s -> %s", r.ID, r.State, state)
	r.State = state
}

// GetState returns the current room state in a thread-safe manner
func (r *Room) GetState() string {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.State
}
