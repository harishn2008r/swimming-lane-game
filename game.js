const canvas = document.getElementById("poolCanvas");
const ctx = canvas.getContext("2d");

const levelTitle = document.getElementById("level-title");
const lvl1Btn = document.getElementById("lvl1-btn");
const lvl2Btn = document.getElementById("lvl2-btn");
const lvl3Btn = document.getElementById("lvl3-btn");
const lvl4Btn = document.getElementById("lvl4-btn");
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

const ADVANCED_SIM_DATA = {
  stamina: {
    exhaustedThreshold: 25,
    restDelayOutside: 1.0,
    restDelayInRecovery: 0.25,
    recoveryMultiplier: 2.2,
    rhythmCostMultiplier: 0.85,
    mashCostMultiplier: 1.4,
    headCurrentCostMultiplier: 1.2,
    tailCurrentCostMultiplier: 0.75,
  },
  speedGovernor: {
    rhythmSurgeMultiplier: 1.2,
    rhythmSurgeDuration: 1.5,
    hitSlowMultiplier: 0.65,
    hitSlowDuration: 1.2,
    speedZoneMultiplier: 1.35,
    tailwindCurrentMultiplier: 1.15,
    headCurrentMultiplier: 0.85,
  },
  environmentalSwitches: {
    flowBoostAccel: 110,
    speedZoneStartX: 340,
    speedZoneEndX: 560,
    speedZoneDuration: 5.0,
  },
  obstacles: {
    hitCooldown: 0.65,
    hitPenaltyPoints: 50,
    hitStaminaLoss: 8,
    hitKnockbackVx: -45,
  },
};

const LEVELS = {
  1: {
    id: 1,
    name: "Level 1: Beginner Sprint",
    targetTime: 15.0,
    targetScore: 600,
    timeLimit: null, // No hard fail timer on Level 1
    countdownDuration: 3,
    maxStamina: 100,
    staminaCostPerStroke: 13,
    staminaRegenRate: 8,
    maxSpeedX: 280,
  },
  2: {
    id: 2,
    name: "Level 2: Pro Current Challenge",
    targetTime: 12.5,
    targetScore: 850,
    timeLimit: 15.0, // Strict 15.0s limit
    countdownDuration: 3,
    maxStamina: 80,
    staminaCostPerStroke: 15,
    staminaRegenRate: 5,
    maxSpeedX: 250,
  },
  3: {
    id: 3,
    name: "Level 3: Championship Rapid",
    targetTime: 11.5,
    targetScore: 1100,
    timeLimit: 13.5, // Strict 13.5s limit
    countdownDuration: 3,
    maxStamina: 75,
    staminaCostPerStroke: 16,
    staminaRegenRate: 4,
    maxSpeedX: 240,
  },
  4: {
    id: 4,
    name: "Level 4: Grand Championship Finale",
    targetTime: 10.5,
    targetScore: 1350,
    timeLimit: 12.5,
    countdownDuration: 3,
    maxStamina: 70,
    staminaCostPerStroke: 16,
    staminaRegenRate: 3.5,
    maxSpeedX: 235,
  },
};

let currentLevel = 1;
let unlockedLevel = Number(localStorage.getItem("swim_unlocked_level") || "1");

let player;
let ripples = [];
let obstacles = [];
let envZones = [];
let bgObjects = [];
let competitors = [];
let audience = [];
let floatingWarnings = [];
let gameState = "countdown"; // "countdown" | "playing" | "finished" | "lost"
let countdownRemaining = LEVELS[1].countdownDuration;
let startTime = 0;
let elapsedTime = 0;
let scorePenalty = 0;
let hitsCount = 0;
let finalScore = 0;
let finalStars = 0;
let scoreBreakdown = null;
let lastTimestamp = 0;

// Interactive swimming condition switches
let waterFlowActive = false;
let speedZoneTimer = 0;
const SPEED_ZONE = {
  startX: ADVANCED_SIM_DATA.environmentalSwitches.speedZoneStartX,
  endX: ADVANCED_SIM_DATA.environmentalSwitches.speedZoneEndX,
  duration: ADVANCED_SIM_DATA.environmentalSwitches.speedZoneDuration,
};

function updateLevelUI() {
  const cfg = LEVELS[currentLevel];
  levelTitle.textContent = cfg.name;
  lvl1Btn.classList.toggle("active", currentLevel === 1);
  lvl2Btn.classList.toggle("active", currentLevel === 2);
  lvl3Btn.classList.toggle("active", currentLevel === 3);
  lvl4Btn.classList.toggle("active", currentLevel === 4);

  if (unlockedLevel >= 2) {
    lvl2Btn.disabled = false;
    lvl2Btn.textContent = "Level 2";
  } else {
    lvl2Btn.disabled = true;
    lvl2Btn.textContent = "🔒 Level 2";
  }

  if (unlockedLevel >= 3) {
    lvl3Btn.disabled = false;
    lvl3Btn.textContent = "Level 3";
  } else {
    lvl3Btn.disabled = true;
    lvl3Btn.textContent = "🔒 Level 3";
  }

  if (unlockedLevel >= 4) {
    lvl4Btn.disabled = false;
    lvl4Btn.textContent = "Level 4";
  } else {
    lvl4Btn.disabled = true;
    lvl4Btn.textContent = "🔒 Level 4";
  }
}

function selectLevel(levelId) {
  if (levelId > unlockedLevel) return;
  currentLevel = levelId;
  resetGame();
}

function resetGame() {
  const cfg = LEVELS[currentLevel];
  const startLane = 2; // 0-indexed (Lane 3)
  player = {
    x: POOL.startX - 18,
    y: (startLane + 0.5) * POOL.laneHeight,
    vx: 0,
    vy: 0,
    lane: startLane,
    radius: 18,
    maxSpeedX: cfg.maxSpeedX,
    maxSpeedY: 160,
    accelY: 850,
    dragX: 2.6,
    dragY: 7.0,
    strokeImpulse: 125,
    stamina: cfg.maxStamina,
    maxStamina: cfg.maxStamina,
    staminaCostPerStroke: cfg.staminaCostPerStroke,
    staminaRegenRate: cfg.staminaRegenRate,
    exhausted: false,
    exhaustedRecoveryThreshold: ADVANCED_SIM_DATA.stamina.exhaustedThreshold,
    lastStrokeTime: 0,
    strokePhase: 0,
    idlePhase: 0,
    kickPhase: 0,
    hitFlash: 0,
    slowTimer: 0,
    rhythmStreak: 0,
    rhythmSurgeTimer: 0,
    moving: false,
  };

  ripples = [];
  floatingWarnings = [];
  obstacles = createObstacles(startLane, currentLevel);
  envZones = generateRandomizedZones(currentLevel);
  bgObjects = createBackgroundObjects();
  competitors = createCompetitors(startLane);
  if (audience.length === 0) audience = createAudience();
  waterFlowActive = false;
  speedZoneTimer = 0;
  scorePenalty = 0;
  hitsCount = 0;
  scoreBreakdown = null;
  updateSwitchUI();
  updateLevelUI();
  gameState = "countdown";
  countdownRemaining = cfg.countdownDuration;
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

function createAudience() {
  const spectators = [];
  const colors = ["#f43f5e", "#38bdf8", "#facc15", "#a855f7", "#22c55e", "#fb923c"];
  for (let x = 22; x < POOL.width - 15; x += 22) {
    spectators.push({
      x,
      y: 12,
      color: colors[Math.floor(Math.random() * colors.length)],
      phase: Math.random() * Math.PI * 2,
      speed: 3 + Math.random() * 3,
    });
  }
  return spectators;
}

function createCompetitors(playerLane) {
  const capColors = ["#38bdf8", "#f43f5e", "#fde047", "#a855f7", "#4ade80"];
  const list = [];
  for (let lane = 0; lane < POOL.laneCount; lane++) {
    if (lane === playerLane) continue;
    list.push({
      lane,
      x: POOL.startX - 18,
      y: (lane + 0.5) * POOL.laneHeight,
      speed: 65 + Math.random() * 35,
      strokePhase: Math.random() * Math.PI * 2,
      capColor: capColors[lane],
    });
  }
  return list;
}

function updateCompetitors(dt) {
  for (const c of competitors) {
    c.strokePhase += dt * 9;
    if (gameState === "playing" && c.x < POOL.finishX + 10) {
      c.x += c.speed * dt;
    }
  }
}

function createBackgroundObjects() {
  const objs = [];
  const otherLanes = [0, 1, 3, 4];
  for (const lane of otherLanes) {
    const y = (lane + 0.5) * POOL.laneHeight;
    objs.push({
      x: 120 + Math.random() * 600,
      y,
      baseY: y,
      speedX: (Math.random() < 0.5 ? 1 : -1) * (18 + Math.random() * 22),
      radius: 8 + Math.random() * 4,
      phase: Math.random() * Math.PI * 2,
      color: lane % 2 === 0 ? "#38bdf8" : "#f472b6",
    });
  }
  return objs;
}

function updateBackgroundObjects(dt) {
  for (const obj of bgObjects) {
    obj.x += obj.speedX * dt;
    obj.phase += dt * 2.5;
    obj.y = obj.baseY + Math.sin(obj.phase) * 4;
    if (obj.x < 40) obj.x = POOL.width - 40;
    if (obj.x > POOL.width - 40) obj.x = 40;
  }
}

function generateRandomizedZones(levelId) {
  const zoneCount = levelId >= 3 ? 4 : levelId === 2 ? 3 : 2;
  const poolStart = 165;
  const poolEnd = 795;
  const slotWidth = (poolEnd - poolStart) / zoneCount;

  // Build a randomized sequence of zone types; ensure at least one recovery zone
  const types = ["recovery", Math.random() < 0.5 ? "head" : "tail"];
  if (zoneCount >= 3) {
    types.push(Math.random() < 0.6 ? "head" : "tail");
  }
  if (zoneCount === 4) {
    types.push(Math.random() < 0.65 ? "head" : "tail");
  }
  // Shuffle types
  for (let i = types.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [types[i], types[j]] = [types[j], types[i]];
  }

  return types.map((type, idx) => {
    const slotStart = poolStart + idx * slotWidth;
    const width = type === "recovery" && levelId === 3
      ? 72
      : 90 + Math.floor(Math.random() * 40);
    const maxOffset = Math.max(0, slotWidth - width - 16);
    const startX = Math.round(slotStart + 8 + Math.random() * maxOffset);
    const endX = startX + width;

    if (type === "recovery") {
      return {
        type,
        startX,
        endX,
        direction: 0,
        force: 0,
        regenMultiplier: ADVANCED_SIM_DATA.stamina.recoveryMultiplier,
        label: "RECOVERY +",
      };
    }

    const isHead = type === "head";
    const baseForce = levelId === 4 ? 195 : levelId === 3 ? 175 : levelId === 2 ? 140 : 80;
    const force = baseForce + Math.floor(Math.random() * 35);
    return {
      type,
      startX,
      endX,
      direction: isHead ? -1 : 1,
      force,
      regenMultiplier: 1.0,
      label: isHead ? "HEAD CURRENT ◀" : "TAIL CURRENT ▶",
    };
  });
}

function getActiveEnvZone() {
  for (const zone of envZones) {
    if (player.x >= zone.startX && player.x <= zone.endX) {
      return zone;
    }
  }
  return null;
}

function createObstacles(laneIndex, levelId) {
  const laneTop = laneIndex * POOL.laneHeight;
  const laneH = POOL.laneHeight;
  const centerY = laneTop + laneH * 0.5;

  if (levelId === 4) {
    return [
      { baseX: 190, baseY: centerY, x: 190, y: centerY, radius: 14, kind: "ring", pattern: "vertical", range: laneH * 0.34, speed: 3.9, phase: 0, cooldown: 0 },
      { baseX: 295, baseY: laneTop + laneH * 0.3, x: 295, y: laneTop + laneH * 0.3, radius: 15, kind: "buoy", pattern: "horizontal", range: 55, speed: 3.5, phase: 0.7, cooldown: 0 },
      { baseX: 405, baseY: centerY, x: 405, y: centerY, radius: 14, kind: "ring", pattern: "figure8", range: 28, speed: 3.6, phase: 1.4, cooldown: 0 },
      { baseX: 515, baseY: centerY, x: 515, y: centerY, radius: 15, kind: "buoy", pattern: "orbit", range: 26, speed: 3.8, phase: 2.1, cooldown: 0 },
      { baseX: 620, baseY: laneTop + laneH * 0.7, x: 620, y: laneTop + laneH * 0.7, radius: 14, kind: "ring", pattern: "horizontal", range: 55, speed: 3.6, phase: 0.3, cooldown: 0 },
      { baseX: 715, baseY: centerY, x: 715, y: centerY, radius: 15, kind: "buoy", pattern: "vertical", range: laneH * 0.34, speed: 4.1, phase: 1.9, cooldown: 0 },
      { baseX: 790, baseY: centerY, x: 790, y: centerY, radius: 14, kind: "ring", pattern: "figure8", range: 24, speed: 3.9, phase: 2.8, cooldown: 0 },
    ];
  }

  if (levelId === 3) {
    return [
      { baseX: 200, baseY: centerY, x: 200, y: centerY, radius: 14, kind: "ring", pattern: "vertical", range: laneH * 0.34, speed: 3.6, phase: 0, cooldown: 0 },
      { baseX: 325, baseY: laneTop + laneH * 0.3, x: 325, y: laneTop + laneH * 0.3, radius: 15, kind: "buoy", pattern: "horizontal", range: 55, speed: 3.2, phase: 0.9, cooldown: 0 },
      { baseX: 455, baseY: centerY, x: 455, y: centerY, radius: 14, kind: "ring", pattern: "figure8", range: 28, speed: 3.1, phase: 1.8, cooldown: 0 },
      { baseX: 585, baseY: laneTop + laneH * 0.7, x: 585, y: laneTop + laneH * 0.7, radius: 15, kind: "buoy", pattern: "horizontal", range: 55, speed: 3.4, phase: 2.4, cooldown: 0 },
      { baseX: 695, baseY: centerY, x: 695, y: centerY, radius: 14, kind: "ring", pattern: "vertical", range: laneH * 0.34, speed: 3.8, phase: 1.1, cooldown: 0 },
      { baseX: 785, baseY: centerY, x: 785, y: centerY, radius: 15, kind: "buoy", pattern: "orbit", range: 22, speed: 3.7, phase: 2.9, cooldown: 0 },
    ];
  }

  if (levelId === 2) {
    return [
      {
        baseX: 220,
        baseY: centerY,
        x: 220,
        y: centerY,
        radius: 14,
        kind: "ring",
        pattern: "vertical",
        range: laneH * 0.32,
        speed: 3.1,
        phase: 0,
        cooldown: 0,
      },
      {
        baseX: 370,
        baseY: laneTop + laneH * 0.32,
        x: 370,
        y: laneTop + laneH * 0.32,
        radius: 15,
        kind: "buoy",
        pattern: "horizontal",
        range: 60,
        speed: 2.7,
        phase: 1.0,
        cooldown: 0,
      },
      {
        baseX: 520,
        baseY: centerY,
        x: 520,
        y: centerY,
        radius: 14,
        kind: "ring",
        pattern: "orbit",
        range: 26,
        speed: 3.0,
        phase: 2.0,
        cooldown: 0,
      },
      {
        baseX: 660,
        baseY: laneTop + laneH * 0.68,
        x: 660,
        y: laneTop + laneH * 0.68,
        radius: 15,
        kind: "buoy",
        pattern: "horizontal",
        range: 55,
        speed: 2.9,
        phase: 0.5,
        cooldown: 0,
      },
      {
        baseX: 770,
        baseY: centerY,
        x: 770,
        y: centerY,
        radius: 15,
        kind: "buoy",
        pattern: "vertical",
        range: laneH * 0.32,
        speed: 3.3,
        phase: 1.7,
        cooldown: 0,
      },
    ];
  }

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
    } else if (obs.pattern === "figure8") {
      obs.x = obs.baseX + Math.sin(obs.phase) * obs.range;
      obs.y = obs.baseY + Math.sin(obs.phase * 2) * (obs.range * 0.65);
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
      obs.cooldown = ADVANCED_SIM_DATA.obstacles.hitCooldown;
      player.hitFlash = 0.35;
      player.slowTimer = ADVANCED_SIM_DATA.speedGovernor.hitSlowDuration;
      player.rhythmStreak = 0;
      player.rhythmSurgeTimer = 0;

      // Separate swimmer cleanly from obstacle to prevent clipping
      if (dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        player.x = obs.x + nx * minDist;
        player.y = obs.y + ny * minDist;
      }

      player.vx = Math.min(player.vx * 0.25, ADVANCED_SIM_DATA.obstacles.hitKnockbackVx);
      player.stamina = Math.max(0, player.stamina - ADVANCED_SIM_DATA.obstacles.hitStaminaLoss);
      scorePenalty += ADVANCED_SIM_DATA.obstacles.hitPenaltyPoints;
      hitsCount += 1;
      updateStaminaUI();
      spawnRipple(obs.x, obs.y);
      floatingWarnings.push({
        x: player.x,
        y: player.y - 22,
        text: `-${ADVANCED_SIM_DATA.obstacles.hitPenaltyPoints} PTS (SLOWED)`,
        alpha: 1,
      });
      break;
    }
  }
}

function updateStaminaUI() {
  const pct = Math.max(
    0,
    Math.min(100, Math.round((player.stamina / player.maxStamina) * 100))
  );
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
  const key = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
    e.preventDefault();
  }

  if (key === "arrowup" || key === "w") keys.up = true;
  if (key === "arrowdown" || key === "s") keys.down = true;
  if (key === "arrowleft" || key === "a") keys.left = true;
  if (key === "arrowright" || key === "d") keys.right = true;
  if (key === "r") resetGame();
  if (key === "n" && gameState === "finished" && currentLevel < 4) {
    selectLevel(currentLevel + 1);
  }
  if (!e.repeat && key === "f") toggleWaterFlow();
  if (!e.repeat && key === "z") activateSpeedZone();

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
    costMultiplier = ADVANCED_SIM_DATA.stamina.rhythmCostMultiplier;
    player.rhythmStreak += 1;
    if (player.rhythmStreak >= 3) {
      player.rhythmSurgeTimer = ADVANCED_SIM_DATA.speedGovernor.rhythmSurgeDuration;
      player.rhythmStreak = 0;
      floatingWarnings.push({
        x: player.x,
        y: player.y - 24,
        text: "RHYTHM SURGE!",
        alpha: 1,
      });
    }
  } else if (dtSinceLast < 0.14) {
    speedMultiplier = 0.4;
    costMultiplier = ADVANCED_SIM_DATA.stamina.mashCostMultiplier;
    player.rhythmStreak = 0;
  } else {
    player.rhythmStreak = 0;
  }

  const activeZone = getActiveEnvZone();
  let currentCostFactor = 1.0;
  if (activeZone && activeZone.direction !== 0) {
    currentCostFactor =
      activeZone.direction < 0
        ? ADVANCED_SIM_DATA.stamina.headCurrentCostMultiplier
        : ADVANCED_SIM_DATA.stamina.tailCurrentCostMultiplier;
  }

  const strokeCost = player.staminaCostPerStroke * costMultiplier * currentCostFactor;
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
  const key = e.key.toLowerCase();
  if (key === "arrowup" || key === "w") keys.up = false;
  if (key === "arrowdown" || key === "s") keys.down = false;
  if (key === "arrowleft" || key === "a") keys.left = false;
  if (key === "arrowright" || key === "d") keys.right = false;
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
  if (key === "n" && gameState === "finished" && currentLevel < 4) {
    selectLevel(currentLevel + 1);
  }
  if (!e.repeat && key === "f") toggleWaterFlow();
  if (!e.repeat && key === "z") activateSpeedZone();

  if (!e.repeat && (key === " " || key === "arrowright" || key === "d")) {
    triggerSwimStroke(performance.now());
  }
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
lvl1Btn.addEventListener("click", () => selectLevel(1));
lvl2Btn.addEventListener("click", () => selectLevel(2));
lvl3Btn.addEventListener("click", () => selectLevel(3));
lvl4Btn.addEventListener("click", () => selectLevel(4));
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

function calculateScore(timeSec, staminaVal) {
  const cfg = LEVELS[currentLevel];
  const timeBonus = Math.max(0, Math.round((cfg.targetTime - timeSec) * 100));
  const staminaBonus = Math.round((staminaVal / cfg.maxStamina) * 300);
  const levelBonus =
    currentLevel === 4 ? 750 : currentLevel === 3 ? 500 : currentLevel === 2 ? 250 : 0;
  const baseScore = 500 + levelBonus;
  const score = Math.max(0, baseScore + timeBonus + staminaBonus - scorePenalty);

  let stars = 1;
  if (timeSec <= cfg.targetTime) stars = 2;
  if (timeSec <= cfg.targetTime * 0.78) stars = 3;

  let rank = "C";
  if (stars === 3 && hitsCount === 0) rank = "S";
  else if (stars === 3 || (stars === 2 && hitsCount <= 1)) rank = "A";
  else if (stars === 2) rank = "B";

  return {
    score,
    stars,
    breakdown: {
      baseScore,
      timeBonus,
      staminaBonus,
      obstaclePenalty: scorePenalty,
      hitsCount,
      rank,
    },
  };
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

  if (gameState === "finished" || gameState === "lost") {
    updateRipples(dt);
    return;
  }

  let dy = 0;

  if (keys.down) dy += 1;
  if (keys.up) dy -= 1;

  if (gameState === "playing") {
    elapsedTime = (timestamp - startTime) / 1000;
    const limit = LEVELS[currentLevel].timeLimit;
    if (limit !== null) {
      const remaining = Math.max(0, limit - elapsedTime);
      timerDisplay.textContent = `${elapsedTime.toFixed(2)}s / ${limit.toFixed(0)}s`;
      if (remaining <= 0) {
        gameState = "lost";
        statusDisplay.textContent = "Time's Up!";
        return;
      }
    } else {
      timerDisplay.textContent = `${elapsedTime.toFixed(2)}s`;
    }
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
    player.vx += ADVANCED_SIM_DATA.environmentalSwitches.flowBoostAccel * dt;
  }
  const activeZone = getActiveEnvZone();
  if (activeZone && activeZone.direction !== 0) {
    player.vx += activeZone.direction * activeZone.force * dt;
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

  // Update temporary speed patterns (slowdown from hit, surge from rhythm)
  if (player.slowTimer > 0) {
    player.slowTimer = Math.max(0, player.slowTimer - dt);
  }
  if (player.rhythmSurgeTimer > 0) {
    player.rhythmSurgeTimer = Math.max(0, player.rhythmSurgeTimer - dt);
  }

  let maxAllowedX = inSpeedZone
    ? player.maxSpeedX * ADVANCED_SIM_DATA.speedGovernor.speedZoneMultiplier
    : player.maxSpeedX;
  if (player.rhythmSurgeTimer > 0) {
    maxAllowedX *= ADVANCED_SIM_DATA.speedGovernor.rhythmSurgeMultiplier;
  }
  if (player.slowTimer > 0) {
    maxAllowedX *= ADVANCED_SIM_DATA.speedGovernor.hitSlowMultiplier;
  }
  if (activeZone && activeZone.direction !== 0) {
    maxAllowedX *=
      activeZone.direction > 0
        ? ADVANCED_SIM_DATA.speedGovernor.tailwindCurrentMultiplier
        : ADVANCED_SIM_DATA.speedGovernor.headCurrentMultiplier;
  }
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

  // Restore stamina gradually when resting (limited outside Recovery Zones)
  const isRecovery = activeZone && activeZone.type === "recovery";
  const restDelay = isRecovery
    ? ADVANCED_SIM_DATA.stamina.restDelayInRecovery
    : ADVANCED_SIM_DATA.stamina.restDelayOutside;
  const regenMultiplier = isRecovery ? activeZone.regenMultiplier : 1.0;

  const timeSinceStroke = (timestamp - player.lastStrokeTime) / 1000;
  if (timeSinceStroke > restDelay && player.stamina < player.maxStamina) {
    player.stamina = Math.min(
      player.maxStamina,
      player.stamina + player.staminaRegenRate * regenMultiplier * dt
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
  updateBackgroundObjects(dt);
  updateCompetitors(dt);
  checkObstacleCollisions();

  // Check finish line
  if (player.x + player.radius >= POOL.finishX) {
    const cfg = LEVELS[currentLevel];
    const result = calculateScore(elapsedTime, player.stamina);
    finalScore = result.score;
    finalStars = result.stars;
    scoreBreakdown = result.breakdown;

    if (finalScore < cfg.targetScore) {
      gameState = "lost";
      statusDisplay.textContent = "Score Too Low";
      return;
    }

    gameState = "finished";
    statusDisplay.textContent = "Finished!";
    statusDisplay.classList.add("finished");

    if (currentLevel < 4 && unlockedLevel < currentLevel + 1) {
      unlockedLevel = currentLevel + 1;
      localStorage.setItem("swim_unlocked_level", String(unlockedLevel));
      updateLevelUI();
    }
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
  const isRapid = currentLevel === 3;
  const grad = ctx.createLinearGradient(0, 0, 0, POOL.height);
  grad.addColorStop(0, isRapid ? "#0284c7" : "#0ea5e9");
  grad.addColorStop(0.5, isRapid ? "#0369a1" : "#0284c7");
  grad.addColorStop(1, isRapid ? "#0c4a6e" : "#0369a1");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, POOL.width, POOL.height);

  // Subtle animated water shimmer lines (faster & more turbulent in Level 3)
  ctx.save();
  ctx.strokeStyle = isRapid ? "rgba(186, 230, 253, 0.14)" : "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = isRapid ? 2.5 : 2;
  const waveSpeed = isRapid ? 4.5 : 2;
  const waveAmp = isRapid ? 6.5 : 4;
  for (let y = 20; y < POOL.height; y += 36) {
    ctx.beginPath();
    for (let x = 0; x <= POOL.width; x += 30) {
      const wave = Math.sin(x * 0.02 + timeSec * waveSpeed + y * 0.05) * waveAmp;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  // Changing ambient water surge caustics
  const surgeAlpha = 0.04 + 0.04 * Math.sin(timeSec * 1.4);
  ctx.fillStyle = `rgba(224, 242, 254, ${surgeAlpha})`;
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 170 + timeSec * (isRapid ? 45 : 22)) % (POOL.width + 80)) - 40;
    const cy = 45 + (i % 5) * POOL.laneHeight;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 38, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawConditionOverlays(timeSec) {
  const laneTop = player.lane * POOL.laneHeight;
  const laneH = POOL.laneHeight;

  // Unified environmental zones (recovery, head current, tail current)
  for (const zone of envZones) {
    const width = zone.endX - zone.startX;
    ctx.save();

    if (zone.type === "recovery") {
      ctx.fillStyle = "rgba(34, 197, 94, 0.2)";
      ctx.fillRect(zone.startX, laneTop + 4, width, laneH - 8);

      ctx.strokeStyle = "rgba(74, 222, 128, 0.75)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(zone.startX, laneTop + 4, width, laneH - 8);
      ctx.setLineDash([]);

      ctx.fillStyle = "#bbf7d0";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(zone.label, zone.startX + width / 2, laneTop + 16);
    } else {
      const isTail = zone.direction > 0;
      ctx.fillStyle = isTail
        ? "rgba(56, 189, 248, 0.22)"
        : "rgba(249, 115, 22, 0.22)";
      ctx.fillRect(zone.startX, laneTop + 4, width, laneH - 8);

      ctx.strokeStyle = isTail
        ? "rgba(186, 230, 253, 0.75)"
        : "rgba(253, 186, 116, 0.8)";
      ctx.lineWidth = 2.5;
      const spacing = 28;
      const offset = ((timeSec * 70) % spacing) * zone.direction;
      const midY = laneTop + laneH * 0.5;

      for (let x = zone.startX + 16; x < zone.endX - 12; x += spacing) {
        const cx = x + offset;
        if (cx < zone.startX + 8 || cx > zone.endX - 8) continue;
        ctx.beginPath();
        ctx.moveTo(cx - 5 * zone.direction, midY - 7);
        ctx.lineTo(cx + 4 * zone.direction, midY);
        ctx.lineTo(cx - 5 * zone.direction, midY + 7);
        ctx.stroke();
      }

      ctx.fillStyle = isTail ? "#bae6fd" : "#fed7aa";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(zone.label, zone.startX + width / 2, laneTop + laneH - 10);
    }

    ctx.restore();
  }

  // Water flow switch current indicators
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

    // Center lane guide line (pool bottom tile line) with T-marks at ends
    ctx.strokeStyle = "rgba(12, 74, 110, 0.35)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(POOL.startX + 15, centerY);
    ctx.lineTo(POOL.finishX - 15, centerY);
    ctx.stroke();

    // T-shaped approach marks
    ctx.beginPath();
    ctx.moveTo(POOL.startX + 28, centerY - 12);
    ctx.lineTo(POOL.startX + 28, centerY + 12);
    ctx.moveTo(POOL.finishX - 28, centerY - 12);
    ctx.lineTo(POOL.finishX - 28, centerY + 12);
    ctx.stroke();
  }

  // Distance markers along the pool
  ctx.font = "bold 11px system-ui, sans-serif";
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  const markers = [
    { x: 240, label: "15m" },
    { x: 450, label: "25m" },
    { x: 660, label: "40m" },
  ];
  for (const m of markers) {
    ctx.fillText(m.label, m.x, 14);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(m.x, 22);
    ctx.lineTo(m.x, POOL.height);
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

function drawBackgroundObjects() {
  for (const obj of bgObjects) {
    ctx.save();
    ctx.translate(obj.x, obj.y);
    ctx.fillStyle = obj.color;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.arc(0, 0, obj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawSpectatorStands(timeSec) {
  // Top championship grandstand strip
  ctx.save();
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(0, 0, POOL.width, 24);
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 24);
  ctx.lineTo(POOL.width, 24);
  ctx.stroke();

  // Animated cheering audience
  for (const s of audience) {
    const cheer = Math.sin(timeSec * s.speed + s.phase) * 2.5;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y + cheer, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Occasional stadium camera flash
  if (Math.sin(timeSec * 13) > 0.96) {
    const fx = ((timeSec * 317) % (POOL.width - 80)) + 40;
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(fx, 11, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStartingPlatforms() {
  const laneH = POOL.laneHeight;
  ctx.save();
  for (let i = 0; i < POOL.laneCount; i++) {
    const cy = (i + 0.5) * laneH;
    // Starting block platform
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(POOL.startX - 42, cy - 14, 24, 28);
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.strokeRect(POOL.startX - 42, cy - 14, 24, 28);

    // Block number
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), POOL.startX - 30, cy);
  }
  ctx.restore();
}

function drawCompetitors() {
  for (const c of competitors) {
    ctx.save();
    ctx.translate(c.x, c.y);

    const armSwing = gameState === "playing" ? Math.sin(c.strokePhase) * 7 : 0;
    ctx.strokeStyle = "#fed7aa";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";

    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(10 + armSwing, -13);
    ctx.moveTo(0, 8);
    ctx.lineTo(10 - armSwing, 13);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c.capColor;
    ctx.beginPath();
    ctx.arc(11, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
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
    } else if (obs.pattern === "figure8") {
      ctx.ellipse(obs.baseX, obs.baseY, obs.range, obs.range * 0.65, 0, 0, Math.PI * 2);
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

  const cfg = LEVELS[currentLevel];
  ctx.fillStyle = "#f8fafc";
  ctx.font = "600 18px system-ui, sans-serif";
  const goalText = cfg.timeLimit
    ? `${cfg.name} — Limit: ${cfg.timeLimit.toFixed(0)}s | Target Score: ${cfg.targetScore}`
    : `${cfg.name} — Target: ${cfg.targetTime.toFixed(0)}s | Target Score: ${cfg.targetScore}`;
  ctx.fillText(goalText, POOL.width / 2, POOL.height / 2 + 48);
  ctx.restore();
}

function drawFinishOverlay() {
  if (gameState !== "finished" && gameState !== "lost") return;

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
  ctx.fillRect(0, 0, POOL.width, POOL.height);
  ctx.textAlign = "center";

  if (gameState === "lost") {
    const cfg = LEVELS[currentLevel];
    const isScoreFail = finalScore > 0 && finalScore < cfg.targetScore;
    ctx.fillStyle = "#f87171";
    ctx.font = "bold 38px system-ui, sans-serif";
    ctx.fillText(
      isScoreFail
        ? `Score Too Low! (${finalScore} / ${cfg.targetScore})`
        : `Time's Up! Level ${currentLevel} Failed`,
      POOL.width / 2,
      POOL.height / 2 - 24
    );

    ctx.font = "18px system-ui, sans-serif";
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(
      isScoreFail
        ? "Avoid obstacles and save stamina to reach the target score!"
        : `Use Flow (F) and Speed Zone (Z) to beat the ${cfg.timeLimit ? cfg.timeLimit.toFixed(0) : cfg.targetTime.toFixed(0)}s limit!`,
      POOL.width / 2,
      POOL.height / 2 + 16
    );

    ctx.font = "16px system-ui, sans-serif";
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText(
      "Press R or click Restart to try again",
      POOL.width / 2,
      POOL.height / 2 + 52
    );
    ctx.restore();
    return;
  }

  const starText = "★".repeat(finalStars) + "☆".repeat(3 - finalStars);
  const bd = scoreBreakdown || {
    baseScore: 500,
    timeBonus: 0,
    staminaBonus: 0,
    obstaclePenalty: 0,
    hitsCount: 0,
    rank: "C",
  };

  ctx.fillStyle = currentLevel === 4 ? "#fde047" : "#ffffff";
  ctx.font = currentLevel === 4 ? "bold 34px system-ui, sans-serif" : "bold 36px system-ui, sans-serif";
  ctx.fillText(
    currentLevel === 4 ? "🏆 GRAND CHAMPIONSHIP WINNER!" : `Level ${currentLevel} Complete!`,
    POOL.width / 2,
    POOL.height / 2 - 96
  );

  ctx.fillStyle = "#fde047";
  ctx.font = "26px system-ui, sans-serif";
  ctx.fillText(`${starText}   (Rank ${bd.rank})`, POOL.width / 2, POOL.height / 2 - 58);

  // Final Performance Summary
  ctx.font = "16px system-ui, sans-serif";
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(
    `Time: ${elapsedTime.toFixed(2)}s (+${bd.timeBonus})  |  Stamina Bonus: +${bd.staminaBonus}  |  Hits: ${bd.hitsCount} (-${bd.obstaclePenalty})`,
    POOL.width / 2,
    POOL.height / 2 - 16
  );

  ctx.font = "bold 22px system-ui, sans-serif";
  ctx.fillStyle = "#bae6fd";
  ctx.fillText(`Total Score: ${finalScore}`, POOL.width / 2, POOL.height / 2 + 22);

  ctx.font = "16px system-ui, sans-serif";
  ctx.fillStyle = currentLevel === 4 ? "#86efac" : "#cbd5e1";
  const actionHint =
    currentLevel === 4
      ? "You mastered all 4 levels! Press R to race again"
      : `Press N for Level ${currentLevel + 1}  |  Press R to race again`;
  ctx.fillText(actionHint, POOL.width / 2, POOL.height / 2 + 64);
  ctx.restore();
}

function loop(timestamp) {
  if (!lastTimestamp) lastTimestamp = timestamp;
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;

  update(dt, timestamp);

  drawWaterBackground(timestamp / 1000);
  drawLanes();
  drawSpectatorStands(timestamp / 1000);
  drawConditionOverlays(timestamp / 1000);
  drawStartAndFinish();
  drawStartingPlatforms();
  drawRipples();
  drawBackgroundObjects();
  drawCompetitors();
  drawObstacles();
  drawPlayer();
  drawFloatingWarnings();
  drawCountdownOverlay();
  drawFinishOverlay();

  requestAnimationFrame(loop);
}

resetGame();
requestAnimationFrame(loop);
