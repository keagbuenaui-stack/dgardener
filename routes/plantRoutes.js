const express = require('express');
const router = express.Router();
const supabase = require('../supabase');

// PUBLIC CONTACT INFORMATION
router.get('/api/site-config', (req, res) => {
    const messengerValue = (process.env.OWNER_MESSENGER || '').trim();

    const messengerUrl = messengerValue
        ? (
            /^https?:\/\//i.test(messengerValue)
                ? messengerValue
                : `https://m.me/${messengerValue.replace(/^@/, '')}`
        )
        : '';

    res.json({
        ownerPhone: process.env.OWNER_PHONE || '',
        messengerUrl
    });
});

// SINGLE PLANT API
router.get('/api/plants/:id', async (req, res) => {
    const plantId = Number(req.params.id);

    if (!Number.isSafeInteger(plantId) || plantId <= 0) {
        return res.status(404).json({ error: 'Plant not found.' });
    }

    try {
        const { data: plant, error } = await supabase
            .from('plants')
            .select('*')
            .eq('id', plantId)
            .single();

        if (error || !plant) {
            return res.status(404).json({ error: 'Plant not found.' });
        }

        res.json(plant);

    } catch (error) {
        console.error('Plant details API error:', error);
        res.status(500).json({ error: 'Unable to load plant details.' });
    }
});


// PUBLIC PLANTS API
router.get('/api/plants', async (req, res) => {
    try {
        const { data: plants, error } = await supabase
            .from('plants')
            .select('id, name, category, price, availability, image_url, gallery_urls, description')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Plants API error:', error);
            return res.status(500).json({
                error: 'Unable to load plants.'
            });
        }

        res.json(plants || []);

    } catch (error) {
        console.error('Plants API error:', error);

        res.status(500).json({
            error: 'Something went wrong.'
        });
    }
});


// CUSTOMER HOMEPAGE
router.get('/', async (req, res) => {
    const { data: plants, error } = await supabase
        .from('plants')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.log(error);
        return res.status(500).send('Unable to load plants.');
    }

    res.render('index', { plants });
});

// INDIVIDUAL PLANT DETAILS
router.get('/plant/:id', async (req, res) => {
    const plantId = Number(req.params.id);

    if (!Number.isSafeInteger(plantId) || plantId <= 0) {
        return res.status(404).send('Plant not found.');
    }

    const { data: plant, error } = await supabase
        .from('plants')
        .select('*')
        .eq('id', plantId)
        .single();

    if (error || !plant) {
        return res.status(404).send('Plant not found.');
    }

    res.render('plant-details', { plant });
});

module.exports = router;