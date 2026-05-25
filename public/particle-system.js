class ParticlePool {
    constructor(maxParticles) {
        this.maxParticles = maxParticles;
        this.activeCount = 0;
        
        this.x = new Float32Array(maxParticles);
        this.y = new Float32Array(maxParticles);
        this.angle = new Float32Array(maxParticles);
        this.speed = new Float32Array(maxParticles);
        this.active = new Uint8Array(maxParticles);
        
        this.freeIndices = [];
        for (let i = maxParticles - 1; i >= 0; i--) {
            this.freeIndices.push(i);
        }
    }

    acquire() {
        if (this.freeIndices.length === 0) {
            return -1;
        }
        const index = this.freeIndices.pop();
        this.active[index] = 1;
        this.activeCount++;
        return index;
    }

    release(index) {
        if (this.active[index] === 1) {
            this.active[index] = 0;
            this.freeIndices.push(index);
            this.activeCount--;
        }
    }

    setParticle(index, x, y, angle, speed) {
        this.x[index] = x;
        this.y[index] = y;
        this.angle[index] = angle;
        this.speed[index] = speed;
    }

    getParticle(index) {
        return {
            x: this.x[index],
            y: this.y[index],
            angle: this.angle[index],
            speed: this.speed[index]
        };
    }

    forEachActive(callback) {
        const active = this.active;
        const max = this.maxParticles;
        for (let i = 0; i < max; i++) {
            if (active[i] === 1) {
                callback(i);
            }
        }
    }

    clear() {
        this.active.fill(0);
        this.freeIndices = [];
        for (let i = this.maxParticles - 1; i >= 0; i--) {
            this.freeIndices.push(i);
        }
        this.activeCount = 0;
    }

    getMemoryInfo() {
        const floatBytes = 4;
        const uintBytes = 1;
        const totalBytes = 
            (this.x.length + this.y.length + this.angle.length + this.speed.length) * floatBytes +
            this.active.length * uintBytes;
        
        return {
            totalBytes,
            totalMB: totalBytes / (1024 * 1024),
            activeCount: this.activeCount,
            freeCount: this.freeIndices.length
        };
    }
}

class TrailMapPool {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.size = width * height;
        
        this.current = new Float32Array(this.size);
        this.next = new Float32Array(this.size);
    }

    swap() {
        const temp = this.current;
        this.current = this.next;
        this.next = temp;
    }

    clear() {
        this.current.fill(0);
        this.next.fill(0);
    }

    addTrail(x, y, value) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (px >= 0 && px < this.width && py >= 0 && py < this.height) {
            this.current[py * this.width + px] += value;
        }
    }

    getValue(x, y) {
        const px = Math.floor(x);
        const py = Math.floor(y);
        if (px < 0 || px >= this.width || py < 0 || py >= this.height) {
            return -1;
        }
        return this.current[py * this.width + px];
    }
}

class Scheduler {
    constructor() {
        this.tasks = [];
        this.lastRunTime = 0;
    }

    addTask(name, interval, callback) {
        this.tasks.push({
            name,
            interval,
            callback,
            lastRun: 0,
            runCount: 0
        });
    }

    update(currentTime) {
        for (const task of this.tasks) {
            if (currentTime - task.lastRun >= task.interval) {
                task.callback();
                task.lastRun = currentTime;
                task.runCount++;
            }
        }
    }

    getStats() {
        return this.tasks.map(t => ({
            name: t.name,
            interval: t.interval,
            runCount: t.runCount
        }));
    }

    reset() {
        for (const task of this.tasks) {
            task.lastRun = 0;
            task.runCount = 0;
        }
    }
}

class OptimizedSlimeMoldSimulator {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.width = 800;
        this.height = 600;
        this.canvas.width = this.width;
        this.canvas.height = this.height;

        this.offscreenCanvas = document.createElement('canvas');
        this.offscreenCanvas.width = this.width;
        this.offscreenCanvas.height = this.height;
        this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });
        this.imageData = this.offscreenCtx.createImageData(this.width, this.height);
        
        for (let i = 0; i < this.width * this.height; i++) {
            this.imageData.data[i * 4 + 3] = 255;
        }

        this.maxParticles = 15000;
        this.particlePool = new ParticlePool(this.maxParticles);
        this.trailMap = new TrailMapPool(this.width, this.height);
        this.scheduler = new Scheduler();

        this.foodPoints = [];
        this.isRunning = false;
        this.animationId = null;
        this.frameCount = 0;
        this.startTime = 0;

        this.params = {
            particleCount: 3000,
            diffusionRate: 0.8,
            decayRate: 0.97,
            sensorDistance: 20,
            turnAngle: 30,
            moveSpeed: 1.5
        };

        this.paramConstraints = {
            particleCount: { min: 100, max: 15000, default: 3000 },
            diffusionRate: { min: 0.01, max: 1.0, default: 0.8 },
            decayRate: { min: 0.001, max: 0.999, default: 0.97 },
            sensorDistance: { min: 5, max: 50, default: 20 },
            turnAngle: { min: 5, max: 90, default: 30 }
        };

        this.setupScheduler();
        this.init();
    }

    setupScheduler() {
        this.scheduler.addTask('moveParticles', 16, () => this.moveAllParticles());
        this.scheduler.addTask('diffusion', 32, () => this.computeDiffusion());
        this.scheduler.addTask('chemotaxis', 24, () => this.computeChemotaxis());
    }

    validateParams() {
        for (const [key, constraint] of Object.entries(this.paramConstraints)) {
            const value = this.params[key];
            if (typeof value === 'number') {
                if (value < constraint.min || value > constraint.max) {
                    this.params[key] = Math.max(constraint.min, Math.min(constraint.max, value));
                    this.showParamWarning(key, value, this.params[key]);
                }
            }
        }
    }

    showParamWarning(paramName, oldValue, newValue) {
        const warningEl = document.getElementById('paramWarning');
        if (warningEl) {
            warningEl.innerHTML = `⚠️ 参数 "${paramName}" 已从 ${oldValue.toFixed(3)} 调整为 ${newValue.toFixed(3)}`;
            warningEl.style.display = 'block';
            setTimeout(() => {
                warningEl.style.display = 'none';
            }, 3000);
        }
    }

    init() {
        this.validateParams();
        this.particlePool.clear();
        this.trailMap.clear();
        
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        for (let i = 0; i < this.params.particleCount; i++) {
            const index = this.particlePool.acquire();
            if (index === -1) break;
            
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 20;
            
            this.particlePool.setParticle(
                index,
                centerX + Math.cos(angle) * radius,
                centerY + Math.sin(angle) * radius,
                angle,
                this.params.moveSpeed
            );
        }

        this.draw();
        this.updateFoodCount();
    }

    sense(index, angleOffset) {
        const sensorAngle = this.particlePool.angle[index] + angleOffset;
        const sensorX = this.particlePool.x[index] + Math.cos(sensorAngle) * this.params.sensorDistance;
        const sensorY = this.particlePool.y[index] + Math.sin(sensorAngle) * this.params.sensorDistance;

        const trailValue = this.trailMap.getValue(sensorX, sensorY);
        
        let foodInfluence = 0;
        for (const food of this.foodPoints) {
            const dist = Math.sqrt((sensorX - food.x) ** 2 + (sensorY - food.y) ** 2);
            if (dist < food.radius) {
                foodInfluence += (food.radius - dist) / food.radius * food.strength;
            }
        }

        return trailValue + foodInfluence * 10;
    }

    moveAllParticles() {
        const turnAngleRad = this.params.turnAngle * Math.PI / 180;
        const width = this.width;
        const height = this.height;
        
        this.particlePool.forEachActive((index) => {
            const senseForward = this.sense(index, 0);
            const senseLeft = this.sense(index, -turnAngleRad);
            const senseRight = this.sense(index, turnAngleRad);

            if (senseForward < senseLeft && senseForward < senseRight) {
                this.particlePool.angle[index] += (Math.random() - 0.5) * turnAngleRad;
            } else if (senseLeft > senseRight) {
                this.particlePool.angle[index] -= turnAngleRad * 0.5;
            } else if (senseRight > senseLeft) {
                this.particlePool.angle[index] += turnAngleRad * 0.5;
            }

            const speed = this.particlePool.speed[index];
            let newX = this.particlePool.x[index] + Math.cos(this.particlePool.angle[index]) * speed;
            let newY = this.particlePool.y[index] + Math.sin(this.particlePool.angle[index]) * speed;

            if (newX < 0) {
                newX = 0;
                this.particlePool.angle[index] = Math.PI - this.particlePool.angle[index];
            } else if (newX >= width) {
                newX = width - 1;
                this.particlePool.angle[index] = Math.PI - this.particlePool.angle[index];
            }
            
            if (newY < 0) {
                newY = 0;
                this.particlePool.angle[index] = -this.particlePool.angle[index];
            } else if (newY >= height) {
                newY = height - 1;
                this.particlePool.angle[index] = -this.particlePool.angle[index];
            }

            this.particlePool.x[index] = newX;
            this.particlePool.y[index] = newY;

            this.trailMap.addTrail(newX, newY, 5);
        });
    }

    computeChemotaxis() {
        const turnAngleRad = this.params.turnAngle * Math.PI / 180;
        
        this.particlePool.forEachActive((index) => {
            const senseForward = this.sense(index, 0);
            const senseLeft = this.sense(index, -turnAngleRad);
            const senseRight = this.sense(index, turnAngleRad);

            if (senseForward < senseLeft && senseForward < senseRight) {
                this.particlePool.angle[index] += (Math.random() - 0.5) * turnAngleRad;
            } else if (senseLeft > senseRight) {
                this.particlePool.angle[index] -= turnAngleRad * 0.5;
            } else if (senseRight > senseLeft) {
                this.particlePool.angle[index] += turnAngleRad * 0.5;
            }
        });
    }

    computeDiffusion() {
        const width = this.width;
        const height = this.height;
        const d = this.params.diffusionRate / 8;
        const oneMinusD = 1 - this.params.diffusionRate;
        const decay = this.params.decayRate;
        const current = this.trailMap.current;
        const next = this.trailMap.next;

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let sum = 0;

                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;

                        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                            if (dx === 0 && dy === 0) {
                                sum += current[ny * width + nx] * oneMinusD;
                            } else {
                                sum += current[ny * width + nx] * d;
                            }
                        }
                    }
                }

                next[y * width + x] = sum * decay;
            }
        }

        this.trailMap.swap();
    }

    draw() {
        const data = this.imageData.data;
        const trailMap = this.trailMap.current;
        const width = this.width;
        const height = this.height;

        for (let i = 0; i < width * height; i++) {
            const value = Math.min(255, trailMap[i]);
            data[i * 4] = (value * 0.2) | 0;
            data[i * 4 + 1] = (value * 0.6) | 0;
            data[i * 4 + 2] = value | 0;
        }

        this.offscreenCtx.putImageData(this.imageData, 0, 0);

        for (const food of this.foodPoints) {
            this.offscreenCtx.beginPath();
            this.offscreenCtx.arc(food.x, food.y, food.radius, 0, Math.PI * 2);
            this.offscreenCtx.fillStyle = `rgba(255, 100, 100, ${0.2 + food.strength * 0.2})`;
            this.offscreenCtx.fill();
            this.offscreenCtx.strokeStyle = '#ff6b6b';
            this.offscreenCtx.lineWidth = 2;
            this.offscreenCtx.stroke();
        }

        this.offscreenCtx.fillStyle = '#00ff88';
        this.particlePool.forEachActive((index) => {
            this.offscreenCtx.fillRect(
                this.particlePool.x[index] - 1,
                this.particlePool.y[index] - 1,
                2, 2
            );
        });

        this.ctx.drawImage(this.offscreenCanvas, 0, 0);
    }

    animate(currentTime) {
        if (!this.isRunning) return;

        this.scheduler.update(currentTime);
        this.draw();
        this.frameCount++;

        this.animationId = requestAnimationFrame((t) => this.animate(t));
    }

    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            this.startTime = performance.now();
            this.frameCount = 0;
            this.animate(performance.now());
        }
    }

    pause() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
    }

    reset() {
        this.pause();
        this.scheduler.reset();
        this.init();
    }

    addFoodPoint(x, y) {
        this.foodPoints.push({
            x: x,
            y: y,
            radius: 40,
            strength: 1
        });
        this.updateFoodCount();
        this.draw();
    }

    removeNearestFoodPoint(x, y) {
        if (this.foodPoints.length === 0) return;

        let minDist = Infinity;
        let minIndex = 0;

        this.foodPoints.forEach((food, index) => {
            const dist = Math.sqrt((food.x - x) ** 2 + (food.y - y) ** 2);
            if (dist < minDist) {
                minDist = dist;
                minIndex = index;
            }
        });

        this.foodPoints.splice(minIndex, 1);
        this.updateFoodCount();
        this.draw();
    }

    clearFoodPoints() {
        this.foodPoints = [];
        this.updateFoodCount();
        this.draw();
    }

    updateFoodCount() {
        const el = document.getElementById('foodCount');
        if (el) el.textContent = this.foodPoints.length;
    }

    getCanvasImage() {
        return this.canvas.toDataURL('image/png');
    }

    getPerformanceStats() {
        const elapsed = (performance.now() - this.startTime) / 1000;
        const fps = elapsed > 0 ? this.frameCount / elapsed : 0;
        
        return {
            fps: fps.toFixed(1),
            frameCount: this.frameCount,
            elapsedSeconds: elapsed.toFixed(1),
            particles: this.particlePool.activeCount,
            memory: this.particlePool.getMemoryInfo(),
            scheduler: this.scheduler.getStats()
        };
    }
}
