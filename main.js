/**
 * Flappy Bird 核心逻辑
 * 模块划分：
 * 1. CONFIG: 游戏参数配置
 * 2. Helpers: 工具函数
 * 3. Bird: 小鸟类
 * 4. PipeManager: 管道管理器
 * 5. Game: 游戏主控类
 */

// ===========================
// 1. CONFIG: 游戏全局配置
// ===========================
const CONFIG = {
    gravity: 0.08,          // 月球重力
    jumpStrength: -2.5,     // 跳跃力度
    groundHeight: 100,      // 地面高度
    pipeSpawnRate: 260,     // 再次加倍管道间距 (原 220)
    pipeGap: 260,           // 再次加大缝隙 (原 240)
    pipeSpeed: 1.5,         // 全局统一慢速 (原 1.8)
    pipeWidth: 60,          // 管道宽度
    minPipeHeight: 50,      // 管道最小高度
    
    // 颜色配置
    colors: {
        bird: '#e9c647',
        birdBorder: '#543847',
        pipe: '#73bf2e',
        pipeBorder: '#543847',
        ground: '#ded895',
        grass: '#73bf2e',
        sky: '#70c5ce'
    }
};

// ===========================
// 2. Helpers: 工具函数
// ===========================
const Helpers = {
    // 随机整数 [min, max]
    rand(min, max) {
        return Math.floor(Math.random() * (max - min + 1) + min);
    },
    // 矩形碰撞检测
    rectIntersect(r1, r2) {
        return !(r2.left > r1.right || 
                 r2.right < r1.left || 
                 r2.top > r1.bottom || 
                 r2.bottom < r1.top);
    }
};

// ===========================
// 3. Bird: 小鸟类
// ===========================
class Bird {
    constructor(game) {
        this.game = game;
        this.size = 30; // 鸟的大小 (直径)
        this.reset();
    }

    reset() {
        this.x = this.game.width / 3; // 水平位置固定
        this.y = this.game.height / 2;
        this.velocity = 0;
        this.rotation = 0;
    }

    flap() {
        // 只有在 Playing 或 Start 状态(第一次起跳)才允许
        if (this.game.state === 'GameOver') return;
        
        this.velocity = CONFIG.jumpStrength;
        
        // 简单的旋转逻辑：向上跳头仰起
        this.rotation = -25 * Math.PI / 180;
    }

    update() {
        // 物理模拟
        this.velocity += CONFIG.gravity;
        this.y += this.velocity;

        // 旋转角度自然下落
        if (this.velocity > CONFIG.jumpStrength / 2) {
            this.rotation += 2 * Math.PI / 180;
            if (this.rotation > 90 * Math.PI / 180) {
                this.rotation = 90 * Math.PI / 180;
            }
        }

        // 天花板检测 (防止飞出屏幕)
        if (this.y - this.size/2 < 0) {
            this.y = this.size/2;
            this.velocity = 0;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        // 绘制身体 (黄色圆)
        ctx.fillStyle = CONFIG.colors.bird;
        ctx.beginPath();
        ctx.arc(0, 0, this.size/2, 0, Math.PI*2);
        ctx.fill();
        
        // 边框
        ctx.lineWidth = 2;
        ctx.strokeStyle = CONFIG.colors.birdBorder;
        ctx.stroke();

        // 眼睛
        ctx.fillStyle = 'white';
        ctx.beginPath();
        ctx.arc(6, -6, 8, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();
        
        // 瞳孔
        ctx.fillStyle = 'black';
        ctx.beginPath();
        ctx.arc(8, -6, 2, 0, Math.PI*2);
        ctx.fill();

        // 嘴巴
        ctx.fillStyle = '#eb772e';
        ctx.beginPath();
        ctx.moveTo(8, 2);
        ctx.lineTo(16, 6);
        ctx.lineTo(8, 10);
        ctx.fill();
        ctx.stroke();

        // 翅膀
        ctx.fillStyle = '#fcebb6';
        ctx.beginPath();
        ctx.ellipse(-5, 5, 8, 5, 0, 0, Math.PI*2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
    }

    // 获取碰撞边界盒
    getBounds() {
        //稍微缩小一点碰撞体积，提升手感
        const padding = 4;
        return {
            left: this.x - this.size/2 + padding,
            right: this.x + this.size/2 - padding,
            top: this.y - this.size/2 + padding,
            bottom: this.y + this.size/2 - padding
        };
    }
}

// ===========================
// 4. PipeManager: 管道管理器 & 地面
// ===========================
class PipeManager {
    constructor(game) {
        this.game = game;
        this.pipes = [];
        this.frameCount = 0;
        this.groundOffset = 0;
    }

    reset() {
        this.pipes = [];
        this.frameCount = 0;
        this.groundOffset = 0;
    }

    update() {
        // 生成管道
        if (this.frameCount % CONFIG.pipeSpawnRate === 0) {
            this.spawnPipe();
        }
        this.frameCount++;

        // 移动地面实现视差
        this.groundOffset = (this.groundOffset + CONFIG.pipeSpeed) % 20;

        // 移动管道 并 清理出界的管道
        for (let i = this.pipes.length - 1; i >= 0; i--) {
            let p = this.pipes[i];
            p.x -= CONFIG.pipeSpeed;

            // 计分逻辑：当鸟完全通过管道时
            if (!p.scored && p.x + p.width < this.game.bird.x - this.game.bird.size/2) {
                this.game.increaseScore();
                p.scored = true;
            }

            // 移除屏幕外的管道
            if (p.x + p.width < 0) {
                this.pipes.splice(i, 1);
            }
        }
    }

    spawnPipe() {
        // 计算管道高度
        // 游戏区域高度 = canvas高度 - 地面高度
        const playAreaHeight = this.game.height - CONFIG.groundHeight;
        // 可用的随机空间 = 总高度 - 管道间隔 - 上下最小高度保障
        const maxRandom = playAreaHeight - CONFIG.pipeGap - CONFIG.minPipeHeight * 2;
        
        // 上管道高度
        const topHeight = CONFIG.minPipeHeight + Helpers.rand(0, maxRandom);
        
        this.pipes.push({
            x: this.game.width,
            y: 0,
            width: CONFIG.pipeWidth,
            topHeight: topHeight,
            gap: CONFIG.pipeGap,
            scored: false
        });
    }

    draw(ctx) {
        // 1. 绘制管道
        ctx.fillStyle = CONFIG.colors.pipe;
        ctx.strokeStyle = CONFIG.colors.pipeBorder;
        ctx.lineWidth = 2;

        this.pipes.forEach(p => {
            // 上管道
            ctx.fillRect(p.x, 0, p.width, p.topHeight);
            ctx.strokeRect(p.x, 0, p.width, p.topHeight);
            // 管道口装饰(上)
            ctx.fillRect(p.x - 2, p.topHeight - 20, p.width + 4, 20);
            ctx.strokeRect(p.x - 2, p.topHeight - 20, p.width + 4, 20);

            // 下管道 y坐标
            const bottomY = p.topHeight + p.gap;
            const bottomH = this.game.height - CONFIG.groundHeight - bottomY;
            
            ctx.fillRect(p.x, bottomY, p.width, bottomH);
            ctx.strokeRect(p.x, bottomY, p.width, bottomH);
            // 管道口装饰(下)
            ctx.fillRect(p.x - 2, bottomY, p.width + 4, 20);
            ctx.strokeRect(p.x - 2, bottomY, p.width + 4, 20);
        });

        // 2. 绘制地面
        const groundY = this.game.height - CONFIG.groundHeight;
        
        // 草皮
        ctx.fillStyle = CONFIG.colors.ground;
        ctx.fillRect(0, groundY, this.game.width, CONFIG.groundHeight);
        
        // 顶部绿草线
        ctx.fillStyle = CONFIG.colors.grass;
        ctx.fillRect(0, groundY, this.game.width, 12);
        ctx.strokeRect(0, groundY, this.game.width, 12);

        // 地面纹理 (斜线实现滚动效果)
        ctx.beginPath();
        ctx.strokeStyle = '#d0ca8b';
        ctx.lineWidth = 2;
        for(let i = -20; i < this.game.width; i += 20) {
            let drawX = i - this.groundOffset;
            ctx.moveTo(drawX, groundY + 15);
            ctx.lineTo(drawX + 10, groundY + CONFIG.groundHeight - 5);
        }
        ctx.stroke();
        
        // 顶部边框
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(this.game.width, groundY);
        ctx.strokeStyle = CONFIG.colors.pipeBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    // 碰撞检测
    checkCollision(birdBounds) {
        // 1. 地面碰撞
        const groundY = this.game.height - CONFIG.groundHeight;
        if (birdBounds.bottom >= groundY) {
            return true;
        }

        // 2. 管道碰撞
        for (let p of this.pipes) {
            // 上管道 box
            const topPipe = {
                left: p.x,
                right: p.x + p.width,
                top: 0,
                bottom: p.topHeight
            };
            // 下管道 box
            const bottomPipe = {
                left: p.x,
                right: p.x + p.width,
                top: p.topHeight + p.gap,
                bottom: this.game.height
            };

            if (Helpers.rectIntersect(birdBounds, topPipe) || 
                Helpers.rectIntersect(birdBounds, bottomPipe)) {
                return true;
            }
        }
        return false;
    }
}

// ===========================
// 5. Game: 游戏主控制器
// ===========================
class Game {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // UI Elements
        this.scoreDisplay = document.getElementById('score-display');
        this.startScreen = document.getElementById('start-screen');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.pauseScreen = document.getElementById('pause-screen');
        this.hudScreen = document.getElementById('hud-screen');
        this.finalScoreEl = document.getElementById('final-score');
        this.bestScoreEl = document.getElementById('best-score');
        
        // 状态: 'Start', 'Playing', 'Paused', 'GameOver'
        this.state = 'Start';
        this.score = 0;
        this.bestScore = localStorage.getItem('fb_best_score') || 0;
        
        // 游戏实体
        this.resize();
        this.bird = new Bird(this);
        this.pipeManager = new PipeManager(this);
        
        // 初始化后再绘制第一帧，修复启动白屏或报错
        this.draw();

        this.bindEvents();
        
        // 启动循环
        this.lastTime = 0;
        requestAnimationFrame((ts) => this.loop(ts));
    }

    resize() {
        // 处理 devicePixelRatio 以保证高清屏清晰度
        const dpr = window.devicePixelRatio || 1;
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        
        this.canvas.width = this.width * dpr;
        this.canvas.height = this.height * dpr;
        
        this.ctx.scale(dpr, dpr);
        
        // 逻辑宽高直接使用 CSS 像素
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        
        // 重绘一次避免闪烁
        // 关键修复：确保 bird 和 pipeManager 已经初始化，否则会报错
        if (this.state !== 'Playing' && this.bird && this.pipeManager) {
            this.draw();
        }
    }

    bindEvents() {
        // 窗口大小改变
        window.addEventListener('resize', () => this.resize());

        // 输入处理 (鼠标/触摸/键盘)
        const action = (e) => {
            // 安全性检查：确保 e.target 存在
            if (!e.target) return;

            // 1. 简单的按钮检测，不使用 closest 以防兼容性问题
            let target = e.target;
            let isButton = false;
            while(target && target !== document) {
                if (target.tagName === 'BUTTON') {
                    isButton = true;
                    break;
                }
                target = target.parentNode;
            }

            if (isButton) {
                // 如果是按钮，点击有效，不拦截
                return;
            }

            // 2. 阻止默认行为
            if(e.type === 'touchstart' || e.type === 'touchmove') {
                if (e.cancelable) e.preventDefault();
            }
            
            // 调试模式：方便排查问题
            // console.log("Input triggered: " + e.type);
            this.handleInput();
        };

        // 触摸/鼠标监听挂载到 document 上，确保万无一失
        // 这样无论点到文字、canvas 还是任何角落都能触发
        document.addEventListener('touchstart', action, { passive: false });
        document.addEventListener('mousedown', action); 
        
        // 键盘 (空格)
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space') {
                e.preventDefault(); // 关键修复：阻止默认行为（防止触发按钮点击或滚动）
                this.handleInput();
            }
            if (e.code === 'KeyP') {
                this.togglePause();
            }
        });

        // UI 按钮绑定
        document.getElementById('restart-btn').addEventListener('click', () => this.restart());
        
        const pauseBtn = document.getElementById('pause-btn');
        pauseBtn.addEventListener('click', (e) => {
            e.stopPropagation(); // 防止冒泡触发跳跃
            pauseBtn.blur();     // 关键修复：点击后移除焦点，防止后续空格键误触
            this.togglePause();
        });
        
        // 暂停界面点击继续
        // 移除单独的 click 监听，由全局 input 统一处理，防止冲突
        // this.pauseScreen.addEventListener('click', () => this.togglePause()); 
    }

    handleInput() {
        switch (this.state) {
            case 'Start':
                this.state = 'Playing';
                this.startScreen.classList.remove('active');
                this.hudScreen.style.display = 'block';
                this.bird.flap();
                break;
            case 'Playing':
                this.bird.flap();
                break;
            case 'Paused':
                // 在暂停状态下，点击屏幕任意位置恢复
                this.togglePause();
                break;
            case 'GameOver':
                // 可以在这里加点击屏幕重开，但目前有专用按钮
                break;
        }
    }

    togglePause() {
        if (this.state === 'Playing') {
            this.state = 'Paused';
            this.pauseScreen.classList.add('active');
        } else if (this.state === 'Paused') {
            this.state = 'Playing';
            this.pauseScreen.classList.remove('active');
            // 重置一下 lastTime 防止跳帧
            this.lastTime = performance.now();
            requestAnimationFrame((ts) => this.loop(ts));
        }
    }

    increaseScore() {
        this.score++;
        this.scoreDisplay.innerText = this.score;
        // 移除难度增加逻辑，全程保持慢速
    }

    gameOver() {
        this.state = 'GameOver';
        
        // 更新最高分
        if (this.score > this.bestScore) {
            this.bestScore = this.score;
            localStorage.setItem('fb_best_score', this.bestScore);
        }

        // 显示结算界面
        this.finalScoreEl.innerText = this.score;
        this.bestScoreEl.innerText = this.bestScore;
        this.hudScreen.style.display = 'none';
        this.gameOverScreen.classList.add('active');
    }

    restart() {
        this.score = 0;
        this.scoreDisplay.innerText = 0;
        // 修复：确保重置时速度恒定为 1.5
        CONFIG.pipeSpeed = 1.5; 

        this.bird.reset();
        this.pipeManager.reset();
        
        this.gameOverScreen.classList.remove('active');
        this.hudScreen.style.display = 'block';
        
        this.state = 'Start'; // 重置为 Start 状态，也可以直接 Playing
        this.startScreen.classList.add('active'); // 这里选择回到主菜单感觉更好
        this.hudScreen.style.display = 'none';
        
        // 重置时间防止大 delta
        this.lastTime = performance.now();
        
        // 修复：千万不要在这里再次调用 requestAnimationFrame
        // 因为之前的 loop 并没有因为 GameOver 而停止，
        // 如果这里再调一次，就会导致双重循环，让速度翻倍！
    }

    update() {
        if (this.state !== 'Playing') {
            // 在 Start 状态下，让地面和鸟稍微动一下显得生动
            if (this.state === 'Start') {
                 // 简单的悬浮波浪
                 this.bird.y = this.height/2 + Math.sin(Date.now()/300) * 10;
                 this.pipeManager.groundOffset = (this.pipeManager.groundOffset + CONFIG.pipeSpeed) % 20;
            }
            return;
        }

        this.bird.update();
        this.pipeManager.update();

        // 碰撞检测
        const bounds = this.bird.getBounds();
        if (this.pipeManager.checkCollision(bounds)) {
            this.gameOver();
        }
    }

    draw() {
        // 清空背景
        this.ctx.fillStyle = CONFIG.colors.sky;
        this.ctx.fillRect(0, 0, this.width, this.height);

        this.pipeManager.draw(this.ctx);
        this.bird.draw(this.ctx);
    }

    loop(timestamp) {
        if (this.state === 'Paused') return; // 暂停时不循环

        const deltaTime = timestamp - this.lastTime;
        this.lastTime = timestamp;

        this.update();
        this.draw();

        if (this.state !== 'Paused') {
            requestAnimationFrame((ts) => this.loop(ts));
        }
    }
}

// 初始化游戏
window.onload = () => {
    const game = new Game();
};
