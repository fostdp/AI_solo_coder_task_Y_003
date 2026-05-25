const { body, validationResult } = require('express-validator');

const validatePattern = [
    body('title')
        .optional()
        .isString()
        .withMessage('标题必须是字符串')
        .isLength({ max: 200 })
        .withMessage('标题长度不能超过200字符')
        .trim()
        .escape(),

    body('image_data')
        .exists()
        .withMessage('图片数据不能为空')
        .isString()
        .withMessage('图片数据必须是字符串')
        .custom((value) => {
            if (!value.startsWith('data:image/')) {
                throw new Error('图片数据格式无效，必须是data URI格式');
            }
            return true;
        }),

    body('particle_count')
        .optional()
        .isInt({ min: 100, max: 50000 })
        .withMessage('粒子数量必须在100-50000之间')
        .toInt(),

    body('diffusion_rate')
        .optional()
        .isFloat({ min: 0.01, max: 2.0 })
        .withMessage('扩散速率必须在0.01-2.0之间')
        .toFloat(),

    body('decay_rate')
        .optional()
        .isFloat({ min: 0.001, max: 1.0 })
        .withMessage('衰减系数必须在0.001-1.0之间')
        .toFloat(),

    body('food_points')
        .optional()
        .custom((value) => {
            let parsed;
            try {
                if (typeof value === 'string') {
                    parsed = JSON.parse(value);
                } else {
                    parsed = value;
                }
            } catch (e) {
                throw new Error('食物点数据JSON格式无效');
            }
            
            if (!Array.isArray(parsed)) {
                throw new Error('食物点必须是数组格式');
            }
            
            for (const point of parsed) {
                if (typeof point.x !== 'number' || typeof point.y !== 'number') {
                    throw new Error('每个食物点必须包含x和y坐标');
                }
                if (point.radius && typeof point.radius !== 'number') {
                    throw new Error('食物点radius必须是数字');
                }
                if (point.strength && typeof point.strength !== 'number') {
                    throw new Error('食物点strength必须是数字');
                }
            }
            
            return true;
        }),

    (req, res, next) => {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                error: '参数校验失败',
                details: errors.array().map(err => ({
                    field: err.param,
                    message: err.msg,
                    value: err.value
                }))
            });
        }
        next();
    }
];

const validatePagination = [
    (req, res, next) => {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;

        if (page < 1) {
            return res.status(400).json({
                error: '参数校验失败',
                details: [{ field: 'page', message: '页码必须大于等于1' }]
            });
        }

        if (limit < 1 || limit > 100) {
            return res.status(400).json({
                error: '参数校验失败',
                details: [{ field: 'limit', message: '每页数量必须在1-100之间' }]
            });
        }

        next();
    }
];

const validateId = [
    (req, res, next) => {
        const id = parseInt(req.params.id);
        
        if (isNaN(id) || id < 1) {
            return res.status(400).json({
                error: '参数校验失败',
                details: [{ field: 'id', message: 'ID必须是正整数' }]
            });
        }

        next();
    }
];

const sanitizeInputs = (req, res, next) => {
    if (req.body.title) {
        req.body.title = req.body.title
            .replace(/[<>]/g, '')
            .substring(0, 200);
    }
    next();
};

const rateLimiter = (() => {
    const requests = new Map();
    const WINDOW_MS = 60 * 1000;
    const MAX_REQUESTS = 100;

    return (req, res, next) => {
        const ip = req.ip || req.connection.remoteAddress;
        const now = Date.now();
        
        if (!requests.has(ip)) {
            requests.set(ip, []);
        }
        
        const timestamps = requests.get(ip);
        const recentRequests = timestamps.filter(t => now - t < WINDOW_MS);
        
        if (recentRequests.length >= MAX_REQUESTS) {
            return res.status(429).json({
                error: '请求过于频繁，请稍后再试',
                retryAfter: Math.ceil(WINDOW_MS / 1000)
            });
        }
        
        timestamps.push(now);
        requests.set(ip, timestamps.filter(t => now - t < WINDOW_MS));
        next();
    };
})();

module.exports = {
    validatePattern,
    validatePagination,
    validateId,
    sanitizeInputs,
    rateLimiter
};
