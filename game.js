const canvas = document.getElementById("poolCanvas");
const ctx = canvas.getContext("2d");

const laneDisplay = document.getElementById("lane-display");
const staminaFill = document.getElementById("stamina-fill");
const staminaDisplay = document.getElementById("stamina-display");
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
    vx: 0,
    vy: 0,
    lane: startLane,
    radius: 18,
    maxSpeedX: 300,
    maxSpeedY: 160,
    accelY: 850,
    dragX: 2.6,
    dragY: 7.0,
    strokeImpulse: 125,
    stamina: 100,
    maxStamina: 100,
    staminaCostPerStroke: 10,
    staminaRegenRate: 18,
    lastStrokeTime: 0,
    strokePhase: 0,
    idlePhase: 0,
    kickPhase: 0,
    moving: false,
  };

  ripples = [];
  gameState = "ready";
  startTime = 0;
  elapsedTime = 0;

  laneDisplay.textContent = String(player.lane + 1);
  updateStaminaUI();
  timerDisplay.textContent = "0.00s";
  statusDisplay.textContent = "Ready";
  statusDisplay.classList.remove("finished");
}

function updateStaminaUI() {
  const pct = Math.max(0, Math.min(100, Math.round(player.stamina)));
  staminaFill.style.width = `${pct}%`;
  staminaDisplay.textContent = `${pct}%`;

  if (pct > 50) {
    staminaFill.style.backgroundColor = "#22c55e";
  } else if (pct > 25) {
    staminaFill.style.backgroundColor = "#eab308";
  } else {
    staminaFill.style.backgroundColor = "#ef4444";
  }
}
function handleKeyDown(e) {
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }

  if (key === "arrowup" || key === "w") keys.up = true;
  if (key === "arrowdown" || key === "s") keys.down = true;
  if (key === "arrowleft" || key === "a") keys.left = true;
  if (key === "arrowright" || key === "d") keys.right = true;
  if (key === "r") resetGame();

  // Timed key press for swimming strokes (ignore held key auto-repeat)
  if (!e.repeat && (key === " " || key === "arrowright" || key === "d")) {
    triggerSwimStroke(performance.now());
  }
}

function triggerSwimStroke(nowMs) {
  if (gameState === "finished") return;

  if (gameState === "ready") {
    gameState = "playing";
    startTime = nowMs;
    statusDisplay.textContent = "Swimming";
  }

  const dtSinceLast = (nowMs - player.lastStrokeTime) / 1000;
  player.lastStrokeTime = nowMs;

  // Timed rhythm window: 0.22s - 0.65s gives a clean boost; mashing (<0.14s) gives reduced power
  let multiplier = 1.0;
  if (dtSinceLast >= 0.22 && dtSinceLast <= 0.65) {
    multiplier = 1.35;
  } else if (dtSinceLast < 0.14) {
    multiplier = 0.45;
  }

  // Consume stamina; exhausted swimmers get a much weaker stroke and lower top speed
  let staminaFactor = 1.0;
  if (player.stamina >= player.staminaCostPerStroke) {
    player.stamina = Math.max(0, player.stamina - player.staminaCostPerStroke);
  } else if (player.stamina > 0) {
    staminaFactor = player.stamina / player.staminaCostPerStroke;
    player.stamina = 0;
  } else {
    staminaFactor = 0.25;
  }

  const effectiveMaxX = player.stamina > 0 ? player.maxSpeedX : player.maxSpeedX * 0.45;
  player.vx = Math.min(
    effectiveMaxX,
    player.vx + player.strokeImpulse * multiplier * staminaFactor
  );
  player.strokePhase += 1.2;
  spawnRipple(player.x - 16, player.y + (Math.random() - 0.5) * 10);
  updateStaminaUI();
}

function handleKeyUp(e) {
function handleKeyDown(e) {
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

  let dy = 0;

  if (keys.down) dy += 1;
  if (keys.up) dy -= 1;

  if (dy !== 0 && gameState === "ready") {
    gameState = "playing";
    startTime = timestamp;
    statusDisplay.textContent = "Swimming";
  }

  if (gameState === "playing") {
    elapsedTime = (timestamp - startTime) / 1000;
    timerDisplay.textContent = `${elapsedTime.toFixed(2)}s`;
  }

  // Smooth water drag on horizontal velocity (driven by timed key presses)
  player.vx -= player.vx * Math.min(1, player.dragX * dt);
  if (keys.left) {
    player.vx = Math.max(-player.maxSpeedX * 0.4, player.vx - 260 * dt);
  }

  // Smooth vertical movement within the assigned lane
  if (dy !== 0) {
    player.vy += dy * player.accelY * dt;
  } else {
    player.vy -= player.vy * Math.min(1, player.dragY * dt);
  }

  player.vx = Math.max(-player.maxSpeedX * 0.4, Math.min(player.maxSpeedX, player.vx));
  player.vy = Math.max(-player.maxSpeedY, Math.min(player.maxSpeedY, player.vy));

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Keep player inside pool horizontally and strictly inside their assigned lane vertically
  const minX = 28;
  const maxX = POOL.width - 24;
  const laneTop = player.lane * POOL.laneHeight + 18;
  const laneBottom = (player.lane + 1) * POOL.laneHeight - 18;

  player.x = Math.max(minX, Math.min(maxX, player.x));
  if (player.y <= laneTop) {
    player.y = laneTop;
    player.vy = Math.max(0, player.vy);
  } else if (player.y >= laneBottom) {
    player.y = laneBottom;
    player.vy = Math.min(0, player.vy);
  }

  player.moving = Math.hypot(player.vx, player.vy) > 15;

  // Restore stamina gradually when resting (not stroking recently)
  const timeSinceStroke = (timestamp - player.lastStrokeTime) / 1000;
  if (timeSinceStroke > 0.45 && player.stamina < player.maxStamina) {
    player.stamina = Math.min(
      player.maxStamina,
      player.stamina + player.staminaRegenRate * dt
    );
    updateStaminaUI();
  }

  // Animate swimming stroke, flutter kick, or idle float
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 15) {
    const speedRatio = Math.min(1.4, speed / player.maxSpeedX);
    player.strokePhase += dt * (8 + 8 * speedRatio);
    player.kickPhase += dt * (14 + 10 * speedRatio);
    if (Math.random() < 0.45 * speedRatio) {
      spawnRipple(player.x - 18, player.y + (Math.random() - 0.5) * 12);
    }
  } else {
    player.idlePhase += dt * 3.2;
    if (Math.random() < 0.04) {
      spawnRipple(player.x, player.y + (Math.random() - 0.5) * 10);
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
  const speed = Math.hypot(player.vx, player.vy);
  const isSwimming = speed > 15;

  // Idle bobbing vs. swimming body roll
  const bobY = isSwimming
    ? Math.sin(player.strokePhase * 2) * 1.5
    : Math.sin(player.idlePhase) * 2.2;
  const bodyTilt = isSwimming
    ? (player.vy / player.maxSpeedY) * 0.18 + Math.sin(player.strokePhase) * 0.05
    : Math.sin(player.idlePhase * 0.7) * 0.04;

  ctx.save();
  ctx.translate(player.x, player.y + bobY);
  ctx.rotate(bodyTilt);

  // Subtle shadow under swimmer
  ctx.fillStyle = "rgba(12, 74, 110, 0.28)";
  ctx.beginPath();
  ctx.ellipse(-2, 4, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Fluttering legs (back)
  const kickLeft = isSwimming
    ? Math.sin(player.kickPhase) * 5
    : Math.sin(player.idlePhase * 1.2) * 1.5;
  const kickRight = isSwimming
    ? Math.sin(player.kickPhase + Math.PI) * 5
    : Math.sin(player.idlePhase * 1.2 + Math.PI) * 1.5;

  ctx.strokeStyle = "#fed7aa";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(-12, -4);
  ctx.lineTo(-24, -5 + kickLeft);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-12, 4);
  ctx.lineTo(-24, 5 + kickRight);
  ctx.stroke();

  // Back arm (alternating freestyle stroke or gentle idle tread)
  const backArmAngle = isSwimming
    ? Math.sin(player.strokePhase + Math.PI) * 1.1
    : Math.sin(player.idlePhase) * 0.25;
  drawArm(-2, -9, backArmAngle, -1);

  // Torso (orange swimsuit)
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Swimsuit stripe accent for visual consistency
  ctx.strokeStyle = "#fdba74";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -7);
  ctx.lineTo(-8, 7);
  ctx.stroke();

  // Front arm
  const frontArmAngle = isSwimming
    ? Math.sin(player.strokePhase) * 1.1
    : -Math.sin(player.idlePhase) * 0.25;
  drawArm(-2, 9, frontArmAngle, 1);

  // Head / yellow swim cap
  ctx.fillStyle = "#fde047";
  ctx.beginPath();
  ctx.arc(13, 0, 7, 0, Math.PI * 2);
  ctx.fill();

  // Goggles
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(16, -4, 3.5, 8);

  ctx.restore();
}

function drawArm(originX, originY, angle, side) {
  ctx.save();
  ctx.translate(originX, originY);
  ctx.rotate(angle * side);

  ctx.strokeStyle = "#fed7aa";
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, side * 5);
  ctx.stroke();

  // Hand
  ctx.fillStyle = "#fed7aa";
  ctx.beginPath();
  ctx.arc(14, side * 5.5, 2.5, 0, Math.PI * 2);
  ctx.fill();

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
