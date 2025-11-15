package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"damsharas.com/backend/internal/game"
	"damsharas.com/backend/internal/ws"
	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

var (
	// WebSocket upgrader configuration
	upgrader = websocket.Upgrader{
		ReadBufferSize:  1024,
		WriteBufferSize: 1024,
		// CheckOrigin will be set based on environment
		CheckOrigin: func(r *http.Request) bool {
			// In production, this will be restricted by CORS middleware
			return true
		},
	}

	// Global hub instance
	hub *ws.Hub
)

func main() {
	// Set Gin mode based on environment
	if os.Getenv("GIN_MODE") != "debug" {
		gin.SetMode(gin.ReleaseMode)
	}

	// Load word database
	wordDBPath := getEnv("WORD_DB_PATH", "./data/words.json")
	if err := game.LoadWordDatabase(wordDBPath); err != nil {
		log.Fatalf("[SERVER] Failed to load word database: %v", err)
	}
	log.Printf("[SERVER] Loaded word database with %d words", game.GetWordCount())

	// Initialize the Hub
	hub = ws.NewHub()

	// Start the Hub's main loop in a goroutine
	go hub.Run()

	// Create Gin router
	router := gin.New()
	
	// Add recovery middleware
	router.Use(gin.Recovery())
	
	// Add custom logger
	router.Use(gin.LoggerWithFormatter(func(param gin.LogFormatterParams) string {
		return ""
	}))

	// Configure CORS for production
	corsConfig := cors.Config{
		AllowOrigins: getAllowedOrigins(),
		AllowMethods: []string{"GET", "POST", "OPTIONS"},
		AllowHeaders: []string{"Origin", "Content-Type", "Accept"},
		ExposeHeaders: []string{"Content-Length"},
		AllowCredentials: true,
		MaxAge: 12 * time.Hour,
	}
	router.Use(cors.New(corsConfig))

	// Health check endpoint
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{
			"status":  "healthy",
			"clients": hub.GetClientCount(),
			"rooms":   hub.GetRoomCount(),
		})
	})

	// WebSocket endpoint
	router.GET("/ws", handleWebSocket)

	// Get port from environment or use default
	port := getEnv("PORT", "8080")
	if port[0] != ':' {
		port = ":" + port
	}

	// Create HTTP server
	srv := &http.Server{
		Addr:         port,
		Handler:      router,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	// Start server in a goroutine
	go func() {
		log.Printf("[SERVER] Starting DramaAdda server on %s", port)
		log.Printf("[SERVER] WebSocket endpoint: ws://localhost%s/ws", port)
		log.Printf("[SERVER] Health check: http://localhost%s/health", port)
		
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[SERVER] Failed to start server: %v", err)
		}
	}()

	// Wait for interrupt signal for graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("[SERVER] Shutting down server...")

	// Create shutdown context with timeout
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	// Shutdown hub first
	hub.Shutdown()

	// Shutdown HTTP server
	if err := srv.Shutdown(ctx); err != nil {
		log.Printf("[SERVER] Server forced to shutdown: %v", err)
	}

	log.Println("[SERVER] Server exited properly")
}

// getEnv retrieves environment variable or returns default value
func getEnv(key, defaultValue string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return defaultValue
}

// getAllowedOrigins returns the list of allowed CORS origins
func getAllowedOrigins() []string {
	// Default origins for development
	origins := []string{
		"http://localhost:3000",
		"http://localhost:5173",
	}

	// Add production origins from environment
	if frontendURL := os.Getenv("FRONTEND_URL"); frontendURL != "" {
		origins = append(origins, frontendURL)
	}

	// Add additional origins from comma-separated list
	if additionalOrigins := os.Getenv("ALLOWED_ORIGINS"); additionalOrigins != "" {
		// Parse comma-separated origins
		// For simplicity, we'll just add it as-is
		origins = append(origins, additionalOrigins)
	}

	log.Printf("[SERVER] Allowed CORS origins: %v", origins)
	return origins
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

