import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const MAX_IMAGE_SIZE_KB = 500;
const VALID_MODES = ['spectrum', 'waveform', 'waterfall', 'particles', 'circular'];

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: '请求过于频繁，请15分钟后再试' },
  standardHeaders: true,
  legacyHeaders: false
});

const strictLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 50,
  message: { error: '操作过于频繁，请1小时后再试' },
  standardHeaders: true,
  legacyHeaders: false
});

app.use(cors());
app.use(express.json({
  limit: `${MAX_IMAGE_SIZE_KB * 2}kb`,
  verify: (req, res, buf, encoding) => {
    if (buf.length > (MAX_IMAGE_SIZE_KB * 1024 * 2)) {
      throw new Error('请求体过大');
    }
  }
}));

app.use(express.static(path.join(__dirname, 'dist')));

const dbPath = process.env.NODE_ENV === 'production' 
  ? path.join(__dirname, 'data', 'database.sqlite')
  : path.join(__dirname, 'database.sqlite');

if (process.env.NODE_ENV === 'production') {
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

const db = new Database(dbPath);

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

function validateImageData(imageData) {
  if (!imageData || typeof imageData !== 'string') {
    return { valid: false, error: '图片数据格式无效' };
  }
  
  if (!imageData.startsWith('data:image/')) {
    return { valid: false, error: '不是有效的图片DataURL' };
  }
  
  const base64Data = imageData.split(',')[1];
  if (!base64Data) {
    return { valid: false, error: '图片数据格式错误' };
  }
  
  const sizeKB = (base64Data.length * 3) / 4 / 1024;
  if (sizeKB > MAX_IMAGE_SIZE_KB) {
    return { valid: false, error: `图片过大(${Math.round(sizeKB)}KB)，请限制在${MAX_IMAGE_SIZE_KB}KB以内` };
  }
  
  return { valid: true, sizeKB };
}

app.use('/api', apiLimiter);

app.post('/api/gallery', strictLimiter, (req, res) => {
  try {
    const { image_data, visualization_mode } = req.body;
    
    if (!image_data || !visualization_mode) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    
    if (!VALID_MODES.includes(visualization_mode)) {
      return res.status(400).json({ error: '无效的可视化模式' });
    }
    
    const validation = validateImageData(image_data);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.error });
    }

    const stmt = db.prepare('INSERT INTO gallery (image_data, visualization_mode) VALUES (?, ?)');
    const result = stmt.run(image_data, visualization_mode);

    res.json({ 
      success: true, 
      id: result.lastInsertRowid,
      sizeKB: Math.round(validation.sizeKB)
    });
  } catch (error) {
    console.error('保存图片失败:', error.message);
    if (error.message.includes('请求体过大')) {
      res.status(413).json({ error: '请求体过大，请减小图片尺寸或质量' });
    } else {
      res.status(500).json({ error: '保存失败: ' + error.message });
    }
  }
});

app.get('/api/gallery', (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    const total = db.prepare('SELECT COUNT(*) as count FROM gallery').get();
    const images = db.prepare('SELECT id, visualization_mode, created_at FROM gallery ORDER BY created_at DESC LIMIT ? OFFSET ?').all(limit, offset);

    res.json({
      images,
      total: total.count,
      page,
      limit,
      totalPages: Math.ceil(total.count / limit)
    });
  } catch (error) {
    console.error('获取画廊失败:', error.message);
    res.status(500).json({ error: '获取失败' });
  }
});

app.get('/api/gallery/:id', (req, res) => {
  try {
    const image = db.prepare('SELECT * FROM gallery WHERE id = ?').get(req.params.id);
    
    if (!image) {
      return res.status(404).json({ error: '图片不存在' });
    }
    
    res.json(image);
  } catch (error) {
    console.error('获取图片失败:', error.message);
    res.status(500).json({ error: '获取失败' });
  }
});

app.delete('/api/gallery/:id', strictLimiter, (req, res) => {
  try {
    const stmt = db.prepare('DELETE FROM gallery WHERE id = ?');
    const result = stmt.run(req.params.id);

    if (result.changes === 0) {
      return res.status(404).json({ error: '图片不存在' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('删除图片失败:', error.message);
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
    console.error('保存偏好设置失败:', error.message);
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
    console.error('获取偏好设置失败:', error.message);
    res.status(500).json({ error: '获取失败' });
  }
});

app.get('*', (req, res) => {
  const distPath = path.join(__dirname, 'dist', 'index.html');
  if (fs.existsSync(distPath)) {
    res.sendFile(distPath);
  } else {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

const server = app.listen(PORT, () => {
  console.log(`🚀 服务器运行在 http://localhost:${PORT}`);
  console.log(`📊 速率限制: 15分钟内最多100次请求`);
  console.log(`🖼️  图片大小限制: ${MAX_IMAGE_SIZE_KB}KB`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM 信号收到，正在关闭服务器...');
  server.close(() => {
    db.close();
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT 信号收到，正在关闭服务器...');
  server.close(() => {
    db.close();
    process.exit(0);
  });
});
