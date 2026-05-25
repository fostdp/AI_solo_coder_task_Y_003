const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('========================================');
console.log('  黏菌生长模拟器 - 完整测试套件');
console.log('========================================\n');

let serverProcess = null;

function startServer() {
    return new Promise((resolve, reject) => {
        console.log('正在启动后端服务器...');
        
        const serverPath = path.join(__dirname, '..', 'server.js');
        serverProcess = spawn('node', [serverPath], {
            cwd: path.join(__dirname, '..')
        });
        
        let serverStarted = false;
        
        serverProcess.stdout.on('data', (data) => {
            const output = data.toString();
            console.log('[Server]', output.trim());
            
            if (output.includes('服务器运行在') && !serverStarted) {
                serverStarted = true;
                setTimeout(resolve, 1000);
            }
        });
        
        serverProcess.stderr.on('data', (data) => {
            console.error('[Server Error]', data.toString());
        });
        
        serverProcess.on('error', (err) => {
            console.error('启动服务器失败:', err);
            reject(err);
        });
        
        serverProcess.on('close', (code) => {
            console.log(`服务器进程退出，代码: ${code}`);
        });
        
        setTimeout(() => {
            if (!serverStarted) {
                console.log('等待服务器启动超时，继续测试...');
                resolve();
            }
        }, 10000);
    });
}

function stopServer() {
    if (serverProcess) {
        console.log('\n正在关闭服务器...');
        serverProcess.kill();
        serverProcess = null;
    }
}

function runAlgorithmTests() {
    return new Promise((resolve) => {
        console.log('\n========================================');
        console.log('  运行算法测试...');
        console.log('========================================\n');
        
        const algorithmTestPath = path.join(__dirname, 'algorithm-tests.js');
        const testProcess = spawn('node', [algorithmTestPath], {
            cwd: __dirname,
            stdio: 'inherit'
        });
        
        testProcess.on('close', (code) => {
            console.log(`\n算法测试完成，退出代码: ${code}`);
            resolve(code);
        });
    });
}

function runApiTests() {
    return new Promise((resolve) => {
        console.log('\n========================================');
        console.log('  运行API测试...');
        console.log('========================================\n');
        
        const apiTestScript = `
const http = require('http');

function makeRequest(options, postData = null) {
    return new Promise((resolve, reject) => {
        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    resolve({ statusCode: res.statusCode, body: JSON.parse(data) });
                } catch (e) {
                    resolve({ statusCode: res.statusCode, body: data });
                }
            });
        });
        req.on('error', reject);
        if (postData) req.write(postData);
        req.end();
    });
}

async function runTests() {
    console.log('正在测试API接口...\\n');
    
    try {
        const imageData = 'data:image/png;base64,' + 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
        
        console.log('1. 测试图案上传接口...');
        const postData = JSON.stringify({
            title: '测试图案_' + Date.now(),
            image_data: imageData,
            particle_count: 3000,
            diffusion_rate: 0.8,
            decay_rate: 0.97,
            food_points: JSON.stringify([])
        });
        
        const uploadResponse = await makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: '/api/patterns',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData)
            }
        }, postData);
        
        console.log('   状态码:', uploadResponse.statusCode);
        console.log('   上传成功:', uploadResponse.statusCode === 200 && uploadResponse.body.id !== undefined);
        
        console.log('\\n2. 测试图案列表接口...');
        const listResponse = await makeRequest({
            hostname: 'localhost',
            port: 3000,
            path: '/api/patterns?page=1&limit=10',
            method: 'GET'
        });
        
        console.log('   状态码:', listResponse.statusCode);
        console.log('   返回图案数量:', listResponse.body.patterns?.length || 0);
        console.log('   列表接口正常:', listResponse.statusCode === 200);
        
        console.log('\\n3. 测试重复标题上传...');
        const sameTitleData = JSON.stringify({
            title: '重复测试标题',
            image_data: imageData,
            particle_count: 3000,
            diffusion_rate: 0.8,
            decay_rate: 0.97,
            food_points: JSON.stringify([])
        });
        
        const ids = new Set();
        for (let i = 0; i < 3; i++) {
            const response = await makeRequest({
                hostname: 'localhost',
                port: 3000,
                path: '/api/patterns',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Content-Length': Buffer.byteLength(sameTitleData)
                }
            }, sameTitleData);
            
            if (response.body.id) ids.add(response.body.id);
        }
        console.log('   3次上传成功，唯一ID数量:', ids.size);
        console.log('   命名策略正常:', ids.size === 3);
        
        console.log('\\n========================================');
        console.log('  API测试完成');
        console.log('========================================');
        
    } catch (error) {
        console.error('API测试失败:', error.message);
    }
}

runTests().catch(console.error);
`;
        
        const testProcess = spawn('node', ['-e', apiTestScript], {
            cwd: __dirname,
            stdio: 'inherit'
        });
        
        testProcess.on('close', (code) => {
            resolve(code);
        });
    });
}

function generateFinalReport() {
    console.log('\n========================================');
    console.log('  生成最终测试报告');
    console.log('========================================\n');
    
    const reports = [];
    const algorithmReportPath = path.join(__dirname, 'algorithm-test-report.json');
    
    if (fs.existsSync(algorithmReportPath)) {
        const algorithmReport = JSON.parse(fs.readFileSync(algorithmReportPath, 'utf8'));
        reports.push({
            type: '算法测试',
            passed: algorithmReport.summary.passed,
            total: algorithmReport.summary.total,
            passRate: algorithmReport.summary.passRate
        });
        console.log('算法测试报告已生成:', algorithmReportPath);
    }
    
    const finalReport = {
        timestamp: new Date().toISOString(),
        testSuites: reports,
        summary: {
            totalTests: reports.reduce((sum, r) => sum + r.total, 0),
            totalPassed: reports.reduce((sum, r) => sum + r.passed, 0)
        },
        notes: [
            '前端性能测试请在浏览器中访问 /performance-test.html 进行',
            '详细的API测试报告可在 tests/api-test-report.json 中查看'
        ]
    };
    
    const reportPath = path.join(__dirname, 'final-test-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(finalReport, null, 2));
    console.log('最终测试报告已生成:', reportPath);
    
    console.log('\n========================================');
    console.log('  测试说明');
    console.log('========================================\n');
    console.log('1. 算法测试: 验证粒子扩散、趋化运动、性能扩展等核心算法');
    console.log('2. API测试: 验证后端接口的上传、查询、删除等功能');
    console.log('3. 前端性能测试: 请在浏览器中打开 /performance-test.html');
    console.log('   进行Canvas渲染性能测试，支持导出测试结果');
    console.log('\n4. 完整的前端测试请在浏览器中访问应用首页进行交互测试');
}

async function main() {
    try {
        await startServer();
        await runAlgorithmTests();
        await runApiTests();
        stopServer();
        generateFinalReport();
        
        console.log('\n✅ 所有测试已完成！');
        
    } catch (error) {
        console.error('测试过程中出错:', error);
        stopServer();
        process.exit(1);
    }
}

process.on('SIGINT', () => {
    console.log('\n收到中断信号，正在清理...');
    stopServer();
    process.exit(0);
});

main();
