const express = require('express');
const router = express.Router();
const { runQuery, getQuery, allQuery } = require('../config/database');

// Get current/live match
router.get('/current', async (req, res) => {
    try {
        const match = await getQuery(`
            SELECT * FROM matches 
            WHERE status IN ('live', 'upcoming') 
            ORDER BY 
                CASE status 
                    WHEN 'live' THEN 1 
                    WHEN 'upcoming' THEN 2 
                    ELSE 3 
                END, 
                match_date ASC 
            LIMIT 1
        `);
        
        if (match) {
            // Get live updates for this match
            const updates = await allQuery(`
                SELECT * FROM live_updates 
                WHERE match_id = ? 
                ORDER BY minute DESC, created_at DESC
            `, [match.id]);
            
            match.live_updates = updates;
        }
        
        res.json(match || {});
    } catch (error) {
        console.error('Error fetching current match:', error);
        res.status(500).json({ error: 'Failed to fetch current match' });
    }
});

// Get all matches (schedule)
router.get('/schedule', async (req, res) => {
    try {
        const matches = await allQuery(`
            SELECT * FROM matches 
            ORDER BY match_date ASC
        `);
        res.json(matches);
    } catch (error) {
        console.error('Error fetching schedule:', error);
        res.status(500).json({ error: 'Failed to fetch schedule' });
    }
});

// Get specific match by ID
router.get('/:id', async (req, res) => {
    try {
        const match = await getQuery(`
            SELECT * FROM matches WHERE id = ?
        `, [req.params.id]);
        
        if (!match) {
            return res.status(404).json({ error: 'Match not found' });
        }
        
        // Get live updates
        const updates = await allQuery(`
            SELECT * FROM live_updates 
            WHERE match_id = ? 
            ORDER BY minute DESC, created_at DESC
        `, [match.id]);
        
        // Get lineup
        const lineup = await allQuery(`
            SELECT l.*, p.name, p.jersey_number, p.position 
            FROM lineups l
            JOIN players p ON l.player_id = p.id
            WHERE l.match_id = ?
            ORDER BY l.is_starter DESC, p.jersey_number ASC
        `, [match.id]);
        
        match.live_updates = updates;
        match.lineup = lineup;
        
        res.json(match);
    } catch (error) {
        console.error('Error fetching match:', error);
        res.status(500).json({ error: 'Failed to fetch match' });
    }
});

// Get live updates for a match
router.get('/:id/updates', async (req, res) => {
    try {
        const updates = await allQuery(`
            SELECT lu.*, p.name as player_name, p.jersey_number
            FROM live_updates lu
            LEFT JOIN players p ON lu.player_id = p.id
            WHERE lu.match_id = ? 
            ORDER BY lu.minute DESC, lu.created_at DESC
        `, [req.params.id]);
        
        res.json(updates);
    } catch (error) {
        console.error('Error fetching live updates:', error);
        res.status(500).json({ error: 'Failed to fetch live updates' });
    }
});

// Get lineup for a match
router.get('/:id/lineup', async (req, res) => {
    try {
        const lineup = await allQuery(`
            SELECT 
                l.*,
                p.name,
                p.jersey_number,
                p.position,
                p.is_captain
            FROM lineups l
            JOIN players p ON l.player_id = p.id
            WHERE l.match_id = ?
            ORDER BY l.is_starter DESC, p.jersey_number ASC
        `, [req.params.id]);
        
        const starters = lineup.filter(player => player.is_starter);
        const substitutes = lineup.filter(player => !player.is_starter);
        
        res.json({
            starters,
            substitutes,
            total: lineup.length
        });
    } catch (error) {
        console.error('Error fetching lineup:', error);
        res.status(500).json({ error: 'Failed to fetch lineup' });
    }
});

// Update match score (for admin use)
router.put('/:id/score', async (req, res) => {
    try {
        const { home_score, away_score } = req.body;
        
        await runQuery(`
            UPDATE matches 
            SET home_score = ?, away_score = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [home_score, away_score, req.params.id]);
        
        // Emit update via WebSocket
        const io = req.app.get('io');
        io.to(`match-${req.params.id}`).emit('score-update', {
            matchId: req.params.id,
            homeScore: home_score,
            awayScore: away_score
        });
        
        res.json({ message: 'Score updated successfully' });
    } catch (error) {
        console.error('Error updating score:', error);
        res.status(500).json({ error: 'Failed to update score' });
    }
});

// Update match status and minute
router.put('/:id/status', async (req, res) => {
    try {
        const { status, current_minute } = req.body;
        
        await runQuery(`
            UPDATE matches 
            SET status = ?, current_minute = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [status, current_minute, req.params.id]);
        
        // Emit update via WebSocket
        const io = req.app.get('io');
        io.to(`match-${req.params.id}`).emit('status-update', {
            matchId: req.params.id,
            status,
            currentMinute: current_minute
        });
        
        res.json({ message: 'Match status updated successfully' });
    } catch (error) {
        console.error('Error updating match status:', error);
        res.status(500).json({ error: 'Failed to update match status' });
    }
});

// Get match statistics
router.get('/:id/stats', async (req, res) => {
    try {
        const stats = await allQuery(`
            SELECT 
                event_type,
                COUNT(*) as count,
                team
            FROM live_updates
            WHERE match_id = ?
            GROUP BY event_type, team
        `, [req.params.id]);
        
        const goalScorers = await allQuery(`
            SELECT 
                lu.player_name,
                lu.minute,
                p.jersey_number
            FROM live_updates lu
            LEFT JOIN players p ON lu.player_id = p.id
            WHERE lu.match_id = ? AND lu.event_type = 'goal'
            ORDER BY lu.minute ASC
        `, [req.params.id]);
        
        res.json({
            eventStats: stats,
            goalScorers
        });
    } catch (error) {
        console.error('Error fetching match stats:', error);
        res.status(500).json({ error: 'Failed to fetch match statistics' });
    }
});

module.exports = router;