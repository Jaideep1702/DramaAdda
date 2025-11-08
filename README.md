# 🎭 DamSharas Online

A real-time multiplayer charades platform built with modern web technologies.

## 🏗️ Architecture

This project follows an enterprise-grade microservices architecture:

```
DramaAdda/
├── backend/         # Go WebSocket Server
│   ├── cmd/        # Application entry points
│   ├── internal/   # Private application code
│   ├── data/       # Game data (words, etc.)
│   └── bin/        # Compiled binaries
│
└── frontend/       # React + TypeScript UI
    ├── src/
    │   ├── components/  # React components
    │   ├── services/    # WebSocket & API services
    │   ├── types/       # TypeScript type definitions
    │   └── pages/       # Page components
    └── dist/           # Production build
```

## 🚀 Quick Start

### Prerequisites
- **Go** 1.18+ (for backend)
- **Node.js** 18+ (for frontend)
- **npm** or **yarn**

### Running the Backend

```bash
cd backend
go build -o bin/server cmd/server/main.go
./bin/server
```

Backend will start on `http://localhost:8080`

### Running the Frontend

```bash
cd frontend
npm install    # First time only
npm run dev
```

Frontend will start on `http://localhost:3000`

## 🎮 How to Play

1. **Open the frontend** at `http://localhost:3000`
2. **Enter your name** and optionally a room ID
3. **Wait for players** to join
4. **Click "Ready"** when you're ready to play
5. **Host starts the game**
6. **Take turns** acting and guessing!

## 🛠️ Tech Stack

### Backend
- **Go** - High-performance server language
- **Gin** - Fast HTTP web framework
- **Gorilla WebSocket** - WebSocket library
- **Concurrency** - Goroutines and channels for real-time multiplayer

### Frontend
- **React 18** - Modern UI library
- **TypeScript** - Type-safe JavaScript
- **Vite** - Lightning-fast build tool
- **TailwindCSS** - Utility-first CSS framework
- **WebSocket API** - Real-time bidirectional communication

## 📡 WebSocket Protocol

The game uses JSON messages over WebSocket for real-time communication.

### Client → Server Messages
```typescript
{ type: "ready" }                    // Mark yourself as ready
{ type: "start_game" }               // Host starts the game
{ type: "guess", guess: "word" }     // Submit a guess
{ type: "chat", message: "Hello!" }  // Send a chat message
```

### Server → Client Messages
```typescript
{ type: "system", action: "join", ... }        // Player joined
{ type: "game", action: "start_game", ... }    // Game starting
{ type: "turn_start", actor_name: "...", ... } // Turn begins
{ type: "word", word: "Movie Name" }           // Word for actor
{ type: "timer", seconds_left: 45 }            // Countdown timer
{ type: "guess_correct", ... }                 // Correct guess!
{ type: "turn_end", ... }                      // Turn ended
{ type: "game_over", leaderboard: [...] }      // Game finished
```

## 🎯 Game Features

- ✅ Real-time multiplayer (unlimited players)
- ✅ WebSocket-based instant communication
- ✅ Turn-based gameplay with actor/guesser roles
- ✅ 60-second countdown timer per turn
- ✅ Fuzzy matching for guesses (typo-tolerant)
- ✅ Scoring system and leaderboard
- ✅ Multiple rounds (one per player)
- ✅ Word database (movies & phrases)
- ✅ Modern, responsive UI
- ✅ Type-safe frontend with TypeScript

## 🔧 Development

### Backend Development
```bash
cd backend
go run cmd/server/main.go
```

### Frontend Development
```bash
cd frontend
npm run dev
```

### Building for Production

**Backend:**
```bash
cd backend
go build -o bin/server cmd/server/main.go
```

**Frontend:**
```bash
cd frontend
npm run build
```

The frontend build will be in `frontend/dist/`

## 📝 Code Structure

### Backend (`internal/`)
- **ws/** - WebSocket handling (Hub, Client, Room, Game Logic)
- **game/** - Game mechanics (word database, fuzzy matching)

### Frontend (`src/`)
- **components/** - Reusable React components
- **services/** - WebSocket service layer
- **types/** - TypeScript type definitions
- **App.tsx** - Main application component

## 🐛 Troubleshooting

### Backend won't start
- Ensure port 8080 is not in use
- Check Go version: `go version` (need 1.18+)
- Run `go mod tidy` in backend directory

### Frontend can't connect
- Ensure backend is running on port 8080
- Check browser console for WebSocket errors
- Verify hostname/port in WebSocket service

### TypeScript errors
- Run `npm install` in frontend directory
- Check Node version: `node -v` (need 18+)

## 🎨 UI Features

- 🌈 Beautiful gradient backgrounds
- ✨ Smooth animations and transitions
- 📱 Fully responsive design
- 🎯 Intuitive actor/guesser views
- 🏆 Animated leaderboard
- 💬 Real-time chat with message types
- ⏱️ Pulsing timer for urgency

## 🔒 Security Notes

- **CORS**: Currently allows all origins (restrict in production!)
- **Input validation**: Client-side only (add server-side validation)
- **Rate limiting**: Not implemented (add in production)
- **Authentication**: None (add for production)

## 📦 Future Enhancements

- [ ] User authentication & profiles
- [ ] Custom word lists
- [ ] Video chat integration (WebRTC)
- [ ] Game replays
- [ ] Achievements & stats
- [ ] Mobile app (React Native)
- [ ] Docker deployment
- [ ] CI/CD pipeline

## 📄 License

This project is for educational purposes.

## 🤝 Contributing

Feel free to open issues and pull requests!

---

**Built with ❤️ using Go, React, and WebSockets**
