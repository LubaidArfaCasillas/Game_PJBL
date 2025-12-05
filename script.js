class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Game state
        this.gameOver = false;
        this.score = 0;
        this.lives = 3;
        
        // Game objects dengan ukuran lingkaran
        this.player = null;
        this.enemies = [];
        this.bombs = [];
        this.bullets = [];
        this.explosions = [];
        
        // Images
        this.images = {
            player: null,
            enemy: null,
            bomb: null
        };
        
        // Controls
        this.keys = {};
        
        // Game loop
        this.lastTime = 0;
        this.enemySpawnTimer = 0;
        this.enemySpawnInterval = 1000; // Ubah dari 1500 menjadi 1000 ms (1.5x lebih sering)
        this.bombSpawnTimer = 0;
        this.bombSpawnInterval = 6000; // 6 detik (2x lebih jarang)
        
        // Load images first
        this.loadImages().then(() => {
            this.init();
        }).catch((error) => {
            console.error("Gagal memuat gambar:", error);
            this.init(); // Tetap init dengan fallback
        });
    }
    
    async loadImages() {
        const loadImage = (src, type) => {
            return new Promise((resolve, reject) => {
                // Cek apakah ada fallback color di localStorage
                const fallbackColor = localStorage.getItem(`imageError_${type}`);
                if (fallbackColor) {
                    console.log(`Menggunakan fallback color untuk ${type}: ${fallbackColor}`);
                    this.images[type] = { color: fallbackColor, isFallback: true };
                    resolve();
                    return;
                }
                
                // Load gambar
                const img = new Image();
                img.onload = () => {
                    this.images[type] = img;
                    resolve();
                };
                img.onerror = () => {
                    console.warn(`Gagal memuat gambar ${type}: ${src}`);
                    // Fallback colors
                    const colors = {
                        player: '#10b981', // Hijau
                        enemy: '#ef4444',  // Merah
                        bomb: '#f59e0b'    // Orange
                    };
                    this.images[type] = { color: colors[type], isFallback: true };
                    resolve();
                };
                img.src = src;
            });
        };
        
        // Load semua gambar
        await Promise.all([
            loadImage('iyas.png', 'player'),
            loadImage('alvaro crop.png', 'enemy'),
            loadImage('bom.jpg', 'bomb')
        ]);
    }
    
    init() {
        // Create player dengan ukuran lingkaran 3/4 dari ukuran sebelumnya
        const playerSize = 150; // Ubah dari 200 menjadi 150 (3/4 dari 200)
        this.player = new Player(
            this.canvas.width * 0.1,
            this.canvas.height / 2 - playerSize / 2,
            playerSize,
            this.images.player
        );
        
        // Create initial enemies dengan ukuran 3/4 dari sebelumnya
        for (let i = 0; i < 3; i++) {
            this.spawnEnemy();
        }
        
        // Create initial bombs dengan ukuran normal
        for (let i = 0; i < 1; i++) {
            this.spawnBomb();
        }
        
        // Setup controls
        this.setupControls();
        
        // Start game loop
        this.gameLoop();
    }
    
    setupControls() {
        document.addEventListener('keydown', (e) => {
            const key = e.key.toLowerCase();
            this.keys[key] = true;
            
            // Space for shooting
            if (e.key === ' ' || e.key === 'Spacebar') {
                e.preventDefault();
                if (!this.gameOver) {
                    this.shoot();
                }
            }
            
            // R for restart (bisa kapan saja)
            if (key === 'r') {
                this.restartGame();
            }
        });
        
        document.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });
    }
    
    spawnEnemy() {
        const x = this.canvas.width + 50;
        const y = 50 + Math.random() * (this.canvas.height - 150);
        const size = 135; // Ubah dari 180 menjadi 135 (3/4 dari 180)
        const speed = 1.2 + Math.random() * 1.8; // Sedikit lebih cepat
        this.enemies.push(new Enemy(x, y, size, speed, this.images.enemy));
    }
    
    spawnBomb() {
        const x = this.canvas.width + 50;
        const y = 50 + Math.random() * (this.canvas.height - 100);
        const size = 80; // Diameter lingkaran (tetap normal)
        const speed = 0.5 + Math.random() * 0.8;
        this.bombs.push(new Bomb(x, y, size, speed, this.images.bomb));
    }
    
    shoot() {
        // Limit shooting rate
        if (Date.now() - (this.player.lastShot || 0) > 200) {
            this.player.lastShot = Date.now();
            
            // Create bullet from player's position
            const bullet = new Bullet(
                this.player.x + this.player.size,
                this.player.y + this.player.size / 2
            );
            
            this.bullets.push(bullet);
        }
    }
    
    update(deltaTime) {
        if (this.gameOver) return;
        
        // Update player
        this.player.update(this.keys, this.canvas.width, this.canvas.height);
        
        // Spawn enemies 1.5x lebih sering
        this.enemySpawnTimer += deltaTime;
        if (this.enemySpawnTimer >= this.enemySpawnInterval) {
            this.spawnEnemy();
            // Kadang-kadang spawn 2 musuh sekaligus untuk tantangan tambahan
            if (Math.random() < 0.3) {
                setTimeout(() => this.spawnEnemy(), 200);
            }
            this.enemySpawnTimer = 0;
        }
        
        // Spawn bombs - 2x lebih jarang
        this.bombSpawnTimer += deltaTime;
        if (this.bombSpawnTimer >= this.bombSpawnInterval) {
            this.spawnBomb();
            this.bombSpawnTimer = 0;
        }
        
        // Update enemies
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            this.enemies[i].update(deltaTime);
            
            // Check collision with player (circle collision)
            if (this.checkCircleCollision(this.player, this.enemies[i])) {
                this.explosions.push(new Explosion(
                    this.enemies[i].x + this.enemies[i].size/2, 
                    this.enemies[i].y + this.enemies[i].size/2, 
                    false, 
                    '#ef4444'
                ));
                this.enemies.splice(i, 1);
                this.lives--;
                this.updateUI();
                
                if (this.lives <= 0) {
                    this.gameOver = true;
                }
                continue;
            }
            
            // Remove enemies that go off screen
            if (this.enemies[i].x < -50) {
                this.enemies.splice(i, 1);
            }
        }
        
        // Update bombs
        for (let i = this.bombs.length - 1; i >= 0; i--) {
            this.bombs[i].update(deltaTime);
            
            // Check collision with player (circle collision)
            if (this.checkCircleCollision(this.player, this.bombs[i])) {
                this.explosions.push(new Explosion(
                    this.bombs[i].x + this.bombs[i].size/2, 
                    this.bombs[i].y + this.bombs[i].size/2, 
                    false, 
                    '#f59e0b'
                ));
                this.bombs.splice(i, 1);
                this.lives--;
                this.updateUI();
                
                if (this.lives <= 0) {
                    this.gameOver = true;
                }
                continue;
            }
            
            // Remove bombs that go off screen
            if (this.bombs[i].x < -50) {
                this.bombs.splice(i, 1);
            }
        }
        
        // Update bullets
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            this.bullets[i].update(deltaTime);
            
            // Remove bullets that go off screen
            if (this.bullets[i].x > this.canvas.width) {
                this.bullets.splice(i, 1);
                continue;
            }
            
            let bulletHit = false;
            
            // Check collision with enemies (circle collision)
            for (let j = this.enemies.length - 1; j >= 0; j--) {
                if (this.checkCircleCollision(this.bullets[i], this.enemies[j])) {
                    // Create explosion
                    this.explosions.push(new Explosion(
                        this.enemies[j].x + this.enemies[j].size/2, 
                        this.enemies[j].y + this.enemies[j].size/2, 
                        false, 
                        '#ef4444'
                    ));
                    
                    // Remove bullet and enemy
                    this.bullets.splice(i, 1);
                    this.enemies.splice(j, 1);
                    
                    // Increase score
                    this.score += 2; // Score lebih banyak karena musuh lebih sering muncul
                    this.updateUI();
                    
                    bulletHit = true;
                    break;
                }
            }
            
            if (bulletHit) continue;
            
            // Check collision with bombs (circle collision)
            for (let j = this.bombs.length - 1; j >= 0; j--) {
                if (this.checkCircleCollision(this.bullets[i], this.bombs[j])) {
                    // Create explosion
                    this.explosions.push(new Explosion(
                        this.bombs[j].x + this.bombs[j].size/2, 
                        this.bombs[j].y + this.bombs[j].size/2, 
                        false, 
                        '#f59e0b'
                    ));
                    
                    // Remove bullet and bomb
                    this.bullets.splice(i, 1);
                    this.bombs.splice(j, 1);
                    
                    // Decrease life
                    this.lives--;
                    this.updateUI();
                    
                    if (this.lives <= 0) {
                        this.gameOver = true;
                    }
                    
                    bulletHit = true;
                    break;
                }
            }
        }
        
        // Update explosions
        for (let i = this.explosions.length - 1; i >= 0; i--) {
            if (!this.explosions[i].update(deltaTime)) {
                this.explosions.splice(i, 1);
            }
        }
    }
    
    draw() {
        // Clear canvas
        this.ctx.fillStyle = '#0f172a';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Draw grid background
        this.drawGrid();
        
        // Draw game objects
        this.player.draw(this.ctx);
        
        this.enemies.forEach(enemy => enemy.draw(this.ctx));
        this.bombs.forEach(bomb => bomb.draw(this.ctx));
        this.bullets.forEach(bullet => bullet.draw(this.ctx));
        this.explosions.forEach(explosion => explosion.draw(this.ctx));
        
        // Draw HUD
        this.drawHUD();
        
        // Draw game over screen
        if (this.gameOver) {
            this.drawGameOver();
        }
    }
    
    drawGrid() {
        this.ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        this.ctx.lineWidth = 1;
        
        // Vertical lines
        for (let x = 0; x <= this.canvas.width; x += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }
        
        // Horizontal lines
        for (let y = 0; y <= this.canvas.height; y += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }
    
    drawHUD() {
        // Draw score
        this.ctx.fillStyle = '#10b981';
        this.ctx.font = 'bold 24px Arial';
        this.ctx.fillText(`SCORE: ${this.score}`, 20, 40);
        
        // Draw lives
        this.ctx.fillStyle = '#ef4444';
        this.ctx.fillText(`LIVES: ${this.lives}`, 20, 70);
        
        // Draw controls
        this.ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        this.ctx.font = '16px Arial';
        this.ctx.fillText('WASD: Gerak | SPACE: Tembak | R: Restart', 20, this.canvas.height - 20);
        
        // Draw game info
        this.ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
        this.ctx.font = '14px Arial';
        this.ctx.fillText('🎮 Musuh 1.5x lebih sering muncul!', this.canvas.width - 280, 40);
        this.ctx.fillText('🎯 Musuh = 2 poin', this.canvas.width - 280, 60);
    }
    
    drawGameOver() {
        // Semi-transparent overlay
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.85)';
        this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
        
        // Game Over text
        this.ctx.fillStyle = '#ef4444';
        this.ctx.font = 'bold 70px Arial';
        this.ctx.textAlign = 'center';
        this.ctx.fillText('GAME OVER', this.canvas.width / 2, this.canvas.height / 2 - 60);
        
        // Final score
        this.ctx.fillStyle = '#10b981';
        this.ctx.font = 'bold 40px Arial';
        this.ctx.fillText(`SCORE AKHIR: ${this.score}`, this.canvas.width / 2, this.canvas.height / 2 + 20);
        
        // Restart instruction
        this.ctx.fillStyle = '#f59e0b';
        this.ctx.font = '24px Arial';
        this.ctx.fillText('TEKAN "R" UNTUK RESTART', this.canvas.width / 2, this.canvas.height / 2 + 80);
        
        this.ctx.textAlign = 'left';
    }
    
    checkCircleCollision(obj1, obj2) {
        // Hitung jarak antara pusat dua lingkaran
        const dx = (obj1.x + obj1.size/2) - (obj2.x + obj2.size/2);
        const dy = (obj1.y + obj1.size/2) - (obj2.y + obj2.size/2);
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        // Cek jika jarak kurang dari jumlah radius
        return distance < (obj1.size/2 + obj2.size/2);
    }
    
    updateUI() {
        document.getElementById('score').textContent = this.score;
        document.getElementById('lives').textContent = this.lives;
    }
    
    restartGame() {
        this.gameOver = false;
        this.score = 0;
        this.lives = 3;
        
        this.player.x = this.canvas.width * 0.1;
        this.player.y = this.canvas.height / 2 - this.player.size / 2;
        
        this.enemies = [];
        this.bombs = [];
        this.bullets = [];
        this.explosions = [];
        
        for (let i = 0; i < 3; i++) {
            this.spawnEnemy();
        }
        
        for (let i = 0; i < 1; i++) {
            this.spawnBomb();
        }
        
        this.updateUI();
    }
    
    gameLoop(timestamp = 0) {
        const deltaTime = timestamp - this.lastTime || 0;
        this.lastTime = timestamp;
        
        this.update(deltaTime);
        this.draw();
        
        requestAnimationFrame(this.gameLoop.bind(this));
    }
}

class Player {
    constructor(x, y, size, image) {
        this.x = x;
        this.y = y;
        this.size = size; // Diameter lingkaran (150px - 3/4 dari 200)
        this.speed = 6;
        this.image = image;
        this.lastShot = 0;
    }
    
    update(keys, canvasWidth, canvasHeight) {
        // Move up
        if (keys['w'] || keys['arrowup']) {
            this.y = Math.max(0, this.y - this.speed);
        }
        
        // Move down
        if (keys['s'] || keys['arrowdown']) {
            this.y = Math.min(canvasHeight - this.size, this.y + this.speed);
        }
        
        // Move left
        if (keys['a'] || keys['arrowleft']) {
            this.x = Math.max(0, this.x - this.speed);
        }
        
        // Move right
        if (keys['d'] || keys['arrowright']) {
            this.x = Math.min(canvasWidth - this.size, this.x + this.speed);
        }
    }
    
    draw(ctx) {
        // Simpan state canvas
        ctx.save();
        
        // Buat clipping path lingkaran
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        
        if (this.image && !this.image.isFallback) {
            // Gambar gambar dengan proporsi yang benar
            ctx.drawImage(this.image, this.x, this.y, this.size, this.size);
        } else {
            // Draw fallback circle
            const color = this.image?.color || '#10b981';
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw "P" text
            ctx.fillStyle = 'white';
            ctx.font = 'bold 45px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('P', this.x + this.size/2, this.y + this.size/2 + 15);
        }
        
        // Restore canvas state
        ctx.restore();
        
        // Tambahkan glow effect untuk player
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Enemy {
    constructor(x, y, size, speed, image) {
        this.x = x;
        this.y = y;
        this.size = size; // Diameter lingkaran (135px - 3/4 dari 180)
        this.speed = speed;
        this.image = image;
    }
    
    update(deltaTime) {
        this.x -= this.speed;
        
        // Add slight vertical movement
        this.y += Math.sin(Date.now() / 1000 + this.x * 0.01) * 1.2;
    }
    
    draw(ctx) {
        // Simpan state canvas
        ctx.save();
        
        // Buat clipping path lingkaran
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        
        if (this.image && !this.image.isFallback) {
            // Gambar gambar dengan proporsi yang benar
            ctx.drawImage(this.image, this.x, this.y, this.size, this.size);
        } else {
            // Draw fallback circle
            const color = this.image?.color || '#ef4444';
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw "M" text
            ctx.fillStyle = 'white';
            ctx.font = 'bold 45px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('M', this.x + this.size/2, this.y + this.size/2 + 15);
        }
        
        // Restore canvas state
        ctx.restore();
        
        // Tambahkan glow effect untuk enemy
        ctx.shadowColor = '#ef4444';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Bomb {
    constructor(x, y, size, speed, image) {
        this.x = x;
        this.y = y;
        this.size = size; // Diameter lingkaran (80px)
        this.speed = speed;
        this.image = image;
        this.rotation = 0;
    }
    
    update(deltaTime) {
        this.x -= this.speed;
        this.rotation += 0.02;
        
        // Add slight vertical movement
        this.y += Math.sin(Date.now() / 800 + this.x * 0.02) * 1.5;
    }
    
    draw(ctx) {
        // Simpan state canvas
        ctx.save();
        
        // Pindah ke pusat bom
        ctx.translate(this.x + this.size/2, this.y + this.size/2);
        ctx.rotate(this.rotation);
        
        // Buat clipping path lingkaran
        ctx.beginPath();
        ctx.arc(0, 0, this.size/2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        
        if (this.image && !this.image.isFallback) {
            // Gambar gambar dengan proporsi yang benar
            ctx.drawImage(this.image, -this.size/2, -this.size/2, this.size, this.size);
        } else {
            // Draw fallback circle
            const color = this.image?.color || '#f59e0b';
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.arc(0, 0, this.size/2, 0, Math.PI * 2);
            ctx.fill();
            
            // Draw "!" text
            ctx.fillStyle = 'white';
            ctx.font = 'bold 36px Arial';
            ctx.textAlign = 'center';
            ctx.fillText('!', 0, 12);
        }
        
        // Restore canvas state
        ctx.restore();
        
        // Tambahkan glow effect untuk bom
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 15;
        ctx.beginPath();
        ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.shadowBlur = 0;
    }
}

class Bullet {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = 10; // Diameter untuk collision detection
        this.width = 15;
        this.height = 8;
        this.speed = 15;
        this.color = '#3b82f6';
    }
    
    update(deltaTime) {
        this.x += this.speed;
    }
    
    draw(ctx) {
        // Draw bullet
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.width, this.height);
        
        // Draw bullet glow
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = 'rgba(59, 130, 246, 0.5)';
        ctx.fillRect(this.x - 5, this.y - 2, this.width + 10, this.height + 4);
        ctx.shadowBlur = 0;
    }
}

class Explosion {
    constructor(x, y, isBig = false, color = '#ff0000') {
        this.x = x;
        this.y = y;
        this.radius = isBig ? 30 : 15;
        this.maxRadius = isBig ? 120 : 60;
        this.growthRate = isBig ? 10 : 6;
        this.opacity = 1;
        this.fadeRate = 0.05;
        this.color = color;
    }
    
    update(deltaTime) {
        this.radius += this.growthRate;
        this.opacity -= this.fadeRate;
        return this.opacity > 0 && this.radius < this.maxRadius;
    }
    
    draw(ctx) {
        ctx.globalAlpha = this.opacity;
        
        // Draw explosion
        const gradient = ctx.createRadialGradient(
            this.x, this.y, 0,
            this.x, this.y, this.radius
        );
        gradient.addColorStop(0, this.color);
        gradient.addColorStop(0.7, this.color + '80');
        gradient.addColorStop(1, 'transparent');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        
        ctx.globalAlpha = 1;
    }
}

// Start the game when page loads
window.addEventListener('load', () => {
    new Game();
});