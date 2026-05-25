class PerformanceTestSimulator {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.width = canvas.width;
        this.height = canvas.height;
        this.particles = [];
        this.trailMap = null;
        this.isRunning = false;
        this.frameCount = 0;
        this.lastTime = 0;
        this.fps = 0;
        this.fpsHistory = [];
        this.frameTimeHistory = [];
    }

    init(particleCount) {
        this.trailMap = new Float32Array(this.width * this.height);
        this.particles = [];
        
        const centerX = this.width / 2;
        const centerY = this.height / 2;

        for (let i = 0; i < particleCount; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 30;
            this.particles.push({
                x: centerX + Math.cos(angle) * radius,
                y: centerY + Math.sin(angle) * radius,
                angle: angle,
                speed: 1.5
            });
        }
    }

    sense(particle, angleOffset) {
        const sensorAngle = particle.angle + angleOffset;
        const sensorX = particle.x + Math.cos(sensorAngle) * 20;
        const sensorY = particle.y + Math.sin(sensorAngle) * 20;

        const x = Math.floor(sensorX);
        const y = Math.floor(sensorY);

        if (x < 0 || x >= this.width || y < 0 || y >= this.height) {
            return -1;
        }

        return this.trailMap[y * this.width + x];
    }

    update() {
        const turnAngleRad = 30 * Math.PI / 180;
        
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

            if (particle.x < 0) particle.x = 0;
            if (particle.x >= this.width) particle.x = this.width - 1;
            if (particle.y < 0) particle.y = 0;
            if (particle.y >= this.height) particle.y = this.height - 1;

            const px = Math.floor(particle.x);
            const py = Math.floor(particle.y);
            if (px >= 0 && px < this.width && py >= 0 && py < this.height) {
                this.trailMap[py * this.width + px] += 5;
            }
        }

        this.diffuseTrailMap();
    }

    diffuseTrailMap() {
        const tempMap = new Float32Array(this.width * this.height);
        const d = 0.8 / 8;

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                let sum = 0;

                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;

                        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                            if (dx === 0 && dy === 0) {
                                sum += this.trailMap[ny * this.width + nx] * 0.2;
                            } else {
                                sum += this.trailMap[ny * this.width + nx] * d;
                            }
                        }
                    }
                }

                tempMap[y * this.width + x] = sum * 0.97;
            }
        }

        this.trailMap = tempMap;
    }

    draw() {
        this.ctx.fillStyle = '#000';
        this.ctx.fillRect(0, 0, this.width, this.height);

        const imageData = this.ctx.createImageData(this.width, this.height);
        const data = imageData.data;

        for (let i = 0; i < this.width * this.height; i++) {
            const value = Math.min(255, this.trailMap[i]);
            data[i * 4] = value * 0.2;
            data[i * 4 + 1] = value * 0.6;
            data[i * 4 + 2] = value;
            data[i * 4 + 3] = 255;
        }

        this.ctx.putImageData(imageData, 0, 0);

        this.ctx.fillStyle = '#00ff88';
        for (const particle of this.particles) {
            this.ctx.fillRect(particle.x - 1, particle.y - 1, 2, 2);
        }
    }

    measureFrame() {
        const startTime = performance.now();
        this.update();
        this.draw();
        const endTime = performance.now();
        return endTime - startTime;
    }
}

let testResults = [];
let currentSimulator = null;

function updateStatus(text) {
    document.getElementById('status').textContent = text;
}

function updateProgress(percent) {
    document.getElementById('progress').style.width = `${percent}%`;
}

async function runSingleTest(particleCount, durationFrames = 300) {
    const simulator = new PerformanceTestSimulator(document.getElementById('testCanvas'));
    simulator.init(particleCount);
    
    updateStatus(`正在测试 ${particleCount} 个粒子...`);
    
    const frameTimes = [];
    const warmupFrames = 30;
    
    for (let i = 0; i < warmupFrames; i++) {
        simulator.measureFrame();
        if (i % 10 === 0) {
            updateProgress((i / warmupFrames) * 10);
            await new Promise(resolve => setTimeout(resolve, 1));
        }
    }
    
    for (let i = 0; i < durationFrames; i++) {
        const frameTime = simulator.measureFrame();
        frameTimes.push(frameTime);
        
        if (i % 10 === 0) {
            updateProgress(10 + (i / durationFrames) * 90);
            await new Promise(resolve => setTimeout(resolve, 1));
        }
    }
    
    frameTimes.sort((a, b) => a - b);
    const median = frameTimes[Math.floor(frameTimes.length / 2)];
    const mean = frameTimes.reduce((a, b) => a + b, 0) / frameTimes.length;
    const p95 = frameTimes[Math.floor(frameTimes.length * 0.95)];
    const p99 = frameTimes[Math.floor(frameTimes.length * 0.99)];
    const min = frameTimes[0];
    const max = frameTimes[frameTimes.length - 1];
    const fps = 1000 / mean;
    
    return {
        particleCount,
        frameTime: {
            mean: mean.toFixed(2),
            median: median.toFixed(2),
            min: min.toFixed(2),
            max: max.toFixed(2),
            p95: p95.toFixed(2),
            p99: p99.toFixed(2)
        },
        fps: fps.toFixed(2),
        sampleSize: frameTimes.length,
        frameTimes: frameTimes.slice(0, 100)
    };
}

async function startPerformanceTest() {
    const startBtn = document.getElementById('startBtn');
    const exportBtn = document.getElementById('exportBtn');
    
    startBtn.disabled = true;
    exportBtn.disabled = true;
    
    const testConfigs = [1000, 3000, 5000, 8000, 10000, 15000];
    testResults = [];
    
    for (let i = 0; i < testConfigs.length; i++) {
        const count = testConfigs[i];
        const result = await runSingleTest(count, 200);
        testResults.push(result);
        
        updateProgress(((i + 1) / testConfigs.length) * 100);
        displayResults();
    }
    
    updateStatus('测试完成！');
    startBtn.disabled = false;
    exportBtn.disabled = false;
}

function displayResults() {
    const resultsDiv = document.getElementById('results');
    resultsDiv.innerHTML = '';
    
    testResults.forEach(result => {
        const card = document.createElement('div');
        card.className = 'result-card';
        
        const fps = parseFloat(result.fps);
        const fpsColor = fps >= 60 ? '#00ff88' : fps >= 30 ? '#ffcc00' : '#ff4757';
        
        card.innerHTML = `
            <h3>${result.particleCount} 个粒子</h3>
            <div class="metric">
                <div class="metric-label">平均 FPS</div>
                <div class="metric-value" style="color: ${fpsColor}">${result.fps}</div>
            </div>
            <div class="metric">
                <div class="metric-label">平均帧时间</div>
                <div class="metric-value">${result.frameTime.mean} ms</div>
            </div>
            <div class="metric">
                <div class="metric-label">中位数帧时间</div>
                <div class="metric-value">${result.frameTime.median} ms</div>
            </div>
            <div class="metric">
                <div class="metric-label">95% 帧时间</div>
                <div class="metric-value">${result.frameTime.p95} ms</div>
            </div>
            <div class="metric">
                <div class="metric-label">99% 帧时间</div>
                <div class="metric-value">${result.frameTime.p99} ms</div>
            </div>
            <div class="metric">
                <div class="metric-label">帧时间范围</div>
                <div class="metric-value">${result.frameTime.min} - ${result.frameTime.max} ms</div>
            </div>
        `;
        
        resultsDiv.appendChild(card);
    });
}

function exportResults() {
    const data = {
        timestamp: new Date().toISOString(),
        browser: navigator.userAgent,
        results: testResults
    };
    
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `performance-test-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    
    alert('性能测试结果已导出！');
}

document.addEventListener('DOMContentLoaded', () => {
    updateStatus('准备就绪 - 点击开始按钮开始性能测试');
});
