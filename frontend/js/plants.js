
let allPlants = [];

const INITIAL_PLANT_LIMIT = 8;
let showingAllPlants = false;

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
    const showAllButton = document.getElementById("showAllPlants");

    plantGrid.innerHTML = "";

    if (plants.length === 0) {
        noResults.style.display = "block";
        showAllButton.style.display = "none";
        return;
    }

    noResults.style.display = "none";

    const visiblePlants = showingAllPlants
        ? plants
        : plants.slice(0, INITIAL_PLANT_LIMIT);

    visiblePlants.forEach(plant => {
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
                    <h3 class="price">₱${Number(plant.price).toFixed(2)}</h3>
                    ${
                        Number(plant.stock) > 0
                            ? `<span class="available">${Number(plant.stock)} available</span>`
                            : `<span class="unavailable">Out of stock</span>`
                    }
                </div>
            </div>
        `;

        plantGrid.appendChild(card);
    });

    showAllButton.style.display =
        plants.length > INITIAL_PLANT_LIMIT ? "inline-flex" : "none";

    showAllButton.innerHTML = showingAllPlants
        ? `Show Less <span>↑</span>`
        : `Show All Plants <span>↓</span>`;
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

// PAGE INITIALIZATION
document.addEventListener("DOMContentLoaded", () => {

    const showAllButton = document.getElementById("showAllPlants");

    showAllButton.addEventListener("click", () => {
        showingAllPlants = !showingAllPlants;

        displayPlants(allPlants);

        if (!showingAllPlants) {
            document.getElementById("plantGrid").scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }
    });

    loadPlants();
});
