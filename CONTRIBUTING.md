# Contributing to DramaAdda

First off, thank you for considering contributing to DramaAdda! 🎉

## 🤝 How Can I Contribute?

### Reporting Bugs

Before creating bug reports, please check the existing issues to avoid duplicates.

**Good bug reports include:**
- Clear, descriptive title
- Steps to reproduce the issue
- Expected vs actual behavior
- Screenshots (if applicable)
- Your environment (OS, browser, Go/Node version)

### Suggesting Features

Feature requests are welcome! Please provide:
- Clear description of the feature
- Why this feature would be useful
- Possible implementation approach

### Pull Requests

1. **Fork the repo** and create your branch from `main`
2. **Make your changes**
3. **Test thoroughly**
4. **Commit with clear messages**
5. **Push and create a PR**

## 📋 Development Setup

### Prerequisites
- Go 1.21+
- Node.js 18+
- Git

### Setup Steps

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/DramaAdda.git
cd DramaAdda

# Start backend
cd backend
go run cmd/server/main.go

# Start frontend (new terminal)
cd frontend
npm install
npm run dev
```

## 📝 Coding Standards

### Backend (Go)
- Follow Go best practices and conventions
- Use `gofmt` to format code
- Add comments for exported functions
- Write meaningful commit messages
- Ensure no goroutine leaks

### Frontend (TypeScript/React)
- Use TypeScript strict mode
- Follow React hooks best practices
- Use functional components
- Keep components small and focused
- Use proper TypeScript types (avoid `any`)

### Commit Messages
```
feat: Add video recording feature
fix: Resolve WebSocket reconnection issue
docs: Update deployment guide
refactor: Optimize canvas rendering
test: Add unit tests for scoring
```

## 🧪 Testing

### Backend Tests
```bash
cd backend
go test ./...
```

### Frontend Tests
```bash
cd frontend
npm test
```

### Manual Testing
1. Test with multiple browser tabs/devices
2. Test all game modes (canvas, video, both)
3. Test reconnection scenarios
4. Test on mobile devices

## 🔀 Git Workflow

1. Create a feature branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. Make your changes and commit:
   ```bash
   git add .
   git commit -m "feat: Your feature description"
   ```

3. Push to your fork:
   ```bash
   git push origin feature/your-feature-name
   ```

4. Create a Pull Request on GitHub

## 📦 Project Areas for Contribution

### 🐛 Bug Fixes
- WebSocket disconnection issues
- Drawing sync problems
- WebRTC connection failures

### ✨ Features
- Additional game modes
- Custom word lists
- Team play mode
- Replay functionality
- Sound effects

### 📚 Documentation
- API documentation
- Deployment guides
- Tutorial videos
- Code comments

### 🎨 UI/UX
- Mobile responsiveness
- Accessibility improvements
- Dark mode
- Animations

### ⚡ Performance
- Backend optimizations
- Frontend bundle size
- Drawing performance
- Memory usage

## 🎯 Good First Issues

Look for issues labeled `good first issue` - these are great for newcomers!

## ❓ Questions?

- Open a [Discussion](https://github.com/YOUR_USERNAME/DramaAdda/discussions)
- Comment on relevant issues
- Reach out to maintainers

## 📄 Code of Conduct

- Be respectful and inclusive
- Welcome newcomers
- Provide constructive feedback
- Focus on the code, not the person

## 🎉 Recognition

All contributors will be added to the README's contributors section!

---

Thank you for contributing to DramaAdda! 🎭

