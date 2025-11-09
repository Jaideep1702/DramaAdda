package game

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"strings"
	"time"
	"unicode"
)

// WordDatabase holds all available words/movies for the game
type WordDatabase struct {
	Movies  map[string]map[string][]string `json:"movies"` // genre -> difficulty -> movies
	Phrases map[string][]string            `json:"phrases"`
}

var (
	// Global word database instance
	db     *WordDatabase
	random *rand.Rand
)

// LoadWordDatabase loads words from JSON file
func LoadWordDatabase(filepath string) error {
	data, err := os.ReadFile(filepath)
	if err != nil {
		return fmt.Errorf("failed to read word database: %w", err)
	}

	db = &WordDatabase{}
	if err := json.Unmarshal(data, db); err != nil {
		return fmt.Errorf("failed to parse word database: %w", err)
	}

	// Initialize random number generator with current time
	random = rand.New(rand.NewSource(time.Now().UnixNano()))

	return nil
}

// GetRandomWord returns a random word based on category and difficulty
func GetRandomWord(category string, difficulty string) (string, error) {
	if db == nil {
		return "", fmt.Errorf("word database not loaded")
	}

	var words []string

	switch category {
	case "phrase", "phrases":
		words = db.Phrases[difficulty]
	default:
		return "", fmt.Errorf("invalid category: %s", category)
	}

	if len(words) == 0 {
		return "", fmt.Errorf("no words found for category=%s, difficulty=%s", category, difficulty)
	}

	// Return random word
	return words[random.Intn(len(words))], nil
}

// GetRandomMovieByGenre returns a random movie based on genre and difficulty
func GetRandomMovieByGenre(genre string, difficulty string) (string, error) {
	if db == nil {
		return "", fmt.Errorf("word database not loaded")
	}

	genreMovies, exists := db.Movies[genre]
	if !exists {
		return "", fmt.Errorf("invalid genre: %s", genre)
	}

	movies, exists := genreMovies[difficulty]
	if !exists || len(movies) == 0 {
		return "", fmt.Errorf("no movies found for genre=%s, difficulty=%s", genre, difficulty)
	}

	return movies[random.Intn(len(movies))], nil
}

// GetRandomMovieAnyGenre returns a random movie from any genre at specified difficulty
func GetRandomMovieAnyGenre(difficulty string) (string, string, error) {
	if db == nil {
		return "", "", fmt.Errorf("word database not loaded")
	}

	// Collect all available genres
	genres := make([]string, 0, len(db.Movies))
	for genre := range db.Movies {
		if len(db.Movies[genre][difficulty]) > 0 {
			genres = append(genres, genre)
		}
	}

	if len(genres) == 0 {
		return "", "", fmt.Errorf("no movies found for difficulty=%s", difficulty)
	}

	// Pick random genre
	selectedGenre := genres[random.Intn(len(genres))]
	
	// Get movie from that genre
	movie, err := GetRandomMovieByGenre(selectedGenre, difficulty)
	if err != nil {
		return "", "", err
	}

	return movie, selectedGenre, nil
}

// GetAvailableGenres returns list of available movie genres
func GetAvailableGenres() []string {
	if db == nil {
		return []string{}
	}

	genres := make([]string, 0, len(db.Movies))
	for genre := range db.Movies {
		genres = append(genres, genre)
	}
	return genres
}

// GetRandomWordAny returns a random word from any category at specified difficulty
func GetRandomWordAny(difficulty string) (string, string, error) {
	if db == nil {
		return "", "", fmt.Errorf("word database not loaded")
	}

	// Randomly choose between movies and phrases
	choice := random.Intn(2)
	
	if choice == 0 {
		// Return a random movie from any genre
		movie, genre, err := GetRandomMovieAnyGenre(difficulty)
		if err != nil {
			// Fallback to phrase
			word, err := GetRandomWord("phrase", difficulty)
			if err != nil {
				return "", "", err
			}
			return word, "phrase", nil
		}
		return movie, "movie:" + genre, nil
	}

	// Return a phrase
	word, err := GetRandomWord("phrase", difficulty)
	if err != nil {
		return "", "", err
	}

	return word, "phrase", nil
}

// GetAvailableDifficulties returns list of available difficulty levels
func GetAvailableDifficulties() []string {
	return []string{"easy", "medium", "hard"}
}

// GetWordCount returns total number of words in database
func GetWordCount() int {
	if db == nil {
		return 0
	}

	count := 0
	for _, genreMovies := range db.Movies {
		for _, movies := range genreMovies {
			count += len(movies)
		}
	}
	for _, words := range db.Phrases {
		count += len(words)
	}

	return count
}

// GenerateHint creates a progressive hint by revealing letters based on elapsed time
// Example: "Baahubali" at 0% -> "b________i", at 50% -> "b___u_a_i", at 100% -> "baahubali"
func GenerateHint(word string, secondsElapsed int, totalDuration int) string {
	if word == "" || totalDuration == 0 {
		return ""
	}

	// Calculate reveal percentage (0.0 to 1.0)
	revealPercent := float64(secondsElapsed) / float64(totalDuration)
	if revealPercent > 1.0 {
		revealPercent = 1.0
	}

	wordLower := strings.ToLower(word)
	runes := []rune(wordLower)
	hint := make([]rune, len(runes))

	// Always reveal first and last letter
	letterCount := 0
	letterPositions := []int{}
	
	for i, r := range runes {
		if unicode.IsLetter(r) {
			letterCount++
			letterPositions = append(letterPositions, i)
		}
	}

	// Calculate how many letters to reveal based on time
	lettersToReveal := int(float64(letterCount) * revealPercent)
	if lettersToReveal < 2 && letterCount >= 2 {
		lettersToReveal = 2 // Always show at least first and last
	}

	// Mark which positions should be revealed
	revealMap := make(map[int]bool)
	if letterCount > 0 {
		// Always reveal first and last letter
		revealMap[letterPositions[0]] = true
		if letterCount > 1 {
			revealMap[letterPositions[len(letterPositions)-1]] = true
		}

		// Reveal additional letters progressively
		if lettersToReveal > 2 {
			step := float64(len(letterPositions)) / float64(lettersToReveal)
			for i := 1; i < lettersToReveal-1; i++ {
				idx := int(float64(i) * step)
				if idx < len(letterPositions) {
					revealMap[letterPositions[idx]] = true
				}
			}
		}
	}

	// Build hint string
	for i, r := range runes {
		if unicode.IsLetter(r) {
			if revealMap[i] {
				hint[i] = r
			} else {
				hint[i] = '_'
			}
		} else if unicode.IsSpace(r) {
			hint[i] = ' '
		} else {
			// Keep special characters (like hyphens, apostrophes)
			hint[i] = r
		}
	}

	return string(hint)
}


