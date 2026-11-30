
let allPlants = [];

async function loadPlants() {
    const plantGrid = document.getElementById("plantGrid");

    try {
        const response = await fetch(`${API_URL}/api/plants`);

        if (!response.ok) {
            throw new Error("Unable to load plants.");
        }

        allPlants = await response.json();

        displayPlants(allPlants);
        loadCategories();

    } catch (error) {
        console.error(error);
        plantGrid.innerHTML = "<p>Unable to load plants. Please try again later.</p>";
    }
}

function displayPlants(plants) {
    const plantGrid = document.getElementById("plantGrid");
    const noResults = document.getElementById("publicNoResults");

    plantGrid.innerHTML = "";

    if (plants.length === 0) {
        noResults.style.display = "block";
        return;
    }

    noResults.style.display = "none";

    plants.forEach(plant => {
        const card = document.createElement("a");

        card.href = `plant-details.html?id=${encodeURIComponent(plant.id)}`;
        card.className = "plant-detail-link public-plant-item";

        const image = plant.image_url
            ? `<img src="${escapeHTML(plant.image_url)}" alt="${escapeHTML(plant.name)}">`
            : `<div class="no-image">🌱</div>`;

        card.innerHTML = `
            <div class="plant-card">
                ${image}
                <div class="plant-info">
                    <h3>${escapeHTML(plant.name)}</h3>
                    <p>${escapeHTML(plant.category || "Garden Plant")}</p>
                    <br>
                    <span class="price-label">Starting from</span>
                    <h3 class="price">₱${Number(plant.price).toFixed(2)}</h3>
                    <p class="price-note">Price may vary depending on size.</p>
                    <br>
                    ${
                        plant.availability === 'available'
                            ? `<span class="available">Available</span>`
                            : `<span class="unavailable">Out of Stock</span>`
                    }
                </div>
            </div>
        `;

        plantGrid.appendChild(card);
    });
}

function loadCategories() {
    const categorySelect = document.getElementById("publicCategory");

    const categories = [...new Set(
        allPlants.map(plant => plant.category).filter(Boolean)
    )];

    categorySelect.innerHTML = '<option value="">All Categories</option>';

    categories.forEach(category => {
        const option = document.createElement("option");
        option.value = category.toLowerCase();
        option.textContent = category;
        categorySelect.appendChild(option);
    });
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

document.addEventListener("DOMContentLoaded", loadPlants);
