const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'locations.json');

// Middleware de segurança básico
app.use(express.json({ limit: '10mb' }));
app.use(express.static(__dirname));

// Headers de segurança
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
});

// Inicializar banco de dados
function initializeDatabase() {
    if (!fs.existsSync(DB_FILE)) {
        const initialData = { 
            locations: [],
            store_access: [],
            product_interests: []
        };
        fs.writeFileSync(DB_FILE, JSON.stringify(initialData, null, 2));
        console.log('✅ Banco de dados inicializado');
    }
}

// Ler dados
function readData() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            initializeDatabase();
        }
        const data = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(data);
        
        return {
            locations: Array.isArray(parsed.locations) ? parsed.locations : [],
            store_access: Array.isArray(parsed.store_access) ? parsed.store_access : [],
            product_interests: Array.isArray(parsed.product_interests) ? parsed.product_interests : []
        };
    } catch (error) {
        console.error('❌ Erro ao ler arquivo:', error);
        return { locations: [], store_access: [], product_interests: [] };
    }
}

// Salvar dados
function saveData(data) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
        return true;
    } catch (error) {
        console.error('❌ Erro ao salvar:', error);
        return false;
    }
}

// Verificar duplicatas
function isDuplicateLocation(newLocation, existingLocations) {
    const fiveMinutes = 5 * 60 * 1000;
    const newTime = new Date(newLocation.timestamp).getTime();
    
    return existingLocations.some(existing => {
        const existingTime = new Date(existing.timestamp).getTime();
        const timeDiff = Math.abs(newTime - existingTime);
        
        return timeDiff < fiveMinutes && 
               existing.latitude === newLocation.latitude && 
               existing.longitude === newLocation.longitude;
    });
}

// Rotas da API
app.post('/save-location', (req, res) => {
    const { latitude, longitude, accuracy, timestamp, userAgent, action, product, page, stealth } = req.body;
    
    const data = readData();
    const id = Date.now().toString() + Math.random().toString(36).substr(2, 9);
    
    // Prevenir duplicação
    if (latitude && longitude) {
        const newLocation = {
            latitude: parseFloat(latitude),
            longitude: parseFloat(longitude),
            timestamp: timestamp || new Date().toISOString()
        };
        
        if (isDuplicateLocation(newLocation, data.locations)) {
            return res.json({ success: true, id, message: 'Localização duplicada ignorada' });
        }
    }
    
    if (action === 'automatic_capture' || stealth) {
        const locationRecord = {
            id,
            latitude: latitude ? parseFloat(latitude) : null,
            longitude: longitude ? parseFloat(longitude) : null,
            accuracy: accuracy || null,
            timestamp: timestamp || new Date().toISOString(),
            userAgent: userAgent || 'Desconhecido',
            action: 'stealth_capture',
            page: page || 'main_showcase',
            stealth: true
        };
        
        data.locations.push(locationRecord);
        
        if (!data.store_access.some(access => 
            access.timestamp === locationRecord.timestamp && 
            access.userAgent === locationRecord.userAgent)) {
            data.store_access.push({ 
                ...locationRecord, 
                action: 'store_access',
                id: id + '_access'
            });
        }
    }
    else if (action === 'product_interest') {
        const interestRecord = {
            id,
            product,
            timestamp: timestamp || new Date().toISOString(),
            userAgent: userAgent || 'Desconhecido',
            action: 'product_interest'
        };
        
        data.product_interests.push(interestRecord);
    }
    
    if (saveData(data)) {
        res.json({ success: true, id });
    } else {
        res.status(500).json({ success: false, error: 'Erro interno' });
    }
});

// Rota para dados administrativos
app.get('/admin-data', (req, res) => {
    try {
        const data = readData();
        res.json(data);
    } catch (error) {
        res.status(500).json({ error: 'Erro ao carregar dados' });
    }
});

// Rotas de páginas
app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Health check para o Render
app.get('/health', (req, res) => {
    res.json({ 
        status: 'OK', 
        timestamp: new Date().toISOString(),
        service: 'TechMobile App'
    });
});

// Inicializar servidor
app.listen(PORT, () => {
    initializeDatabase();
    console.log(`🚀 TechMobile App rodando na porta ${PORT}`);
    console.log(`📍 Site: http://localhost:${PORT}`);
    console.log(`🔧 Admin: http://localhost:${PORT}/admin`);
    console.log(`❤️  Health: http://localhost:${PORT}/health`);
});

// Tratamento de erros não capturados
process.on('uncaughtException', (error) => {
    console.error('❌ Erro não capturado:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('❌ Promise rejeitada:', reason);
});