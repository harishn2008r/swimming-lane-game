const canvas = document.getElementById("poolCanvas");
const ctx = canvas.getContext("2d");

const laneDisplay = document.getElementById("lane-display");
const timerDisplay = document.getElementById("timer-display");
const statusDisplay = document.getElementById("status-display");
const restartBtn = document.getElementById("restart-btn");

const POOL = {
  width: canvas.width,
  height: canvas.height,
  laneCount: 5,
  get laneHeight() {
    return this.height / this.laneCount;
  },
  startX: 70,
  finishX: canvas.width - 70,
};

const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
};

let player;
let ripples = [];
let gameState = "ready"; // "ready" | "playing" | "finished"
let startTime = 0;
let elapsedTime = 0;
let lastTimestamp = 0;

function resetGame() {
  const startLane = 2; // 0-indexed (Lane 3)
  player = {
    x: POOL.startX - 18,
    y: (startLane + 0.5) * POOL.laneHeight,
    lane: startLane,
    radius: 16,
    speedX: 230,
    speedY: 190,
    strokePhase: 0,
    moving: false,
  };

  ripples = [];
  gameState = "ready";
  startTime = 0;
  elapsedTime = 0;

  laneDisplay.textContent = String(player.lane + 1);
  timerDisplay.textContent = "0.00s";
  statusDisplay.textContent = "Ready";
  statusDisplay.classList.remove("finished");
}

function handleKeyDown(e) {
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }

  if (key === "arrowup" || key === "w") keys.up = true;
  if (key === "arrowdown" || key === "s") keys.down = true;
  if (key === "arrowleft" || key === "a") keys.left = true;
  if (key === "arrowright" || key === "d") keys.right = true;
  if (key === "r") resetGame();
}

function handleKeyUp(e) {
  const key = e.key.toLowerCase();
  if (key === "arrowup" || key === "w") keys.up = false;
  if (key === "arrowdown" || key === "s") keys.down = false;
  if (key === "arrowleft" || key === "a") keys.left = false;
  if (key === "arrowright" || key === "d") keys.right = false;
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
restartBtn.addEventListener("click", resetGame);

function spawnRipple(x, y) {
  ripples.push({
    x,
    y,
    radius: 4,
    alpha: 0.65,
  });
}

function update(dt, timestamp) {
  if (gameState === "finished") {
    updateRipples(dt);
    return;
  }

  let dx = 0;
  let dy = 0;

  if (keys.right) dx += 1;
  if (keys.left) dx -= 1;
  if (keys.down) dy += 1;
  if (keys.up) dy -= 1;

  player.moving = dx !== 0 || dy !== 0;

  if (player.moving && gameState === "ready") {
    gameState = "playing";
    startTime = timestamp;
    statusDisplay.textContent = "Swimming";
  }

  if (gameState === "playing") {
    elapsedTime = (timestamp - startTime) / 1000;
    timerDisplay.textContent = `${elapsedTime.toFixed(2)}s`;
  }

  // Normalize diagonal movement
  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speedX * dt;
  player.y += dy * player.speedY * dt;

  // Keep player inside pool bounds
  const minX = 24;
  const maxX = POOL.width - 24;
  const minY = 22;
  const maxY = POOL.height - 22;

  player.x = Math.max(minX, Math.min(maxX, player.x));
  player.y = Math.max(minY, Math.min(maxY, player.y));

  // Update current lane
  const currentLane = Math.min(
    POOL.laneCount - 1,
    Math.max(0, Math.floor(player.y / POOL.laneHeight))
  );
  if (currentLane !== player.lane) {
    player.lane = currentLane;
    laneDisplay.textContent = String(player.lane + 1);
  }

  // Animate swimming stroke & water ripples
  if (player.moving) {
    player.strokePhase += dt * 12;
    if (Math.random() < 0.35) {
      spawnRipple(player.x - 10, player.y + (Math.random() - 0.5) * 14);
    }
  }

  updateRipples(dt);

  // Check finish line
  if (player.x + player.radius >= POOL.finishX) {
    gameState = "finished";
    statusDisplay.textContent = "Finished!";
    statusDisplay.classList.add("finished");
  }
}

function updateRipples(dt) {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const r = ripples[i];
    r.radius += 28 * dt;
    r.alpha -= 0.75 * dt;
    if (r.alpha <= 0) {
      ripples.splice(i, 1);
    }
  }
}

function drawWaterBackground(timeSec) {
  const grad = ctx.createLinearGradient(0, 0, 0, POOL.height);
  grad.addColorStop(0, "#0ea5e9");
  grad.addColorStop(0.5, "#0284c7");
  grad.addColorStop(1, "#0369a1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, POOL.width, POOL.height);

  // Subtle animated water shimmer lines
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 2;
  for (let y = 20; y < POOL.height; y += 36) {
    ctx.beginPath();
    for (let x = 0; x <= POOL.width; x += 30) {
      const wave = Math.sin(x * 0.02 + timeSec * 2 + y * 0.05) * 4;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawLanes() {
  const laneH = POOL.laneHeight;

  // Lane numbers on the left
  ctx.save();
  ctx.font = "bold 18px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let i = 0; i < POOL.laneCount; i++) {
    const centerY = (i + 0.5) * laneH;
    ctx.fillText(String(i + 1), 26, centerY);

    // Center lane guide line (pool bottom tile line)
    ctx.strokeStyle = "rgba(12, 74, 110, 0.35)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(POOL.startX + 15, centerY);
    ctx.lineTo(POOL.finishX - 15, centerY);
    ctx.stroke();
  }

  // Lane dividers (floating ropes)
  for (let i = 1; i < POOL.laneCount; i++) {
    const y = i * laneH;
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(POOL.width, y);
    ctx.stroke();

    // Alternating red/white buoy accents
    ctx.strokeStyle = "#ef4444";
    ctx.lineDashOffset = 14;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(POOL.width, y);
    ctx.stroke();
    ctx.lineDashOffset = 0;
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawStartAndFinish() {
  // Starting line
  ctx.save();
  ctx.strokeStyle = "#fde047";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(POOL.startX, 0);
  ctx.lineTo(POOL.startX, POOL.height);
  ctx.stroke();

  ctx.fillStyle = "rgba(253, 224, 71, 0.9)";
  ctx.font = "bold 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("START", POOL.startX, 16);

  // Checkered finish line
  const squareSize = 10;
  const cols = 2;
  const rows = Math.ceil(POOL.height / squareSize);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#ffffff" : "#0f172a";
      ctx.fillRect(
        POOL.finishX + c * squareSize,
        r * squareSize,
        squareSize,
        squareSize
      );
    }
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillText("FINISH", POOL.finishX + 10, 16);
  ctx.restore();
}

function drawRipples() {
  ctx.save();
  for (const r of ripples) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);

  const armSwing = player.moving ? Math.sin(player.strokePhase) * 8 : 0;

  // Arms
  ctx.strokeStyle = "#fed7aa";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(12 + armSwing, -16);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(12 - armSwing, 16);
  ctx.stroke();

  // Body
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swim cap / head
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(13, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  // Goggles
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(16, -4, 3, 8);

  ctx.restore();
}

function drawFinishOverlay() {
  if (gameState !== "finished") return;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
  ctx.fillRect(0, 0, POOL.width, POOL.height);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 36px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Finish!", POOL.width / 2, POOL.height / 2 - 16);

  ctx.font = "20px system-ui, sans-serif";
  ctx.fillStyle = "#bae6fd";
  ctx.fillText(
    `Time: ${elapsedTime.toFixed(2)}s — Press R to swim again`,
    POOL.width / 2,
    POOL.height / 2 + 22
  );
  ctx.restore();
}

function loop(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  update(dt, timestamp);

  drawWaterBackground(timestamp / 1000);
  drawLanes();
  drawStartAndFinish();
  drawRipples();
  drawPlayer();
  drawFinishOverlay();

  requestAnimationFrame(loop);
}

resetGame();
requestAnimationFrame(loop);
