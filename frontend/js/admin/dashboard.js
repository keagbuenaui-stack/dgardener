// dashboard.js
document.addEventListener('DOMContentLoaded', () => {
    const inventoryBody = document.getElementById('inventoryBody');
    const searchInput = document.getElementById('plantSearch');
    const categoryFilter = document.getElementById('categoryFilter');
    const availabilityFilter = document.getElementById('stockFilter');
    const sortFilter = document.getElementById('sortFilter');

    const loadingMessage = document.getElementById('loadingMessage');
    const dashboardError = document.getElementById('dashboardError');
    const emptyInventory = document.getElementById('emptyInventory');
    const noSearchResults = document.getElementById('noSearchResults');

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => {
            const entities = {
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            };

            return entities[character];
        });
    }

    let plants = [];

    async function getCsrfToken() {
        const response = await fetch(`${API_URL}/admin/api/csrf`, {
            credentials: 'include'
        });

        const data = await response.json();

        if (!response.ok || !data.csrfToken) {
            throw new Error(data.error || 'Unable to get security token.');
        }

        return data.csrfToken;
    }

    // LOAD RECENT ACTIVITY
    async function loadRecentActivity() {
        const activityList = document.getElementById('activityList');
        const toggleButton = document.getElementById('toggleActivityBtn');

        if (!activityList) return;

        try {
            const response = await fetch(`${API_URL}/admin/api/activity`, {
                credentials: 'include'
            });

            if (response.status === 401) {
                window.location.href = 'login.html';
                return;
            }

            if (!response.ok) {
                throw new Error('Unable to load recent activity.');
            }

            const data = await response.json();
            const activities = data.activities || [];

            activityList.replaceChildren();

            if (activities.length === 0) {
                activityList.innerHTML = `
                    <p class="activity-empty">No recent activity yet.</p>
                `;

                if (toggleButton) {
                    toggleButton.hidden = true;
                }

                return;
            }

            const actionLabels = {
                plant_added: 'Plant Added',
                plant_updated: 'Plant Updated',
                plant_deleted: 'Plant Deleted',
                availability_changed: 'Availability Changed'
            };

            const actionIcons = {
                plant_added: '＋',
                plant_updated: '✎',
                plant_deleted: '−',
                availability_changed: '↻'
            };

            activities.forEach((activity, index) => {
                const item = document.createElement('div');
                item.className = 'activity-item';

                // Hide activities after the first three
                if (index >= 3) {
                    item.classList.add('activity-hidden');
                }

                const iconElement = document.createElement('div');
                iconElement.className = `activity-icon ${activity.action}`;
                iconElement.textContent = actionIcons[activity.action] || '•';

                const content = document.createElement('div');
                content.className = 'activity-content';

                const heading = document.createElement('h3');
                heading.textContent =
                    actionLabels[activity.action] || 'Inventory Activity';

                const plantName = document.createElement('strong');
                plantName.textContent = activity.plant_name || 'Unknown Plant';

                const details = document.createElement('p');
                details.textContent = activity.details || '';

                const time = document.createElement('span');
                time.className = 'activity-time';

                const date = new Date(activity.created_at);

                time.textContent = isNaN(date.getTime())
                    ? 'Unknown date'
                    : date.toLocaleString('en-PH', {
                        dateStyle: 'medium',
                        timeStyle: 'short'
                    });

                content.append(
                    heading,
                    plantName,
                    details,
                    time
                );

                item.append(iconElement, content);
                activityList.appendChild(item);
            });

            // SHOW ALL / SHOW LESS BUTTON
            if (toggleButton) {
                toggleButton.hidden = activities.length <= 3;
                toggleButton.textContent = 'Show All Activities';

                toggleButton.onclick = () => {
                    const isExpanded =
                        toggleButton.textContent === 'Show Less';

                    activityList
                        .querySelectorAll('.activity-hidden')
                        .forEach(item => {
                            item.style.display = isExpanded ? 'none' : 'flex';
                        });

                    toggleButton.textContent = isExpanded
                        ? 'Show All Activities'
                        : 'Show Less';
                };
            }

        } catch (error) {
            console.error('Recent activity error:', error);

            activityList.innerHTML = `
                <p class="activity-error">
                    Unable to load recent activity.
                </p>
            `;

            if (toggleButton) {
                toggleButton.hidden = true;
            }
        }
    }

    // LOAD DASHBOARD
    async function loadDashboard() {
        try {
            const response = await fetch(`${API_URL}/admin/api/dashboard`, {
                credentials: 'include'
            });

            if (response.status === 401) {
                window.location.href = 'login.html';
                return;
            }

            if (!response.ok) {
                throw new Error('Unable to load dashboard.');
            }

            const data = await response.json();

            document.getElementById('adminEmail').textContent =
                data.admin.email;

            plants = data.plants || [];

            updateStatistics();
            loadCategories();
            renderCategoryOverview();
            displayPlants();

            await loadRecentActivity();

            loadingMessage.style.display = 'none';
            dashboardError.style.display = 'none';

            emptyInventory.style.display =
                plants.length === 0 ? 'block' : 'none';

        } catch (error) {
            console.error('Dashboard loading error:', error);
            loadingMessage.style.display = 'none';
            dashboardError.style.display = 'block';
        }
    }

    // UPDATE DASHBOARD STATISTICS
    function updateStatistics() {
        const totalProducts = plants.length;

        const availablePlants = plants.filter(
            plant => plant.availability === 'available'
        ).length;

        const outOfStock = plants.filter(
            plant => plant.availability === 'out_of_stock'
        ).length;

        document.getElementById('totalProducts').textContent =
            totalProducts;

        document.getElementById('availablePlants').textContent =
            availablePlants;

        document.getElementById('outOfStock').textContent =
            outOfStock;

        emptyInventory.style.display =
            plants.length === 0 ? 'block' : 'none';
    }

    // LOAD CATEGORY FILTER
    function loadCategories() {
        const selectedCategory = categoryFilter.value;

        categoryFilter.replaceChildren();

        const defaultOption = document.createElement('option');
        defaultOption.value = '';
        defaultOption.textContent = 'All Categories';
        categoryFilter.appendChild(defaultOption);

        const categories = [
            ...new Set(
                plants
                    .map(plant => (plant.category || '').trim())
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));

        categories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.toLowerCase();
            option.textContent = category;
            categoryFilter.appendChild(option);
        });

        if ([...categoryFilter.options].some(
            option => option.value === selectedCategory
        )) {
            categoryFilter.value = selectedCategory;
        }
    }

    // RENDER CATEGORY OVERVIEW
    function renderCategoryOverview() {
        const container = document.getElementById('categoryOverview');

        if (!container) return;

        if (plants.length === 0) {
            container.innerHTML = `
                <p class="category-empty">No plants available yet.</p>
            `;
            return;
        }

        const categoryCounts = {};

        plants.forEach(plant => {
            const category = plant.category?.trim() || 'Uncategorized';

            categoryCounts[category] =
                (categoryCounts[category] || 0) + 1;
        });

        const categories = Object.entries(categoryCounts)
            .sort((a, b) => b[1] - a[1]);

        container.innerHTML = categories.map(([category, count]) => {
            const percentage = (count / plants.length) * 100;

            return `
                <div class="category-card">
                    <div class="category-info">
                        <h3>${escapeHTML(category)}</h3>
                        <span>${count} ${count === 1 ? 'plant' : 'plants'}</span>
                    </div>

                    <div class="category-progress">
                        <div class="category-progress-fill"
                            style="width: ${percentage}%">
                        </div>
                    </div>

                    <p class="category-percentage">
                        ${percentage.toFixed(1)}% of collection
                    </p>
                </div>
            `;
        }).join('');
    }

    // DISPLAY AND FILTER PLANTS
    function displayPlants() {
        const search = searchInput.value.toLowerCase().trim();
        const category = categoryFilter.value;
        const availability = availabilityFilter.value;
        const sortValue = sortFilter.value;

        let filteredPlants = plants.filter(plant => {
            const name = (plant.name || '').toLowerCase();
            const plantCategory = (plant.category || '').toLowerCase();

            const matchesSearch = name.includes(search);

            const matchesCategory =
                !category || plantCategory === category;

            const matchesAvailability =
                !availability || plant.availability === availability;

            return matchesSearch &&
                matchesCategory &&
                matchesAvailability;
        });

        // SORT PLANTS
        filteredPlants.sort((a, b) => {
            switch (sortValue) {
                case 'name-asc':
                    return (a.name || '').localeCompare(b.name || '');

                case 'name-desc':
                    return (b.name || '').localeCompare(a.name || '');

                case 'price-asc':
                    return Number(a.price) - Number(b.price);

                case 'price-desc':
                    return Number(b.price) - Number(a.price);

                default:
                    return 0;
            }
        });

        inventoryBody.replaceChildren();

        filteredPlants.forEach(plant => {
            inventoryBody.appendChild(createPlantRow(plant));
        });

        noSearchResults.style.display =
            filteredPlants.length === 0 && plants.length > 0
                ? 'block'
                : 'none';
    }

    // CREATE PLANT TABLE ROW
    function createPlantRow(plant) {
        const row = document.createElement('tr');
        row.className = 'inventory-item';

        // PLANT NAME AND IMAGE
        const plantCell = document.createElement('td');
        const plantContainer = document.createElement('div');
        plantContainer.className = 'inventory-plant';

        if (plant.image_url) {
            const image = document.createElement('img');
            image.src = plant.image_url;
            image.alt = plant.name || 'Plant';
            image.loading = 'lazy';
            plantContainer.appendChild(image);
        } else {
            const noImage = document.createElement('div');
            noImage.className = 'inventory-no-image';
            noImage.textContent = 'No Image';
            plantContainer.appendChild(noImage);
        }

        const name = document.createElement('strong');
        name.textContent = plant.name || 'Unnamed Plant';

        plantContainer.appendChild(name);
        plantCell.appendChild(plantContainer);

        // CATEGORY
        const categoryCell = document.createElement('td');
        categoryCell.textContent = plant.category || 'Not Set';

        // PRICE
        const priceCell = document.createElement('td');
        priceCell.textContent = `₱${Number(plant.price).toFixed(2)}`;

        // QUICK AVAILABILITY UPDATE
        const availabilityCell = document.createElement('td');

        const availabilityForm = document.createElement('form');
        availabilityForm.className = 'stock-update-form';

        const availabilitySelect = document.createElement('select');
        availabilitySelect.setAttribute(
            'aria-label',
            `Availability for ${plant.name}`
        );

        const availableOption = document.createElement('option');
        availableOption.value = 'available';
        availableOption.textContent = 'Available';

        const outOfStockOption = document.createElement('option');
        outOfStockOption.value = 'out_of_stock';
        outOfStockOption.textContent = 'Out of Stock';

        availabilitySelect.append(
            availableOption,
            outOfStockOption
        );

        availabilitySelect.value =
            plant.availability || 'available';

        const updateButton = document.createElement('button');
        updateButton.type = 'submit';
        updateButton.textContent = 'Update';

        // Only enable "Update" when the dropdown value actually changes
        const originalAvailability = availabilitySelect.value;
        updateButton.disabled = true;

        availabilitySelect.addEventListener('change', () => {
            updateButton.disabled =
                availabilitySelect.value === originalAvailability;
        });

        availabilityForm.append(
            availabilitySelect,
            updateButton
        );

        availabilityForm.addEventListener('submit', async event => {
            event.preventDefault();

            const newAvailability = availabilitySelect.value;

            if (!['available', 'out_of_stock'].includes(newAvailability)) {
                alert('Please select a valid availability status.');
                return;
            }

            updateButton.disabled = true;

            try {
                const csrfToken = await getCsrfToken();

                const response = await fetch(
                    `${API_URL}/admin/api/plants/${plant.id}/availability`,
                    {
                        method: 'PATCH',
                        credentials: 'include',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            availability: newAvailability,
                            _csrf: csrfToken
                        })
                    }
                );

                const result = await response.json();

                if (response.status === 401) {
                    window.location.href = 'login.html';
                    return;
                }

                if (!response.ok) {
                    throw new Error(
                        result.error || 'Unable to update availability.'
                    );
                }

                plant.availability = newAvailability;

                updateStatistics();
                displayPlants();
                await loadRecentActivity();

            } catch (error) {
                alert(error.message);
                updateButton.disabled = false;
            }
        });

        availabilityCell.appendChild(availabilityForm);

        // AVAILABILITY BADGE
        const statusCell = document.createElement('td');
        const statusBadge = document.createElement('span');

        statusBadge.className = 'stock-badge';

        if (plant.availability === 'available') {
            statusBadge.classList.add('available');
            statusBadge.textContent = 'Available';
        } else {
            statusBadge.classList.add('out');
            statusBadge.textContent = 'Out of Stock';
        }

        statusCell.appendChild(statusBadge);

        // ACTIONS
        const actionsCell = document.createElement('td');
        const actionsContainer = document.createElement('div');
        actionsContainer.className = 'table-actions';

        const editButton = document.createElement('a');
        editButton.href =
            `edit-plant.html?id=${encodeURIComponent(plant.id)}`;
        editButton.className = 'edit-btn';
        editButton.textContent = 'Edit';

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-btn';
        deleteButton.textContent = 'Delete';

        deleteButton.addEventListener('click', async () => {
            if (!confirm('Are you sure you want to delete this plant?')) {
                return;
            }

            deleteButton.disabled = true;

            try {
                const csrfToken = await getCsrfToken();

                const response = await fetch(
                    `${API_URL}/admin/api/plants/${plant.id}`,
                    {
                        method: 'DELETE',
                        credentials: 'include',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            _csrf: csrfToken
                        })
                    }
                );

                const result = await response.json();

                if (response.status === 401) {
                    window.location.href = 'login.html';
                    return;
                }

                if (!response.ok) {
                    throw new Error(
                        result.error || 'Unable to delete plant.'
                    );
                }

                plants = plants.filter(item => item.id !== plant.id);

                loadCategories();
                renderCategoryOverview();
                updateStatistics();
                displayPlants();
                await loadRecentActivity();

            } catch (error) {
                alert(error.message);
                deleteButton.disabled = false;
            }
        });

        actionsContainer.append(editButton, deleteButton);
        actionsCell.appendChild(actionsContainer);

        // ADD TABLE COLUMNS
        row.append(
            plantCell,
            categoryCell,
            priceCell,
            availabilityCell,
            statusCell,
            actionsCell
        );

        return row;
    }

    // FILTERS AND SORTING
    searchInput.addEventListener('input', displayPlants);
    categoryFilter.addEventListener('change', displayPlants);
    availabilityFilter.addEventListener('change', displayPlants);
    sortFilter.addEventListener('change', displayPlants);

    // LOGOUT
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        try {
            const csrfToken = await getCsrfToken();

            const response = await fetch(`${API_URL}/admin/api/logout`, {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    _csrf: csrfToken
                })
            });

            if (response.status === 401 || response.ok) {
                window.location.href = 'login.html';
            } else {
                alert('Unable to log out. Please try again.');
            }

        } catch (error) {
            console.error('Logout error:', error);
            alert(error.message || 'Something went wrong while logging out.');
        }
    });

    loadDashboard();
});