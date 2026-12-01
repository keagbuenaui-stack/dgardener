// adminRoutes.js
const express = require('express');
const router = express.Router();

const { rateLimit } = require('express-rate-limit');
const { authClient, requireAdmin } = require('../auth');
const {
    doubleCsrfProtection,
    generateCsrfToken
} = require('../csrf');

const multer = require('multer');
const crypto = require('crypto');
const supabase = require('../supabase');

// IMAGE UPLOAD CONFIGURATION
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 4
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'image/webp'
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            const error = new Error(
                'Only JPG, PNG, and WebP images are allowed.'
            );
            error.status = 400;
            cb(error);
        }
    }
});

// VERIFY ACTUAL IMAGE CONTENTS
// MIME types can be faked, so we also check the file contents.
async function validateUploadedImages(req, res, next) {
    try {
        const { fileTypeFromBuffer } = await import('file-type');

        const files = Object.values(req.files || {}).flat();

        for (const file of files) {
            const detected = await fileTypeFromBuffer(file.buffer);

            const allowedTypes = [
                'image/jpeg',
                'image/png',
                'image/webp'
            ];

            if (
                !detected ||
                !allowedTypes.includes(detected.mime) ||
                detected.mime !== file.mimetype
            ) {
                return res.status(400).json({
                    error: 'Invalid image file. Please upload a real JPG, PNG, or WebP image.'
                });
            }
        }

        next();
    } catch (error) {
        console.error('Image validation error:', error);
        return res.status(500).json({
            error: 'Unable to validate uploaded images.'
        });
    }
}

// ADMIN LOGIN RATE LIMITER
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
        const message =
            'Too many login attempts. Please try again in 15 minutes.';

        if (req.path.startsWith('/api/')) {
            return res.status(429).json({ error: message });
        }

        return res.status(429).send(message);
    }
});

// COOKIE OPTIONS
// COOKIE OPTIONS
const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 60 * 60 * 1000,
    path: '/'
};

const clearCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/'
};

// HELPER: CHECK VALID PLANT ID
function getPlantId(value) {
    const id = Number(value);

    return Number.isSafeInteger(id) && id > 0
        ? id
        : null;
}

// HELPER: VALIDATE PLANT INFORMATION

function validatePlantInput({ name, price, availability }) {
    const parsedPrice = Number(price);

    const validAvailability = [
        'available',
        'out_of_stock'
    ].includes(availability);

    if (
        typeof name !== 'string' ||
        !name.trim() ||
        name.trim().length > 150 ||
        !Number.isFinite(parsedPrice) ||
        parsedPrice < 0 ||
        !validAvailability
    ) {
        return null;
    }

    return {
        name: name.trim(),
        price: parsedPrice,
        availability
    };
}


// HELPER: GET ADMIN EMAIL
function getAdminEmail() {
    return (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
}

// HELPER: CHECK STORAGE IMAGE PATH
function getStoragePath(url) {
    const marker = '/storage/v1/object/public/plant-images/';

    if (typeof url !== 'string') {
        return null;
    }

    try {
        const parsedUrl = new URL(url);
        const markerPosition = parsedUrl.pathname.indexOf(marker);

        if (markerPosition === -1) {
            return null;
        }

        return decodeURIComponent(
            parsedUrl.pathname.slice(markerPosition + marker.length)
        );
    } catch {
        return null;
    }
}

// HELPER: UPLOAD IMAGE
async function uploadImage(file, uploadedPaths) {
    const extensions = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp'
    };

    const extension = extensions[file.mimetype];

    if (!extension) {
        throw new Error('Unsupported image format.');
    }

    const filePath = `plants/${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
        .from('plant-images')
        .upload(filePath, file.buffer, {
            contentType: file.mimetype,
            upsert: false
        });

    if (error) {
        throw error;
    }

    uploadedPaths.push(filePath);

    return supabase.storage
        .from('plant-images')
        .getPublicUrl(filePath).data.publicUrl;
}

// HELPER: REMOVE UPLOADED IMAGES
async function removeUploadedImages(paths) {
    if (!paths || paths.length === 0) {
        return;
    }

    try {
        const { error } = await supabase.storage
            .from('plant-images')
            .remove(paths);

        if (error) {
            console.error('Uploaded image cleanup error:', error);
        }
    } catch (error) {
        console.error('Uploaded image cleanup error:', error);
    }
}

// HELPER: DELETE OLD PLANT IMAGES
async function removeOldPlantImages(paths) {
    const storagePaths = paths
        .map(getStoragePath)
        .filter(Boolean);

    if (storagePaths.length === 0) {
        return;
    }

    const { error } = await supabase.storage
        .from('plant-images')
        .remove(storagePaths);

    if (error) {
        console.error('Old image cleanup error:', error);
    }
}


// HELPER: RECORD ADMIN ACTIVITY
async function logActivity(action, plantName, details = '') {
    try {
        const { error } = await supabase
            .from('admin_activity')
            .insert([{
                action,
                plant_name: plantName,
                details
            }]);

        if (error) {
            console.error('Activity logging error:', error);
        }
    } catch (error) {
        console.error('Activity logging error:', error);
    }
}


// API ADMIN AUTHENTICATION
async function requireAdminApi(req, res, next) {
    try {
        const token = req.cookies?.admin_token;

        if (!token) {
            return res.status(401).json({
                error: 'Please log in again.'
            });
        }

        const { data, error } = await authClient.auth.getUser(token);

        const adminEmail = getAdminEmail();
        const userEmail = (
            data?.user?.email || ''
        ).trim().toLowerCase();

        if (
            error ||
            !data?.user ||
            !adminEmail ||
            userEmail !== adminEmail
        ) {
            res.clearCookie('admin_token', clearCookieOptions);

            return res.status(401).json({
                error: 'Unauthorized. Please log in again.'
            });
        }

        req.admin = data.user;
        return next();

    } catch (error) {
        console.error('Admin API authentication error:', error);

        return res.status(500).json({
            error: 'Unable to verify admin session.'
        });
    }
}

// ========================================
// API ROUTES
// ========================================

// GENERATE CSRF TOKEN
router.get('/api/csrf', (req, res) => {
    const csrfToken = generateCsrfToken(req, res);
    res.json({ csrfToken });
});

// ADMIN LOGIN API
router.post(
    '/api/login',
    loginLimiter,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const { email, password } = req.body;

            const adminEmail = getAdminEmail();
            const submittedEmail = (
                typeof email === 'string' ? email : ''
            ).trim().toLowerCase();

            if (
                !submittedEmail ||
                !password ||
                submittedEmail !== adminEmail
            ) {
                return res.status(401).json({
                    error: 'Invalid email or password.'
                });
            }

            const { data, error } =
                await authClient.auth.signInWithPassword({
                    email: submittedEmail,
                    password
                });

            if (error || !data.session) {
                return res.status(401).json({
                    error: 'Invalid email or password.'
                });
            }

            res.cookie(
                'admin_token',
                data.session.access_token,
                cookieOptions
            );

            return res.json({
                success: true,
                message: 'Login successful.'
            });

        } catch (error) {
            console.error('Admin API login error:', error);

            return res.status(500).json({
                error: 'Unable to log in. Please try again.'
            });
        }
    }
);


// GET RECENT ADMIN ACTIVITY
router.get('/api/activity', requireAdminApi, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('admin_activity')
            .select('id, action, plant_name, details, created_at')
            .order('created_at', { ascending: false })
            .limit(10);

        if (error) {
            console.error('Activity fetch error:', error);

            return res.status(500).json({
                error: 'Unable to load recent activity.'
            });
        }

        return res.json({
            activities: data || []
        });

    } catch (error) {
        console.error('Activity API error:', error);

        return res.status(500).json({
            error: 'Unable to load recent activity.'
        });
    }
});


// ADMIN DASHBOARD API
router.get(
    '/api/dashboard',
    requireAdminApi,
    async (req, res) => {
        try {
            const { data: plants, error } = await supabase
                .from('plants')
                .select('id, name, category, price, availability, image_url')
                .order('created_at', { ascending: false });

            if (error) {
                console.error('Dashboard API error:', error);

                return res.status(500).json({
                    error: 'Unable to load plant inventory.'
                });
            }

            const totalProducts = plants.length;

            const availablePlants = plants.filter(
                plant => plant.availability === 'available'
            ).length;

            const outOfStock = plants.filter(
                plant => plant.availability === 'out_of_stock'
            ).length;

            return res.json({
                admin: {
                    email: req.admin.email
                },
            stats: {
                totalProducts,
                availablePlants,
                outOfStock
            },
                plants
            });

        } catch (error) {
            console.error('Dashboard API error:', error);

            return res.status(500).json({
                error: 'Something went wrong.'
            });
        }
    }
);

// GET PLANT FOR EDITING
router.get(
    '/api/plants/:id',
    requireAdminApi,
    async (req, res) => {
        try {
            const plantId = getPlantId(req.params.id);

            if (!plantId) {
                return res.status(400).json({
                    error: 'Invalid plant ID.'
                });
            }

            const { data: plant, error } = await supabase
                .from('plants')
                .select('*')
                .eq('id', plantId)
                .single();

            if (error || !plant) {
                return res.status(404).json({
                    error: 'Plant not found.'
                });
            }

            return res.json(plant);

        } catch (error) {
            console.error('Get Plant API error:', error);

            return res.status(500).json({
                error: 'Unable to load plant information.'
            });
        }
    }
);

// ADD NEW PLANT API
router.post(
    '/api/plants',
    requireAdminApi,
    upload.fields([
        { name: 'mainImage', maxCount: 1 },
        { name: 'galleryImages', maxCount: 3 }
    ]),
    validateUploadedImages,
    doubleCsrfProtection,
    async (req, res) => {
        const uploadedPaths = [];

        try {
            const { name, category, price, availability, description } = req.body;

            const mainImage = req.files?.mainImage?.[0];
            const galleryImages = req.files?.galleryImages || [];

            const plantInput = validatePlantInput({
                name,
                price,
                availability
            });

            if (!plantInput || !mainImage) {
                return res.status(400).json({
                    error: 'Please provide a plant name, main photo, valid price, and availability.'
                });
            }

            const mainImageUrl = await uploadImage(
                mainImage,
                uploadedPaths
            );

            const galleryUrls = [];

            for (const photo of galleryImages) {
                galleryUrls.push(
                    await uploadImage(photo, uploadedPaths)
                );
            }

            const { error } = await supabase
                .from('plants')
                .insert([{
                    name: plantInput.name,
                    category: category?.trim() || null,
                    price: plantInput.price,
                    availability: plantInput.availability,
                    image_url: mainImageUrl,
                    gallery_urls: galleryUrls,
                    description: description?.trim() || null
                }]);

            if (error) {
                throw error;
            }

            await logActivity(
            'plant_added',
            plantInput.name,
            'A new plant was added to the inventory.'
        );

            return res.status(201).json({
                success: true,
                message: 'Plant added successfully.'
            });

        } catch (error) {
            console.error('Add Plant API error:', error);

            await removeUploadedImages(uploadedPaths);

            return res.status(500).json({
                error: 'Unable to save plant. Please try again.'
            });
        }
    }
);


// UPDATE PLANT API
router.put(
    '/api/plants/:id',
    requireAdminApi,
    upload.fields([
        { name: 'mainImage', maxCount: 1 },
        { name: 'galleryImages', maxCount: 3 }
    ]),
    validateUploadedImages,
    doubleCsrfProtection,
    async (req, res) => {
        const uploadedPaths = [];

        try {
            const plantId = getPlantId(req.params.id);

            if (!plantId) {
                return res.status(400).json({
                    error: 'Invalid plant ID.'
                });
            }

            const {
                name,
                category,
                price,
                availability,
                description
            } = req.body;

            const plantInput = validatePlantInput({
                name,
                price,
                availability
            });

            if (!plantInput) {
                return res.status(400).json({
                    error: 'Please enter valid plant information.'
                });
            }

            // GET EXISTING PLANT
            const { data: oldPlant, error: fetchError } = await supabase
                .from('plants')
                .select('*')
                .eq('id', plantId)
                .single();

            if (fetchError || !oldPlant) {
                return res.status(404).json({
                    error: 'Plant not found.'
                });
            }

            const oldGalleryUrls = oldPlant.gallery_urls || [];

            // READ GALLERY PHOTOS THAT SHOULD REMAIN
            let keepGalleryUrls;

            try {
                keepGalleryUrls = JSON.parse(
                    req.body.keepGalleryUrls || '[]'
                );
            } catch {
                return res.status(400).json({
                    error: 'Invalid gallery photo information.'
                });
            }

            if (
                !Array.isArray(keepGalleryUrls) ||
                !keepGalleryUrls.every(url =>
                    typeof url === 'string' &&
                    oldGalleryUrls.includes(url)
                )
            ) {
                return res.status(400).json({
                    error: 'Invalid gallery photo selection.'
                });
            }

            const newGalleryImages = req.files?.galleryImages || [];

            if (keepGalleryUrls.length + newGalleryImages.length > 3) {
                return res.status(400).json({
                    error: 'You can have a maximum of 3 additional photos.'
                });
            }

            // HANDLE MAIN PHOTO
            let mainImageUrl = oldPlant.image_url;

            const newMainImage = req.files?.mainImage?.[0];
            const shouldRemoveMainImage =
                req.body.removeMainImage === 'true';

            if (newMainImage) {
                // A newly uploaded photo replaces the old main photo.
                mainImageUrl = await uploadImage(
                    newMainImage,
                    uploadedPaths
                );
            } else if (shouldRemoveMainImage) {
                mainImageUrl = null;
            }

            // KEEP EXISTING GALLERY PHOTOS AND ADD NEW ONES
            const galleryUrls = [...keepGalleryUrls];

            for (const photo of newGalleryImages) {
                galleryUrls.push(
                    await uploadImage(photo, uploadedPaths)
                );
            }

            // UPDATE DATABASE
            const { error: updateError } = await supabase
                .from('plants')
                .update({
                    name: plantInput.name,
                    category: category?.trim() || null,
                    price: plantInput.price,
                    availability: plantInput.availability,
                    image_url: mainImageUrl,
                    gallery_urls: galleryUrls,
                    description: description?.trim() || null
                })
                .eq('id', plantId);

            if (updateError) {
                throw updateError;
            }

            // FIND OLD PHOTOS THAT ARE NO LONGER USED
            const oldImagesToRemove = [];

            if (
                oldPlant.image_url &&
                oldPlant.image_url !== mainImageUrl
            ) {
                oldImagesToRemove.push(oldPlant.image_url);
            }

            const removedGalleryUrls = oldGalleryUrls.filter(
                url => !galleryUrls.includes(url)
            );

            oldImagesToRemove.push(...removedGalleryUrls);

            // DELETE OLD FILES FROM SUPABASE STORAGE
            await removeOldPlantImages(oldImagesToRemove);

            // RECORD ACTIVITY
            await logActivity(
                'plant_updated',
                plantInput.name,
                'Plant information and photos were updated.'
            );

            return res.json({
                success: true,
                message: 'Plant updated successfully.'
            });

        } catch (error) {
            console.error('Update Plant API error:', error);

            // Clean up newly uploaded files if the update failed.
            await removeUploadedImages(uploadedPaths);

            return res.status(500).json({
                error: 'Unable to update plant. Please try again.'
            });
        }
    }
);


// DELETE PLANT API
router.delete(
    '/api/plants/:id',
    requireAdminApi,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const plantId = getPlantId(req.params.id);

            if (!plantId) {
                return res.status(400).json({
                    error: 'Invalid plant ID.'
                });
            }

            const { data: plant, error: fetchError } = await supabase
                .from('plants')
                .select('*')
                .eq('id', plantId)
                .single();

            if (fetchError || !plant) {
                return res.status(404).json({
                    error: 'Plant not found.'
                });
            }

            const { error: deleteError } = await supabase
                .from('plants')
                .delete()
                .eq('id', plantId);

            if (deleteError) {
                throw deleteError;
            }

            await logActivity(
            'plant_deleted',
            plant.name,
            'A plant was removed from the inventory.'
        );

            await removeOldPlantImages([
                plant.image_url,
                ...(plant.gallery_urls || [])
            ]);

            return res.json({
                success: true,
                message: 'Plant deleted successfully.'
            });

        } catch (error) {
            console.error('Delete Plant API error:', error);

            return res.status(500).json({
                error: 'Unable to delete plant.'
            });
        }
    }
);

// QUICK UPDATE AVAILABILITY API
router.patch(
    '/api/plants/:id/availability',
    requireAdminApi,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const plantId = getPlantId(req.params.id);
            const { availability } = req.body;

            const { data: existingPlant, error: fetchError } = await supabase
            .from('plants')
            .select('name, availability')
            .eq('id', plantId)
            .single();

        if (fetchError || !existingPlant) {
            return res.status(404).json({
                error: 'Plant not found.'
            });
        }

            if (!plantId) {
                return res.status(400).json({
                    error: 'Invalid plant ID.'
                });
            }

            if (!['available', 'out_of_stock'].includes(availability)) {
                return res.status(400).json({
                    error: 'Invalid availability status.'
                });
            }

            const { data, error } = await supabase
                .from('plants')
                .update({ availability })
                .eq('id', plantId)
                .select('id, availability')
                .single();

            if (error || !data) {
                console.error('Availability update error:', error);

                return res.status(404).json({
                    error: 'Plant not found or availability could not be updated.'
                });
            }

            if (existingPlant.availability !== data.availability) {
                await logActivity(
                    'availability_changed',
                    existingPlant.name,
                    `Availability changed from ${existingPlant.availability} to ${data.availability}.`
                );
            }

            return res.json({
                success: true,
                message: 'Availability updated successfully.',
                availability: data.availability
            });

        } catch (error) {
            console.error('Availability Update API error:', error);

            return res.status(500).json({
                error: 'Unable to update availability.'
            });
        }
    }
);


// LOGOUT API
router.post(
    '/api/logout',
    requireAdminApi,
    doubleCsrfProtection,
    (req, res) => {
        res.clearCookie('admin_token', clearCookieOptions);

        return res.json({
            success: true,
            message: 'Logged out successfully.'
        });
    }
);

// ========================================
// EXISTING EJS ROUTES
// ========================================

// LOGIN PAGE
router.get('/login', (req, res) => {
    const csrfToken = generateCsrfToken(req, res);

    res.render('admin/login', {
        error: null,
        csrfToken
    });
});

// LOGIN PROCESS
router.post(
    '/login',
    loginLimiter,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const { email, password } = req.body;

            const adminEmail = getAdminEmail();
            const submittedEmail = (
                typeof email === 'string' ? email : ''
            ).trim().toLowerCase();

            if (
                !submittedEmail ||
                !password ||
                submittedEmail !== adminEmail
            ) {
                return res.status(401).render('admin/login', {
                    error: 'Invalid email or password.',
                    csrfToken: generateCsrfToken(req, res)
                });
            }

            const { data, error } =
                await authClient.auth.signInWithPassword({
                    email: submittedEmail,
                    password
                });

            if (error || !data.session) {
                return res.status(401).render('admin/login', {
                    error: 'Invalid email or password.',
                    csrfToken: generateCsrfToken(req, res)
                });
            }

            res.cookie(
                'admin_token',
                data.session.access_token,
                cookieOptions
            );

            return res.redirect('/admin/dashboard');

        } catch (error) {
            console.error('Admin login error:', error);

            return res.status(500).render('admin/login', {
                error: 'Unable to log in. Please try again.',
                csrfToken: generateCsrfToken(req, res)
            });
        }
    }
);

// PROTECTED DASHBOARD
router.get('/dashboard', requireAdmin, async (req, res) => {
    try {
        const { data: plants, error } = await supabase
            .from('plants')
            .select('id, name, price, availability, image_url')
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Dashboard error:', error);
            return res.status(500).send('Unable to load dashboard.');
        }

        const totalProducts = plants.length;

        const availablePlants = plants.filter(
            plant => plant.availability === 'available'
        ).length;

        const outOfStock = plants.filter(
            plant => plant.availability === 'out_of_stock'
        ).length;

        const csrfToken = generateCsrfToken(req, res);

        return res.render('admin/dashboard', {
            admin: req.admin,
            plants,
            totalProducts,
            availablePlants,
            outOfStock,
            csrfToken
        });

    } catch (error) {
        console.error('Dashboard error:', error);
        return res.status(500).send('Unable to load dashboard.');
    }
});

// LOGOUT
router.post(
    '/logout',
    requireAdmin,
    doubleCsrfProtection,
    (req, res) => {
        res.clearCookie('admin_token', clearCookieOptions);
        return res.redirect('/admin/login');
    }
);

// OPEN ADD PLANT PAGE
router.get('/plants/add', requireAdmin, (req, res) => {
    const csrfToken = generateCsrfToken(req, res);

    res.render('admin/add-plant', { csrfToken });
});

// ADD PLANT
router.post(
    '/plants/add',
    requireAdmin,
    upload.fields([
        { name: 'mainImage', maxCount: 1 },
        { name: 'galleryImages', maxCount: 3 }
    ]),
    validateUploadedImages,
    doubleCsrfProtection,
    async (req, res) => {
        const uploadedPaths = [];

        try {
            const { name, category, price, availability, description } = req.body;

            const mainImage = req.files?.mainImage?.[0];
            const galleryImages = req.files?.galleryImages || [];

            const plantInput = validatePlantInput({
                name,
                price,
                availability
            });

            if (!plantInput || !mainImage) {
                return res.status(400).send(
                    'Please provide a plant name, main photo, valid price, and valid stock.'
                );
            }

            const mainImageUrl = await uploadImage(
                mainImage,
                uploadedPaths
            );

            const galleryUrls = [];

            for (const photo of galleryImages) {
                galleryUrls.push(
                    await uploadImage(photo, uploadedPaths)
                );
            }

            const { error } = await supabase
                .from('plants')
                .insert([{
                    name: plantInput.name,
                    category: category?.trim() || null,
                    price: plantInput.price,
                    availability: plantInput.availability,
                    image_url: mainImageUrl,
                    gallery_urls: galleryUrls,
                    description: description?.trim() || null
                }]);

            if (error) {
                throw error;
            }

            return res.redirect('/admin/dashboard');

        } catch (error) {
            console.error('Plant upload error:', error);

            await removeUploadedImages(uploadedPaths);

            return res.status(500).send(
                'Unable to save plant. Please check your photos and try again.'
            );
        }
    }
);

// OPEN EDIT PLANT PAGE
router.get('/plants/edit/:id', requireAdmin, async (req, res) => {
    try {
        const plantId = getPlantId(req.params.id);

        if (!plantId) {
            return res.status(400).send('Invalid plant ID.');
        }

        const { data: plant, error } = await supabase
            .from('plants')
            .select('*')
            .eq('id', plantId)
            .single();

        if (error || !plant) {
            return res.status(404).send('Plant not found.');
        }

        const csrfToken = generateCsrfToken(req, res);

        return res.render('admin/edit-plant', {
            plant,
            csrfToken
        });

    } catch (error) {
        console.error('Edit page error:', error);
        return res.status(500).send('Unable to load plant.');
    }
});

// UPDATE PLANT
router.post(
    '/plants/edit/:id',
    requireAdmin,
    upload.fields([
        { name: 'mainImage', maxCount: 1 },
        { name: 'galleryImages', maxCount: 3 }
    ]),
    validateUploadedImages,
    doubleCsrfProtection,
    async (req, res) => {
        const uploadedPaths = [];

        try {
            const plantId = getPlantId(req.params.id);

            if (!plantId) {
                return res.status(400).send('Invalid plant ID.');
            }

            const { name, category, price, availability, description } = req.body;

            const plantInput = validatePlantInput({
                name,
                price,
                availability
            });

            if (!plantInput) {
                return res.status(400).send(
                    'Please enter valid plant information.'
                );
            }

            const { data: oldPlant, error: fetchError } = await supabase
                .from('plants')
                .select('*')
                .eq('id', plantId)
                .single();

            if (fetchError || !oldPlant) {
                return res.status(404).send('Plant not found.');
            }

            let mainImageUrl = oldPlant.image_url;
            let galleryUrls = oldPlant.gallery_urls || [];

            if (req.files?.mainImage?.length) {
                mainImageUrl = await uploadImage(
                    req.files.mainImage[0],
                    uploadedPaths
                );
            }

            if (req.files?.galleryImages?.length) {
                galleryUrls = [];

                for (const photo of req.files.galleryImages) {
                    galleryUrls.push(
                        await uploadImage(photo, uploadedPaths)
                    );
                }
            }

            const { error: updateError } = await supabase
                .from('plants')
                .update({
                    name: plantInput.name,
                    category: category?.trim() || null,
                    price: plantInput.price,
                    availability: plantInput.availability,
                    image_url: mainImageUrl,
                    gallery_urls: galleryUrls,
                    description: description?.trim() || null
                })
                .eq('id', plantId);

            if (updateError) {
                throw updateError;
            }

            const oldImagesToRemove = [];

            if (mainImageUrl !== oldPlant.image_url) {
                oldImagesToRemove.push(oldPlant.image_url);
            }

            if (req.files?.galleryImages?.length) {
                oldImagesToRemove.push(
                    ...(oldPlant.gallery_urls || [])
                );
            }

            await removeOldPlantImages(oldImagesToRemove);

            return res.redirect('/admin/dashboard');

        } catch (error) {
            console.error('Plant update error:', error);

            await removeUploadedImages(uploadedPaths);

            return res.status(500).send(
                'Unable to update plant. Please try again.'
            );
        }
    }
);

// DELETE PLANT
router.post(
    '/plants/delete/:id',
    requireAdmin,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const plantId = getPlantId(req.params.id);

            if (!plantId) {
                return res.status(400).send('Invalid plant ID.');
            }

            const { data: plant, error: fetchError } = await supabase
                .from('plants')
                .select('*')
                .eq('id', plantId)
                .single();

            if (fetchError || !plant) {
                return res.status(404).send('Plant not found.');
            }

            const { error: deleteError } = await supabase
                .from('plants')
                .delete()
                .eq('id', plantId);

            if (deleteError) {
                throw deleteError;
            }

            await removeOldPlantImages([
                plant.image_url,
                ...(plant.gallery_urls || [])
            ]);

            return res.redirect('/admin/dashboard');

        } catch (error) {
            console.error('Delete plant error:', error);
            return res.status(500).send('Unable to delete plant.');
        }
    }
);

// QUICK UPDATE STOCK
router.post(
    '/plants/stock/:id',
    requireAdmin,
    doubleCsrfProtection,
    async (req, res) => {
        try {
            const plantId = getPlantId(req.params.id);
            const stock = Number(req.body.stock);

            if (!plantId) {
                return res.status(400).send('Invalid plant ID.');
            }

            if (!Number.isSafeInteger(stock) || stock < 0) {
                return res.status(400).send('Invalid stock value.');
            }

            const { data, error } = await supabase
                .from('plants')
                .update({ stock })
                .eq('id', plantId)
                .select('id')
                .single();

            if (error || !data) {
                return res.status(404).send('Plant not found.');
            }

            return res.redirect('/admin/dashboard');

        } catch (error) {
            console.error('Stock update error:', error);
            return res.status(500).send('Unable to update stock.');
        }
    }
);

// ========================================
// ERROR HANDLER
// ========================================
router.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    console.error('Admin route error:', err);

    let status = err.status || 500;
    let message = 'Something went wrong.';

    if (err instanceof multer.MulterError) {
        status = 400;
        message = err.code === 'LIMIT_FILE_SIZE'
            ? 'Image is too large. Maximum file size is 5MB.'
            : 'Invalid image upload.';
    } else if (err.status === 403) {
        status = 403;
        message =
            'Invalid or missing CSRF token. Please refresh the page and try again.';
    } else if (err.status === 400) {
        status = 400;
        message = err.message;
    }

    if (req.path.startsWith('/api/')) {
        return res.status(status).json({
            error: message
        });
    }

    return res.status(status).send(message);
});

module.exports = router;
