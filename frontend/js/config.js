// const API_URL = "https://dgardener-backend.onrender.com";
// const API_URL = "http://localhost:3000";

const API_URL = window.location.hostname === "localhost"
    ? "http://localhost:3000"
    : "https://dgardener-backend.onrender.com";