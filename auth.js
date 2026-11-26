
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const authClient = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_PUBLISHABLE_KEY,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/'
};

async function requireAdmin(req, res, next) {
    try {
        const token = req.cookies?.admin_token;

        if (!token) {
            return res.redirect('/admin/login');
        }

        const { data, error } = await authClient.auth.getUser(token);

        const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
        const userEmail = (data?.user?.email || '').trim().toLowerCase();

        if (error || !data?.user || !adminEmail || userEmail !== adminEmail) {
            res.clearCookie('admin_token', cookieOptions);
            return res.redirect('/admin/login');
        }

        req.admin = data.user;
        return next();

    } catch (error) {
        console.error('Admin authentication error:', error);
        res.clearCookie('admin_token', cookieOptions);
        return res.redirect('/admin/login');
    }
}

module.exports = {
    authClient,
    requireAdmin
};
