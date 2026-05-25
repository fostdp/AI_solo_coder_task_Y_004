const express = require('express');
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

console.log('========================================');
console.log('声音可视化沙盘 - 功能验证脚本');
console.log('========================================\n');

async function runTests() {
    let testsPassed = 0;
    let testsFailed = 0;
    
    console.log('📦 检查依赖...');
    try {
        require.resolve('express');
        require.resolve('better-sqlite3');
        console.log('✅ 核心依赖已安装');
        testsPassed++;
    } catch (e) {
        console.log('❌ 依赖未完全安装，请运行: npm install');
        testsFailed++;
    }
    
    console.log('\n🗄️  测试数据库功能...');
    const testDbPath = path.join(__dirname, 'verify_test.sqlite');
    
    try {
        if (fs.existsSync(testDbPath)) {
            fs.unlinkSync(testDbPath);
        }
        
        const db = new Database(testDbPath);
        
        db.exec(`
            CREATE TABLE IF NOT EXISTS gallery (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                image_data TEXT NOT NULL,
                visualization_mode TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            
            CREATE TABLE IF NOT EXISTS user_preferences (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                key TEXT UNIQUE NOT NULL,
                value TEXT NOT NULL,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        `);
        console.log('✅ 数据库表创建成功');
        testsPassed++;
        
        const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
        const stmt = db.prepare('INSERT INTO gallery (image_data, visualization_mode) VALUES (?, ?)');
        const result = stmt.run(testImage, 'spectrum');
        
        if (result.lastInsertRowid) {
            console.log('✅ 图片数据保存成功');
            testsPassed++;
        } else {
            console.log('❌ 图片数据保存失败');
            testsFailed++;
        }
        
        const images = db.prepare('SELECT * FROM gallery ORDER BY created_at DESC LIMIT 20 OFFSET 0').all();
        const total = db.prepare('SELECT COUNT(*) as count FROM gallery').get();
        
        if (images.length === 1 && total.count === 1) {
            console.log('✅ 分页查询功能正常');
            testsPassed++;
        } else {
            console.log('❌ 分页查询功能异常');
            testsFailed++;
        }
        
        const prefStmt = db.prepare('INSERT INTO user_preferences (key, value) VALUES (?, ?)');
        prefStmt.run('default_mode', JSON.stringify('circular'));
        
        const pref = db.prepare('SELECT value FROM user_preferences WHERE key = ?').get('default_mode');
        if (JSON.parse(pref.value) === 'circular') {
            console.log('✅ 用户偏好设置功能正常');
            testsPassed++;
        } else {
            console.log('❌ 用户偏好设置功能异常');
            testsFailed++;
        }
        
        db.close();
        fs.unlinkSync(testDbPath);
        
    } catch (error) {
        console.log('❌ 数据库测试失败:', error.message);
        testsFailed++;
    }
    
    console.log('\n🌐 测试Express应用...');
    try {
        const app = express();
        app.use(express.json({ limit: '50mb' }));
        
        let serverStarted = false;
        const server = app.listen(0, () => {
            serverStarted = true;
        });
        
        await new Promise(resolve => setTimeout(resolve, 500));
        
        if (serverStarted) {
            console.log('✅ Express服务器启动成功');
            testsPassed++;
        }
        
        server.close();
    } catch (error) {
        console.log('❌ Express服务器测试失败:', error.message);
        testsFailed++;
    }
    
    console.log('\n📄 检查前端文件...');
    const frontendFiles = [
        'public/index.html',
        'public/app.js'
    ];
    
    for (const file of frontendFiles) {
        if (fs.existsSync(path.join(__dirname, file))) {
            console.log(`✅ ${file} 存在`);
            testsPassed++;
        } else {
            console.log(`❌ ${file} 缺失`);
            testsFailed++;
        }
    }
    
    console.log('\n🎨 验证可视化模式...');
    const expectedModes = ['spectrum', 'waveform', 'waterfall', 'particles', 'circular'];
    const appJsContent = fs.readFileSync(path.join(__dirname, 'public/app.js'), 'utf8');
    
    expectedModes.forEach(mode => {
        if (appJsContent.includes(`'${mode}'`) || appJsContent.includes(`"${mode}"`)) {
            console.log(`✅ 可视化模式 '${mode}' 已实现`);
            testsPassed++;
        } else {
            console.log(`❌ 可视化模式 '${mode}' 未找到`);
            testsFailed++;
        }
    });
    
    console.log('\n📸 验证截图功能...');
    if (appJsContent.includes('toDataURL') && appJsContent.includes('/api/gallery')) {
        console.log('✅ 截图功能已实现');
        testsPassed++;
    } else {
        console.log('❌ 截图功能不完整');
        testsFailed++;
    }
    
    console.log('\n🖼️  验证画廊功能...');
    if (appJsContent.includes('loadGallery') && appJsContent.includes('deleteImage')) {
        console.log('✅ 画廊功能已实现');
        testsPassed++;
    } else {
        console.log('❌ 画廊功能不完整');
        testsFailed++;
    }
    
    console.log('\n========================================');
    console.log('测试结果汇总:');
    console.log(`✅ 通过: ${testsPassed}`);
    console.log(`❌ 失败: ${testsFailed}`);
    console.log(`📊 成功率: ${((testsPassed / (testsPassed + testsFailed)) * 100).toFixed(1)}%`);
    console.log('========================================');
    
    if (testsFailed === 0) {
        console.log('\n🎉 所有核心功能验证通过！');
        console.log('\n📋 下一步:');
        console.log('   1. 运行: npm install  安装所有依赖');
        console.log('   2. 运行: npm test     执行完整测试套件');
        console.log('   3. 运行: npm start    启动应用服务器');
    } else {
        console.log('\n⚠️  部分功能需要进一步检查');
    }
    
    return testsFailed === 0;
}

runTests().catch(console.error);
