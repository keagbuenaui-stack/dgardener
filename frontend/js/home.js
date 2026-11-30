
const publicSearch = document.getElementById("publicSearch");
const publicCategory = document.getElementById("publicCategory");
const publicStock = document.getElementById("publicStock");

function filterPublicPlants() {
    const search = publicSearch.value.toLowerCase().trim();
    const category = publicCategory.value;
    const stockStatus = publicStock.value;

    const filteredPlants = allPlants.filter(plant => {
        const matchesSearch = plant.name.toLowerCase().includes(search);

        const matchesCategory =
            !category || (plant.category || "").toLowerCase() === category;

        let matchesStock = true;

        if (stockStatus === "available") {
            matchesStock = plant.availability === "available";
        } else if (stockStatus === "out") {
            matchesStock = plant.availability !== "available";
        }

        return matchesSearch && matchesCategory && matchesStock;
    });

    displayPlants(filteredPlants);
}

publicSearch.addEventListener("input", filterPublicPlants);
publicCategory.addEventListener("change", filterPublicPlants);
publicStock.addEventListener("change", filterPublicPlants);

// Hero slideshow
const slides = document.querySelectorAll(".hero-slide");
let currentSlide = 0;

if (slides.length > 1) {
    setInterval(() => {
        const nextSlide = (currentSlide + 1) % slides.length;

        slides[nextSlide].classList.add("active");
        slides[currentSlide].classList.remove("active");

        currentSlide = nextSlide;
    }, 5000);
}
