package main

import (
	"log"
	"net/http"

	"damsharas.com/backend/internal/game"
	"damsharas.com/backend/internal/ws"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

var (
	// WebSocket upgrader configuration
	upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		// Allow all origins for now (in production, restrict this!)
		CheckOrigin: func(r *http.Request) bool {
			return true
		},
	}

	// Global hub instance
	hub *ws.Hub
)

func main() {
	// Load word database
	if err := game.LoadWordDatabase("./data/words.json"); err != nil {
		log.Fatalf("[SERVER] Failed to load word database: %v", err)
	}
	log.Printf("[SERVER] Loaded word database with %d words", game.GetWordCount())

	// Initialize the Hub
	hub = ws.NewHub()

	// Start the Hub's main loop in a goroutine
	go hub.Run()

	// Create Gin router
	router := gin.Default()

	// Serve static files (HTML, CSS, JS)
	router.Static("/static", "./static")
	
	// Redirect root to static index.html
	router.GET("/", func(c *gin.Context) {
		c.Redirect(http.StatusMovedPermanently, "/static/index.html")
	})

	// WebSocket endpoint
	router.GET("/ws", handleWebSocket)

	// Health check endpoint
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "ok",
			"clients": hub.GetClientCount(),
			"rooms":   hub.GetRoomCount(),
		})
	})

	// Start server
	port := ":8080"
	log.Printf("[SERVER] Starting DamSharas server on http://localhost%s", port)
	log.Printf("[SERVER] WebSocket endpoint: ws://localhost%s/ws", port)
	log.Printf("[SERVER] Health check: http://localhost%s/health", port)
	
	if err := router.Run(port); err != nil {
		log.Fatalf("[SERVER] Failed to start server: %v", err)
	}
}

// handleWebSocket upgrades HTTP connection to WebSocket
func handleWebSocket(c *gin.Context) {
	// Get query parameters
	roomID := c.Query("room")
	name := c.Query("name")
	avatar := c.Query("avatar")
	avatarStyle := c.Query("avatarStyle")

	// Validate parameters
	if roomID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "room parameter is required"})
		return
	}
	if name == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "name parameter is required"})
		return
	}

	// Set default avatar values if not provided
	if avatar == "" {
		avatar = "happy"
	}
	if avatarStyle == "" {
		avatarStyle = "Human"
	}

	// Upgrade HTTP connection to WebSocket
	conn, err := upgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		log.Printf("[WEBSOCKET] Failed to upgrade connection: %v", err)
		return
	}

	// Generate unique client ID
	clientID := uuid.New().String()

	// Create new client with avatar information
	client := ws.NewClientWithAvatar(clientID, name, roomID, avatar, avatarStyle, conn, hub)

	log.Printf("[WEBSOCKET] New connection: Client=%s, Name=%s, Room=%s, Avatar=%s, Style=%s",
		clientID, name, roomID, avatar, avatarStyle)

	// Start client's reader and writer goroutines FIRST
	// This ensures they're ready to receive messages before registration
	go client.WritePump()
	go client.ReadPump()

	// Register client with hub (this will broadcast join message)
	hub.Register <- client
}

