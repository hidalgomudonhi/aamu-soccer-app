const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const { runQuery, getQuery, allQuery } = require('../config/database');

const JWT_SECRET = process.env.JWT_SECRET || 'bulldogs2024';

// Authentication middleware
const authenticateAdmin = async (req, res, next) => {
    try {
        const token = req.header('Authorization')?.replace('Bearer ', '');
        
        if (!token) {
            return res.status(401).json({ error: 'Access denied. No token provided.' });
        }
        
        const decoded = jwt.verify(token, JWT_SECRET);
        const admin = await getQuery('SELECT * FROM admin_users WHERE id = ? AND is_active = 1', [decoded.id]);
        
        if (!admin) {
            return res.status(401).json({ error: 'Access denied. Invalid user.' });
        }
        
        req.admin = admin;
        next();
    } catch (error) {
        console.error('Auth error:', error);
        res.status(400).json({ error: 'Invalid token.' });
    }
};

// Admin login
router.post('/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password are required' });
        }
        
        const admin = await getQuery('SELECT * FROM admin_users WHERE username = ? AND is_active = 1', [username]);
        
        if (!admin) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const isValidPassword = await bcrypt.compare(password, admin.password_hash);
        
        if (!isValidPassword) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        // Update last login
        await runQuery('UPDATE admin_users SET last_login = CURRENT_TIMESTAMP WHERE id = ?', [admin.id]);
        
        const token = jwt.sign({ id: admin.id, username: admin.username }, JWT_SECRET, { expiresIn: '24h' });
        
        res.json({
            token,
            admin: {
                id: admin.id,
                username: admin.username,
                role: admin.role
            },
            message: 'Login successful'
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Verify token
router.get('/verify', authenticateAdmin, (req, res) => {
    res.json({
        valid: true,
        admin: {
            id: req.admin.id,
            username: req.admin.username,
            role: req.admin.role
        }
    });
});

// Add live update
router.post('/live-update', authenticateAdmin, async (req, res) => {
    try {
        const { matchId, minute, eventType, description, playerId, playerName } = req.body;
        
        if (!matchId || !minute || !eventType || !description) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        const result = await runQuery(`
            INSERT INTO live_updates (match_id, minute, event_type, description, player_id, player_name, team)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [matchId, minute, eventType, description, playerId || null, playerName || null, 'AAMU']);
        
        // Update match minute if this is more recent
        await runQuery(`
            UPDATE matches 
            SET current_minute = CASE WHEN current_minute < ? THEN ? ELSE current_minute END,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [minute, minute, matchId]);
        
        // Update player stats if applicable
        if (playerId) {
            if (eventType === 'goal') {
                await runQuery('UPDATE players SET goals = goals + 1 WHERE id = ?', [playerId]);
            } else if (eventType === 'yellow-card') {
                await runQuery('UPDATE players SET yellow_cards = yellow_cards + 1 WHERE id = ?', [playerId]);
            } else if (eventType === 'red-card') {
                await runQuery('UPDATE players SET red_cards = red_cards + 1 WHERE id = ?', [playerId]);
            }
        }
        
        // Emit to all connected clients
        const io = req.app.get('io');
        io.to(`match-${matchId}`).emit('live-update', {
            id: result.id,
            matchId,
            minute,
            eventType,
            description,
            playerId,
            playerName,
            timestamp: new Date().toISOString()
        });
        
        io.emit('live-update', {
            id: result.id,
            matchId,
            minute,
            eventType,
            description,
            playerId,
            playerName,
            timestamp: new Date().toISOString()
        });
        
        res.json({ 
            id: result.id, 
            message: 'Live update added successfully' 
        });
    } catch (error) {
        console.error('Error adding live update:', error);
        res.status(500).json({ error: 'Failed to add live update' });
    }
});

// Update match score
router.post('/update-score', authenticateAdmin, async (req, res) => {
    try {
        const { matchId, homeScore, awayScore } = req.body;
        
        if (!matchId || homeScore === undefined || awayScore === undefined) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        await runQuery(`
            UPDATE matches 
            SET home_score = ?, away_score = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [homeScore, awayScore, matchId]);
        
        // Emit score update
        const io = req.app.get('io');
        io.to(`match-${matchId}`).emit('score-update', {
            matchId,
            homeScore,
            awayScore
        });
        
        res.json({ message: 'Score updated successfully' });
    } catch (error) {
        console.error('Error updating score:', error);
        res.status(500).json({ error: 'Failed to update score' });
    }
});

// Update match status
router.post('/update-match-status', authenticateAdmin, async (req, res) => {
    try {
        const { matchId, status, currentMinute } = req.body;
        
        if (!matchId || !status) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        await runQuery(`
            UPDATE matches 
            SET status = ?, current_minute = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [status, currentMinute || 0, matchId]);
        
        // Emit status update
        const io = req.app.get('io');
        io.to(`match-${matchId}`).emit('status-update', {
            matchId,
            status,
            currentMinute
        });
        
        res.json({ message: 'Match status updated successfully' });
    } catch (error) {
        console.error('Error updating match status:', error);
        res.status(500).json({ error: 'Failed to update match status' });
    }
});

// Add announcement
router.post('/announcement', authenticateAdmin, async (req, res) => {
    try {
        const { title, content, type, dressCodeColors, matchId } = req.body;
        
        if (!title || !content) {
            return res.status(400).json({ error: 'Title and content are required' });
        }
        
        const result = await runQuery(`
            INSERT INTO announcements (title, content, type, dress_code_colors, match_id, is_active)
            VALUES (?, ?, ?, ?, ?, ?)
        `, [title, content, type || 'general', dressCodeColors || null, matchId || null, 1]);
        
        // Emit announcement to all clients
        const io = req.app.get('io');
        io.emit('new-announcement', {
            id: result.id,
            title,
            content,
            type,
            dressCodeColors,
            timestamp: new Date().toISOString()
        });
        
        res.json({ 
            id: result.id, 
            message: 'Announcement added successfully' 
        });
    } catch (error) {
        console.error('Error adding announcement:', error);
        res.status(500).json({ error: 'Failed to add announcement' });
    }
});

// Update lineup
router.post('/lineup', authenticateAdmin, async (req, res) => {
    try {
        const { matchId, starters, substitutes } = req.body;
        
        if (!matchId || !starters) {
            return res.status(400).json({ error: 'Match ID and starters are required' });
        }
        
        // Clear existing lineup
        await runQuery('DELETE FROM lineups WHERE match_id = ?', [matchId]);
        
        // Add starters
        for (const player of starters) {
            await runQuery(`
                INSERT INTO lineups (match_id, player_id, position, is_starter, is_captain)
                VALUES (?, ?, ?, ?, ?)
            `, [matchId, player.id, player.position, 1, player.is_captain || 0]);
        }
        
        // Add substitutes if provided
        if (substitutes && substitutes.length > 0) {
            for (const player of substitutes) {
                await runQuery(`
                    INSERT INTO lineups (match_id, player_id, position, is_starter, is_captain)
                    VALUES (?, ?, ?, ?, ?)
                `, [matchId, player.id, player.position, 0, 0]);
            }
        }
        
        // Emit lineup update
        const io = req.app.get('io');
        io.to(`match-${matchId}`).emit('lineup-update', {
            matchId,
            starters,
            substitutes
        });
        
        res.json({ message: 'Lineup updated successfully' });
    } catch (error) {
        console.error('Error updating lineup:', error);
        res.status(500).json({ error: 'Failed to update lineup' });
    }
});

// Update player stats
router.post('/update-player-stats', authenticateAdmin, async (req, res) => {
    try {
        const { playerId, stats } = req.body;
        
        if (!playerId || !stats) {
            return res.status(400).json({ error: 'Player ID and stats are required' });
        }
        
        const updateFields = [];
        const values = [];
        
        // Build dynamic update query
        Object.keys(stats).forEach(key => {
            if (['goals', 'assists', 'yellow_cards', 'red_cards', 'games_played', 'minutes_played', 'saves', 'clean_sheets', 'goals_conceded'].includes(key)) {
                updateFields.push(`${key} = ?`);
                values.push(stats[key]);
            }
        });
        
        if (updateFields.length === 0) {
            return res.status(400).json({ error: 'No valid stats provided' });
        }
        
        values.push(playerId);
        
        await runQuery(`
            UPDATE players 
            SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, values);
        
        res.json({ message: 'Player stats updated successfully' });
    } catch (error) {
        console.error('Error updating player stats:', error);
        res.status(500).json({ error: 'Failed to update player stats' });
    }
});

// Create new match
router.post('/match', authenticateAdmin, async (req, res) => {
    try {
        const { homeTeam, awayTeam, matchDate, venue, isHome, competition } = req.body;
        
        if (!homeTeam || !awayTeam || !matchDate) {
            return res.status(400).json({ error: 'Home team, away team, and match date are required' });
        }
        
        const result = await runQuery(`
            INSERT INTO matches (home_team, away_team, match_date, venue, is_home, competition, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `, [
            homeTeam,
            awayTeam,
            matchDate,
            venue || 'Bulldogs Soccer Pitch',
            isHome || 1,
            competition || 'SWAC Conference',
            'upcoming'
        ]);
        
        res.json({ 
            id: result.id, 
            message: 'Match created successfully' 
        });
    } catch (error) {
        console.error('Error creating match:', error);
        res.status(500).json({ error: 'Failed to create match' });
    }
});

// Delete live update
router.delete('/live-update/:id', authenticateAdmin, async (req, res) => {
    try {
        const result = await runQuery('DELETE FROM live_updates WHERE id = ?', [req.params.id]);
        
        if (result.changes === 0) {
            return res.status(404).json({ error: 'Live update not found' });
        }
        
        res.json({ message: 'Live update deleted successfully' });
    } catch (error) {
        console.error('Error deleting live update:', error);
        res.status(500).json({ error: 'Failed to delete live update' });
    }
});

// Get admin dashboard data
router.get('/dashboard', authenticateAdmin, async (req, res) => {
    try {
        const currentMatch = await getQuery(`
            SELECT * FROM matches 
            WHERE status IN ('live', 'upcoming') 
            ORDER BY match_date ASC 
            LIMIT 1
        `);
        
        const recentUpdates = await allQuery(`
            SELECT lu.*, m.home_team, m.away_team
            FROM live_updates lu
            JOIN matches m ON lu.match_id = m.id
            ORDER BY lu.created_at DESC
            LIMIT 10
        `);
        
        const activeAnnouncements = await allQuery(`
            SELECT * FROM announcements 
            WHERE is_active = 1 
            ORDER BY created_at DESC
            LIMIT 5
        `);
        
        const totalPlayers = await getQuery(`
            SELECT COUNT(*) as count FROM players WHERE is_active = 1
        `);
        
        const upcomingMatches = await allQuery(`
            SELECT * FROM matches 
            WHERE status = 'upcoming' 
            ORDER BY match_date ASC 
            LIMIT 3
        `);
        
        res.json({
            currentMatch,
            recentUpdates,
            activeAnnouncements,
            totalPlayers: totalPlayers.count,
            upcomingMatches
        });
    } catch (error) {
        console.error('Error fetching dashboard data:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard data' });
    }
});

module.exports = router;