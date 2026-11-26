
const form = document.getElementById('addPlantForm');
const message = document.getElementById('formMessage');
const saveButton = document.getElementById('savePlantBtn');

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    message.textContent = '';
    saveButton.disabled = true;
    saveButton.textContent = 'Saving...';

    try {
        const csrfResponse = await fetch(`${API_URL}/admin/api/csrf`, {
            credentials: 'include'
        });

        if (!csrfResponse.ok) {
            throw new Error('Unable to start secure session. Please try again.');
        }

        const csrfData = await csrfResponse.json();

        const formData = new FormData(form);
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
