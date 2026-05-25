const fs = require('fs');
const path = require('path');
const http = require('http');

function makeRequest(options, postData = null) {
    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: JSON.parse(data)
                    });
                } catch (e) {
                    resolve({
                        statusCode: res.statusCode,
                        headers: res.headers,
                        body: data
                    });
                }
            });
        });
        req.on('error', reject);
        if (postData) req.write(postData);
        req.end();
    });
}

function generateTestImage() {
    const canvasSize = 100;
    const pixels = [];
    for (let i = 0; i < canvasSize * canvasSize; i++) {
        pixels.push(Math.floor(Math.random() * 255));
        pixels.push(Math.floor(Math.random() * 255));
        pixels.push(Math.floor(Math.random() * 255));
        pixels.push(255);
    }
    
    const base64Header = 'data:image/png;base64,';
    const fakeData = Buffer.from(pixels).toString('base64').slice(0, 1000);
    return base64Header + fakeData;
}

async function testPatternUpload() {
    console.log('\n=== 测试1: 图案上传接口 ===\n');
    
    const testPatterns = [
        { title: '测试图案1', particleCount: 3000, diffusionRate: 0.8 },
        { title: '测试图案1', particleCount: 3000, diffusionRate: 0.8 },
        { title: '测试图案2', particleCount: 5000, diffusionRate: 0.9 },
        { title: '', particleCount: 1000, diffusionRate: 0.7 },
    ];
    
    const results = [];
    const imageData = generateTestImage();
    
    for (let i = 0; i < testPatterns.length; i++) {
        const pattern = testPatterns[i];
        
        const postData = JSON.stringify({
            title: pattern.title,
            image_data: imageData,
            particle_count: pattern.particleCount,
            diffusion_rate: pattern.diffusionRate,
            decay_rate: 0.97,
            food_points: [{ x: 100, y: 100, radius: 40, strength: 1 }]
        });
        
        try {
            const response = await makeRequest({
                hostname: 'localhost',
                port: 3000,
                path: '/api/patterns',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData)
                }
            }, postData);
            
            const success = response.statusCode === 200 && response.body.id !== undefined;
            console.log(`图案${i + 1} "${pattern.title || '未命名'}": ${success ? '成功 ✓' : '失败 ✗'}`);
            console.log(`  状态码: ${response.statusCode}, ID: ${response.body.id || 'N/A'}`);
            
            results.push({
                index: i,
                title: pattern.title,
                statusCode: response.statusCode,
                success,
                response: response.body
            });
        } catch (error) {
            console.log(`图案${i + 1}上传失败: ${error.message}`);
            results.push({
                index: i,
                title: pattern.title,
                success: false,
                error: error.message
            });
        }
    }
    
    const successCount = results.filter(r => r.success).length;
    const passed = successCount >= 3;
    console.log(`\n上传成功率: ${successCount}/${testPatterns.length} (${(successCount / testPatterns.length * 100).toFixed(1)}%)`);
    console.log(`测试结果: ${passed ? '通过 ✓' : '失败 ✗'}`);
    
    return {
        test: '图案上传测试',
        passed,
        results,
        successCount,
        total: testPatterns.length
    };
}

async function testPatternRetrieval() {
    console.log('\n=== 测试2: 图案列表获取接口 ===\n');
    
    try {
        const response = await makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: '/api/patterns?page=1&limit=10',
            method: 'GET',
            headers: { 'Content-Type': 'application/json' }
        });
        
        console.log(`状态码: ${response.statusCode}`);
        
        const hasPatterns = Array.isArray(response.body.patterns) && response.body.patterns.length > 0;
        const hasPagination = response.body.total !== undefined && response.body.page !== undefined;
        
        console.log(`返回图案数量: ${response.body.patterns?.length || 0}`);
        console.log(`总数: ${response.body.total}, 当前页: ${response.body.page}`);
        console.log(`总页数: ${response.body.totalPages}`);
        
        const passed = response.statusCode === 200 && hasPatterns && hasPagination;
        console.log(`测试结果: ${passed ? '通过 ✓' : '失败 ✗'}`);
        
        if (hasPatterns) {
            const titles = response.body.patterns.map(p => p.title);
            console.log(`返回的图案标题: ${titles.slice(0, 5).join(', ')}${titles.length > 5 ? '...' : ''}`);
        }
        
        return {
            test: '图案获取测试',
            passed,
            statusCode: response.statusCode,
            patternCount: response.body.patterns?.length || 0,
            total: response.body.total
        };
    } catch (error) {
        console.log(`获取图案列表失败: ${error.message}`);
        return {
            test: '图案获取测试',
            passed: false,
            error: error.message
        };
    }
}

async function testNamingStrategy() {
    console.log('\n=== 测试3: 重复标题命名策略 ===\n');
    
    const imageData = generateTestImage();
    const testTitle = '重复标题测试';
    const uploadResults = [];
    
    for (let i = 0; i < 3; i++) {
        const postData = JSON.stringify({
            title: testTitle,
            image_data: imageData,
            particle_count: 3000,
            diffusion_rate: 0.8,
            decay_rate: 0.97,
            food_points: []
        });
        
        try {
            const response = await makeRequest({
                hostname: 'localhost',
                port: 3000,
                path: '/api/patterns',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(postData)
                }
            }, postData);
            
            uploadResults.push({
                index: i,
                statusCode: response.statusCode,
                id: response.body.id,
                success: response.statusCode === 200
            });
            
            console.log(`第${i + 1}次上传: ${response.statusCode === 200 ? '成功 ✓' : '失败 ✗'}, ID: ${response.body.id || 'N/A'}`);
        } catch (error) {
            console.log(`第${i + 1}次上传失败: ${error.message}`);
            uploadResults.push({
                index: i,
                success: false,
                error: error.message
            });
        }
    }
    
    const allSuccess = uploadResults.every(r => r.success);
    const uniqueIds = new Set(uploadResults.filter(r => r.id).map(r => r.id));
    
    console.log(`全部上传成功: ${allSuccess ? '是 ✓' : '否 ✗'}`);
    console.log(`唯一ID数量: ${uniqueIds.size}/${uploadResults.length}`);
    
    const listResponse = await makeRequest({
        hostname: 'localhost',
        port: 3000,
        path: '/api/patterns?page=1&limit=20',
        method: 'GET'
    });
    
    const sameTitlePatterns = (listResponse.body.patterns || []).filter(p => p.title === testTitle);
    console.log(`数据库中标题为"${testTitle}"的记录: ${sameTitlePatterns.length}条`);
    
    const passed = allSuccess && uniqueIds.size === uploadResults.length && sameTitlePatterns.length >= 3;
    console.log(`命名策略测试: ${passed ? '通过 ✓ - 允许相同标题但ID唯一' : '失败 ✗'}`);
    
    return {
        test: '重复命名策略测试',
        passed,
        uploadResults,
        uniqueIdCount: uniqueIds.size,
        sameTitleCount: sameTitlePatterns.length
    };
}

async function testPatternDeletion() {
    console.log('\n=== 测试4: 图案删除接口 ===\n');
    
    const listResponse = await makeRequest({
        hostname: 'localhost',
        port: 3000,
        path: '/api/patterns?page=1&limit=1',
        method: 'GET'
    });
    
    if (!listResponse.body.patterns || listResponse.body.patterns.length === 0) {
        console.log('没有可删除的图案，跳过删除测试');
        return {
            test: '图案删除测试',
            passed: true,
            skipped: true,
            reason: '没有可删除的图案'
        };
    }
    
    const patternToDelete = listResponse.body.patterns[0];
    console.log(`准备删除图案 ID: ${patternToDelete.id}, 标题: "${patternToDelete.title}"`);
    
    try {
        const deleteResponse = await makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: `/api/patterns/${patternToDelete.id}`,
            method: 'DELETE'
        });
        
        console.log(`删除响应状态码: ${deleteResponse.statusCode}`);
        console.log(`删除响应消息: ${deleteResponse.body.message || 'N/A'}`);
        
        const verifyResponse = await makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: '/api/patterns?page=1&limit=100',
            method: 'GET'
        });
        
        const stillExists = (verifyResponse.body.patterns || []).some(p => p.id === patternToDelete.id);
        const passed = deleteResponse.statusCode === 200 && !stillExists;
        
        console.log(`图案验证: ${stillExists ? '仍存在 ✗' : '已删除 ✓'}`);
        console.log(`删除测试结果: ${passed ? '通过 ✓' : '失败 ✗'}`);
        
        return {
            test: '图案删除测试',
            passed,
            deletedId: patternToDelete.id,
            deleteStatus: deleteResponse.statusCode,
            stillExists
        };
    } catch (error) {
        console.log(`删除失败: ${error.message}`);
        return {
            test: '图案删除测试',
            passed: false,
            error: error.message
        };
    }
}

async function testStressUpload() {
    console.log('\n=== 测试5: 压力测试 - 批量上传 ===\n');
    
    const imageData = generateTestImage();
    const concurrentCount = 10;
    const promises = [];
    
    console.log(`开始 ${concurrentCount} 个并发上传请求...`);
    
    const startTime = Date.now();
    
    for (let i = 0; i < concurrentCount; i++) {
        const postData = JSON.stringify({
            title: `压力测试_${i + 1}`,
            image_data: imageData,
            particle_count: 3000,
            diffusion_rate: 0.8,
            decay_rate: 0.97,
            food_points: []
        });
        
        promises.push(makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: '/api/patterns',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, postData));
    }
    
    const results = await Promise.allSettled(promises);
    const endTime = Date.now();
    
    const successful = results.filter(r => 
        r.status === 'fulfilled' && r.value.statusCode === 200
    ).length;
    
    console.log(`总耗时: ${endTime - startTime}ms`);
    console.log(`成功: ${successful}/${concurrentCount}`);
    console.log(`平均耗时: ${((endTime - startTime) / concurrentCount).toFixed(2)}ms/请求`);
    
    const passed = successful >= concurrentCount * 0.8;
    console.log(`压力测试结果: ${passed ? '通过 ✓' : '失败 ✗'}`);
    
    return {
        test: '压力测试',
        passed,
        concurrentCount,
        successful,
        totalTime: endTime - startTime,
        avgTime: (endTime - startTime) / concurrentCount
    };
}

async function runApiTests() {
    console.log('========================================');
    console.log('  黏菌生长模拟器 - API测试套件');
    console.log('========================================');
    
    const results = [];
    
    try {
        results.push(await testPatternUpload());
        results.push(await testPatternRetrieval());
        results.push(await testNamingStrategy());
        results.push(await testPatternDeletion());
        results.push(await testStressUpload());
    } catch (error) {
        console.error('测试过程中出错:', error);
    }
    
    console.log('\n========================================');
    console.log('  API测试总结');
    console.log('========================================\n');
    
    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    
    results.forEach(r => {
        const status = r.skipped ? '跳过 -' : (r.passed ? '通过 ✓' : '失败 ✗');
        console.log(`${r.test}: ${status}`);
    });
    
    console.log(`\n总计: ${passed}/${total} 测试通过`);
    console.log(`通过率: ${(passed / total * 100).toFixed(1)}%`);
    
    const reportPath = path.join(__dirname, 'api-test-report.json');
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

module.exports = {
    runApiTests
};
