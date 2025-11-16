package ws

import (
	"context"
	"log"
	"sync"
	"time"
)

// Room represents a game room where multiple clients can interact
// Think of it like a chat group or game lobby
type Room struct {
	// === Basic Room Info ===
	// ID is the unique identifier for this room (e.g., "room-abc-123")
	ID string

	// State tracks the current phase of the room
	// Possible values: "LOBBY", "STARTING", "PLAYING", "ROUND_END", "GAME_OVER"
	State string

	// Clients is a map of all connected clients in this room
	// Key: Client ID, Value: pointer to Client struct
	// Using a map allows O(1) lookup and deletion
	Clients map[string]*Client

	// Broadcast is a channel for sending messages to all clients in this room
	// Any message sent to this channel will be distributed to all room members
	Broadcast chan []byte

	// === Game State (Phase 2) ===
	// GameStarted indicates if a game is currently in progress
	GameStarted bool

	// CurrentRound tracks which round we're on (1, 2, 3, etc.)
	CurrentRound int

	// TotalRounds is the total number of rounds to play
	TotalRounds int

	// CurrentWord is the word/movie being acted out
	CurrentWord string

	// WordCategory indicates the category of the current word
	// Example: "title:movies|india|masala_action" or "phrase"
	WordCategory string

	// SelectedGenre is the genre selected by the actor (optional, null means random)
	SelectedGenre string

	// LastGenreSelections keeps track of the last movie served for each genre+difficulty combination
	LastGenreSelections map[string]string

	// GenreSelectionDone tracks if genre selection completed (prevents double-start)
	GenreSelectionDone bool

	// Difficulty level for word selection ("easy", "medium", "hard")
	Difficulty string

	// ActorID is the ID of the client currently acting
	ActorID string

	// TurnOrder defines the order in which players act
	TurnOrder []string

	// CurrentTurnIndex tracks position in TurnOrder
	CurrentTurnIndex int

	// TurnStartTime records when the current turn started
	TurnStartTime time.Time

	// TurnDuration is how long each turn lasts (in seconds)
	TurnDuration int

	// TurnTimer is the context cancel function for the current turn timer
	TurnTimer context.CancelFunc

	// CorrectGuessers tracks who guessed correctly this round
	CorrectGuessers map[string]bool

	// GuessOrder tracks the order in which players guessed correctly (for bonus scoring)
	GuessOrder []string

	// WrongAttempts tracks number of wrong guesses per player this round
	WrongAttempts map[string]int

	// MaxAttempts is the maximum number of wrong attempts allowed per player
	MaxAttempts int

	// Scores tracks each player's score (ClientID -> Score)
	Scores map[string]int

	// PlayersReady tracks who has clicked "ready" (for game start)
	PlayersReady map[string]bool

	// HostID is the ID of the room host (first player who joined)
	HostID string

	// === WebRTC Video State ===
	// VideoModeEnabled indicates if the actor is using video instead of drawing
	VideoModeEnabled bool

	// VideoModeStartTime tracks when video mode was enabled
	VideoModeStartTime time.Time

	// PeerConnections tracks which guessers have established P2P with actor
	PeerConnections map[string]bool // guesserID -> connected

	// GameMode determines what acting methods are available ("canvas", "video", "both")
	GameMode string

	// mu protects concurrent access to all room fields
	// When adding/removing clients or updating game state, we need to lock
	mu sync.RWMutex
}

// NewRoom creates and initializes a new Room with the given ID
func NewRoom(id string) *Room {
	log.Printf("[ROOM] Creating new room: %s", id)

	return &Room{
		// Basic fields
		ID:        id,
		State:     "LOBBY", // New rooms start in LOBBY state
		Clients:   make(map[string]*Client),
		Broadcast: make(chan []byte, 256), // Buffered channel to prevent blocking

		// Game state initialization
		GameStarted:         false,
		CurrentRound:        0,
		TotalRounds:         0,  // Will be set when game starts
		TurnDuration:        60, // Default: 60 seconds per turn
		Difficulty:          "easy",
		TurnOrder:           make([]string, 0),
		CurrentTurnIndex:    0,
		CorrectGuessers:     make(map[string]bool),
		GuessOrder:          make([]string, 0),
		WrongAttempts:       make(map[string]int),
		MaxAttempts:         3, // Default: 3 wrong attempts allowed
		Scores:              make(map[string]int),
		PlayersReady:        make(map[string]bool),
		HostID:              "", // Will be set when first player joins
		LastGenreSelections: make(map[string]string),

		// WebRTC state
		VideoModeEnabled: false,
		PeerConnections:  make(map[string]bool),
		GameMode:         "both", // Default: allow both video and canvas
	}
}

// AddClient adds a new client to this room
// This is called when a player joins the room
func (r *Room) AddClient(client *Client) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.Clients[client.ID] = client

	// Set first player as host
	if r.HostID == "" {
		r.HostID = client.ID
		log.Printf("[ROOM %s] Client %s (%s) is now the HOST", r.ID, client.ID, client.Name)
	}

	// Initialize score for new player
	r.Scores[client.ID] = 0

	log.Printf("[ROOM %s] Client %s (%s) joined. Total clients: %d",
		r.ID, client.ID, client.Name, len(r.Clients))
}

// RemoveClient removes a client from this room
// This is called when a player disconnects or leaves
func (r *Room) RemoveClient(client *Client) {
	r.mu.Lock()
	defer r.mu.Unlock()

	delete(r.Clients, client.ID)

	// Reset ready state when player leaves
	delete(r.PlayersReady, client.ID)

	// Remove from scores if game not started
	if !r.GameStarted {
		delete(r.Scores, client.ID)
	}

	// If the host leaves, assign new host
	if r.HostID == client.ID && len(r.Clients) > 0 {
		// Assign first remaining client as new host
		for clientID := range r.Clients {
			r.HostID = clientID
			log.Printf("[ROOM %s] Client %s is now the new HOST", r.ID, clientID)
			break
		}
	}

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

// ===== Game-Specific Methods (Phase 2) =====

// IsHost checks if a client is the room host
func (r *Room) IsHost(clientID string) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.HostID == clientID
}

// GetHostID returns the host's client ID
func (r *Room) GetHostID() string {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.HostID
}

// IsPlayerReady checks if a player has marked themselves as ready
func (r *Room) IsPlayerReady(clientID string) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.PlayersReady[clientID]
}

// SetPlayerReady marks a player as ready/not ready
func (r *Room) SetPlayerReady(clientID string, ready bool) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.PlayersReady[clientID] = ready
	log.Printf("[ROOM %s] Player %s ready status: %v", r.ID, clientID, ready)
}

// AreAllPlayersReady checks if all players are ready
func (r *Room) AreAllPlayersReady() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	if len(r.Clients) < 2 {
		return false // Need at least 2 players
	}

	for clientID := range r.Clients {
		if !r.PlayersReady[clientID] {
			return false
		}
	}

	return true
}

// GetScore returns a player's score
func (r *Room) GetScore(clientID string) int {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.Scores[clientID]
}

// AddScore adds points to a player's score
func (r *Room) AddScore(clientID string, points int) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.Scores[clientID] += points
	log.Printf("[ROOM %s] Player %s earned %d points. Total: %d",
		r.ID, clientID, points, r.Scores[clientID])
}

// addScoreUnsafe adds points WITHOUT locking (internal use only when lock is already held)
func (r *Room) addScoreUnsafe(clientID string, points int) {
	r.Scores[clientID] += points
	log.Printf("[ROOM %s] Player %s earned %d points. Total: %d",
		r.ID, clientID, points, r.Scores[clientID])
}

// GetLeaderboard returns scores sorted by points (descending)
func (r *Room) GetLeaderboard() []map[string]interface{} {
	r.mu.RLock()
	defer r.mu.RUnlock()

	leaderboard := make([]map[string]interface{}, 0)

	for clientID, score := range r.Scores {
		client, exists := r.Clients[clientID]
		if exists {
			leaderboard = append(leaderboard, map[string]interface{}{
				"id":          clientID,
				"name":        client.Name,
				"score":       score,
				"avatar":      client.Avatar,
				"avatarStyle": client.AvatarStyle,
			})
		}
	}

	// Sort by score (descending) - simple bubble sort for now
	for i := 0; i < len(leaderboard); i++ {
		for j := i + 1; j < len(leaderboard); j++ {
			if leaderboard[i]["score"].(int) < leaderboard[j]["score"].(int) {
				leaderboard[i], leaderboard[j] = leaderboard[j], leaderboard[i]
			}
		}
	}

	return leaderboard
}

// IsActing checks if a client is currently the actor
func (r *Room) IsActing(clientID string) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.ActorID == clientID
}

// HasGuessedCorrectly checks if a player has guessed correctly this round
func (r *Room) HasGuessedCorrectly(clientID string) bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.CorrectGuessers[clientID]
}

// hasGuessedCorrectlyUnsafe checks if a player has guessed correctly WITHOUT locking (internal use only)
func (r *Room) hasGuessedCorrectlyUnsafe(clientID string) bool {
	return r.CorrectGuessers[clientID]
}

// MarkCorrectGuess marks a player as having guessed correctly
func (r *Room) MarkCorrectGuess(clientID string) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.CorrectGuessers[clientID] = true
	log.Printf("[ROOM %s] Player %s guessed correctly!", r.ID, clientID)
}

// markCorrectGuessUnsafe marks a player as having guessed correctly WITHOUT locking (internal use only)
func (r *Room) markCorrectGuessUnsafe(clientID string) {
	r.CorrectGuessers[clientID] = true
	r.GuessOrder = append(r.GuessOrder, clientID) // Track order for bonus points
	log.Printf("[ROOM %s] Player %s guessed correctly (position: %d)", r.ID, clientID, len(r.GuessOrder))
}

// ResetCorrectGuessers clears the correct guessers for a new round
func (r *Room) ResetCorrectGuessers() {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.CorrectGuessers = make(map[string]bool)
}

// resetCorrectGuessersUnsafe resets correct guessers WITHOUT locking (internal use only)
func (r *Room) resetCorrectGuessersUnsafe() {
	r.CorrectGuessers = make(map[string]bool)
	r.GuessOrder = make([]string, 0)
	r.WrongAttempts = make(map[string]int)
}

// GetWrongAttempts returns the number of wrong attempts for a player
func (r *Room) GetWrongAttempts(clientID string) int {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.WrongAttempts[clientID]
}

// getRemainingAttempts returns the remaining attempts for a player (without lock)
func (r *Room) getRemainingAttemptsUnsafe(clientID string) int {
	return r.MaxAttempts - r.WrongAttempts[clientID]
}

// GetTimeRemaining returns seconds remaining in current turn
func (r *Room) GetTimeRemaining() int {
	r.mu.RLock()
	defer r.mu.RUnlock()

	if r.TurnStartTime.IsZero() {
		return 0
	}

	elapsed := int(time.Since(r.TurnStartTime).Seconds())
	remaining := r.TurnDuration - elapsed

	if remaining < 0 {
		return 0
	}

	return remaining
}

// ===== WebRTC Video Mode Methods =====

// SetVideoMode enables/disables video mode for the current turn
func (r *Room) SetVideoMode(enabled bool) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.VideoModeEnabled = enabled
	if enabled {
		r.VideoModeStartTime = time.Now()
		log.Printf("[ROOM %s] Video mode ENABLED", r.ID)
	} else {
		log.Printf("[ROOM %s] Video mode DISABLED", r.ID)
	}
}

// IsVideoModeEnabled returns whether video mode is active
func (r *Room) IsVideoModeEnabled() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()

	return r.VideoModeEnabled
}

// SetPeerConnected marks a guesser as connected to actor via P2P
func (r *Room) SetPeerConnected(guesserID string, connected bool) {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.PeerConnections[guesserID] = connected
	log.Printf("[ROOM %s] Peer %s connection: %v", r.ID, guesserID, connected)
}

// GetConnectedPeersCount returns the number of guessers connected via P2P
func (r *Room) GetConnectedPeersCount() int {
	r.mu.RLock()
	defer r.mu.RUnlock()

	count := 0
	for _, connected := range r.PeerConnections {
		if connected {
			count++
		}
	}
	return count
}

// ResetVideoMode resets video mode state for a new turn
func (r *Room) ResetVideoMode() {
	r.mu.Lock()
	defer r.mu.Unlock()

	r.VideoModeEnabled = false
	r.VideoModeStartTime = time.Time{}
	r.PeerConnections = make(map[string]bool)
	log.Printf("[ROOM %s] Video mode state reset", r.ID)
}
