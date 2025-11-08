# 🎭 DamSharas Online - Multiplayer Charades Game

A real-time multiplayer charades game built with React (frontend) and Go (backend) using WebSocket for instant communication.

## 🚀 Quick Start

### Prerequisites
- **Go 1.21+** (backend)
- **Node.js 18+** (frontend)

### Installation & Running

#### 1. Start Backend Server
```bash
cd backend
go run cmd/server/main.go
```
Server runs on: `http://localhost:8080`

#### 2. Start Frontend
```bash
cd frontend
npm install  # First time only
npm run dev
```
Frontend runs on: `http://localhost:3000`

#### 3. Play!
- Open multiple browser tabs (different players)
- Create/join rooms
- Select avatars
- Play charades!

---

## 🎮 Features

### ✅ Phase 1 & 2: Core Gameplay (Complete)
- ✅ Real-time WebSocket multiplayer
- ✅ Room creation and joining
- ✅ Turn-based acting/guessing
- ✅ Scoring system with bonus points
- ✅ Progressive hints (letters reveal over time)
- ✅ DiceBear avatar system
- ✅ Live leaderboard
- ✅ Chat system

### ✅ Phase 3: Drawing Mode (Complete)
- ✅ **Real-time drawing canvas** using Konva.js
- ✅ **Pen & Eraser tools**
- ✅ **Stroke batching** for smooth performance (<100ms latency)
- ✅ **Canvas sync** between all players
- ✅ **Clear canvas** functionality
- ✅ **Compact layout** - everything fits in one viewport
- ✅ **Touch support** for mobile devices

### 🎨 Avatar System
- 4 avatar styles (Human, Robot, Person, Cartoon)
- 16 unique character seeds
- Avatars show in:
  - Header with live score
  - Chat messages with score
  - Leaderboard

---

## 🏗️ Architecture

### Backend (Go)
```
backend/
├── cmd/server/main.go          # Entry point
├── internal/
│   ├── ws/
│   │   ├── hub.go             # Central coordinator
│   │   ├── client.go          # Player connection
│   │   ├── room.go            # Game room logic
│   │   └── game_logic.go      # Game rules
│   └── game/
│       └── words.go           # Word/hint generation
└── data/words.json            # Word database
```

### Frontend (React + TypeScript)
```
frontend/src/
├── components/
│   ├── Lobby.tsx              # Lobby & avatar selection
│   ├── GameRoom.tsx           # Main game container
│   ├── DrawingCanvas.tsx      # Konva.js drawing
│   ├── ChatBox.tsx            # Chat & guesses
│   ├── Leaderboard.tsx        # Scores display
│   └── PlayerAvatar.tsx       # DiceBear avatars
├── services/websocket.ts      # WebSocket client
└── types/game.ts              # TypeScript types
```

---

## 🎯 Game Flow

1. **Lobby**: Players join, select avatars, click "Ready"
2. **Game Start**: Host starts when all ready (min 2 players)
3. **Acting Round**:
   - Actor sees word (e.g., "Cars")
   - Actor draws on canvas
   - Guessers see drawing + progressive hints ("c__s" → "ca_s" → "cars")
   - Guessers type guesses in chat
4. **Scoring**:
   - First correct: 10 points + 5 bonus
   - Second: 8 points + 3 bonus
   - Third: 6 points + 1 bonus
   - Others: 5 points
5. **Next Round**: Next player becomes actor
6. **Game Over**: After all rounds, leaderboard shows winner

---

## 🔌 WebSocket Messages

### Client → Server
- `ready` / `unready` - Toggle ready status
- `start_game` - Host starts game
- `guess` - Submit guess
- `draw_batch` - Send drawing strokes
- `clear_canvas` - Clear canvas
- `update_avatar` - Change avatar
- `skip_turn` - Skip current turn

### Server → Client
- `turn_start` - New round begins
- `word` - Word to act (actor only)
- `timer` - Time remaining + hint
- `guess_correct` / `guess_wrong` - Guess feedback
- `turn_end` - Round complete with scores
- `game_over` - Final standings
- `draw_batch` - Relay drawing from actor
- `draw_clear` - Canvas cleared

---

## 🎨 UI/UX Highlights

### Compact Layout (No Scrolling!)
- **Desktop**: 3-column grid during gameplay
  - Left 2 columns: Word/Hint + Canvas (450px)
  - Right column: Chat (full height)
- **Responsive**: Adapts to screen size
- **Mobile**: Touch-enabled drawing

### Performance
- **Stroke Batching**: 30ms intervals (smooth drawing)
- **Coordinate Compression**: Integer coordinates
- **Konva Optimization**: Virtual DOM rendering
- **Frame Rate**: 60fps desktop, 30fps+ mobile

---

## 🐛 Known Fixes Applied

### Issue 1: Canvas Not Syncing
**Fix**: Added `draw_batch` and `clear_canvas` handlers in backend

### Issue 2: Avatars Not Showing
**Fix**: Backend stores both `avatar` + `avatarStyle`, includes in all broadcasts

### Issue 3: Too Much Scrolling
**Fix**: Grid layout, reduced padding, compact components

See `BUG_FIXES.md` for full technical details.

---

## 📊 Phase 2 Completion Status

### ✅ Completed Features
1. ✅ Progressive hint system
2. ✅ Avatar selection & display
3. ✅ Real-time drawing canvas
4. ✅ Stroke batching & sync
5. ✅ Compact responsive layout
6. ✅ Score tracking with avatars
7. ✅ Chat with avatars + scores
8. ✅ Leaderboard with avatars

### Phase 2 is **100% COMPLETE** ✅

---

## 🚧 Future Enhancements (Phase 4)

1. **Video Acting Mode**
   - WebRTC integration
   - Actor video stream
   - Soundless mode

2. **Additional Features**
   - Color picker for drawing
   - Brush size adjustment
   - Undo/Redo for canvas
   - Replay saved drawings
   - Sound effects
   - Custom word lists

---

## 🧪 Testing

### Test Drawing Sync
```bash
# Open 3 browser tabs
# Tab 1: localhost:3000 → "Alice" → Create room
# Tab 2: localhost:3000 → "Bob" → Join same room
# Tab 3: localhost:3000 → "Charlie" → Join same room

# Start game
# Alice draws → Bob & Charlie see instantly ✅
# Alice clicks "Clear" → All canvases clear ✅
```

### Test Avatars
```bash
# Each player selects different avatar in lobby
# Check header → avatars visible ✅
# Send chat → avatars + scores visible ✅
# End round → leaderboard shows avatars ✅
```

---

## 📦 Tech Stack

### Frontend
- **React 19** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool
- **Tailwind CSS** - Styling
- **Konva.js** - Canvas rendering
- **DiceBear** - Avatar generation

### Backend
- **Go 1.21+** - Server language
- **Gorilla WebSocket** - Real-time communication
- **No database** - In-memory state

---

## 📝 Commands Reference

### Development
```bash
# Backend
cd backend
go run cmd/server/main.go

# Frontend
cd frontend
npm run dev
```

### Production Build
```bash
# Backend
cd backend
go build -o bin/server ./cmd/server

# Frontend
cd frontend
npm run build
# Output: frontend/dist/
```

---

## 🤝 Contributing

This is a learning project. Feel free to:
- Report issues
- Suggest features
- Submit improvements

---

## 📄 License

Educational project - No formal license.

---

## 🎉 Status

**Phase 2 Complete** | **Phase 3 Complete** | **Ready for Phase 4**

All core features working, canvas syncing smoothly, avatars displaying correctly! 🚀

---

**Built with ❤️ for real-time multiplayer fun!**
