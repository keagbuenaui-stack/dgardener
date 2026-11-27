
document.addEventListener("DOMContentLoaded", loadPlantDetails);

async function loadPlantDetails() {
    const params = new URLSearchParams(window.location.search);
    const plantId = params.get("id");

    const loadingMessage = document.getElementById("loadingMessage");

    if (!plantId || !/^[1-9]\d*$/.test(plantId)) {
        loadingMessage.textContent = "Plant not found.";
        return;
    }

    try {
        const response = await fetch(
            `${API_URL}/api/plants/${encodeURIComponent(plantId)}`
        );

        if (!response.ok) {
            throw new Error("Plant not found.");
        }

        const plant = await response.json();

        document.title = `${plant.name} | D’Gardener`;

        document.getElementById("breadcrumbName").textContent = plant.name;
        document.getElementById("plantName").textContent = plant.name;
        document.getElementById("plantCategory").textContent =
            plant.category || "Garden Plant";

        document.getElementById("plantPrice").textContent =
            `₱${Number(plant.price).toFixed(2)}`;

        document.getElementById("plantDescription").textContent =
            plant.description || "No description available yet.";

        const stockStatus = document.getElementById("stockStatus");
        const stockMessage = document.getElementById("stockMessage");

        if (Number(plant.stock) > 0) {
            stockStatus.textContent = "Available";
            stockStatus.classList.add("available");
            stockMessage.textContent =
                `${plant.stock} plants currently in stock`;
        } else {
            stockStatus.textContent = "Out of Stock";
            stockStatus.classList.add("unavailable");
            stockMessage.textContent =
                "This plant is currently unavailable.";
        }

        loadPlantImages(plant);
        await loadContactInformation();

        loadingMessage.hidden = true;
        document.getElementById("plantContent").hidden = false;

    } catch (error) {
        console.error(error);
        loadingMessage.textContent =
            "Unable to load plant details. Please try again.";
    }
}

function loadPlantImages(plant) {
    const mainImageContainer =
        document.getElementById("mainImageContainer");

    const thumbnailGallery =
        document.getElementById("thumbnailGallery");

    const images = [
        plant.image_url,
        ...(plant.gallery_urls || [])
    ].filter(Boolean);

    if (images.length === 0) {
        mainImageContainer.textContent = "🌱 No plant photo available";
        return;
    }

    const mainImage = document.createElement("img");
    mainImage.id = "mainPlantImage";
    mainImage.src = images[0];
    mainImage.alt = plant.name;
    mainImageContainer.replaceChildren(mainImage);

    images.forEach((url, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className =
            index === 0 ? "thumbnail active" : "thumbnail";

        const image = document.createElement("img");
        image.src = url;
        image.alt = `Plant photo ${index + 1}`;

        button.appendChild(image);

        button.addEventListener("click", () => {
            mainImage.src = url;

            document.querySelectorAll(".thumbnail").forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");
        });

        thumbnailGallery.appendChild(button);
    });
}

async function loadContactInformation() {
    const container = document.getElementById("contactButtons");

    try {
        const response = await fetch(`${API_URL}/api/site-config`);

        if (!response.ok) {
            throw new Error("Contact information unavailable.");
        }

        const config = await response.json();

        if (config.ownerPhone) {
            const phone = document.createElement("a");
            phone.href = `tel:${config.ownerPhone}`;
            phone.className = "contact-button";
            phone.textContent = "☎ Call Owner";
            container.appendChild(phone);
        }

        if (config.messengerUrl) {
            const messenger = document.createElement("a");

            messenger.href = config.messengerUrl;
            messenger.className = "messenger-button";
            messenger.textContent = "Message on Facebook";

            container.appendChild(messenger);

            const installMessage = document.createElement("p");
            installMessage.className = "messenger-install-message";
            installMessage.textContent = "Don't have Messenger installed?";

            const installLink = document.createElement("a");
            installLink.href = "https://www.messenger.com/download";
            installLink.target = "_blank";
            installLink.rel = "noopener noreferrer";
            installLink.textContent = "Download Messenger";

            installMessage.appendChild(document.createTextNode(" "));
            installMessage.appendChild(installLink);

            container.appendChild(installMessage);
        }

        if (!config.ownerPhone && !config.messengerUrl) {
            container.textContent =
                "Contact information is currently unavailable.";
        }

    } catch (error) {
        console.error(error);
        container.textContent =
            "Contact information is currently unavailable.";
    }
}
