const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

// Ensure data directory exists
const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'soccer.db');
const db = new sqlite3.Database(dbPath);

// Initialize database tables
const initializeDatabase = () => {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Players table
            db.run(`CREATE TABLE IF NOT EXISTS players (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                jersey_number INTEGER UNIQUE,
                position TEXT DEFAULT 'Field Player',
                goals INTEGER DEFAULT 0,
                assists INTEGER DEFAULT 0,
                yellow_cards INTEGER DEFAULT 0,
                red_cards INTEGER DEFAULT 0,
                minutes_played INTEGER DEFAULT 0,
                games_played INTEGER DEFAULT 0,
                saves INTEGER DEFAULT 0,
                clean_sheets INTEGER DEFAULT 0,
                goals_conceded INTEGER DEFAULT 0,
                is_captain BOOLEAN DEFAULT 0,
                is_active BOOLEAN DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) console.error('Error creating players table:', err);
                else console.log('✅ Players table ready');
            });

            // Matches table
            db.run(`CREATE TABLE IF NOT EXISTS matches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                home_team TEXT NOT NULL,
                away_team TEXT NOT NULL,
                home_score INTEGER DEFAULT 0,
                away_score INTEGER DEFAULT 0,
                match_date DATETIME NOT NULL,
                venue TEXT DEFAULT 'Bulldogs Soccer Pitch',
                is_home BOOLEAN DEFAULT 1,
                status TEXT DEFAULT 'upcoming',
                current_minute INTEGER DEFAULT 0,
                competition TEXT DEFAULT 'SWAC Conference',
                weather TEXT,
                attendance INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) console.error('Error creating matches table:', err);
                else console.log('✅ Matches table ready');
            });

            // Live updates table
            db.run(`CREATE TABLE IF NOT EXISTS live_updates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id INTEGER NOT NULL,
                minute INTEGER NOT NULL,
                event_type TEXT NOT NULL,
                description TEXT NOT NULL,
                player_id INTEGER,
                player_name TEXT,
                team TEXT DEFAULT 'AAMU',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
                FOREIGN KEY(player_id) REFERENCES players(id) ON DELETE SET NULL
            )`, (err) => {
                if (err) console.error('Error creating live_updates table:', err);
                else console.log('✅ Live updates table ready');
            });

            // Lineups table
            db.run(`CREATE TABLE IF NOT EXISTS lineups (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                match_id INTEGER NOT NULL,
                player_id INTEGER NOT NULL,
                position TEXT,
                is_starter BOOLEAN DEFAULT 1,
                is_captain BOOLEAN DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE CASCADE,
                FOREIGN KEY(player_id) REFERENCES players(id) ON DELETE CASCADE,
                UNIQUE(match_id, player_id)
            )`, (err) => {
                if (err) console.error('Error creating lineups table:', err);
                else console.log('✅ Lineups table ready');
            });

            // Announcements table
            db.run(`CREATE TABLE IF NOT EXISTS announcements (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                content TEXT NOT NULL,
                type TEXT DEFAULT 'general',
                priority INTEGER DEFAULT 1,
                dress_code_colors TEXT,
                is_active BOOLEAN DEFAULT 1,
                match_id INTEGER,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY(match_id) REFERENCES matches(id) ON DELETE SET NULL
            )`, (err) => {
                if (err) console.error('Error creating announcements table:', err);
                else console.log('✅ Announcements table ready');
            });

            // Admin users table
            db.run(`CREATE TABLE IF NOT EXISTS admin_users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT DEFAULT 'admin',
                is_active BOOLEAN DEFAULT 1,
                last_login DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) console.error('Error creating admin_users table:', err);
                else console.log('✅ Admin users table ready');
            });

            resolve();
        });
    });
};

// Helper functions
const runQuery = (query, params = []) => {
    return new Promise((resolve, reject) => {
        db.run(query, params, function(err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, changes: this.changes });
        });
    });
};

const getQuery = (query, params = []) => {
    return new Promise((resolve, reject) => {
        db.get(query, params, (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
};

const allQuery = (query, params = []) => {
    return new Promise((resolve, reject) => {
        db.all(query, params, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
};


module.exports = {
    db,
    runQuery,
    getQuery,
    allQuery,
    initializeDatabase
};