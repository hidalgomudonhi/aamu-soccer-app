const { runQuery, initializeDatabase } = require('../config/database');
const bcrypt = require('bcrypt');

async function initializeData() {
    try {
        console.log('🚀 Initializing AAMU Soccer Database...');
        
        await initializeDatabase();
        
        // Create default admin user
        const adminPassword = await bcrypt.hash('bulldogs2024', 10);
        try {
            await runQuery(
                'INSERT OR IGNORE INTO admin_users (username, password_hash, role) VALUES (?, ?, ?)',
                ['admin', adminPassword, 'admin']
            );
            console.log('✅ Default admin user created (username: admin, password: bulldogs2024)');
        } catch (err) {
            if (!err.message.includes('UNIQUE constraint failed')) {
                console.error('Error creating admin user:', err);
            }
        }

        // Insert sample players
        const players = [
            { name: 'Destiny Thompson', jersey: 10, position: 'Forward', captain: 1 },
            { name: 'Maya Williams', jersey: 7, position: 'Forward', captain: 0 },
            { name: 'Jordan Mitchell', jersey: 1, position: 'Goalkeeper', captain: 0 },
            { name: 'Sarah Johnson', jersey: 3, position: 'Defender', captain: 0 },
            { name: 'Jessica Brown', jersey: 11, position: 'Midfielder', captain: 0 },
            { name: 'Amanda Rodriguez', jersey: 5, position: 'Defender', captain: 0 },
            { name: 'Taylor Green', jersey: 8, position: 'Midfielder', captain: 0 },
            { name: 'Brianna Lee', jersey: 2, position: 'Defender', captain: 0 },
            { name: 'Alexis Turner', jersey: 4, position: 'Defender', captain: 0 },
            { name: 'Kayla Washington', jersey: 6, position: 'Midfielder', captain: 0 },
            { name: 'Nicole Harris', jersey: 9, position: 'Forward', captain: 0 },
            { name: 'Amanda Davis', jersey: 12, position: 'Midfielder', captain: 0 },
            { name: 'Jasmine Clark', jersey: 13, position: 'Forward', captain: 0 },
            { name: 'Morgan White', jersey: 14, position: 'Defender', captain: 0 },
            { name: 'Samantha Jones', jersey: 15, position: 'Midfielder', captain: 0 },
            { name: 'Rachel Parker', jersey: 16, position: 'Goalkeeper', captain: 0 }
        ];

        for (const player of players) {
            try {
                await runQuery(`
                    INSERT OR IGNORE INTO players 
                    (name, jersey_number, position, is_captain, goals, assists, games_played, minutes_played, yellow_cards, red_cards)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    player.name, 
                    player.jersey, 
                    player.position, 
                    player.captain,
                    Math.floor(Math.random() * 15), // Random goals
                    Math.floor(Math.random() * 10), // Random assists
                    8, // Games played
                    Math.floor(Math.random() * 600) + 200, // Minutes played
                    Math.floor(Math.random() * 3), // Yellow cards
                    0 // Red cards
                ]);
            } catch (err) {
                if (!err.message.includes('UNIQUE constraint failed')) {
                    console.error(`Error inserting player ${player.name}:`, err);
                }
            }
        }
        console.log('✅ Sample players inserted');

        // Insert sample matches
        const matches = [
            {
                home: 'AAMU', away: 'JSU', homeScore: 2, awayScore: 1,
                date: new Date().toISOString(), venue: 'Bulldogs Soccer Pitch',
                isHome: 1, status: 'live', minute: 78
            },
            {
                home: 'AAMU', away: 'GRAM', homeScore: 0, awayScore: 0,
                date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
                venue: 'Grambling State', isHome: 0, status: 'upcoming', minute: 0
            },
            {
                home: 'AAMU', away: 'SU', homeScore: 0, awayScore: 0,
                date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
                venue: 'Bulldogs Soccer Pitch', isHome: 1, status: 'upcoming', minute: 0
            }
        ];

        for (const match of matches) {
            try {
                await runQuery(`
                    INSERT OR IGNORE INTO matches 
                    (home_team, away_team, home_score, away_score, match_date, venue, is_home, status, current_minute)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                `, [
                    match.home, match.away, match.homeScore, match.awayScore,
                    match.date, match.venue, match.isHome, match.status, match.minute
                ]);
            } catch (err) {
                console.error('Error inserting match:', err);
            }
        }
        console.log('✅ Sample matches inserted');

        // Insert sample announcements
        const announcements = [
            {
                title: '🎃 Halloween Spirit Week Announcement!',
                content: 'October 5th match vs Southern University will be our Halloween Spirit Week game! Come dressed in your spookiest AAMU gear. Best costume contest with prizes! 👻🐕',
                type: 'event'
            },
            {
                title: '👑 Senior Day Details',
                content: 'Join us October 26th as we honor our graduating seniors! Pre-game ceremony starts at 12:30 PM. Let\'s give our leaders the send-off they deserve! 🎓',
                type: 'event'
            },
            {
                title: 'Next Game Dress Code',
                content: 'Wear BLACK & MAROON for our next home game! Let\'s pack the stands and show our Bulldog pride! 🐕',
                type: 'dress_code',
                dress_code_colors: 'black,maroon'
            }
        ];

        for (const announcement of announcements) {
            try {
                await runQuery(`
                    INSERT OR IGNORE INTO announcements 
                    (title, content, type, dress_code_colors, is_active)
                    VALUES (?, ?, ?, ?, ?)
                `, [
                    announcement.title,
                    announcement.content,
                    announcement.type,
                    announcement.dress_code_colors || null,
                    1
                ]);
            } catch (err) {
                console.error('Error inserting announcement:', err);
            }
        }
        console.log('✅ Sample announcements inserted');

        // Insert sample live updates for current match
        const liveUpdates = [
            { minute: 23, type: 'goal', desc: 'GOAL! Destiny Thompson opens scoring for AAMU!' },
            { minute: 45, type: 'goal', desc: 'GOAL! Jackson State equalizes 1-1' },
            { minute: 52, type: 'substitution', desc: 'Substitution - Jessica Brown IN, Amanda Davis OUT' },
            { minute: 65, type: 'goal', desc: 'GOAL! Maya Williams puts AAMU ahead 2-1!' },
            { minute: 78, type: 'yellow-card', desc: 'Yellow Card - Sarah Johnson (AAMU)' }
        ];

        for (const update of liveUpdates) {
            try {
                await runQuery(`
                    INSERT OR IGNORE INTO live_updates 
                    (match_id, minute, event_type, description, team)
                    VALUES (?, ?, ?, ?, ?)
                `, [1, update.minute, update.type, update.desc, 'AAMU']);
            } catch (err) {
                console.error('Error inserting live update:', err);
            }
        }
        console.log('✅ Sample live updates inserted');

        console.log('🎉 Database initialization completed successfully!');
        console.log('📝 You can now start the server with: npm start');
        console.log('🔑 Admin login: username="admin", password="bulldogs2024"');
        
    } catch (error) {
        console.error('❌ Error initializing database:', error);
        process.exit(1);
    }
    
    process.exit(0);
}

// Run initialization
initializeData();