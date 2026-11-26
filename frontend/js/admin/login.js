
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const loginButton = document.getElementById("loginButton");

loginForm.addEventListener("submit", async event => {
    event.preventDefault();

    loginError.hidden = true;
    loginButton.disabled = true;
    loginButton.textContent = "Logging in...";

    try {
        // Get a CSRF token first
        const csrfResponse = await fetch(
            `${API_URL}/admin/api/csrf`,
            { credentials: "include" }
        );

        const csrfData = await csrfResponse.json();

        if (!csrfResponse.ok) {
            throw new Error(csrfData.error || "Unable to start login.");
        }

        // Send login information
        const response = await fetch(`${API_URL}/admin/api/login`, {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: document.getElementById("email").value,
                password: document.getElementById("password").value,
                _csrf: csrfData.csrfToken
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Invalid email or password.");
        }

        window.location.href = "dashboard.html";

    } catch (error) {
        loginError.textContent = error.message;
        loginError.hidden = false;

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Login";
    }
});
