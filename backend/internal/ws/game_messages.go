package ws

// GameMessage represents a game-specific message structure
type GameMessage struct {
	Type      string                 `json:"type"`
	Action    string                 `json:"action,omitempty"`
	Payload   map[string]interface{} `json:"payload,omitempty"`
	Timestamp int64                  `json:"timestamp"`
}

// Message types for game flow
const (
	// Game control messages
	MsgTypeGame      = "game"
	MsgTypeGameState = "game_state"
	MsgTypeReady     = "ready"
	MsgTypeStart     = "start"
	
	// Turn messages
	MsgTypeTurn       = "turn"
	MsgTypeTurnStart  = "turn_start"
	MsgTypeTurnEnd    = "turn_end"
	MsgTypeTimer      = "timer"
	
	// Gameplay messages
	MsgTypeGuess        = "guess"
	MsgTypeCorrectGuess = "correct_guess"
	MsgTypeWord         = "word"
	MsgTypeGenreSelect  = "genre_select"
	MsgTypeGenreList    = "genre_list"
	
	// Results messages
	MsgTypeRoundEnd   = "round_end"
	MsgTypeGameOver   = "game_over"
	MsgTypeLeaderboard = "leaderboard"
	
	// Existing message types
	MsgTypeChat   = "chat"
	MsgTypeSystem = "system"
)

// Game actions
const (
	ActionJoin         = "join"
	ActionLeave        = "leave"
	ActionReady        = "ready"
	ActionUnready      = "unready"
	ActionStartGame    = "start_game"
	ActionSubmitGuess  = "submit_guess"
	ActionSkipTurn     = "skip_turn"
	ActionNextRound    = "next_round"
	ActionGenreSelect  = "genre_select"
)

// Game states
const (
	StateLobby     = "LOBBY"
	StateStarting  = "STARTING"
	StatePlaying   = "PLAYING"
	StateRoundEnd  = "ROUND_END"
	StateGameOver  = "GAME_OVER"
)

