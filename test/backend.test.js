const request = require('supertest');
const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

describe('后端API和数据库测试', () => {
    let app;
    let db;
    let server;
    
    beforeAll((done) => {
        const testDbPath = path.join(__dirname, 'test_database.sqlite');
        
        if (fs.existsSync(testDbPath)) {
            fs.unlinkSync(testDbPath);
        }
        
        db = new Database(testDbPath);
        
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
        
        app = express();
        app.use(express.json({ limit: '50mb' }));
        
        app.post('/api/gallery', (req, res) => {
            try {
                const { image_data, visualization_mode } = req.body;
                if (!image_data || !visualization_mode) {
                    return res.status(400).json({ error: '缺少必要参数' });
                }

                const stmt = db.prepare('INSERT INTO gallery (image_data, visualization_mode) VALUES (?, ?)');
                const result = stmt.run(image_data, visualization_mode);

                res.json({ success: true, id: result.lastInsertRowid });
            } catch (error) {
                console.error('保存图片失败:', error);
                res.status(500).json({ error: '保存失败' });
            }
        });

        app.get('/api/gallery', (req, res) => {
            try {
                const page = parseInt(req.query.page) || 1;
                const limit = parseInt(req.query.limit) || 20;
                const offset = (page - 1) * limit;

                const total = db.prepare('SELECT COUNT(*) as count FROM gallery').get();
                const images = db.prepare('SELECT * FROM gallery ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset);

                res.json({
                    images,
                    total: total.count,
                    page,
                    limit,
                    totalPages: Math.ceil(total.count / limit)
                });
            } catch (error) {
                console.error('获取画廊失败:', error);
                res.status(500).json({ error: '获取失败' });
            }
        });

        app.delete('/api/gallery/:id', (req, res) => {
            try {
                const stmt = db.prepare('DELETE FROM gallery WHERE id = ?');
                const result = stmt.run(req.params.id);

                if (result.changes === 0) {
                    return res.status(404).json({ error: '图片不存在' });
                }

                res.json({ success: true });
            } catch (error) {
                console.error('删除图片失败:', error);
                res.status(500).json({ error: '删除失败' });
            }
        });

        app.post('/api/preferences', (req, res) => {
            try {
                const { key, value } = req.body;
                if (!key || value === undefined) {
                    return res.status(400).json({ error: '缺少必要参数' });
                }

                const stmt = db.prepare(`
                    INSERT INTO user_preferences (key, value) 
                    VALUES (?, ?)
                    ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP
                `);
                stmt.run(key, JSON.stringify(value), JSON.stringify(value));

                res.json({ success: true });
            } catch (error) {
                console.error('保存偏好设置失败:', error);
                res.status(500).json({ error: '保存失败' });
            }
        });

        app.get('/api/preferences/:key', (req, res) => {
            try {
                const result = db.prepare('SELECT value FROM user_preferences WHERE key = ?').get(req.params.key);
                
                if (!result) {
                    return res.status(404).json({ error: '未找到该偏好设置' });
                }

                res.json({ key: req.params.key, value: JSON.parse(result.value) });
            } catch (error) {
                console.error('获取偏好设置失败:', error);
                res.status(500).json({ error: '获取失败' });
            }
        });
        
        server = app.listen(0, () => done());
    });
    
    afterAll((done) => {
        db.close();
        const testDbPath = path.join(__dirname, 'test_database.sqlite');
        if (fs.existsSync(testDbPath)) {
            fs.unlinkSync(testDbPath);
        }
        server.close(done);
    });
    
    beforeEach(() => {
        db.prepare('DELETE FROM gallery').run();
        db.prepare('DELETE FROM user_preferences').run();
    });

    describe('1. 画廊API - 保存截图测试', () => {
        test('保存有效截图应成功', async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            
            const response = await request(app)
                .post('/api/gallery')
                .send({
                    image_data: testImage,
                    visualization_mode: 'spectrum'
                });
            
            expect(response.statusCode).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.id).toBeDefined();
        });
        
        test('缺少image_data参数应返回400错误', async () => {
            const response = await request(app)
                .post('/api/gallery')
                .send({
                    visualization_mode: 'spectrum'
                });
            
            expect(response.statusCode).toBe(400);
            expect(response.body.error).toBeDefined();
        });
        
        test('缺少visualization_mode参数应返回400错误', async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            
            const response = await request(app)
                .post('/api/gallery')
                .send({
                    image_data: testImage
                });
            
            expect(response.statusCode).toBe(400);
            expect(response.body.error).toBeDefined();
        });
        
        test('应正确保存不同可视化模式', async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            const modes = ['spectrum', 'waveform', 'waterfall', 'particles', 'circular'];
            
            for (const mode of modes) {
                const response = await request(app)
                    .post('/api/gallery')
                    .send({
                        image_data: testImage,
                        visualization_mode: mode
                    });
                
                expect(response.statusCode).toBe(200);
                expect(response.body.success).toBe(true);
            }
            
            const count = db.prepare('SELECT COUNT(*) as count FROM gallery').get();
            expect(count.count).toBe(5);
        });
    });

    describe('2. 画廊API - 分页加载测试', () => {
        beforeEach(() => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            const stmt = db.prepare('INSERT INTO gallery (image_data, visualization_mode) VALUES (?, ?)');
            
            for (let i = 0; i < 25; i++) {
                stmt.run(testImage, 'spectrum');
            }
        });
        
        test('默认分页应返回前20条记录', async () => {
            const response = await request(app).get('/api/gallery');
            
            expect(response.statusCode).toBe(200);
            expect(response.body.images.length).toBe(20);
            expect(response.body.total).toBe(25);
            expect(response.body.page).toBe(1);
            expect(response.body.totalPages).toBe(2);
        });
        
        test('第二页应正确返回剩余5条记录', async () => {
            const response = await request(app).get('/api/gallery?page=2');
            
            expect(response.statusCode).toBe(200);
            expect(response.body.images.length).toBe(5);
            expect(response.body.page).toBe(2);
        });
        
        test('自定义每页数量应正确返回', async () => {
            const response = await request(app).get('/api/gallery?limit=10');
            
            expect(response.statusCode).toBe(200);
            expect(response.body.images.length).toBe(10);
            expect(response.body.limit).toBe(10);
            expect(response.body.totalPages).toBe(3);
        });
        
        test('空数据库应返回空数组', async () => {
            db.prepare('DELETE FROM gallery').run();
            
            const response = await request(app).get('/api/gallery');
            
            expect(response.statusCode).toBe(200);
            expect(response.body.images.length).toBe(0);
            expect(response.body.total).toBe(0);
        });
        
        test('应按创建时间倒序排列', async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            
            await request(app)
                .post('/api/gallery')
                .send({ image_data: testImage, visualization_mode: 'first' });
            
            await new Promise(resolve => setTimeout(resolve, 100));
            
            await request(app)
                .post('/api/gallery')
                .send({ image_data: testImage, visualization_mode: 'second' });
            
            const response = await request(app).get('/api/gallery');
            
            expect(response.body.images[0].visualization_mode).toBe('second');
            expect(response.body.images[1].visualization_mode).toBe('first');
        });
    });

    describe('3. 画廊API - 删除图片测试', () => {
        let testImageId;
        
        beforeEach(async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            const response = await request(app)
                .post('/api/gallery')
                .send({ image_data: testImage, visualization_mode: 'spectrum' });
            testImageId = response.body.id;
        });
        
        test('删除存在的图片应成功', async () => {
            const response = await request(app).delete(`/api/gallery/${testImageId}`);
            
            expect(response.statusCode).toBe(200);
            expect(response.body.success).toBe(true);
            
            const checkResult = db.prepare('SELECT COUNT(*) as count FROM gallery WHERE id = ?').get(testImageId);
            expect(checkResult.count).toBe(0);
        });
        
        test('删除不存在的图片应返回404', async () => {
            const response = await request(app).delete('/api/gallery/99999');
            
            expect(response.statusCode).toBe(404);
            expect(response.body.error).toBeDefined();
        });
    });

    describe('4. 用户偏好设置API测试', () => {
        test('保存新的偏好设置应成功', async () => {
            const response = await request(app)
                .post('/api/preferences')
                .send({
                    key: 'default_mode',
                    value: 'spectrum'
                });
            
            expect(response.statusCode).toBe(200);
            expect(response.body.success).toBe(true);
        });
        
        test('获取存在的偏好设置应成功', async () => {
            db.prepare('INSERT INTO user_preferences (key, value) VALUES (?, ?)')
                .run('theme', JSON.stringify('dark'));
            
            const response = await request(app).get('/api/preferences/theme');
            
            expect(response.statusCode).toBe(200);
            expect(response.body.key).toBe('theme');
            expect(response.body.value).toBe('dark');
        });
        
        test('获取不存在的偏好设置应返回404', async () => {
            const response = await request(app).get('/api/preferences/nonexistent');
            
            expect(response.statusCode).toBe(404);
            expect(response.body.error).toBeDefined();
        });
        
        test('更新已存在的偏好设置应成功', async () => {
            db.prepare('INSERT INTO user_preferences (key, value) VALUES (?, ?)')
                .run('volume', JSON.stringify(50));
            
            const response = await request(app)
                .post('/api/preferences')
                .send({
                    key: 'volume',
                    value: 100
                });
            
            expect(response.statusCode).toBe(200);
            expect(response.body.success).toBe(true);
            
            const result = db.prepare('SELECT value FROM user_preferences WHERE key = ?').get('volume');
            expect(JSON.parse(result.value)).toBe(100);
        });
        
        test('应正确保存复杂JSON对象值', async () => {
            const complexValue = {
                defaultMode: 'circular',
                theme: 'dark',
                colors: ['#ff0000', '#00ff00', '#0000ff'],
                settings: {
                    sensitivity: 0.8,
                    smoothing: true
                }
            };
            
            const response = await request(app)
                .post('/api/preferences')
                .send({
                    key: 'complex_settings',
                    value: complexValue
                });
            
            expect(response.statusCode).toBe(200);
            
            const getResponse = await request(app).get('/api/preferences/complex_settings');
            expect(getResponse.body.value).toEqual(complexValue);
        });
    });

    describe('5. 数据库完整性测试', () => {
        test('gallery表结构应正确', () => {
            const columns = db.prepare("PRAGMA table_info(gallery)").all();
            const columnNames = columns.map(c => c.name);
            
            expect(columnNames).toContain('id');
            expect(columnNames).toContain('image_data');
            expect(columnNames).toContain('visualization_mode');
            expect(columnNames).toContain('created_at');
        });
        
        test('user_preferences表结构应正确', () => {
            const columns = db.prepare("PRAGMA table_info(user_preferences)").all();
            const columnNames = columns.map(c => c.name);
            
            expect(columnNames).toContain('id');
            expect(columnNames).toContain('key');
            expect(columnNames).toContain('value');
            expect(columnNames).toContain('updated_at');
        });
        
        test('key字段应唯一', () => {
            db.prepare('INSERT INTO user_preferences (key, value) VALUES (?, ?)')
                .run('test_key', JSON.stringify('value1'));
            
            expect(() => {
                db.prepare('INSERT INTO user_preferences (key, value) VALUES (?, ?)')
                    .run('test_key', JSON.stringify('value2'));
            }).toThrow();
        });
    });

    describe('6. 大数据量测试', () => {
        test('应能处理大型Base64图片数据', async () => {
            const largeData = 'data:image/png;base64,' + 'A'.repeat(100000);
            
            const response = await request(app)
                .post('/api/gallery')
                .send({
                    image_data: largeData,
                    visualization_mode: 'spectrum'
                });
            
            expect(response.statusCode).toBe(200);
            expect(response.body.success).toBe(true);
            
            const getResponse = await request(app).get('/api/gallery');
            expect(getResponse.body.images[0].image_data.length).toBe(largeData.length);
        });
        
        test('分页查询在大量数据时应高效', async () => {
            const testImage = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
            const stmt = db.prepare('INSERT INTO gallery (image_data, visualization_mode) VALUES (?, ?)');
            
            for (let i = 0; i < 100; i++) {
                stmt.run(testImage, 'spectrum');
            }
            
            const startTime = Date.now();
            const response = await request(app).get('/api/gallery?page=3&limit=10');
            const endTime = Date.now();
            
            expect(response.statusCode).toBe(200);
            expect(response.body.images.length).toBe(10);
            expect(endTime - startTime).toBeLessThan(1000);
        });
    });
});

console.log('✅ 后端测试定义完成');
