const canvas = document.getElementById("poolCanvas");
const ctx = canvas.getContext("2d");

const laneDisplay = document.getElementById("lane-display");
const staminaFill = document.getElementById("stamina-fill");
const staminaDisplay = document.getElementById("stamina-display");
const timerDisplay = document.getElementById("timer-display");
const statusDisplay = document.getElementById("status-display");
const flowSwitchBtn = document.getElementById("flow-switch-btn");
const flowStatus = document.getElementById("flow-status");
const zoneSwitchBtn = document.getElementById("zone-switch-btn");
const zoneStatus = document.getElementById("zone-status");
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

const LEVEL_1 = {
  name: "Level 1: Beginner Sprint",
  targetTime: 15.0,
  countdownDuration: 3, // seconds: 3, 2, 1, GO!
};

let player;
let ripples = [];
let obstacles = [];
let floatingWarnings = [];
let gameState = "countdown"; // "countdown" | "playing" | "finished"
let countdownRemaining = LEVEL_1.countdownDuration;
let startTime = 0;
let elapsedTime = 0;
let scorePenalty = 0;
let finalScore = 0;
let finalStars = 0;
let lastTimestamp = 0;

// Interactive swimming condition switches
let waterFlowActive = false;
let speedZoneTimer = 0;
const SPEED_ZONE = {
  startX: 340,
  endX: 560,
  duration: 5.0,
};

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
    staminaCostPerStroke: 13,
    staminaRegenRate: 14,
    exhausted: false,
    exhaustedRecoveryThreshold: 25,
    lastStrokeTime: 0,
    strokePhase: 0,
    idlePhase: 0,
    kickPhase: 0,
    hitFlash: 0,
    moving: false,
  };

  ripples = [];
  floatingWarnings = [];
  obstacles = createObstacles(startLane);
  waterFlowActive = false;
  speedZoneTimer = 0;
  scorePenalty = 0;
  updateSwitchUI();
  gameState = "countdown";
  countdownRemaining = LEVEL_1.countdownDuration;
  startTime = 0;
  elapsedTime = 0;
  finalScore = 0;
  finalStars = 0;

  laneDisplay.textContent = String(player.lane + 1);
  updateStaminaUI();
  timerDisplay.textContent = "0.00s";
  statusDisplay.textContent = "Get Ready";
  statusDisplay.classList.remove("finished");
}

function updateSwitchUI() {
  flowStatus.textContent = waterFlowActive ? "Tailwind" : "Calm";
  flowSwitchBtn.classList.toggle("active", waterFlowActive);

  if (speedZoneTimer > 0) {
    zoneStatus.textContent = `${speedZoneTimer.toFixed(1)}s`;
    zoneSwitchBtn.classList.add("active");
  } else {
    zoneStatus.textContent = "Off";
    zoneSwitchBtn.classList.remove("active");
  }
}

function toggleWaterFlow() {
  waterFlowActive = !waterFlowActive;
  updateSwitchUI();
}

function activateSpeedZone() {
  speedZoneTimer = SPEED_ZONE.duration;
  updateSwitchUI();
}

function createObstacles(laneIndex) {
  const laneTop = laneIndex * POOL.laneHeight;
  const laneH = POOL.laneHeight;
  const centerY = laneTop + laneH * 0.5;

  return [
    {
      baseX: 250,
      baseY: centerY,
      x: 250,
      y: centerY,
      radius: 14,
      kind: "ring",
      pattern: "vertical",
      range: laneH * 0.3,
      speed: 2.2,
      phase: 0,
      cooldown: 0,
    },
    {
      baseX: 430,
      baseY: laneTop + laneH * 0.32,
      x: 430,
      y: laneTop + laneH * 0.32,
      radius: 15,
      kind: "buoy",
      pattern: "horizontal",
      range: 55,
      speed: 2.0,
      phase: 1.2,
      cooldown: 0,
    },
    {
      baseX: 600,
      baseY: centerY,
      x: 600,
      y: centerY,
      radius: 14,
      kind: "ring",
      pattern: "orbit",
      range: 24,
      speed: 2.4,
      phase: 2.1,
      cooldown: 0,
    },
    {
      baseX: 745,
      baseY: centerY,
      x: 745,
      y: centerY,
      radius: 15,
      kind: "buoy",
      pattern: "vertical",
      range: laneH * 0.3,
      speed: 2.8,
      phase: 3.1,
      cooldown: 0,
    },
  ];
}

function updateObstacles(dt) {
  for (const obs of obstacles) {
    obs.phase += dt * obs.speed;
    if (obs.pattern === "vertical") {
      obs.x = obs.baseX;
      obs.y = obs.baseY + Math.sin(obs.phase) * obs.range;
    } else if (obs.pattern === "horizontal") {
      obs.x = obs.baseX + Math.sin(obs.phase) * obs.range;
      obs.y = obs.baseY;
    } else if (obs.pattern === "orbit") {
      obs.x = obs.baseX + Math.cos(obs.phase) * obs.range;
      obs.y = obs.baseY + Math.sin(obs.phase) * obs.range;
    }

    if (obs.cooldown > 0) {
      obs.cooldown = Math.max(0, obs.cooldown - dt);
    }
  }

  for (let i = floatingWarnings.length - 1; i >= 0; i--) {
    const w = floatingWarnings[i];
    w.y -= 28 * dt;
    w.alpha -= 1.1 * dt;
    if (w.alpha <= 0) {
      floatingWarnings.splice(i, 1);
    }
  }
}

function checkObstacleCollisions() {
  for (const obs of obstacles) {
    if (obs.cooldown > 0) continue;

    const dx = player.x - obs.x;
    const dy = player.y - obs.y;
    const dist = Math.hypot(dx, dy);
    const minDist = player.radius + obs.radius - 3;

    if (dist < minDist) {
      obs.cooldown = 0.65;
      player.hitFlash = 0.35;
      player.vx = Math.min(player.vx * 0.25, -45);
      player.stamina = Math.max(0, player.stamina - 8);
      scorePenalty += 50;
      updateStaminaUI();
      spawnRipple(obs.x, obs.y);
      floatingWarnings.push({
        x: player.x,
        y: player.y - 22,
        text: "-50 PTS",
        alpha: 1,
      });
      break;
    }
  }
}

function updateStaminaUI() {
  const pct = Math.max(0, Math.min(100, Math.round(player.stamina)));
  staminaFill.style.width = `${pct}%`;
  staminaDisplay.textContent = player.exhausted ? `${pct}% (Tired)` : `${pct}%`;

  if (player.exhausted || pct <= 25) {
    staminaFill.style.backgroundColor = "#ef4444";
  } else if (pct > 50) {
    staminaFill.style.backgroundColor = "#22c55e";
  } else {
    staminaFill.style.backgroundColor = "#eab308";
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
  if (!e.repeat && key === "f") toggleWaterFlow();
  if (!e.repeat && key === "z") activateSpeedZone();

  // Timed key press for swimming strokes (ignore held key auto-repeat)
  if (!e.repeat && (key === " " || key === "arrowright" || key === "d")) {
    triggerSwimStroke(performance.now());
  }
}

function triggerSwimStroke(nowMs) {
  if (gameState !== "playing") return;

  // Strict stamina cap: exhausted swimmers must rest until 25% stamina
  if (player.exhausted) {
    player.vx = Math.min(player.maxSpeedX * 0.25, player.vx + 20);
    spawnRipple(player.x - 12, player.y);
    return;
  }

  const dtSinceLast = (nowMs - player.lastStrokeTime) / 1000;
  player.lastStrokeTime = nowMs;

  // Timed rhythm window: 0.22s - 0.65s is efficient; mashing (<0.14s) wastes stamina
  let speedMultiplier = 1.0;
  let costMultiplier = 1.0;
  if (dtSinceLast >= 0.22 && dtSinceLast <= 0.65) {
    speedMultiplier = 1.35;
    costMultiplier = 0.85;
  } else if (dtSinceLast < 0.14) {
    speedMultiplier = 0.4;
    costMultiplier = 1.4;
  }

  const strokeCost = player.staminaCostPerStroke * costMultiplier;
  player.stamina = Math.max(0, Math.min(player.maxStamina, player.stamina - strokeCost));
  if (player.stamina <= 0) {
    player.exhausted = true;
  }

  player.vx = Math.min(
    player.maxSpeedX,
    player.vx + player.strokeImpulse * speedMultiplier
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
flowSwitchBtn.addEventListener("click", toggleWaterFlow);
zoneSwitchBtn.addEventListener("click", activateSpeedZone);
restartBtn.addEventListener("click", resetGame);

function spawnRipple(x, y) {
  ripples.push({
    x,
    y,
    radius: 4,
    alpha: 0.65,
  });
}

function calculateScore(timeSec, staminaPct) {
  const timeBonus = Math.max(0, Math.round((LEVEL_1.targetTime - timeSec) * 100));
  const staminaBonus = Math.round(staminaPct * 3);
  const score = Math.max(0, 500 + timeBonus + staminaBonus - scorePenalty);

  let stars = 1;
  if (timeSec <= LEVEL_1.targetTime) stars = 2;
  if (timeSec <= LEVEL_1.targetTime * 0.75) stars = 3;

  return { score, stars };
}

function update(dt, timestamp) {
  if (gameState === "countdown") {
    countdownRemaining -= dt;
    if (countdownRemaining <= 0) {
      gameState = "playing";
      startTime = timestamp;
      statusDisplay.textContent = "Swimming";
    }
    player.idlePhase += dt * 3.2;
    updateRipples(dt);
    return;
  }

  if (gameState === "finished") {
    updateRipples(dt);
    return;
  }

  let dy = 0;

  if (keys.down) dy += 1;
  if (keys.up) dy -= 1;

  if (gameState === "playing") {
    elapsedTime = (timestamp - startTime) / 1000;
    timerDisplay.textContent = `${elapsedTime.toFixed(2)}s`;
  }

  // Update temporary speed control zone timer
  if (speedZoneTimer > 0) {
    speedZoneTimer = Math.max(0, speedZoneTimer - dt);
    updateSwitchUI();
  }

  const inSpeedZone =
    speedZoneTimer > 0 &&
    player.x >= SPEED_ZONE.startX &&
    player.x <= SPEED_ZONE.endX;

  // Smooth water drag on horizontal velocity (driven by timed key presses)
  const effectiveDragX = inSpeedZone ? player.dragX * 0.55 : player.dragX;
  player.vx -= player.vx * Math.min(1, effectiveDragX * dt);
  if (waterFlowActive) {
    player.vx += 110 * dt;
  }
  if (keys.left) {
    player.vx = Math.max(-player.maxSpeedX * 0.4, player.vx - 260 * dt);
  }

  // Smooth vertical movement within the assigned lane
  if (dy !== 0) {
    player.vy += dy * player.accelY * dt;
  } else {
    player.vy -= player.vy * Math.min(1, player.dragY * dt);
  }

  const maxAllowedX = inSpeedZone ? player.maxSpeedX * 1.35 : player.maxSpeedX;
  player.vx = Math.max(-player.maxSpeedX * 0.4, Math.min(maxAllowedX, player.vx));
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

  // Restore stamina gradually when resting (not stroking for 0.6s)
  const timeSinceStroke = (timestamp - player.lastStrokeTime) / 1000;
  if (timeSinceStroke > 0.6 && player.stamina < player.maxStamina) {
    player.stamina = Math.min(
      player.maxStamina,
      player.stamina + player.staminaRegenRate * dt
    );
    if (player.exhausted && player.stamina >= player.exhaustedRecoveryThreshold) {
      player.exhausted = false;
    }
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
  updateObstacles(dt);
  checkObstacleCollisions();

  // Check finish line
  if (player.x + player.radius >= POOL.finishX) {
    gameState = "finished";
    const result = calculateScore(elapsedTime, player.stamina);
    finalScore = result.score;
    finalStars = result.stars;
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

function drawConditionOverlays(timeSec) {
  // Water flow current indicators
  if (waterFlowActive) {
    ctx.save();
    ctx.strokeStyle = "rgba(186, 230, 253, 0.45)";
    ctx.lineWidth = 2.5;
    const shift = (timeSec * 90) % 60;
    for (let y = 35; y < POOL.height; y += POOL.laneHeight) {
      for (let x = 90 + shift; x < POOL.finishX - 30; x += 60) {
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 5);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x - 6, y + 5);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Temporary speed control zone highlight
  if (speedZoneTimer > 0) {
    const laneTop = player.lane * POOL.laneHeight;
    const zoneWidth = SPEED_ZONE.endX - SPEED_ZONE.startX;
    ctx.save();
    ctx.fillStyle = "rgba(45, 212, 191, 0.24)";
    ctx.fillRect(SPEED_ZONE.startX, laneTop + 3, zoneWidth, POOL.laneHeight - 6);

    ctx.strokeStyle = "#2dd4bf";
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(SPEED_ZONE.startX, laneTop + 3, zoneWidth, POOL.laneHeight - 6);
    ctx.setLineDash([]);

    ctx.fillStyle = "#ccfbf1";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `SPEED ZONE (${speedZoneTimer.toFixed(1)}s)`,
      SPEED_ZONE.startX + zoneWidth / 2,
      laneTop + 16
    );
    ctx.restore();
  }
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

function drawObstacles() {
  for (const obs of obstacles) {
    // Visual movement path & warning indicator
    ctx.save();
    ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    if (obs.pattern === "vertical") {
      ctx.moveTo(obs.baseX, obs.baseY - obs.range);
      ctx.lineTo(obs.baseX, obs.baseY + obs.range);
    } else if (obs.pattern === "horizontal") {
      ctx.moveTo(obs.baseX - obs.range, obs.baseY);
      ctx.lineTo(obs.baseX + obs.range, obs.baseY);
    } else if (obs.pattern === "orbit") {
      ctx.arc(obs.baseX, obs.baseY, obs.range, 0, Math.PI * 2);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.save();
    ctx.translate(obs.x, obs.y);

    // Pulsing warning ring
    const pulse = 0.5 + 0.5 * Math.sin(obs.phase * 2);
    ctx.strokeStyle = `rgba(239, 68, 68, ${0.25 + pulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, obs.radius + 4 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();

    // Water shadow
    ctx.fillStyle = "rgba(12, 74, 110, 0.3)";
    ctx.beginPath();
    ctx.arc(0, 3, obs.radius + 1, 0, Math.PI * 2);
    ctx.fill();

    if (obs.kind === "ring") {
      // Inflatable swim ring
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, obs.radius - 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, obs.radius - 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      // Floating buoy
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(0, 0, obs.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.arc(0, 0, obs.radius * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawPlayer() {
  if (player.hitFlash > 0) {
    player.hitFlash = Math.max(0, player.hitFlash - 0.016);
  }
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

  // Torso (orange swimsuit, flashes red briefly on obstacle hit)
  ctx.fillStyle = player.hitFlash > 0 ? "#ef4444" : "#f97316";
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

function drawFloatingWarnings() {
  ctx.save();
  ctx.font = "bold 15px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const w of floatingWarnings) {
    ctx.fillStyle = `rgba(254, 202, 202, ${w.alpha})`;
    ctx.strokeStyle = `rgba(153, 27, 27, ${w.alpha})`;
    ctx.lineWidth = 3;
    ctx.strokeText(w.text, w.x, w.y);
    ctx.fillText(w.text, w.x, w.y);
  }
  ctx.restore();
}

function drawCountdownOverlay() {
  if (gameState !== "countdown") return;

  const countNum = Math.ceil(countdownRemaining);
  const label = countNum > 0 ? String(countNum) : "GO!";

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.35)";
  ctx.fillRect(0, 0, POOL.width, POOL.height);

  ctx.fillStyle = "#fde047";
  ctx.font = "bold 72px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, POOL.width / 2, POOL.height / 2 - 10);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 18px system-ui, sans-serif";
  ctx.fillText(
    `${LEVEL_1.name} — Target: ${LEVEL_1.targetTime.toFixed(0)}s`,
    POOL.width / 2,
    POOL.height / 2 + 48
  );
  ctx.restore();
}

function drawFinishOverlay() {
  if (gameState !== "finished") return;

  const starText = "★".repeat(finalStars) + "☆".repeat(3 - finalStars);

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.65)";
  ctx.fillRect(0, 0, POOL.width, POOL.height);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 38px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Level 1 Complete!", POOL.width / 2, POOL.height / 2 - 58);

  ctx.fillStyle = "#fde047";
  ctx.font = "32px system-ui, sans-serif";
  ctx.fillText(starText, POOL.width / 2, POOL.height / 2 - 14);

  ctx.font = "20px system-ui, sans-serif";
  ctx.fillStyle = "#bae6fd";
  ctx.fillText(
    `Race Time: ${elapsedTime.toFixed(2)}s   |   Score: ${finalScore}`,
    POOL.width / 2,
    POOL.height / 2 + 28
  );

  ctx.font = "16px system-ui, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText(
    "Press R or click Restart to race again",
    POOL.width / 2,
    POOL.height / 2 + 64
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
  drawConditionOverlays(timestamp / 1000);
  drawStartAndFinish();
  drawRipples();
  drawObstacles();
  drawPlayer();
  drawFloatingWarnings();
  drawCountdownOverlay();
  drawFinishOverlay();

  requestAnimationFrame(loop);
}

resetGame();
requestAnimationFrame(loop);
