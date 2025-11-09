package ws

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"time"

	"damsharas.com/backend/internal/game"
)

// StartGame initializes the game for a room
func (h *Hub) StartGame(room *Room) {
	log.Printf("[GAME] StartGame called for room %s", room.ID)

	room.mu.Lock()
	log.Printf("[GAME] Acquired lock for room %s", room.ID)

	if room.GameStarted {
		room.mu.Unlock()
		log.Printf("[GAME] Game already started in room %s", room.ID)
		return
	}

	// Need at least 2 players
	clientCount := len(room.Clients)
	log.Printf("[GAME] Room %s has %d clients", room.ID, clientCount)

	if clientCount < 2 {
		room.mu.Unlock()
		log.Printf("[GAME] Not enough players in room %s (need 2, have %d)", room.ID, clientCount)
		h.broadcastToRoom(room.ID, map[string]interface{}{
			"type":    MsgTypeSystem,
			"message": "Need at least 2 players to start the game",
		})
		return
	}

	// Initialize game state
	room.GameStarted = true
	room.State = StateStarting
	room.CurrentRound = 0
	room.TotalRounds = len(room.Clients) // Each player gets one turn
	room.CurrentTurnIndex = 0
	room.resetCorrectGuessersUnsafe() // Use unsafe version since we already hold the lock

	log.Printf("[GAME] Initialized game state for room %s", room.ID)

	// Set turn order (all client IDs)
	room.TurnOrder = make([]string, 0, len(room.Clients))
	for clientID := range room.Clients {
		room.TurnOrder = append(room.TurnOrder, clientID)
		room.Scores[clientID] = 0 // Reset scores
	}

	log.Printf("[GAME] Starting game in room %s with %d players", room.ID, len(room.Clients))

	room.mu.Unlock()
	log.Printf("[GAME] Released lock for room %s", room.ID)

	// Broadcast game start
	log.Printf("[GAME] Broadcasting game start for room %s", room.ID)
	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":         MsgTypeGame,
		"action":       ActionStartGame,
		"message":      "Game is starting!",
		"total_rounds": room.TotalRounds,
		"players":      len(room.Clients),
	})

	// Start first round after a delay (non-blocking)
	log.Printf("[GAME] Spawning goroutine for first round in room %s", room.ID)
	go func() {
		log.Printf("[GAME] Goroutine: Waiting 2 seconds before starting round in room %s", room.ID)
		time.Sleep(2 * time.Second)
		log.Printf("[GAME] Goroutine: Starting next round for room %s", room.ID)
		h.StartNextRound(room)
	}()
	log.Printf("[GAME] StartGame completed for room %s", room.ID)
}

// StartNextRound starts the next round in the game
func (h *Hub) StartNextRound(room *Room) {
	log.Printf("[GAME] StartNextRound called for room %s", room.ID)

	room.mu.Lock()

	log.Printf("[GAME] Room %s: CurrentRound=%d, TotalRounds=%d", room.ID, room.CurrentRound, room.TotalRounds)

	// Check if game is over
	if room.CurrentRound >= room.TotalRounds {
		log.Printf("[GAME] Game is over in room %s (CurrentRound=%d >= TotalRounds=%d)",
			room.ID, room.CurrentRound, room.TotalRounds)
		room.mu.Unlock()
		h.EndGame(room)
		return
	}

	// Increment round
	room.CurrentRound++
	room.State = StatePlaying
	room.resetCorrectGuessersUnsafe() // Use unsafe version since we already hold the lock

	log.Printf("[GAME] Starting Round %d/%d in room %s", room.CurrentRound, room.TotalRounds, room.ID)

	// Get current actor
	if room.CurrentTurnIndex >= len(room.TurnOrder) {
		room.CurrentTurnIndex = 0
	}

	actorID := room.TurnOrder[room.CurrentTurnIndex]
	room.ActorID = actorID

	// Get actor name
	actorName := "Unknown"
	if client, exists := room.Clients[actorID]; exists {
		actorName = client.Name
	}

	currentRound := room.CurrentRound
	totalRounds := room.TotalRounds
	
	// Reset genre selection flag for this round
	room.GenreSelectionDone = false

	room.mu.Unlock()

	// Broadcast turn start first (so all players know the round started)
	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":         MsgTypeTurnStart,
		"round":        currentRound,
		"total_rounds": totalRounds,
		"actor_id":     actorID,
		"actor_name":   actorName,
		"category":     "selecting", // Temporary category during selection
		"duration":     60,
	})

	// Send genre list to actor for selection
	log.Printf("[GAME] Sending genre list to actor %s", actorName)

	actorClient, exists := h.GetClient(actorID)
	if exists {
		genres := game.GetAvailableGenres()
		genreListMessage, _ := json.Marshal(map[string]interface{}{
			"type":   MsgTypeGenreList,
			"genres": genres,
		})
		actorClient.Send <- genreListMessage
	}

	// Wait for genre selection with timeout (10 seconds)
	// Genre will be selected via HandleGenreSelection
	go func() {
		time.Sleep(10 * time.Second)
		
		room.mu.Lock()
		alreadyStarted := room.GenreSelectionDone
		selectedGenre := room.SelectedGenre
		room.mu.Unlock()

		// Only start if not already started by HandleGenreSelection
		if !alreadyStarted {
			// If no genre selected, choose randomly
			if selectedGenre == "" {
				log.Printf("[GAME] No genre selected, choosing randomly")
			}

			// Continue with word selection
			h.StartRoundWithWord(room)
		} else {
			log.Printf("[GAME] Word selection already triggered by genre selection")
		}
	}()
}

// HandleGenreSelection handles genre selection from the actor
func (h *Hub) HandleGenreSelection(room *Room, clientID string, genre string) {
	log.Printf("[GAME] HandleGenreSelection called - Room: %s, Genre: %s", room.ID, genre)

	room.mu.Lock()

	// Only the current actor can select genre
	if room.ActorID != clientID {
		log.Printf("[GAME] Genre selection rejected - player is not the actor")
		room.mu.Unlock()
		return
	}

	// Validate genre
	genres := game.GetAvailableGenres()
	validGenre := false
	for _, g := range genres {
		if genre == g {
			validGenre = true
			break
		}
	}

	if !validGenre && genre != "" {
		log.Printf("[GAME] Invalid genre selected: %s", genre)
		room.mu.Unlock()
		return
	}

	room.SelectedGenre = genre
	log.Printf("[GAME] Genre selected: %s (or random if empty)", genre)
	
	// Mark as done to prevent timeout from triggering again
	room.GenreSelectionDone = true
	
	room.mu.Unlock()

	// Immediately proceed to word selection (don't wait for timeout)
	go func() {
		time.Sleep(500 * time.Millisecond) // Small delay for UI feedback
		h.StartRoundWithWord(room)
	}()
}

// StartRoundWithWord continues the round with word selection
func (h *Hub) StartRoundWithWord(room *Room) {
	log.Printf("[GAME] StartRoundWithWord called for room %s", room.ID)

	room.mu.Lock()
	actorID := room.ActorID
	selectedGenre := room.SelectedGenre

	// Get actor name
	actorName := "Unknown"
	if client, exists := room.Clients[actorID]; exists {
		actorName = client.Name
	}

	// Get word based on genre selection
	var word, category string
	var err error

	if selectedGenre != "" {
		// Get movie from selected genre
		word, err = game.GetRandomMovieByGenre(selectedGenre, room.Difficulty)
		category = "movie:" + selectedGenre
		if err != nil {
			log.Printf("[GAME] Error getting movie for genre %s: %v", selectedGenre, err)
			// Fallback to random
			word, category, err = game.GetRandomWordAny(room.Difficulty)
			if err != nil {
				word = "Titanic"
				category = "movie"
			}
		}
	} else {
		// Get random word
		word, category, err = game.GetRandomWordAny(room.Difficulty)
		if err != nil {
			log.Printf("[GAME] Error getting word: %v", err)
			word = "Titanic"
			category = "movie"
		}
	}

	room.CurrentWord = word
	room.WordCategory = category
	room.TurnStartTime = time.Now()
	room.SelectedGenre = "" // Reset for next round

	log.Printf("[GAME] Round %d/%d word selected in room %s. Actor: %s, Word: %s, Category: %s",
		room.CurrentRound, room.TotalRounds, room.ID, actorName, word, category)

	room.mu.Unlock()

	// Send word to actor only
	actorClient, exists := h.GetClient(actorID)
	if exists {
		wordMessage, _ := json.Marshal(map[string]interface{}{
			"type":     MsgTypeWord,
			"word":     word,
			"category": category,
			"duration": room.TurnDuration,
		})
		actorClient.Send <- wordMessage
	}

	// Broadcast turn start to everyone (without the word)
	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":         MsgTypeTurnStart,
		"round":        room.CurrentRound,
		"total_rounds": room.TotalRounds,
		"actor_id":     actorID,
		"actor_name":   actorName,
		"category":     category,
		"duration":     room.TurnDuration,
	})

	// Start turn timer
	h.StartTurnTimer(room)
}

// Old StartNextRound implementation (kept for compatibility but modified)
func (h *Hub) OldStartNextRound(room *Room) {
	log.Printf("[GAME] OldStartNextRound called for room %s", room.ID)

	room.mu.Lock()

	log.Printf("[GAME] Room %s: CurrentRound=%d, TotalRounds=%d", room.ID, room.CurrentRound, room.TotalRounds)

	// Check if game is over
	if room.CurrentRound >= room.TotalRounds {
		log.Printf("[GAME] Game is over in room %s (CurrentRound=%d >= TotalRounds=%d)",
			room.ID, room.CurrentRound, room.TotalRounds)
		room.mu.Unlock()
		h.EndGame(room)
		return
	}

	// Increment round
	room.CurrentRound++
	room.State = StatePlaying
	room.resetCorrectGuessersUnsafe() // Use unsafe version since we already hold the lock

	log.Printf("[GAME] Starting Round %d/%d in room %s", room.CurrentRound, room.TotalRounds, room.ID)

	// Get current actor
	if room.CurrentTurnIndex >= len(room.TurnOrder) {
		room.CurrentTurnIndex = 0
	}

	actorID := room.TurnOrder[room.CurrentTurnIndex]
	room.ActorID = actorID

	// Get actor name
	actorName := "Unknown"
	if client, exists := room.Clients[actorID]; exists {
		actorName = client.Name
	}

	// Get random word
	word, category, err := game.GetRandomWordAny(room.Difficulty)
	if err != nil {
		log.Printf("[GAME] Error getting word: %v", err)
		word = "Titanic" // Fallback
		category = "movie"
	}

	room.CurrentWord = word
	room.WordCategory = category
	room.TurnStartTime = time.Now()

	log.Printf("[GAME] Round %d/%d started in room %s. Actor: %s, Word: %s",
		room.CurrentRound, room.TotalRounds, room.ID, actorName, word)

	room.mu.Unlock()

	// Send word to actor only
	actorClient, exists := h.GetClient(actorID)
	if exists {
		wordMessage, _ := json.Marshal(map[string]interface{}{
			"type":     MsgTypeWord,
			"word":     word,
			"category": category,
			"duration": room.TurnDuration,
		})
		actorClient.Send <- wordMessage
	}

	// Broadcast turn start to everyone
	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":         MsgTypeTurnStart,
		"round":        room.CurrentRound,
		"total_rounds": room.TotalRounds,
		"actor_id":     actorID,
		"actor_name":   actorName,
		"category":     category,
		"duration":     room.TurnDuration,
	})

	// Start turn timer
	h.StartTurnTimer(room)
}

// StartTurnTimer starts countdown for current turn
func (h *Hub) StartTurnTimer(room *Room) {
	ctx, cancel := context.WithCancel(context.Background())

	room.mu.Lock()
	// Cancel previous timer if exists
	if room.TurnTimer != nil {
		room.TurnTimer()
	}
	room.TurnTimer = cancel
	duration := room.TurnDuration
	room.mu.Unlock()

	go func() {
		ticker := time.NewTicker(1 * time.Second)
		defer ticker.Stop()

		secondsLeft := duration

		for {
			select {
			case <-ctx.Done():
				// Timer cancelled
				return

			case <-ticker.C:
				secondsLeft--

				// Get current word for hint generation
				room.mu.RLock()
				currentWord := room.CurrentWord
				room.mu.RUnlock()

				// Calculate seconds elapsed
				secondsElapsed := duration - secondsLeft

				// Generate progressive hint
				hint := game.GenerateHint(currentWord, secondsElapsed, duration)

				// Broadcast time remaining with hint
				h.broadcastToRoom(room.ID, map[string]interface{}{
					"type":         MsgTypeTimer,
					"seconds_left": secondsLeft,
					"hint":         hint,
				})

				if secondsLeft <= 0 {
					// Time's up!
					log.Printf("[GAME] Turn timer expired in room %s", room.ID)
					h.EndTurn(room, "timeout")
					return
				}
			}
		}
	}()
}

// EndTurn ends the current turn
func (h *Hub) EndTurn(room *Room, reason string) {
	log.Printf("[GAME] ===== EndTurn called for room %s, reason: %s =====", room.ID, reason)
	log.Printf("[GAME] Attempting to acquire lock...")

	room.mu.Lock()
	log.Printf("[GAME] Lock acquired successfully")

	// Cancel timer (might already be cancelled by HandleGuess)
	if room.TurnTimer != nil {
		log.Printf("[GAME] Cancelling timer...")
		room.TurnTimer()
		room.TurnTimer = nil
		log.Printf("[GAME] Timer cancelled in EndTurn")
	} else {
		log.Printf("[GAME] Timer already nil, skipping cancellation")
	}

	log.Printf("[GAME] Getting current word and actor info...")
	currentWord := room.CurrentWord
	actorID := room.ActorID
	actorName := "Unknown"
	if client, exists := room.Clients[actorID]; exists {
		actorName = client.Name
	}
	log.Printf("[GAME] Current word: %s, Actor: %s", currentWord, actorName)

	log.Printf("[GAME] Calculating points...")
	// Calculate points
	correctGuessers := make([]string, 0)
	for clientID, correct := range room.CorrectGuessers {
		if correct {
			correctGuessers = append(correctGuessers, clientID)
		}
	}
	log.Printf("[GAME] Found %d correct guessers", len(correctGuessers))

	log.Printf("[GAME] Found %d correct guessers", len(correctGuessers))

	log.Printf("[GAME] Awarding points...")
	// Award points with early guess bonus
	if len(correctGuessers) > 0 {
		// Actor gets points for each correct guess
		room.addScoreUnsafe(actorID, len(correctGuessers)*5)
		log.Printf("[GAME] Actor %s got %d points", actorID, len(correctGuessers)*5)

		// Each correct guesser gets points based on when they guessed
		// Use GuessOrder for accurate ordering
		for i, clientID := range room.GuessOrder {
			basePoints := 10
			bonusPoints := 0

			// Early guess bonus: 1st = +5, 2nd = +3, 3rd = +1
			if i == 0 {
				bonusPoints = 5 // First to guess
			} else if i == 1 {
				bonusPoints = 3 // Second to guess
			} else if i == 2 {
				bonusPoints = 1 // Third to guess
			}

			totalPoints := basePoints + bonusPoints
			room.addScoreUnsafe(clientID, totalPoints)

			if bonusPoints > 0 {
				log.Printf("[GAME] Player %s earned %d points (%d base + %d early bonus)",
					clientID, totalPoints, basePoints, bonusPoints)
			}
		}
		log.Printf("[GAME] Points awarded successfully")
	} else {
		log.Printf("[GAME] No correct guessers, no points to award")
	}

	log.Printf("[GAME] Moving to next turn...")
	// Move to next turn
	room.CurrentTurnIndex++
	room.State = StateRoundEnd

	log.Printf("[GAME] Turn ended in room %s. Reason: %s, Correct guesses: %d",
		room.ID, reason, len(correctGuessers))

	log.Printf("[GAME] Releasing lock...")
	room.mu.Unlock()
	log.Printf("[GAME] Lock released")

	log.Printf("[GAME] Building guessers info...")

	// Broadcast turn end
	guessersInfo := make([]map[string]interface{}, 0)
	for i, clientID := range room.GuessOrder {
		if client, exists := room.Clients[clientID]; exists {
			// Calculate points for this guesser
			basePoints := 10
			bonusPoints := 0
			if i == 0 {
				bonusPoints = 5
			} else if i == 1 {
				bonusPoints = 3
			} else if i == 2 {
				bonusPoints = 1
			}

			guessersInfo = append(guessersInfo, map[string]interface{}{
				"client_id":    clientID,
				"name":         client.Name,
				"rank":         i + 1,
				"points":       basePoints + bonusPoints,
				"bonus_points": bonusPoints,
			})
		}
	}

	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":             MsgTypeTurnEnd,
		"reason":           reason,
		"word":             currentWord,
		"actor_id":         actorID,
		"actor_name":       actorName,
		"correct_guessers": guessersInfo,
		"leaderboard":      room.GetLeaderboard(),
	})

	log.Printf("[GAME] Broadcasted turn_end message with leaderboard (len=%d) to room %s",
		len(room.GetLeaderboard()), room.ID)

	// Start next round after delay (non-blocking)
	go func() {
		log.Printf("[GAME] Waiting 5 seconds before starting next round in room %s", room.ID)
		time.Sleep(5 * time.Second)
		log.Printf("[GAME] Calling StartNextRound for room %s", room.ID)
		h.StartNextRound(room)
	}()
}

// EndGame ends the game and shows final results
func (h *Hub) EndGame(room *Room) {
	log.Printf("[GAME] ===== EndGame called for room %s =====", room.ID)

	room.mu.Lock()
	log.Printf("[GAME] Lock acquired in EndGame")

	room.GameStarted = false
	room.State = StateGameOver

	// Cancel any active timer
	if room.TurnTimer != nil {
		room.TurnTimer()
		room.TurnTimer = nil
	}

	// Build leaderboard WITHOUT locking (we already have the lock!)
	log.Printf("[GAME] Building leaderboard...")
	leaderboard := make([]map[string]interface{}, 0)
	for clientID, score := range room.Scores {
		client, exists := room.Clients[clientID]
		if exists {
			leaderboard = append(leaderboard, map[string]interface{}{
				"client_id": clientID,
				"name":      client.Name,
				"score":     score,
			})
		}
	}

	// Sort by score (descending) - simple bubble sort
	for i := 0; i < len(leaderboard); i++ {
		for j := i + 1; j < len(leaderboard); j++ {
			if leaderboard[i]["score"].(int) < leaderboard[j]["score"].(int) {
				leaderboard[i], leaderboard[j] = leaderboard[j], leaderboard[i]
			}
		}
	}

	log.Printf("[GAME] Final leaderboard has %d entries", len(leaderboard))
	log.Printf("[GAME] Game ended in room %s", room.ID)

	room.mu.Unlock()
	log.Printf("[GAME] Lock released in EndGame")

	log.Printf("[GAME] Broadcasting game_over message...")
	// Broadcast game over
	h.broadcastToRoom(room.ID, map[string]interface{}{
		"type":        MsgTypeGameOver,
		"message":     "Game Over!",
		"leaderboard": leaderboard,
	})
	log.Printf("[GAME] game_over message broadcasted to room %s", room.ID)

	// Reset room to lobby after delay (non-blocking)
	go func() {
		time.Sleep(10 * time.Second)

		room.mu.Lock()
		room.State = StateLobby
		room.CurrentRound = 0
		room.TotalRounds = 0
		room.CurrentWord = ""
		room.ActorID = ""
		room.TurnOrder = make([]string, 0)
		room.CurrentTurnIndex = 0
		room.resetCorrectGuessersUnsafe() // Use unsafe version since we already hold the lock
		// Reset ready states for new game
		for clientID := range room.PlayersReady {
			room.PlayersReady[clientID] = false
		}
		room.mu.Unlock()

		h.broadcastToRoom(room.ID, map[string]interface{}{
			"type":    MsgTypeSystem,
			"message": "Room returned to lobby. Ready for another game?",
		})
	}()
}

// HandleGuess processes a guess from a player
func (h *Hub) HandleGuess(room *Room, clientID string, guessText string) {
	log.Printf("[GAME] HandleGuess called - Room: %s, Guess: '%s'", room.ID, guessText)

	room.mu.Lock()

	// Check if game is active
	if room.State != StatePlaying {
		log.Printf("[GAME] Guess rejected - game not playing (state: %s)", room.State)
		room.mu.Unlock()
		return
	}

	// Can't guess if you're the actor
	if room.ActorID == clientID {
		log.Printf("[GAME] Guess rejected - player is the actor")
		room.mu.Unlock()
		return
	}

	// Can't guess if you already guessed correctly
	// IMPORTANT: Use unsafe version since we're already holding the lock!
	if room.hasGuessedCorrectlyUnsafe(clientID) {
		log.Printf("[GAME] Guess rejected - player already guessed correctly")
		room.mu.Unlock()
		return
	}

	// Can't guess if you've used all your attempts
	if room.WrongAttempts[clientID] >= room.MaxAttempts {
		log.Printf("[GAME] Guess rejected - player has used all attempts")
		room.mu.Unlock()
		return
	}

	currentWord := room.CurrentWord
	// KEEP THE LOCK HELD - we'll need it to mark the guess!

	log.Printf("[GAME] Checking guess '%s' against word '%s'", guessText, currentWord)

	// Check if guess is correct
	isCorrect := game.IsGuessCorrect(guessText, currentWord)

	log.Printf("[GAME] Guess result: %v", isCorrect)

	if isCorrect {
		// Mark correct guess (we're still holding the lock from line 330!)
		room.markCorrectGuessUnsafe(clientID)

		// Get player counts while we still have the lock
		totalPlayers := len(room.Clients)
		correctGuesses := len(room.CorrectGuessers)

		log.Printf("[GAME] After correct guess - Total players: %d, Correct guesses: %d, Need: %d",
			totalPlayers, correctGuesses, totalPlayers-1)

		// Check if all players have guessed correctly
		allGuessed := correctGuesses >= (totalPlayers - 1)

		log.Printf("[GAME] allGuessed check: %v (correctGuesses %d >= totalPlayers-1 %d)",
			allGuessed, correctGuesses, totalPlayers-1)

		// If all guessed, cancel the timer NOW while we hold the lock
		// This prevents a deadlock when EndTurn tries to acquire the lock
		if allGuessed && room.TurnTimer != nil {
			room.TurnTimer() // Cancel the timer
			room.TurnTimer = nil
			log.Printf("[GAME] Timer cancelled - all players guessed correctly")
		}

		// Now release the lock before broadcasting
		room.mu.Unlock()

		client, exists := h.GetClient(clientID)
		guesserName := "Unknown"
		if exists {
			guesserName = client.Name
		}

		log.Printf("[GAME] Correct guess in room %s by %s: %s", room.ID, guesserName, guessText)

		// Broadcast correct guess (no lock held)
		h.broadcastToRoom(room.ID, map[string]interface{}{
			"type":        MsgTypeCorrectGuess,
			"client_id":   clientID,
			"client_name": guesserName,
			"guess":       guessText,
			"message":     guesserName + " guessed correctly! 🎉",
		})

		// If all non-actors have guessed correctly, end turn early
		if allGuessed {
			log.Printf("[GAME] All players guessed correctly in room %s", room.ID)
			log.Printf("[GAME] About to call EndTurn from HandleGuess...")
			h.EndTurn(room, "all_guessed")
			log.Printf("[GAME] EndTurn call returned")
		}
	} else {
		// Wrong guess - increment wrong attempts
		room.WrongAttempts[clientID]++
		wrongAttempts := room.WrongAttempts[clientID]
		remainingAttempts := room.getRemainingAttemptsUnsafe(clientID)

		// Release lock before broadcasting
		room.mu.Unlock()

		client, exists := h.GetClient(clientID)
		guesserName := "Unknown"
		if exists {
			guesserName = client.Name
		}

		log.Printf("[GAME] Wrong guess in room %s by %s: '%s' (correct: '%s') - Attempt %d/%d",
			room.ID, guesserName, guessText, currentWord, wrongAttempts, room.MaxAttempts)

		// Determine message based on remaining attempts
		var message string
		if remainingAttempts > 0 {
			if remainingAttempts == 1 {
				message = guesserName + " guessed: " + guessText + " ❌ (Last chance remaining!)"
			} else {
				message = guesserName + " guessed: " + guessText + " ❌ (" + fmt.Sprintf("%d", remainingAttempts) + " chances left)"
			}
		} else {
			message = guesserName + " guessed: " + guessText + " ❌ (No more attempts!)"
		}

		// Broadcast wrong guess (so all players can see the attempt)
		h.broadcastToRoom(room.ID, map[string]interface{}{
			"type":               "guess_wrong",
			"client_id":          clientID,
			"client_name":        guesserName,
			"guess":              guessText,
			"message":            message,
			"wrong_attempts":     wrongAttempts,
			"remaining_attempts": remainingAttempts,
			"max_attempts":       room.MaxAttempts,
		})
	}
}

// GetClient retrieves a client by ID (thread-safe)
func (h *Hub) GetClient(clientID string) (*Client, bool) {
	h.mu.RLock()
	defer h.mu.RUnlock()

	client, exists := h.Clients[clientID]
	return client, exists
}
