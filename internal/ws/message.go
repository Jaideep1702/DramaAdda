package ws

// Message represents a message that gets sent through the system
// This struct is used for internal communication between Hub and Clients
type Message struct {
	// Type indicates the kind of message
	// Examples: "chat", "join", "leave", "system", "game_state"
	Type string `json:"type"`

	// Payload is the actual message content (could be text, JSON, etc.)
	Payload []byte `json:"payload"`

	// RoomID identifies which room this message belongs to
	RoomID string `json:"room_id"`

	// SenderID is the ID of the client who sent this message
	SenderID string `json:"sender_id"`

	// SenderName is the display name of the sender
	SenderName string `json:"sender_name"`

	// Timestamp is Unix timestamp when the message was created
	Timestamp int64 `json:"timestamp"`
}

