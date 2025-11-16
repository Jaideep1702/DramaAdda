package game

import (
	"encoding/json"
	"fmt"
	"math/rand"
	"os"
	"sort"
	"strings"
	"time"
	"unicode"
)

// WordDatabase holds all available words/movies for the game
type WordDatabase struct {
	Catalog map[string]*ContentCatalog `json:"catalog"`
	Phrases map[string][]string        `json:"phrases"`
}

// ContentCatalog groups titles by content type (movies, series, etc.)
type ContentCatalog struct {
	Label     string                     `json:"label"`
	Countries map[string]*CountryCatalog `json:"countries"`
}

// CountryCatalog groups genres available for a specific country/region
type CountryCatalog struct {
	Label  string                   `json:"label"`
	Genres map[string]*GenreCatalog `json:"genres"`
}

// GenreCatalog holds difficulty buckets for a specific genre
type GenreCatalog struct {
	Label      string              `json:"label"`
	Difficulty map[string][]string `json:"difficulty"`
}

// GenreCatalogResponse is the structure shared with the frontend for multi-step selection
type GenreCatalogResponse struct {
	ContentType string                     `json:"contentType"`
	Label       string                     `json:"label"`
	Countries   []GenreCatalogCountryEntry `json:"countries"`
}

// GenreCatalogCountryEntry represents country-level metadata for the selector
type GenreCatalogCountryEntry struct {
	Country string                   `json:"country"`
	Label   string                   `json:"label"`
	Genres  []GenreCatalogGenreEntry `json:"genres"`
}

// GenreCatalogGenreEntry contains metadata for each selectable genre path
type GenreCatalogGenreEntry struct {
	Genre string `json:"genre"`
	Label string `json:"label"`
	Key   string `json:"key"`
	Count int    `json:"count"`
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

// GetRandomMovieByGenre returns a random movie based on genre and difficulty.
// Optionally pass a string to exclude (e.g., last picked title) to reduce repeats.
func GetRandomMovieByGenre(genre string, difficulty string, exclude ...string) (string, error) {
	if db == nil {
		return "", fmt.Errorf("word database not loaded")
	}

	var lastPicked string
	if len(exclude) > 0 {
		lastPicked = strings.TrimSpace(exclude[0])
	}

	if genre == "" {
		return "", fmt.Errorf("genre key is empty")
	}

	contentKey, countryKey, genreKey, err := parseGenreKey(genre)
	if err != nil {
		return "", err
	}

	content, exists := db.Catalog[contentKey]
	if !exists {
		return "", fmt.Errorf("invalid content type: %s", contentKey)
	}

	country, exists := content.Countries[countryKey]
	if !exists {
		return "", fmt.Errorf("invalid country: %s", countryKey)
	}

	genreNode, exists := country.Genres[genreKey]
	if !exists {
		return "", fmt.Errorf("invalid genre: %s", genreKey)
	}

	titles := genreNode.Difficulty[difficulty]
	if len(titles) == 0 {
		return "", fmt.Errorf("no titles found for genre=%s, difficulty=%s", genre, difficulty)
	}

	availableTitles := titles
	if lastPicked != "" && len(titles) > 1 {
		filtered := make([]string, 0, len(titles)-1)
		for _, title := range titles {
			if !strings.EqualFold(strings.TrimSpace(title), lastPicked) {
				filtered = append(filtered, title)
			}
		}
		if len(filtered) > 0 {
			availableTitles = filtered
		}
	}

	return availableTitles[random.Intn(len(availableTitles))], nil
}

// GetRandomMovieAnyGenre returns a random movie from any genre at specified difficulty
func GetRandomMovieAnyGenre(difficulty string) (string, string, error) {
	if db == nil {
		return "", "", fmt.Errorf("word database not loaded")
	}

	genres := make([]string, 0)
	for contentKey, content := range db.Catalog {
		for countryKey, country := range content.Countries {
			for genreKey, genreNode := range country.Genres {
				if len(genreNode.Difficulty[difficulty]) == 0 {
					continue
				}
				genres = append(genres, formatGenreKey(contentKey, countryKey, genreKey))
			}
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

	genres := make([]string, 0)
	for contentKey, content := range db.Catalog {
		for countryKey, country := range content.Countries {
			for genreKey := range country.Genres {
				genres = append(genres, formatGenreKey(contentKey, countryKey, genreKey))
			}
		}
	}
	return genres
}

// GetGenreCatalogForClient builds a nested catalog for the multi-step selector
func GetGenreCatalogForClient() []GenreCatalogResponse {
	if db == nil {
		return []GenreCatalogResponse{}
	}

	response := make([]GenreCatalogResponse, 0, len(db.Catalog))
	for contentKey, content := range db.Catalog {
		countryEntries := make([]GenreCatalogCountryEntry, 0, len(content.Countries))
		for countryKey, country := range content.Countries {
			genreEntries := make([]GenreCatalogGenreEntry, 0, len(country.Genres))
			for genreKey, genreNode := range country.Genres {
				genreEntries = append(genreEntries, GenreCatalogGenreEntry{
					Genre: genreKey,
					Label: genreNode.Label,
					Key:   formatGenreKey(contentKey, countryKey, genreKey),
					Count: countTitles(genreNode),
				})
			}
			sort.Slice(genreEntries, func(i, j int) bool {
				return genreEntries[i].Label < genreEntries[j].Label
			})
			countryEntries = append(countryEntries, GenreCatalogCountryEntry{
				Country: countryKey,
				Label:   country.Label,
				Genres:  genreEntries,
			})
		}
		sort.Slice(countryEntries, func(i, j int) bool {
			return countryEntries[i].Label < countryEntries[j].Label
		})
		response = append(response, GenreCatalogResponse{
			ContentType: contentKey,
			Label:       content.Label,
			Countries:   countryEntries,
		})
	}

	sort.Slice(response, func(i, j int) bool {
		return response[i].Label < response[j].Label
	})

	return response
}

// GetRandomWordAny returns a random word from any category at specified difficulty
func GetRandomWordAny(difficulty string) (string, string, error) {
	if db == nil {
		return "", "", fmt.Errorf("word database not loaded")
	}

	// Weight selection toward titles while keeping phrases as a surprise
	// 0 -> phrases, 1+ -> catalog titles
	if random.Intn(4) > 0 {
		if movie, genreKey, err := GetRandomMovieAnyGenre(difficulty); err == nil {
			return movie, "title:" + genreKey, nil
		}
	}

	// Fallback to phrase category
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
	for _, content := range db.Catalog {
		for _, country := range content.Countries {
			for _, genre := range country.Genres {
				for _, titles := range genre.Difficulty {
					count += len(titles)
				}
			}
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

func parseGenreKey(key string) (string, string, string, error) {
	parts := strings.Split(key, "|")
	if len(parts) != 3 {
		return "", "", "", fmt.Errorf("invalid genre key: %s", key)
	}
	return parts[0], parts[1], parts[2], nil
}

func formatGenreKey(contentKey, countryKey, genreKey string) string {
	return fmt.Sprintf("%s|%s|%s", contentKey, countryKey, genreKey)
}

func countTitles(genre *GenreCatalog) int {
	if genre == nil {
		return 0
	}
	count := 0
	for _, titles := range genre.Difficulty {
		count += len(titles)
	}
	return count
}
