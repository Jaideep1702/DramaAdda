package game

import (
	"strings"
	"unicode"
)

// NormalizeString removes special characters, extra spaces, and converts to lowercase
func NormalizeString(s string) string {
	// Convert to lowercase
	s = strings.ToLower(s)

	// Remove punctuation and special characters
	var result []rune
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsSpace(r) {
			result = append(result, r)
		}
	}

	// Collapse multiple spaces into one
	normalized := string(result)
	normalized = strings.Join(strings.Fields(normalized), " ")

	return strings.TrimSpace(normalized)
}

// LevenshteinDistance calculates edit distance between two strings
func LevenshteinDistance(s1, s2 string) int {
	s1 = strings.ToLower(s1)
	s2 = strings.ToLower(s2)

	if s1 == s2 {
		return 0
	}

	if len(s1) == 0 {
		return len(s2)
	}

	if len(s2) == 0 {
		return len(s1)
	}

	// Create matrix
	matrix := make([][]int, len(s1)+1)
	for i := range matrix {
		matrix[i] = make([]int, len(s2)+1)
	}

	// Initialize first row and column
	for i := 0; i <= len(s1); i++ {
		matrix[i][0] = i
	}
	for j := 0; j <= len(s2); j++ {
		matrix[0][j] = j
	}

	// Fill matrix
	for i := 1; i <= len(s1); i++ {
		for j := 1; j <= len(s2); j++ {
			cost := 1
			if s1[i-1] == s2[j-1] {
				cost = 0
			}

			matrix[i][j] = min(
				matrix[i-1][j]+1,      // deletion
				matrix[i][j-1]+1,      // insertion
				matrix[i-1][j-1]+cost, // substitution
			)
		}
	}

	return matrix[len(s1)][len(s2)]
}

// IsGuessCorrect checks if a guess matches the target word with fuzzy tolerance
func IsGuessCorrect(guess, target string) bool {
	// Normalize both strings
	normalizedGuess := NormalizeString(guess)
	normalizedTarget := NormalizeString(target)

	// Exact match after normalization
	if normalizedGuess == normalizedTarget {
		return true
	}

	// Empty guess is always wrong
	if normalizedGuess == "" {
		return false
	}

	// Too short guesses are rejected (at least 70% of target length)
	minLength := int(float64(len(normalizedTarget)) * 0.7)
	if len(normalizedGuess) < minLength {
		return false
	}

	// Calculate edit distance
	distance := LevenshteinDistance(normalizedGuess, normalizedTarget)

	// Allow tolerance based on word length
	// Longer words get more tolerance
	tolerance := max(1, len(normalizedTarget)/5)

	return distance <= tolerance
}

// ContainsWord checks if guess contains the target word
func ContainsWord(guess, target string) bool {
	normalizedGuess := NormalizeString(guess)
	normalizedTarget := NormalizeString(target)

	return strings.Contains(normalizedGuess, normalizedTarget)
}

func min(a, b, c int) int {
	if a < b {
		if a < c {
			return a
		}
		return c
	}
	if b < c {
		return b
	}
	return c
}

func max(a, b int) int {
	if a > b {
		return a
	}
	return b
}

