
const editPlantForm = document.getElementById('editPlantForm');
const formMessage = document.getElementById('formMessage');
const saveChangesBtn = document.getElementById('saveChangesBtn');

const params = new URLSearchParams(window.location.search);
const plantId = params.get('id');

const mainImageInput = document.getElementById('mainImage');
const galleryImagesInput = document.getElementById('galleryImages');

const mainPhoto = document.getElementById('currentMainPhoto');
const galleryContainer = document.getElementById('currentGallery');
const removeMainPhotoBtn = document.getElementById('removeMainPhoto');

let currentMainImageUrl = null;
let currentGalleryUrls = [];
let removeMainImage = false;

function showMessage(message, isError = true) {
    formMessage.textContent = message;
    formMessage.style.color = isError ? 'red' : 'green';
}

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getCompressionSummary(originalFiles, compressedFiles) {
    const originalSize = originalFiles.reduce(
        (total, file) => total + file.size, 0
    );

    const compressedSize = compressedFiles.reduce(
        (total, file) => total + file.size, 0
    );

    const saved = Math.max(0, originalSize - compressedSize);

    const percentage = originalSize > 0
        ? Math.max(0, (saved / originalSize) * 100)
        : 0;

    return {
        totalPhotos: originalFiles.length,
        originalSize,
        compressedSize,
        saved,
        percentage
    };
}

// LOAD IMAGE
function loadImage(file) {
    return new Promise((resolve, reject) => {
        const imageUrl = URL.createObjectURL(file);
        const image = new Image();

        image.onload = () => {
            URL.revokeObjectURL(imageUrl);
            resolve(image);
        };

        image.onerror = () => {
            URL.revokeObjectURL(imageUrl);
            reject(new Error(`Unable to read image: ${file.name}`));
        };

        image.src = imageUrl;
    });
}

// COMPRESS IMAGE
async function compressImage(file) {
    if (!file) return null;

    if (!file.type.startsWith('image/')) {
        throw new Error(`${file.name} is not a valid image.`);
    }

    const image = await loadImage(file);
    const maxDimension = 1200;

    const scale = Math.min(
        1,
        maxDimension / Math.max(image.width, image.height)
    );

    const canvas = document.createElement('canvas');

    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);

    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error('Image compression is not supported by this browser.');
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    let quality = 0.78;
    let blob;

    for (let attempt = 0; attempt < 6; attempt++) {
        blob = await new Promise(resolve => {
            canvas.toBlob(resolve, 'image/webp', quality);
        });

        if (!blob) {
            throw new Error('Unable to compress image.');
        }

        if (blob.size <= 150 * 1024) break;

        quality -= 0.08;
    }

    const originalName = file.name.replace(/\.[^/.]+$/, '');

    return new File(
        [blob],
        `${originalName}.webp`,
        {
            type: 'image/webp',
            lastModified: Date.now()
        }
    );
}

// RENDER MAIN PHOTO
function renderMainPhoto() {
    if (currentMainImageUrl && !removeMainImage) {
        mainPhoto.src = currentMainImageUrl;
        mainPhoto.hidden = false;
        removeMainPhotoBtn.hidden = false;
    } else {
        mainPhoto.removeAttribute('src');
        mainPhoto.hidden = true;
        removeMainPhotoBtn.hidden = true;
    }
}

// REMOVE MAIN PHOTO
removeMainPhotoBtn.addEventListener('click', () => {
    currentMainImageUrl = null;
    removeMainImage = true;
    renderMainPhoto();
});

// RENDER GALLERY PHOTOS
function renderGallery() {
    galleryContainer.replaceChildren();

    currentGalleryUrls.forEach((url, index) => {
        const wrapper = document.createElement('div');
        wrapper.className = 'photo-preview-wrapper';

        const image = document.createElement('img');
        image.src = url;
        image.alt = 'Additional plant photo';

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'remove-photo-btn';
        removeButton.textContent = '×';
        removeButton.setAttribute('aria-label', 'Remove additional photo');

        removeButton.addEventListener('click', () => {
            currentGalleryUrls.splice(index, 1);
            renderGallery();
        });

        wrapper.append(image, removeButton);
        galleryContainer.appendChild(wrapper);
    });

    galleryImagesInput.disabled = currentGalleryUrls.length >= 3;
}

// LOAD CURRENT PLANT
async function loadPlant() {
    if (!plantId || !/^\d+$/.test(plantId) || Number(plantId) <= 0) {
        showMessage('Invalid plant ID.');
        return;
    }

    try {
        const response = await fetch(
            `${API_URL}/admin/api/plants/${plantId}`,
            { credentials: 'include' }
        );

        if (response.status === 401) {
            window.location.href = 'login.html';
            return;
        }

        const plant = await response.json();

        if (!response.ok) {
            throw new Error(plant.error || 'Unable to load plant.');
        }

        document.getElementById('name').value = plant.name || '';
        document.getElementById('category').value = plant.category || '';
        document.getElementById('price').value = plant.price ?? '';

        document.getElementById('availability').value =
            plant.availability || 'available';

        document.getElementById('description').value =
            plant.description || '';

        currentMainImageUrl = plant.image_url || null;
        currentGalleryUrls = Array.isArray(plant.gallery_urls)
            ? [...plant.gallery_urls]
            : [];

        removeMainImage = false;

        renderMainPhoto();
        renderGallery();

    } catch (error) {
        showMessage(error.message);
    }
}

// SAVE CHANGES
editPlantForm.addEventListener('submit', async event => {
    event.preventDefault();

    saveChangesBtn.disabled = true;
    saveChangesBtn.textContent = 'Preparing photos...';

    try {
        const formData = new FormData(editPlantForm);

        // SEND PHOTO REMOVAL INFORMATION TO BACKEND
        formData.append('keepGalleryUrls', JSON.stringify(currentGalleryUrls));
        formData.append('removeMainImage', String(removeMainImage));

        // REMOVE ORIGINAL IMAGE FILES FROM FORMDATA
        formData.delete('mainImage');
        formData.delete('galleryImages');

        // GET ALL NEWLY SELECTED PHOTOS
        const originalFiles = [];

        if (mainImageInput.files[0]) {
            originalFiles.push(mainImageInput.files[0]);
        }

        const galleryFiles = Array.from(galleryImagesInput.files);

        if (currentGalleryUrls.length + galleryFiles.length > 3) {
            throw new Error('You can have a maximum of 3 additional photos.');
        }

        originalFiles.push(...galleryFiles);

        // STORE COMPRESSED PHOTOS
        const compressedFiles = [];

        // COMPRESS NEW MAIN PHOTO
        if (mainImageInput.files[0]) {
            const compressedMain = await compressImage(
                mainImageInput.files[0]
            );

            formData.append('mainImage', compressedMain);
            compressedFiles.push(compressedMain);
        }

        // COMPRESS NEW GALLERY PHOTOS
        for (const file of galleryFiles) {
            const compressed = await compressImage(file);

            formData.append('galleryImages', compressed);
            compressedFiles.push(compressed);
        }

        // CALCULATE COMPRESSION SUMMARY
        const summary = getCompressionSummary(
            originalFiles,
            compressedFiles
        );

        saveChangesBtn.textContent = 'Saving changes...';

        // GET CSRF TOKEN
        const csrfResponse = await fetch(
            `${API_URL}/admin/api/csrf`,
            { credentials: 'include' }
        );

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.csrfToken) {
            throw new Error(csrfData.error || 'Unable to get security token.');
        }

        formData.append('_csrf', csrfData.csrfToken);

        // UPDATE PLANT
        const response = await fetch(
            `${API_URL}/admin/api/plants/${plantId}`,
            {
                method: 'PUT',
                credentials: 'include',
                body: formData
            }
        );

        const result = await response.json();

        if (response.status === 401) {
            window.location.href = 'login.html';
            return;
        }

        if (!response.ok) {
            throw new Error(result.error || 'Unable to update plant.');
        }

        // SHOW SUCCESS AND COMPRESSION SUMMARY
        formMessage.style.color = 'green';

        if (summary.totalPhotos > 0) {
            formMessage.innerHTML = `
                <strong>Plant updated successfully!</strong><br><br>
                <strong>Photo Compression Summary</strong><br>
                Total Photos: ${summary.totalPhotos}<br>
                Original Size: ${formatSize(summary.originalSize)}<br>
                Compressed Size: ${formatSize(summary.compressedSize)}<br>
                Space Saved: ${formatSize(summary.saved)}
                (${summary.percentage.toFixed(1)}%)<br><br>
                Returning to dashboard...
            `;
        } else {
            formMessage.textContent =
                'Plant updated successfully! Returning to dashboard...';
        }

        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 3000);

    } catch (error) {
        showMessage(error.message);
        saveChangesBtn.disabled = false;
        saveChangesBtn.textContent = 'Save Changes';
    }
});

loadPlant();
