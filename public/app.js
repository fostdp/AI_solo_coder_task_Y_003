class SlimeMoldSimulator {
    constructor() {
        this.canvas = document.getElementById('canvas');
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.width = 800;
        this.height = 600;
        this.canvas.width = this.width;
        this.canvas.height = this.height;

        this.offscreenCanvas = document.createElement('canvas');
        this.offscreenCanvas.width = this.width;
        this.offscreenCanvas.height = this.height;
        this.offscreenCtx = this.offscreenCanvas.getContext('2d', { alpha: false });

        this.particles = [];
        this.trailMap = null;
        this.foodPoints = [];
        this.isRunning = false;
        this.animationId = null;
        this.frameCount = 0;
        this.trailImageData = null;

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

        this.init();
        this.setupEventListeners();
    }

    validateParams() {
        for (const [key, constraint] of Object.entries(this.paramConstraints)) {
            const value = this.params[key];
            if (typeof value === 'number') {
                if (value < constraint.min || value > constraint.max) {
                    console.warn(`参数 ${key}: ${value} 超出范围 [${constraint.min}, ${constraint.max}]，已自动调整`);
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
        this.trailMap = new Float32Array(this.width * this.height);
        this.trailImageData = this.offscreenCtx.createImageData(this.width, this.height);
        
        for (let i = 0; i < this.width * this.height; i++) {
            this.trailImageData.data[i * 4 + 3] = 255;
        }
        
        this.initParticles();
        this.draw();
    }

    initParticles() {
        this.particles = [];
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        for (let i = 0; i < this.params.particleCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 20;
            this.particles.push({
                x: centerX + Math.cos(angle) * radius,
                y: centerY + Math.sin(angle) * radius,
                angle: angle,
                speed: this.params.moveSpeed
            });
        }
    }

    sense(particle, angleOffset) {
        const angle = particle.angle + angleOffset;
        const sensorX = particle.x + Math.cos(angle) * this.params.sensorDistance;
        const sensorY = particle.y + Math.sin(angle) * this.params.sensorDistance;

        const x = Math.floor(sensorX);
        const y = Math.floor(sensorY);

        if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
            return -1;
        }

        let foodInfluence = 0;
        for (const food of this.foodPoints) {
            const dist = Math.sqrt((sensorX - food.x) ** 2 + (sensorY - food.y) ** 2);
            if (dist < food.radius) {
                foodInfluence += (food.radius - dist) / food.radius * food.strength;
            }
        }

        return this.trailMap[y * this.width + x] + foodInfluence * 10;
    }

    update() {
        const turnAngleRad = this.params.turnAngle * Math.PI / 180;
        const width = this.width;
        const height = this.height;

        for (const particle of this.particles) {
            const senseForward = this.sense(particle, 0);
            const senseLeft = this.sense(particle, -turnAngleRad);
            const senseRight = this.sense(particle, turnAngleRad);

            if (senseForward < senseLeft && senseForward < senseRight) {
                particle.angle += (Math.random() - 0.5) * turnAngleRad;
            } else if (senseLeft > senseRight) {
                particle.angle -= turnAngleRad * 0.5;
            } else if (senseRight > senseLeft) {
                particle.angle += turnAngleRad * 0.5;
            }

            particle.x += Math.cos(particle.angle) * particle.speed;
            particle.y += Math.sin(particle.angle) * particle.speed;

            if (particle.x < 0) {
                particle.x = 0;
                particle.angle = Math.PI - particle.angle;
            } else if (particle.x >= width) {
                particle.x = width - 1;
                particle.angle = Math.PI - particle.angle;
            }
            
            if (particle.y < 0) {
                particle.y = 0;
                particle.angle = -particle.angle;
            } else if (particle.y >= height) {
                particle.y = height - 1;
                particle.angle = -particle.angle;
            }

            const px = Math.floor(particle.x);
            const py = Math.floor(particle.y);
            if (px >= 0 && px < width && py >= 0 && py < height) {
                this.trailMap[py * width + px] += 5;
            }
        }

        this.diffuseAndDecay();
    }

    diffuseAndDecay() {
        const width = this.width;
        const height = this.height;
        const d = this.params.diffusionRate / 8;
        const oneMinusD = 1 - this.params.diffusionRate;
        const decay = this.params.decayRate;
        const trailMap = this.trailMap;
        const tempMap = new Float32Array(width * height);

        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                let sum = 0;

                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;

                        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
                            if (dx === 0 && dy === 0) {
                                sum += trailMap[ny * width + nx] * oneMinusD;
                            } else {
                                sum += trailMap[ny * width + nx] * d;
                            }
                        }
                    }
                }

                tempMap[y * width + x] = sum * decay;
            }
        }

        this.trailMap = tempMap;
    }

    draw() {
        const data = this.trailImageData.data;
        const trailMap = this.trailMap;
        const width = this.width;
        const height = this.height;

        for (let i = 0; i < width * height; i++) {
            const value = Math.min(255, trailMap[i]);
            data[i * 4] = (value * 0.2) | 0;
            data[i * 4 + 1] = (value * 0.6) | 0;
            data[i * 4 + 2] = value | 0;
        }

        this.offscreenCtx.putImageData(this.trailImageData, 0, 0);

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
        for (const particle of this.particles) {
            this.offscreenCtx.fillRect(particle.x - 1, particle.y - 1, 2, 2);
        }

        this.ctx.drawImage(this.offscreenCanvas, 0, 0);
    }

    animate() {
        if (!this.isRunning) return;

        const updatePerFrame = this.params.particleCount > 8000 ? 1 : 3;
        for (let i = 0; i < updatePerFrame; i++) {
            this.update();
        }
        this.draw();
        this.frameCount++;

        this.animationId = requestAnimationFrame(() => this.animate());
    }

    start() {
        if (!this.isRunning) {
            this.isRunning = true;
            this.animate();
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
        document.getElementById('foodCount').textContent = this.foodPoints.length;
    }

    getCanvasImage() {
        return this.canvas.toDataURL('image/png');
    }

    setupEventListeners() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                const tab = btn.dataset.tab;
                document.getElementById('simulator').style.display = tab === 'simulator' ? 'block' : 'none';
                document.getElementById('gallery').classList.toggle('active', tab === 'gallery');

                if (tab === 'gallery') {
                    loadGallery(1);
                }
            });
        });

        this.canvas.addEventListener('click', (e) => {
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.width / rect.width;
            const scaleY = this.height / rect.height;
            const x = (e.clientX - rect.left) * scaleX;
            const y = (e.clientY - rect.top) * scaleY;
            this.addFoodPoint(x, y);
        });

        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.width / rect.width;
            const scaleY = this.height / rect.height;
            const x = (e.clientX - rect.left) * scaleX;
            const y = (e.clientY - rect.top) * scaleY;
            this.removeNearestFoodPoint(x, y);
        });

        this.canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const rect = this.canvas.getBoundingClientRect();
            const scaleX = this.width / rect.width;
            const scaleY = this.height / rect.height;
            const x = (touch.clientX - rect.left) * scaleX;
            const y = (touch.clientY - rect.top) * scaleY;
            this.addFoodPoint(x, y);
        });

        this.canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
        });

        const particleCountSlider = document.getElementById('particleCount');
        const diffusionRateSlider = document.getElementById('diffusionRate');
        const decayRateSlider = document.getElementById('decayRate');
        const sensorDistanceSlider = document.getElementById('sensorDistance');
        const turnAngleSlider = document.getElementById('turnAngle');

        particleCountSlider.addEventListener('input', (e) => {
            document.getElementById('particleCountValue').textContent = e.target.value;
        });

        diffusionRateSlider.addEventListener('input', (e) => {
            document.getElementById('diffusionRateValue').textContent = e.target.value;
        });

        decayRateSlider.addEventListener('input', (e) => {
            document.getElementById('decayRateValue').textContent = e.target.value;
        });

        sensorDistanceSlider.addEventListener('input', (e) => {
            document.getElementById('sensorDistanceValue').textContent = e.target.value;
        });

        turnAngleSlider.addEventListener('input', (e) => {
            document.getElementById('turnAngleValue').textContent = e.target.value + '°';
        });

        document.getElementById('startBtn').addEventListener('click', () => this.start());
        document.getElementById('pauseBtn').addEventListener('click', () => this.pause());
        document.getElementById('resetBtn').addEventListener('click', () => {
            this.params.particleCount = parseInt(document.getElementById('particleCount').value);
            this.params.diffusionRate = parseFloat(document.getElementById('diffusionRate').value);
            this.params.decayRate = parseFloat(document.getElementById('decayRate').value);
            this.params.sensorDistance = parseInt(document.getElementById('sensorDistance').value);
            this.params.turnAngle = parseInt(document.getElementById('turnAngle').value);
            this.reset();
        });
        document.getElementById('clearFoodBtn').addEventListener('click', () => this.clearFoodPoints());
        document.getElementById('saveBtn').addEventListener('click', () => {
            document.getElementById('saveModal').classList.add('active');
        });

        document.getElementById('cancelSave').addEventListener('click', () => {
            document.getElementById('saveModal').classList.remove('active');
        });

        document.getElementById('confirmSave').addEventListener('click', async () => {
            const title = document.getElementById('patternTitle').value || '未命名图案';
            const imageData = this.getCanvasImage();

            try {
                const response = await fetch('/api/patterns', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        title: title,
                        image_data: imageData,
                        particle_count: this.params.particleCount,
                        diffusion_rate: this.params.diffusionRate,
                        decay_rate: this.params.decayRate,
                        food_points: this.foodPoints
                    })
                });

                const result = await response.json();
                alert(result.message);
                document.getElementById('saveModal').classList.remove('active');
                document.getElementById('patternTitle').value = '';
            } catch (error) {
                alert('保存失败: ' + error.message);
            }
        });
    }
}

async function loadGallery(page = 1) {
    try {
        const response = await fetch(`/api/patterns?page=${page}&limit=12`);
        const data = await response.json();

        const galleryGrid = document.getElementById('galleryGrid');
        galleryGrid.innerHTML = '';

        data.patterns.forEach(pattern => {
            const item = document.createElement('div');
            item.className = 'gallery-item';
            let foodCount = 0;
            try {
                const fp = JSON.parse(pattern.food_points || '[]');
                foodCount = Array.isArray(fp) ? fp.length : 0;
            } catch (e) {
                foodCount = 0;
            }
            item.innerHTML = `
                <img src="${pattern.image_data}" alt="${pattern.title}">
                <div class="gallery-item-info">
                    <h4>${pattern.title}</h4>
                    <p>粒子: ${pattern.particle_count} | 食物点: ${foodCount}</p>
                    <p>创建时间: ${new Date(pattern.created_at).toLocaleString()}</p>
                    <div class="gallery-item-actions">
                        <button class="btn btn-primary" onclick="downloadImage('${pattern.image_data}', '${pattern.title.replace(/'/g, "\\'")}')">下载</button>
                        <button class="btn btn-danger" onclick="deletePattern(${pattern.id})">删除</button>
                    </div>
                </div>
            `;
            galleryGrid.appendChild(item);
        });

        const pagination = document.getElementById('pagination');
        pagination.innerHTML = '';

        if (data.totalPages > 1) {
            if (page > 1) {
                const prevBtn = document.createElement('button');
                prevBtn.className = 'btn btn-secondary';
                prevBtn.textContent = '上一页';
                prevBtn.onclick = () => loadGallery(page - 1);
                pagination.appendChild(prevBtn);
            }

            for (let i = 1; i <= data.totalPages; i++) {
                const pageBtn = document.createElement('button');
                pageBtn.className = `btn ${i === page ? 'btn-primary' : 'btn-secondary'}`;
                pageBtn.textContent = i;
                pageBtn.onclick = () => loadGallery(i);
                pagination.appendChild(pageBtn);
            }

            if (page < data.totalPages) {
                const nextBtn = document.createElement('button');
                nextBtn.className = 'btn btn-secondary';
                nextBtn.textContent = '下一页';
                nextBtn.onclick = () => loadGallery(page + 1);
                pagination.appendChild(nextBtn);
            }
        }
    } catch (error) {
        console.error('加载画廊失败:', error);
    }
}

function downloadImage(imageData, title) {
    const link = document.createElement('a');
    link.href = imageData;
    link.download = `${title}.png`;
    link.click();
}

async function deletePattern(id) {
    if (confirm('确定要删除这个图案吗？')) {
        try {
            await fetch(`/api/patterns/${id}`, { method: 'DELETE' });
            loadGallery(1);
        } catch (error) {
            alert('删除失败: ' + error.message);
        }
    }
}

let simulator;
document.addEventListener('DOMContentLoaded', () => {
    simulator = new SlimeMoldSimulator();
});
