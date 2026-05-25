const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');
const { validatePattern, validatePagination, validateId, rateLimiter } = require('./middleware/validation');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: process.env.ALLOWED_ORIGINS || '*',
  credentials: true
}));

app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static('public'));
app.use('/screenshots', express.static('screenshots'));
app.use('/api', rateLimiter);

app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} - ${req.ip}`);
  next();
});

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const screenshotsDir = process.env.SCREENSHOTS_DIR || path.join(__dirname, 'screenshots');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'slime_mold.db');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('数据库连接错误:', err);
  } else {
    console.log('已连接到 SQLite 数据库:', dbPath);
    initDatabase();
  }
});

function initDatabase() {
  db.run(`CREATE TABLE IF NOT EXISTS patterns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    image_data TEXT,
    particle_count INTEGER,
    diffusion_rate REAL,
    decay_rate REAL,
    food_points TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) {
      console.error('创建表错误:', err);
    }
  });
}

app.get('/api/patterns', validatePagination, (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 12;
  const offset = (page - 1) * limit;

  db.all('SELECT id, title, particle_count, diffusion_rate, decay_rate, created_at FROM patterns ORDER BY created_at DESC LIMIT ? OFFSET ?', [limit, offset], (err, rows) => {
    if (err) {
      console.error('查询错误:', err);
      return res.status(500).json({ error: '服务器内部错误' });
    }
    db.get('SELECT COUNT(*) as count FROM patterns', (countErr, countRow) => {
      if (countErr) {
        console.error('计数错误:', countErr);
        return res.status(500).json({ error: '服务器内部错误' });
      }
      res.json({
        patterns: rows,
        total: countRow.count,
        page,
        totalPages: Math.ceil(countRow.count / limit)
      });
    });
  });
});

app.get('/api/patterns/:id/image', validateId, (req, res) => {
  db.get('SELECT image_data FROM patterns WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '服务器内部错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '图案不存在' });
    }
    
    const base64Data = row.image_data.split(',')[1];
    const imgBuffer = Buffer.from(base64Data, 'base64');
    res.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': imgBuffer.length
    });
    res.end(imgBuffer);
  });
});

app.post('/api/patterns', validatePattern, (req, res) => {
  const { title, image_data, particle_count, diffusion_rate, decay_rate, food_points } = req.body;
  
  const validated_particle_count = parseInt(particle_count) || 1000;
  const validated_diffusion_rate = parseFloat(diffusion_rate) || 0.5;
  const validated_decay_rate = Math.max(0.001, Math.min(1.0, parseFloat(decay_rate) || 0.97));
  
  let validated_food_points = food_points;
  if (!Array.isArray(food_points)) {
    try {
      validated_food_points = JSON.parse(food_points || '[]');
    } catch (e) {
      validated_food_points = [];
    }
  }
  
  if (!Array.isArray(validated_food_points)) {
    validated_food_points = [];
  }
  
  db.run(`INSERT INTO patterns (title, image_data, particle_count, diffusion_rate, decay_rate, food_points)
          VALUES (?, ?, ?, ?, ?, ?)`,
    [
      title || '未命名图案', 
      image_data, 
      validated_particle_count, 
      validated_diffusion_rate, 
      validated_decay_rate, 
      JSON.stringify(validated_food_points)
    ],
    function(err) {
      if (err) {
        console.error('数据库插入错误:', err);
        return res.status(500).json({ error: '保存失败，请稍后重试' });
      }
      res.json({ 
        id: this.lastID, 
        message: '图案保存成功',
        validatedParams: {
          particle_count: validated_particle_count,
          diffusion_rate: validated_diffusion_rate,
          decay_rate: validated_decay_rate,
          food_points_count: validated_food_points.length
        }
      });
    }
  );
});

app.delete('/api/patterns/:id', validateId, (req, res) => {
  db.run('DELETE FROM patterns WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      console.error('删除错误:', err);
      return res.status(500).json({ error: '删除失败，请稍后重试' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '图案不存在' });
    }
    res.json({ message: '图案删除成功' });
  });
});

app.use((err, req, res, next) => {
  console.error('未捕获的错误:', err);
  res.status(500).json({ error: '服务器内部错误' });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`);
});
