// ====== Game Initialization ======
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let W = canvas.width; // 900
let H = canvas.height; // 350

// Game state variables
let score = 0;
let best = parseInt(localStorage.getItem('horse_best') || '0', 10);
document.getElementById('best').textContent = best;
let gameOver = false;
let speed = 4;
let spawnTimer = 0;
const obstacles = [];
let distance = 0;
let clouds = [];

// Player (horse) properties
const player = {
  x: 100,
  y: 0,
  w: 60,
  h: 45,
  vy: 0,
  gravity: 0.7,
  jumpStrength: -14,
  grounded: false,
  runAnim: 0,
  jumpAnim: 0
};

const groundY = 250;
player.y = groundY - player.h;

// Audio setup
let audioCtx = null;
const sounds = {
  jump: {freq: 600, duration: 0.08, type: 'sine'},
  score: {freq: 900, duration: 0.05, type: 'square'},
  gameover: {freq: 180, duration: 0.3, type: 'sawtooth'}
};

// ====== Utility Functions ======
function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = 900 * ratio;
  canvas.height = 350 * ratio;
  canvas.style.width = Math.min(900, window.innerWidth * 0.95) + 'px';
  canvas.style.height = (canvas.width / ratio) * (350/900) + 'px';
  ctx.setTransform(ratio,0,0,ratio,0,0);
  W = canvas.width / ratio;
  H = canvas.height / ratio;
}

function playSound(type) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const sound = sounds[type];
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    o.type = sound.type;
    o.frequency.value = sound.freq;
    g.gain.value = 0.1;
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + sound.duration);
    setTimeout(()=> o.stop(), sound.duration*1000 + 20);
  } catch(e){}
}

function rectIntersect(x1,y1,w1,h1,x2,y2,w2,h2){
  return x1 < x2 + w2 && x1 + w1 > x2 && y1 < y2 + h2 && y1 + h1 > y2;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x+r, y);
  ctx.arcTo(x+w, y, x+w, y+h, r);
  ctx.arcTo(x+w, y+h, x, y+h, r);
  ctx.arcTo(x, y+h, x, y, r);
  ctx.arcTo(x, y, x+w, y, r);
  ctx.closePath();
  ctx.fill();
}

// ====== Game Objects ======
function spawnObstacle() {
  const types = [
    {w: 18 + Math.random()*15, h: 25 + Math.random()*20},
    {w: 15 + Math.random()*10, h: 30 + Math.random()*15},
    {w: 20 + Math.random()*10, h: 20 + Math.random()*10}
  ];
  
  const type = types[Math.floor(Math.random() * types.length)];
  const obst = {
    x: W + 20,
    y: groundY - type.h,
    w: type.w,
    h: type.h,
    passed: false,
    type: Math.floor(Math.random() * 3)
  };
  obstacles.push(obst);
}

function drawCloud(x, y, width) {
  const height = width * 0.6;
  ctx.beginPath();
  ctx.ellipse(x + width*0.3, y, width*0.3, height*0.8, 0, 0, Math.PI * 2);
  ctx.ellipse(x + width*0.7, y + height*0.1, width*0.4, height*0.7, 0, 0, Math.PI * 2);
  ctx.ellipse(x + width*0.5, y - height*0.1, width*0.5, height*0.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawHorse(x, y, w, h, anim, jumpAnim) {
  // Body with jump effect
  const jumpOffset = Math.sin(jumpAnim * Math.PI) * 10;
  ctx.fillStyle = '#5d4037';
  roundRect(ctx, x, y - jumpOffset/2, w, h, 8);
  
  // Head with more details
  ctx.fillStyle = '#4e342e';
  ctx.beginPath();
  ctx.moveTo(x + w - 5, y - 5 - jumpOffset/3);
  ctx.lineTo(x + w + 20, y - 5 - jumpOffset/3);
  ctx.lineTo(x + w + 15, y + 15 - jumpOffset/3);
  ctx.lineTo(x + w - 5, y + 10 - jumpOffset/3);
  ctx.closePath();
  ctx.fill();
  
  // Eye
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(x + w + 12, y + 2 - jumpOffset/3, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'black';
  ctx.beginPath();
  ctx.arc(x + w + 13, y + 2 - jumpOffset/3, 1.5, 0, Math.PI * 2);
  ctx.fill();
  
  // Ear
  ctx.fillStyle = '#4e342e';
  ctx.beginPath();
  ctx.moveTo(x + w + 18, y - 8 - jumpOffset/3);
  ctx.lineTo(x + w + 22, y - 12 - jumpOffset/3);
  ctx.lineTo(x + w + 20, y - 5 - jumpOffset/3);
  ctx.closePath();
  ctx.fill();
  
  // Tail (with animation)
  ctx.save();
  ctx.translate(x-8, y+10 - jumpOffset/2);
  ctx.rotate(Math.sin(anim*0.3)*0.3);
  ctx.fillStyle = '#3e2723';
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.quadraticCurveTo(-15, -10, -25, 0);
  ctx.quadraticCurveTo(-15, 10, 0, 0);
  ctx.fill();
  ctx.restore();
  
  // Front legs (alternating movement)
  ctx.fillStyle = '#3e2723';
  const legOffset = Math.sin(anim) * 8;
  ctx.fillRect(x + 12, y + h - 8 + Math.max(0, -legOffset/2), 10, 25 + Math.max(0, legOffset/2));
  ctx.fillRect(x + 30, y + h - 8 + Math.max(0, legOffset/2), 10, 25 + Math.max(0, -legOffset/2));
  
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  ctx.beginPath();
  ctx.ellipse(x + w/2, groundY + 2, w/2 - 10, 5, 0, 0, Math.PI * 2);
  ctx.fill();
}

// ====== Game Logic ======
function jump() {
  if (gameOver) return;
  if (player.grounded) {
    player.vy = player.jumpStrength;
    player.grounded = false;
    player.jumpAnim = 1;
    playSound('jump');
  }
}

function update() {
  if (gameOver) return;

  // Background movement (clouds)
  distance += speed / 20;
  for (let cloud of clouds) {
    cloud.x -= cloud.speed;
    if (cloud.x + cloud.width < 0) {
      cloud.x = W;
      cloud.y = Math.random() * 100 + 20;
    }
  }

  // Player physics
  player.vy += player.gravity;
  player.y += player.vy;
  
  // Jump effect
  if (player.jumpAnim > 0) {
    player.jumpAnim -= 0.05;
  }

  if (player.y + player.h >= groundY) {
    player.y = groundY - player.h;
    player.vy = 0;
    player.grounded = true;
    player.jumpAnim = 0;
  }

  // Obstacle spawning
  spawnTimer -= 1;
  if (spawnTimer <= 0) {
    spawnObstacle();
    spawnTimer = 100 - Math.min(70, Math.floor(score/8));
  }

  // Obstacle movement
  for (let i = obstacles.length-1; i >= 0; i--) {
    const o = obstacles[i];
    o.x -= speed;

    // Score when passing obstacles
    if (!o.passed && o.x + o.w < player.x) { 
      o.passed = true; 
      score += 1; 
      document.getElementById('score').textContent = score; 
      playSound('score');
    }

    // Remove off-screen obstacles
    if (o.x + o.w < -50) obstacles.splice(i,1);

    // Collision detection
    if (rectIntersect(
      player.x + 10, player.y + 5, player.w - 20, player.h - 10, 
      o.x, o.y, o.w, o.h
    )) {
      endGame();
    }
  }

  // Gradually increase speed
  speed = 4 + Math.floor(score/12) * 0.5;

  // Horse animation
  player.runAnim += 0.15 + Math.min(0.5, score*0.0015);
}

function draw() {
  // Background
  const skyGrad = ctx.createLinearGradient(0,0,0,groundY);
  skyGrad.addColorStop(0,'#d8f0fa');
  skyGrad.addColorStop(1,'#c0e8f5');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0,0,W,groundY);

  // Draw clouds
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let cloud of clouds) {
    drawCloud(cloud.x, cloud.y, cloud.width);
  }

  // Ground with gradient
  const groundGrad = ctx.createLinearGradient(0,groundY,0,H);
  groundGrad.addColorStop(0,'#7aa2b8');
  groundGrad.addColorStop(1,'#5a8ca0');
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0,groundY,W,H-groundY);

  // Ground lines for movement effect
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  const lineSpacing = 50;
  for (let i = -((distance*50)%lineSpacing); i < W; i += lineSpacing) {
    ctx.fillRect(i, groundY+8, 30, 3);
  }

  // Draw obstacles (different designs)
  for (const o of obstacles) {
    ctx.fillStyle = o.type === 0 ? '#a1887f' : o.type === 1 ? '#8d6e63' : '#795548';
    roundRect(ctx, o.x, o.y, o.w, o.h, o.type === 2 ? 2 : 4);
    
    // Obstacle shadow
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(o.x + 2, o.y + o.h - 4, o.w, 4);
  }

  // Draw horse (with more details)
  drawHorse(player.x, player.y, player.w, player.h, player.runAnim, player.jumpAnim);

  // Jump effect
  if (player.jumpAnim > 0) {
    ctx.fillStyle = `rgba(200,200,200,${player.jumpAnim*0.3})`;
    ctx.beginPath();
    ctx.ellipse(
      player.x + player.w/2, 
      groundY + 5, 
      player.w/2 * player.jumpAnim, 
      5 * player.jumpAnim, 
      0, 0, Math.PI * 2
    );
    ctx.fill();
  }
}

// ====== Game Flow ======
function endGame() {
  gameOver = true;
  document.getElementById('overlay').style.display = 'flex';
  document.getElementById('finalScore').textContent = score;
  if (score > best) { 
    best = score; 
    localStorage.setItem('horse_best', best); 
    document.getElementById('best').textContent = best; 
  }
  playSound('gameover');
}

function restart(){
  score = 0; 
  document.getElementById('score').textContent = score;
  obstacles.length = 0; 
  spawnTimer = 80; 
  speed = 4; 
  gameOver = false;
  player.y = groundY - player.h; 
  player.vy = 0; 
  player.grounded = true; 
  player.runAnim = 0;
  player.jumpAnim = 0;
  document.getElementById('overlay').style.display = 'none';
  requestAnimationFrame(loop);
}

// ====== Main Game Loop ======
let last = 0;
function loop(ts) {
  const delta = ts - last; last = ts;
  update(delta);
  draw();
  if (!gameOver) requestAnimationFrame(loop);
}

// ====== Event Listeners ======
window.addEventListener('keydown', (e)=>{
  if (e.code === 'Space') { e.preventDefault(); jump(); }
  if (e.key === 'r' || e.key === 'R') { if (gameOver) restart(); }
});

canvas.addEventListener('mousedown', (e)=>{ jump(); });
canvas.addEventListener('touchstart', (e)=>{ e.preventDefault(); jump(); }, {passive:false});

document.getElementById('retry').addEventListener('click', ()=>{ restart(); });

// Initialize clouds
for (let i = 0; i < 5; i++) {
  clouds.push({
    x: Math.random() * W,
    y: Math.random() * 100 + 20,
    width: 80 + Math.random() * 60,
    speed: 0.2 + Math.random() * 0.5
  });
}

// Enable audio on click (for browsers requiring user interaction)
canvas.addEventListener('click', ()=>{ 
  if(!audioCtx) try{ 
    audioCtx = new (window.AudioContext||window.webkitAudioContext)(); 
    audioCtx.suspend(); 
    audioCtx.resume(); 
  }catch(e){} 
});

// Initial setup
resizeCanvas();
window.addEventListener('resize', resizeCanvas);
spawnTimer = 80;
requestAnimationFrame(loop);