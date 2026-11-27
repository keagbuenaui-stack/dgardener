
const express = require('express');
const path = require('path');
require('dotenv').config();

const app = express();

const plantRoutes = require('./routes/plantRoutes');
const adminRoutes = require('./routes/adminRoutes');

const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const cors = require('cors');

// SECURITY HEADERS
app.use(helmet({
    contentSecurityPolicy: false
}));

// CORS CONFIGURATION
const allowedOrigins = [
    ...(process.env.FRONTEND_URL || '').split(','),
    'http://localhost:5500',
    'http://127.0.0.1:5500'
].map(origin => origin.trim().replace(/\/$/, '')).filter(Boolean);

app.use(cors({
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Origin not allowed by CORS.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token']
}));

// CONFIGURATION
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// MIDDLEWARE
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// OWNER CONTACT INFORMATION
app.locals.ownerPhone = process.env.OWNER_PHONE || '';
app.locals.supabaseUrl = process.env.SUPABASE_URL;
app.locals.supabasePublishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY;

const messengerValue = (process.env.OWNER_MESSENGER || '').trim();

app.locals.messengerUrl = messengerValue
    ? (
        /^https?:\/\//i.test(messengerValue)
            ? messengerValue
            : `https://m.me/${messengerValue.replace(/^@/, '')}`
    )
    : '';

app.locals.hasMessenger = Boolean(messengerValue);

// ROUTES
app.use('/', plantRoutes);
app.use('/admin', adminRoutes);

// SERVER
const PORT = process.env.PORT || 3000;

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`D'Gardener server running on port ${PORT}`);
    });
}

module.exports = app;
