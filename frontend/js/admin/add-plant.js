const form = document.getElementById('addPlantForm');
const message = document.getElementById('formMessage');
const saveButton = document.getElementById('savePlantBtn');

const mainImageInput = document.getElementById('mainImage');
const cameraImageInput = document.getElementById('cameraImage');

// CAMERA MODAL ELEMENTS
const cameraModal = document.getElementById('cameraModal');
const openCameraBtn = document.getElementById('openCameraBtn');
const closeCameraModal = document.getElementById('closeCameraModal');

const captureMainBtn = document.getElementById('captureMain');
const captureAdditionalBtn = document.getElementById('captureAdditional');

const galleryInputs = [
    document.getElementById('galleryImage1'),
    document.getElementById('galleryImage2'),
    document.getElementById('galleryImage3')
];

let cameraTarget = null;

// OPEN CAMERA CHOICE POPUP
openCameraBtn.addEventListener('click', () => {
    cameraModal.classList.add('active');
});

// CLOSE POPUP
closeCameraModal.addEventListener('click', () => {
    cameraModal.classList.remove('active');
});

// CLOSE WHEN CLICKING OUTSIDE THE POPUP
cameraModal.addEventListener('click', (event) => {
    if (event.target === cameraModal) {
        cameraModal.classList.remove('active');
    }
});

// CLOSE POPUP USING ESCAPE
document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        cameraModal.classList.remove('active');
    }
});

// CHOOSE MAIN PHOTO
captureMainBtn.addEventListener('click', () => {
    cameraTarget = 'main';

    cameraModal.classList.remove('active');

    cameraImageInput.value = '';
    cameraImageInput.click();
});

// CHOOSE ADDITIONAL PHOTO
captureAdditionalBtn.addEventListener('click', () => {
    const availableSlot = galleryInputs.find(input => !input.files.length);

    if (!availableSlot) {
        alert('All additional photo slots are occupied. Please remove a photo first.');
        return;
    }

    cameraTarget = availableSlot.id;

    cameraModal.classList.remove('active');

    cameraImageInput.value = '';
    cameraImageInput.click();
});

// CAMERA PHOTO SELECTION
cameraImageInput.addEventListener('change', () => {
    const capturedPhoto = cameraImageInput.files[0];

    if (!capturedPhoto || !cameraTarget) return;

    const targetInput = cameraTarget === 'main'
        ? mainImageInput
        : document.getElementById(cameraTarget);

    const transfer = new DataTransfer();
    transfer.items.add(capturedPhoto);

    targetInput.files = transfer.files;

    // UPDATE THE PHOTO PREVIEW
    targetInput.dispatchEvent(new Event('change', {
        bubbles: true
    }));

    cameraImageInput.value = '';
    cameraTarget = null;
});

// FORMAT FILE SIZE
function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// SHOW PHOTO PREVIEW
function showPreview(file, container) {
    container.innerHTML = '';

    if (!file) return;

    const image = document.createElement('img');
    const details = document.createElement('p');

    const imageUrl = URL.createObjectURL(file);

    image.src = imageUrl;
    image.alt = 'Selected plant photo';

    image.onload = () => URL.revokeObjectURL(imageUrl);

    details.textContent = `${file.name} • ${formatSize(file.size)}`;

    container.appendChild(image);
    container.appendChild(details);
}

// MAIN PHOTO PREVIEW
mainImageInput.addEventListener('change', () => {
    showPreview(
        mainImageInput.files[0],
        document.getElementById('mainPhotoPreview')
    );
});

// ADDITIONAL PHOTO PREVIEWS
galleryInputs.forEach((input, index) => {
    input.addEventListener('change', () => {
        showPreview(
            input.files[0],
            document.getElementById(`galleryPreview${index + 1}`)
        );
    });
});

// LOAD IMAGE FOR COMPRESSION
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

    const compressedFile = new File(
        [blob],
        `${originalName}.webp`,
        {
            type: 'image/webp',
            lastModified: Date.now()
        }
    );

    return compressedFile;
}

// COMPRESS SELECTED PHOTOS
async function compressSelectedImages() {
    const mainFile = mainImageInput.files[0];

    if (!mainFile) {
        throw new Error('Please select or take a main plant photo.');
    }

    const mainCompressed = await compressImage(mainFile);

    const galleryCompressed = [];

    for (const input of galleryInputs) {
        if (input.files[0]) {
            galleryCompressed.push(
                await compressImage(input.files[0])
            );
        }
    }

    return {
        main: mainCompressed,
        gallery: galleryCompressed
    };
}

// SAVE PLANT
form.addEventListener('submit', async (event) => {
    event.preventDefault();

    message.textContent = '';

    saveButton.disabled = true;
    saveButton.textContent = 'Compressing photos...';

    try {
        const compressedImages = await compressSelectedImages();

        message.textContent =
            `Main photo compressed to ${formatSize(compressedImages.main.size)}.`;

        saveButton.textContent = 'Saving plant...';

        const csrfResponse = await fetch(`${API_URL}/admin/api/csrf`, {
            credentials: 'include'
        });

        if (!csrfResponse.ok) {
            throw new Error('Unable to start secure session. Please try again.');
        }

        const csrfData = await csrfResponse.json();

        const formData = new FormData(form);

        formData.delete('mainImage');
        formData.delete('galleryImages');

        formData.append('mainImage', compressedImages.main);

        compressedImages.gallery.forEach(file => {
            formData.append('galleryImages', file);
        });

        formData.append('_csrf', csrfData.csrfToken);

        const response = await fetch(`${API_URL}/admin/api/plants`, {
            method: 'POST',
            credentials: 'include',
            body: formData
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || 'Unable to save plant.');
        }

        message.textContent = 'Plant added successfully!';

        form.reset();

        document.querySelectorAll('.photo-preview').forEach(preview => {
            preview.innerHTML = '';
        });

        cameraTarget = null;

        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 1000);

    } catch (error) {
        message.textContent = error.message;

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Save Plant';
    }
});