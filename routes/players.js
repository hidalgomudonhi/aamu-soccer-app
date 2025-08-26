const express = require('express');
const router = express.Router();
const { runQuery, getQuery, allQuery } = require('../config/database');

// Get all players
router.get('/', async (req, res) => {
    try {
        const players = await allQuery(`
            SELECT * FROM players 
            WHERE is_active = 1 
            ORDER BY jersey_number ASC
        `);
        res.json(players);
    } catch (error) {
        console.error('Error fetching players:', error);
        res.status(500).json({ error: 'Failed to fetch players' });
    }
});

// Get player by ID
router.get('/:id', async (req, res) => {
    try {
        const player = await getQuery(`
            SELECT * FROM players WHERE id = ?
        `, [req.params.id]);
        
        if (!player) {
            return res.status(404).json({ error: 'Player not found' });
        }
        
        res.json(player);
    } catch (error) {
        console.error('Error fetching player:', error);
        res.status(500).json({ error: 'Failed to fetch player' });
    }
});

// Get player statistics
router.get('/:id/stats', async (req, res) => {
    try {
        const player = await getQuery(`
            SELECT * FROM players WHERE id = ?
        `, [req.params.id]);
        
        if (!player) {
            return res.status(404).json({ error: 'Player not found' });
        }
        
        // Get recent match performance
        const recentMatches = await allQuery(`
            SELECT 
                m.match_date,
                m.home_team,
                m.away_team,
                m.home_score,
                m.away_score,
                COUNT(CASE WHEN lu.event_type = 'goal' THEN 1 END) as goals_in_match,
                COUNT(CASE WHEN lu.event_type = 'yellow-card' THEN 1 END) as yellows_in_match,
                COUNT(CASE WHEN lu.event_type = 'red-card' THEN 1 END) as reds_in_match
            FROM matches m
            LEFT JOIN live_updates lu ON m.id = lu.match_id AND lu.player_id = ?
            WHERE m.status = 'finished'
            GROUP BY m.id
            ORDER BY m.match_date DESC
            LIMIT 5
        `, [req.params.id]);
        
        res.json({
            player,
            recentMatches,
            season_stats: {
                goals: player.goals,
                assists: player.assists,
                yellow_cards: player.yellow_cards,
                red_cards: player.red_cards,
                games_played: player.games_played,
                minutes_played: player.minutes_played,
                goals_per_game: player.games_played > 0 ? (player.goals / player.games_played).toFixed(2) : 0,
                minutes_per_game: player.games_played > 0 ? Math.round(player.minutes_played / player.games_played) : 0
            }
        });
    } catch (error) {
        console.error('Error fetching player stats:', error);
        res.status(500).json({ error: 'Failed to fetch player statistics' });
    }
});

// Get players by position
router.get('/position/:position', async (req, res) => {
    try {
        const players = await allQuery(`
            SELECT * FROM players 
            WHERE position = ? AND is_active = 1
            ORDER BY jersey_number ASC
        `, [req.params.position]);
        
        res.json(players);
    } catch (error) {
        console.error('Error fetching players by position:', error);
        res.status(500).json({ error: 'Failed to fetch players by position' });
    }
});

// Get team captain
router.get('/role/captain', async (req, res) => {
    try {
        const captain = await getQuery(`
            SELECT * FROM players 
            WHERE is_captain = 1 AND is_active = 1
        `);
        
        res.json(captain || {});
    } catch (error) {
        console.error('Error fetching captain:', error);
        res.status(500).json({ error: 'Failed to fetch captain' });
    }
});

// Get goalkeepers
router.get('/position/goalkeeper', async (req, res) => {
    try {
        const goalkeepers = await allQuery(`
            SELECT * FROM players 
            WHERE position = 'Goalkeeper' AND is_active = 1
            ORDER BY jersey_number ASC
        `);
        
        res.json(goalkeepers);
    } catch (error) {
        console.error('Error fetching goalkeepers:', error);
        res.status(500).json({ error: 'Failed to fetch goalkeepers' });
    }
});

// Get top scorers
router.get('/stats/top-scorers', async (req, res) => {
    try {
        const limit = req.query.limit || 10;
        const topScorers = await allQuery(`
            SELECT * FROM players 
            WHERE is_active = 1 
            ORDER BY goals DESC, assists DESC
            LIMIT ?
        `, [limit]);
        
        res.json(topScorers);
    } catch (error) {
        console.error('Error fetching top scorers:', error);
        res.status(500).json({ error: 'Failed to fetch top scorers' });
    }
});

// Get players with most assists
router.get('/stats/top-assists', async (req, res) => {
    try {
        const limit = req.query.limit || 10;
        const topAssists = await allQuery(`
            SELECT * FROM players 
            WHERE is_active = 1 
            ORDER BY assists DESC, goals DESC
            LIMIT ?
        `, [limit]);
        
        res.json(topAssists);
    } catch (error) {
        console.error('Error fetching top assists:', error);
        res.status(500).json({ error: 'Failed to fetch top assists' });
    }
});

// Get most played players (by minutes)
router.get('/stats/most-played', async (req, res) => {
    try {
        const limit = req.query.limit || 10;
        const mostPlayed = await allQuery(`
            SELECT * FROM players 
            WHERE is_active = 1 
            ORDER BY minutes_played DESC, games_played DESC
            LIMIT ?
        `, [limit]);
        
        res.json(mostPlayed);
    } catch (error) {
        console.error('Error fetching most played players:', error);
        res.status(500).json({ error: 'Failed to fetch most played players' });
    }
});

// Search players by name
router.get('/search/:query', async (req, res) => {
    try {
        const searchTerm = `%${req.params.query}%`;
        const players = await allQuery(`
            SELECT * FROM players 
            WHERE name LIKE ? AND is_active = 1
            ORDER BY name ASC
        `, [searchTerm]);
        
        res.json(players);
    } catch (error) {
        console.error('Error searching players:', error);
        res.status(500).json({ error: 'Failed to search players' });
    }
});

// Get team roster summary
router.get('/roster/summary', async (req, res) => {
    try {
        const summary = await allQuery(`
            SELECT 
                position,
                COUNT(*) as count,
                AVG(goals) as avg_goals,
                AVG(assists) as avg_assists,
                AVG(minutes_played) as avg_minutes
            FROM players 
            WHERE is_active = 1
            GROUP BY position
            ORDER BY 
                CASE position
                    WHEN 'Goalkeeper' THEN 1
                    WHEN 'Defender' THEN 2
                    WHEN 'Midfielder' THEN 3
                    WHEN 'Forward' THEN 4
                    ELSE 5
                END
        `);
        
        const totalPlayers = await getQuery(`
            SELECT COUNT(*) as total FROM players WHERE is_active = 1
        `);
        
        const teamStats = await getQuery(`
            SELECT 
                SUM(goals) as total_goals,
                SUM(assists) as total_assists,
                AVG(games_played) as avg_games_played,
                COUNT(CASE WHEN is_captain = 1 THEN 1 END) as captains
            FROM players 
            WHERE is_active = 1
        `);
        
        res.json({
            by_position: summary,
            total_players: totalPlayers.total,
            team_totals: teamStats
        });
    } catch (error) {
        console.error('Error fetching roster summary:', error);
        res.status(500).json({ error: 'Failed to fetch roster summary' });
    }
});

module.exports = router;