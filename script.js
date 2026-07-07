const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const scoreElement = document.getElementById('score');
const highScoreElement = document.getElementById('high-score');
const gameOverElement = document.getElementById('game-over');
const finalScoreElement = document.getElementById('final-score');
const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');
const restartBtn = document.getElementById('restart-btn');
const playAgainBtn = document.getElementById('play-again');
const soundToggleBtn = document.getElementById('sound-toggle');

const GRID_SIZE = 20;
const CANVAS_SIZE = 400;
const CELL_COUNT = CANVAS_SIZE / GRID_SIZE;

canvas.width = CANVAS_SIZE;
canvas.height = CANVAS_SIZE;

let snake = [];
let food = {};
let direction = 'right';
let nextDirection = 'right';
let score = 0;
let highScore = parseInt(localStorage.getItem('snakeHighScore')) || 0;
let gameLoop = null;
let isPaused = false;
let isGameOver = false;
let isMuted = false;

const audioContext = new (window.AudioContext || window.webkitAudioContext)();

highScoreElement.textContent = highScore;

const Sound = {
    playTone: (frequency, duration, type = 'sine', volume = 0.1) => {
        if (isMuted) return;
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);
        
        oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
        oscillator.type = type;
        
        gainNode.gain.setValueAtTime(volume, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);
        
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + duration);
    },
    
    playMove: () => {
        Sound.playTone(200, 0.05, 'square', 0.05);
    },
    
    playEat: () => {
        Sound.playTone(523.25, 0.1, 'sine', 0.1);
        setTimeout(() => Sound.playTone(659.25, 0.1, 'sine', 0.1), 100);
        setTimeout(() => Sound.playTone(783.99, 0.15, 'sine', 0.1), 200);
    },
    
    playGameOver: () => {
        Sound.playTone(150, 0.3, 'sawtooth', 0.1);
        setTimeout(() => Sound.playTone(100, 0.4, 'sawtooth', 0.1), 300);
        setTimeout(() => Sound.playTone(50, 0.5, 'sawtooth', 0.1), 700);
    },
    
    playStart: () => {
        const notes = [523.25, 659.25, 783.99, 1046.50];
        notes.forEach((freq, i) => {
            setTimeout(() => Sound.playTone(freq, 0.15, 'sine', 0.08), i * 100);
        });
    },
    
    playPause: () => {
        Sound.playTone(300, 0.2, 'triangle', 0.08);
        setTimeout(() => Sound.playTone(200, 0.2, 'triangle', 0.08), 200);
    }
};

let bgmOscillators = [];
let bgmInterval = null;

function startBGM() {
    if (isMuted || bgmInterval) return;
    
    const notes = [261.63, 293.66, 329.63, 349.23, 392.00, 440.00, 493.88, 523.25];
    let noteIndex = 0;
    
    bgmInterval = setInterval(() => {
        if (!isPaused && !isGameOver && !isMuted) {
            const freq = notes[noteIndex % notes.length];
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            
            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            
            oscillator.frequency.setValueAtTime(freq, audioContext.currentTime);
            oscillator.type = 'sine';
            
            gainNode.gain.setValueAtTime(0.03, audioContext.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.4);
            
            oscillator.start(audioContext.currentTime);
            oscillator.stop(audioContext.currentTime + 0.4);
            
            bgmOscillators.push(oscillator);
            noteIndex++;
        }
    }, 400);
}

function stopBGM() {
    if (bgmInterval) {
        clearInterval(bgmInterval);
        bgmInterval = null;
    }
}

function toggleSound() {
    isMuted = !isMuted;
    soundToggleBtn.textContent = isMuted ? '🔇 静音' : '🔊 音效';
    
    if (isMuted) {
        stopBGM();
    } else if (!isPaused && !isGameOver && gameLoop) {
        startBGM();
    }
}

function initGame() {
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    direction = 'right';
    nextDirection = 'right';
    score = 0;
    isPaused = false;
    isGameOver = false;
    scoreElement.textContent = score;
    gameOverElement.classList.add('hidden');
    spawnFood();
}

function spawnFood() {
    let validPosition = false;
    while (!validPosition) {
        food = {
            x: Math.floor(Math.random() * CELL_COUNT),
            y: Math.floor(Math.random() * CELL_COUNT)
        };
        validPosition = !snake.some(segment => segment.x === food.x && segment.y === food.y);
    }
}

function draw() {
    ctx.fillStyle = '#222';
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    ctx.strokeStyle = '#333';
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= CELL_COUNT; i++) {
        ctx.beginPath();
        ctx.moveTo(i * GRID_SIZE, 0);
        ctx.lineTo(i * GRID_SIZE, CANVAS_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * GRID_SIZE);
        ctx.lineTo(CANVAS_SIZE, i * GRID_SIZE);
        ctx.stroke();
    }

    ctx.fillStyle = '#ff6b6b';
    ctx.beginPath();
    ctx.arc(
        food.x * GRID_SIZE + GRID_SIZE / 2,
        food.y * GRID_SIZE + GRID_SIZE / 2,
        GRID_SIZE / 2 - 2,
        0,
        Math.PI * 2
    );
    ctx.fill();

    snake.forEach((segment, index) => {
        const gradient = ctx.createLinearGradient(
            segment.x * GRID_SIZE,
            segment.y * GRID_SIZE,
            (segment.x + 1) * GRID_SIZE,
            (segment.y + 1) * GRID_SIZE
        );
        
        if (index === 0) {
            gradient.addColorStop(0, '#4ecdc4');
            gradient.addColorStop(1, '#44a08d');
        } else {
            const brightness = 1 - (index / snake.length) * 0.3;
            gradient.addColorStop(0, `rgba(78, 205, 196, ${brightness})`);
            gradient.addColorStop(1, `rgba(68, 160, 141, ${brightness})`);
        }
        
        ctx.fillStyle = gradient;
        ctx.fillRect(
            segment.x * GRID_SIZE + 1,
            segment.y * GRID_SIZE + 1,
            GRID_SIZE - 2,
            GRID_SIZE - 2
        );
    });

    const head = snake[0];
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(
        head.x * GRID_SIZE + GRID_SIZE * 0.35,
        head.y * GRID_SIZE + GRID_SIZE * 0.35,
        3,
        0,
        Math.PI * 2
    );
    ctx.fill();
    ctx.beginPath();
    ctx.arc(
        head.x * GRID_SIZE + GRID_SIZE * 0.65,
        head.y * GRID_SIZE + GRID_SIZE * 0.35,
        3,
        0,
        Math.PI * 2
    );
    ctx.fill();
}

function move() {
    direction = nextDirection;
    const head = { ...snake[0] };

    switch (direction) {
        case 'up':
            head.y--;
            break;
        case 'down':
            head.y++;
            break;
        case 'left':
            head.x--;
            break;
        case 'right':
            head.x++;
            break;
    }

    if (
        head.x < 0 ||
        head.x >= CELL_COUNT ||
        head.y < 0 ||
        head.y >= CELL_COUNT ||
        snake.some(segment => segment.x === head.x && segment.y === head.y)
    ) {
        gameOver();
        return;
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
        Sound.playEat();
        score += 10;
        scoreElement.textContent = score;
        if (score > highScore) {
            highScore = score;
            highScoreElement.textContent = highScore;
            localStorage.setItem('snakeHighScore', highScore);
        }
        spawnFood();
    } else {
        snake.pop();
        Sound.playMove();
    }
}

function gameOver() {
    isGameOver = true;
    clearInterval(gameLoop);
    stopBGM();
    Sound.playGameOver();
    finalScoreElement.textContent = score;
    gameOverElement.classList.remove('hidden');
}

function update() {
    if (!isPaused && !isGameOver) {
        move();
        draw();
    }
}

function handleKeyDown(e) {
    const key = e.key;

    if (key === ' ') {
        e.preventDefault();
        togglePause();
        return;
    }

    if (isPaused || isGameOver) return;

    switch (key) {
        case 'ArrowUp':
            if (direction !== 'down') nextDirection = 'up';
            break;
        case 'ArrowDown':
            if (direction !== 'up') nextDirection = 'down';
            break;
        case 'ArrowLeft':
            if (direction !== 'right') nextDirection = 'left';
            break;
        case 'ArrowRight':
            if (direction !== 'left') nextDirection = 'right';
            break;
    }
}

function togglePause() {
    if (isGameOver) return;
    
    isPaused = !isPaused;
    Sound.playPause();
    
    if (!isPaused) {
        gameLoop = setInterval(update, 100);
        if (!isMuted) startBGM();
    } else {
        clearInterval(gameLoop);
        stopBGM();
    }
}

startBtn.addEventListener('click', () => {
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
    
    if (isGameOver || snake.length === 0) {
        initGame();
        Sound.playStart();
    }
    if (isPaused) {
        togglePause();
    } else if (!gameLoop) {
        gameLoop = setInterval(update, 100);
        if (!isMuted) startBGM();
    }
});

pauseBtn.addEventListener('click', togglePause);

restartBtn.addEventListener('click', () => {
    clearInterval(gameLoop);
    stopBGM();
    initGame();
    Sound.playStart();
    gameLoop = setInterval(update, 100);
    if (!isMuted) startBGM();
});

playAgainBtn.addEventListener('click', () => {
    clearInterval(gameLoop);
    stopBGM();
    initGame();
    Sound.playStart();
    gameLoop = setInterval(update, 100);
    if (!isMuted) startBGM();
});

soundToggleBtn.addEventListener('click', toggleSound);

document.addEventListener('keydown', handleKeyDown);

draw();