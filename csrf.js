
const { doubleCsrf } = require('csrf-csrf');
require('dotenv').config();

if (!process.env.CSRF_SECRET) {
    throw new Error('CSRF_SECRET is missing from .env');
}

const isProduction = process.env.NODE_ENV === 'production';

const {
    doubleCsrfProtection,
    generateCsrfToken
} = doubleCsrf({
    getSecret: () => process.env.CSRF_SECRET,

    getSessionIdentifier: () => 'dgardener-admin',

    cookieName: isProduction
        ? '__Host-csrf-token'
        : 'csrf-token',

    cookieOptions: {
        httpOnly: true,
        sameSite: isProduction ? 'none' : 'lax',
        secure: isProduction,
        path: '/'
    },

    ignoredMethods: ['GET', 'HEAD', 'OPTIONS'],

    getCsrfTokenFromRequest: (req) => req.body?._csrf
});

module.exports = {
    doubleCsrfProtection,
    generateCsrfToken
};
