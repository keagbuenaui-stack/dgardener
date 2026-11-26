
const editPlantForm = document.getElementById('editPlantForm');
const formMessage = document.getElementById('formMessage');
const saveChangesBtn = document.getElementById('saveChangesBtn');

const params = new URLSearchParams(window.location.search);
const plantId = params.get('id');

const mainPhoto = document.getElementById('currentMainPhoto');
const galleryContainer = document.getElementById('currentGallery');

function showMessage(message, isError = true) {
    formMessage.textContent = message;
    formMessage.style.color = isError ? 'red' : 'green';
}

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
        document.getElementById('stock').value = plant.stock ?? 0;
        document.getElementById('description').value = plant.description || '';

        if (plant.image_url) {
            mainPhoto.src = plant.image_url;
            mainPhoto.style.display = 'block';
        } else {
            mainPhoto.style.display = 'none';
        }

        galleryContainer.innerHTML = '';

        (plant.gallery_urls || []).forEach(url => {
            const image = document.createElement('img');
            image.src = url;
            image.alt = 'Current plant photo';
            image.style.width = '100px';
            image.style.height = '100px';
            image.style.objectFit = 'cover';

            galleryContainer.appendChild(image);
        });

    } catch (error) {
        showMessage(error.message);
    }
}

editPlantForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    saveChangesBtn.disabled = true;
    showMessage('Saving changes...', false);

    try {
        const csrfResponse = await fetch(
            `${API_URL}/admin/api/csrf`,
            { credentials: 'include' }
        );

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok || !csrfData.csrfToken) {
            throw new Error(csrfData.error || 'Unable to get security token.');
        }

        const formData = new FormData(editPlantForm);
        formData.append('_csrf', csrfData.csrfToken);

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

        showMessage('Plant updated successfully!', false);

        setTimeout(() => {
            window.location.href = 'dashboard.html';
        }, 1000);

    } catch (error) {
        showMessage(error.message);
    } finally {
        saveChangesBtn.disabled = false;
    }
});

loadPlant();
