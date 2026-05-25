const fs = require('fs');
const path = require('path');

class TestSlimeMoldSimulator {
    constructor() {
        this.width = 200;
        this.height = 200;
        this.particles = [];
        this.trailMap = null;
        this.foodPoints = [];
        
        this.params = {
            particleCount: 1000,
            diffusionRate: 0.8,
            decayRate: 0.97,
            sensorDistance: 20,
            turnAngle: 30,
            moveSpeed: 1.5
        };
        
        this.init();
    }

    init() {
        this.trailMap = new Float32Array(this.width * this.height);
        this.initParticles();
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
        for (const particle of this.particles) {
            const turnAngleRad = this.params.turnAngle * Math.PI / 180;
            const senseForward = this.sense(particle, 0);
            const senseLeft = this.sense(particle, -turnAngleRad);
            const senseRight = this.sense(particle, turnAngleRad);

            if (senseForward > senseLeft && senseForward > senseRight) {
            } else if (senseLeft > senseRight) {
                particle.angle -= turnAngleRad * 0.5;
            } else if (senseRight > senseLeft) {
                particle.angle += turnAngleRad * 0.5;
            } else {
                particle.angle += (Math.random() - 0.5) * turnAngleRad * 0.5;
            }

            particle.x += Math.cos(particle.angle) * particle.speed;
            particle.y += Math.sin(particle.angle) * particle.speed;

            if (particle.x < 0 || particle.x >= this.width) {
                particle.angle = Math.PI - particle.angle;
                particle.x = Math.max(0, Math.min(this.width - 1, particle.x));
            }
            if (particle.y < 0 || particle.y >= this.height) {
                particle.angle = -particle.angle;
                particle.y = Math.max(0, Math.min(this.height - 1, particle.y));
            }

            const px = Math.floor(particle.x);
            const py = Math.floor(particle.y);
            if (px >= 0 && px < this.width && py >= 0 && py < this.height) {
                this.trailMap[py * this.width + px] += 5;
            }
        }

        this.diffuseAndDecay();
    }

    diffuseAndDecay() {
        const tempMap = new Float32Array(this.width * this.height);
        const d = this.params.diffusionRate / 8;

        for (let y = 0; y < this.height; y++) {
            for (let x = 0; x < this.width; x++) {
                let sum = 0;

                for (let dy = -1; dy <= 1; dy++) {
                    for (let dx = -1; dx <= 1; dx++) {
                        const nx = x + dx;
                        const ny = y + dy;

                        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
                            if (dx === 0 && dy === 0) {
                                sum += this.trailMap[ny * this.width + nx] * (1 - this.params.diffusionRate);
                            } else {
                                sum += this.trailMap[ny * this.width + nx] * d;
                            }
                        }
                    }
                }

                tempMap[y * this.width + x] = sum * this.params.decayRate;
            }
        }

        this.trailMap = tempMap;
    }

    addFoodPoint(x, y, strength = 1, radius = 40) {
        this.foodPoints.push({ x, y, radius, strength });
    }

    getParticleDensityDistribution() {
        const gridSize = 20;
        const cols = Math.floor(this.width / gridSize);
        const rows = Math.floor(this.height / gridSize);
        const densityGrid = Array(rows).fill(0).map(() => Array(cols).fill(0));

        for (const particle of this.particles) {
            const gridX = Math.floor(particle.x / gridSize);
            const gridY = Math.floor(particle.y / gridSize);
            if (gridX >= 0 && gridX < cols && gridY >= 0 && gridY < rows) {
                densityGrid[gridY][gridX]++;
            }
        }

        return densityGrid;
    }

    getParticleDistanceToFood() {
        if (this.foodPoints.length === 0) return [];
        
        const distances = [];
        for (const particle of this.particles) {
            let minDist = Infinity;
            for (const food of this.foodPoints) {
                const dist = Math.sqrt((particle.x - food.x) ** 2 + (particle.y - food.y) ** 2);
                minDist = Math.min(minDist, dist);
            }
            distances.push(minDist);
        }
        return distances;
    }

    getParticlesMovingTowardsFood() {
        if (this.foodPoints.length === 0) return 0;
        
        let movingTowards = 0;
        
        for (const particle of this.particles) {
            let nearestFood = null;
            let minDist = Infinity;
            
            for (const food of this.foodPoints) {
                const dist = Math.sqrt((particle.x - food.x) ** 2 + (particle.y - food.y) ** 2);
                if (dist < minDist) {
                    minDist = dist;
                    nearestFood = food;
                }
            }
            
            const angleToFood = Math.atan2(nearestFood.y - particle.y, nearestFood.x - particle.x);
            let angleDiff = Math.abs(particle.angle - angleToFood);
            if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
            
            if (angleDiff < Math.PI / 2) {
                movingTowards++;
            }
        }
        
        return movingTowards;
    }
}

function testDiffusionSteadyState() {
    console.log('\n=== 测试1: 粒子扩散算法稳态密度分布 ===\n');
    
    const simulator = new TestSlimeMoldSimulator();
    simulator.addFoodPoint(100, 100, 1, 50);
    
    const initialDistances = simulator.getParticleDistanceToFood();
    const initialAvgDistance = initialDistances.reduce((a, b) => a + b, 0) / initialDistances.length;
    
    console.log(`初始平均距离: ${initialAvgDistance.toFixed(2)}px`);
    
    for (let i = 0; i < 500; i++) {
        simulator.update();
    }
    
    const finalDistances = simulator.getParticleDistanceToFood();
    const finalAvgDistance = finalDistances.reduce((a, b) => a + b, 0) / finalDistances.length;
    
    console.log(`500步后平均距离: ${finalAvgDistance.toFixed(2)}px`);
    console.log(`距离减少比例: ${((1 - finalAvgDistance / initialAvgDistance) * 100).toFixed(2)}%`);
    
    const densityGrid = simulator.getParticleDensityDistribution();
    const centerGridX = 5;
    const centerGridY = 5;
    const centerDensity = densityGrid[centerGridY][centerGridX];
    
    let edgeDensity = 0;
    let edgeCount = 0;
    for (let i = 0; i < 10; i++) {
        edgeDensity += densityGrid[0][i] + densityGrid[9][i];
        edgeDensity += densityGrid[i][0] + densityGrid[i][9];
        edgeCount += 4;
    }
    edgeDensity /= edgeCount;
    
    console.log(`中心区域密度: ${centerDensity} 粒子`);
    console.log(`边缘区域平均密度: ${edgeDensity.toFixed(2)} 粒子`);
    console.log(`中心/边缘密度比: ${(centerDensity / edgeDensity).toFixed(2)}`);
    
    const passed = finalAvgDistance < initialAvgDistance && centerDensity > edgeDensity;
    console.log(`测试结果: ${passed ? '通过 ✓' : '失败 ✗'}`);
    
    return {
        test: '扩散稳态测试',
        passed,
        initialAvgDistance,
        finalAvgDistance,
        centerDensity,
        edgeDensity,
        densityRatio: centerDensity / edgeDensity
    };
}

function testChemotaxisBias() {
    console.log('\n=== 测试2: 趋化运动朝向食物源概率偏差 ===\n');
    
    const simulator = new TestSlimeMoldSimulator();
    simulator.addFoodPoint(150, 150, 2, 60);
    
    const initialTowards = simulator.getParticlesMovingTowardsFood();
    console.log(`初始朝向食物源的粒子数: ${initialTowards}/${simulator.params.particleCount} (${(initialTowards / simulator.params.particleCount * 100).toFixed(1)}%)`);
    
    const baselineRandom = simulator.params.particleCount * 0.5;
    console.log(`随机朝向基线: ${baselineRandom} (50%)`);
    
    for (let i = 0; i < 200; i++) {
        simulator.update();
    }
    
    const finalTowards = simulator.getParticlesMovingTowardsFood();
    console.log(`200步后朝向食物源的粒子数: ${finalTowards}/${simulator.params.particleCount} (${(finalTowards / simulator.params.particleCount * 100).toFixed(1)}%)`);
    
    const bias = (finalTowards - baselineRandom) / simulator.params.particleCount * 100;
    console.log(`趋化偏向: ${bias.toFixed(2)}%`);
    
    const expectedBias = 15;
    const passed = bias > expectedBias && finalTowards > initialTowards;
    console.log(`期望偏向 > ${expectedBias}%: ${passed ? '达到 ✓' : '未达到 ✗'}`);
    
    return {
        test: '趋化偏向测试',
        passed,
        initialTowards,
        finalTowards,
        bias,
        expectedBias
    };
}

function testPerformanceScaling() {
    console.log('\n=== 测试3: 高粒子数量下性能测试 ===\n');
    
    const particleCounts = [1000, 3000, 5000, 10000];
    const results = [];
    
    for (const count of particleCounts) {
        const simulator = new TestSlimeMoldSimulator();
        simulator.params.particleCount = count;
        simulator.init();
        
        const startTime = Date.now();
        const iterations = 100;
        
        for (let i = 0; i < iterations; i++) {
            simulator.update();
        }
        
        const endTime = Date.now();
        const totalTime = endTime - startTime;
        const msPerFrame = totalTime / iterations;
        const fps = 1000 / msPerFrame;
        
        console.log(`粒子数: ${count}`);
        console.log(`  100次迭代耗时: ${totalTime}ms`);
        console.log(`  每帧平均耗时: ${msPerFrame.toFixed(2)}ms`);
        console.log(`  估计FPS: ${fps.toFixed(1)}`);
        
        results.push({
            particleCount: count,
            totalTime,
            msPerFrame,
            fps
        });
    }
    
    const fps10k = results.find(r => r.particleCount === 10000).fps;
    const passed = fps10k >= 10;
    console.log(`\n10000粒子FPS >= 10: ${passed ? '通过 ✓' : '失败 ✗'}`);
    
    return {
        test: '性能扩展测试',
        passed,
        results,
        targetFPS: 10
    };
}

function testFoodInfluenceGradient() {
    console.log('\n=== 测试4: 食物源影响梯度测试 ===\n');
    
    const simulator = new TestSlimeMoldSimulator();
    simulator.addFoodPoint(100, 100, 1, 50);
    
    for (let i = 0; i < 300; i++) {
        simulator.update();
    }
    
    const distanceBuckets = {
        '0-20px': 0,
        '21-40px': 0,
        '41-60px': 0,
        '61-80px': 0,
        '80+px': 0
    };
    
    const bucketCounts = { ...distanceBuckets };
    
    for (const particle of simulator.particles) {
        const dist = Math.sqrt((particle.x - 100) ** 2 + (particle.y - 100) ** 2);
        if (dist <= 20) {
            distanceBuckets['0-20px']++;
            bucketCounts['0-20px']++;
        } else if (dist <= 40) {
            distanceBuckets['21-40px']++;
            bucketCounts['21-40px']++;
        } else if (dist <= 60) {
            distanceBuckets['41-60px']++;
            bucketCounts['41-60px']++;
        } else if (dist <= 80) {
            distanceBuckets['61-80px']++;
            bucketCounts['61-80px']++;
        } else {
            distanceBuckets['80+px']++;
            bucketCounts['80+px']++;
        }
    }
    
    console.log('粒子距离食物源分布:');
    let maxBucket = null;
    let maxCount = 0;
    for (const [bucket, count] of Object.entries(distanceBuckets)) {
        const percentage = (count / simulator.params.particleCount * 100).toFixed(1);
        console.log(`  ${bucket}: ${count} (${percentage}%)`);
        if (count > maxCount) {
            maxCount = count;
            maxBucket = bucket;
        }
    }
    
    const innerCount = distanceBuckets['0-20px'] + distanceBuckets['21-40px'];
    const outerCount = distanceBuckets['61-80px'] + distanceBuckets['80+px'];
    const gradientRatio = innerCount / outerCount;
    
    console.log(`最密集区域: ${maxBucket}`);
    console.log(`内圈/外圈粒子比: ${gradientRatio.toFixed(2)}`);
    
    const passed = maxBucket === '0-20px' || maxBucket === '21-40px' || gradientRatio > 1.5;
    console.log(`梯度分布测试: ${passed ? '通过 ✓' : '失败 ✗'}`);
    
    return {
        test: '食物梯度测试',
        passed,
        distanceBuckets,
        gradientRatio
    };
}

function runAlgorithmTests() {
    console.log('========================================');
    console.log('  黏菌生长模拟器 - 算法测试套件');
    console.log('========================================');
    
    const results = [];
    results.push(testDiffusionSteadyState());
    results.push(testChemotaxisBias());
    results.push(testPerformanceScaling());
    results.push(testFoodInfluenceGradient());
    
    console.log('\n========================================');
    console.log('  测试总结');
    console.log('========================================\n');
    
    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    
    results.forEach(r => {
        console.log(`${r.test}: ${r.passed ? '通过 ✓' : '失败 ✗'}`);
    });
    
    console.log(`\n总计: ${passed}/${total} 测试通过`);
    console.log(`通过率: ${(passed / total * 100).toFixed(1)}%`);
    
    const reportPath = path.join(__dirname, 'algorithm-test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify({
        timestamp: new Date().toISOString(),
        results,
        summary: {
            passed,
            total,
            passRate: passed / total
        }
    }, null, 2));
    
    console.log(`\n详细报告已保存到: ${reportPath}`);
    
    return results;
}

if (require.main === module) {
    runAlgorithmTests();
}

module.exports = {
    TestSlimeMoldSimulator,
    runAlgorithmTests
};
