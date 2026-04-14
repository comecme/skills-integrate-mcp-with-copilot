document.addEventListener("DOMContentLoaded", () => {
  const activitiesList = document.getElementById("activities-list");
  const activitySelect = document.getElementById("activity");
  const signupForm = document.getElementById("signup-form");
  const messageDiv = document.getElementById("message");
  const adminStatus = document.getElementById("admin-status");
  const accountButton = document.getElementById("account-button");
  const accountLabel = document.getElementById("account-label");
  const logoutButton = document.getElementById("logout-button");
  const loginModal = document.getElementById("login-modal");
  const closeLoginModalButton = document.getElementById("close-login-modal");
  const loginForm = document.getElementById("login-form");

  let teacherToken = window.localStorage.getItem("teacherToken");
  let teacherUsername = null;

  function showMessage(text, type) {
    messageDiv.textContent = text;
    messageDiv.className = type;
    messageDiv.classList.remove("hidden");

    window.setTimeout(() => {
      messageDiv.classList.add("hidden");
    }, 5000);
  }

  function setAdminState(authenticated, username = null) {
    teacherUsername = authenticated ? username : null;
    accountLabel.textContent = authenticated
      ? `Signed in: ${username}`
      : "Teacher login";
    logoutButton.classList.toggle("hidden", !authenticated);

    signupForm.querySelectorAll("input, select, button").forEach((element) => {
      element.disabled = !authenticated;
    });

    adminStatus.textContent = authenticated
      ? `${username} can register and unregister students.`
      : "Teacher login is required to register or unregister students.";
    adminStatus.className = authenticated ? "success-banner" : "info-banner";
  }

  function openLoginModal() {
    loginModal.classList.remove("hidden");
  }

  function closeLoginModal() {
    loginModal.classList.add("hidden");
    loginForm.reset();
  }

  async function refreshSession() {
    const headers = teacherToken
      ? { "X-Teacher-Token": teacherToken }
      : {};

    const response = await fetch("/auth/session", { headers });
    const session = await response.json();

    if (!session.authenticated) {
      teacherToken = null;
      teacherUsername = null;
      window.localStorage.removeItem("teacherToken");
      setAdminState(false);
      return;
    }

    setAdminState(true, session.username);
  }

  // Function to fetch activities from API
  async function fetchActivities() {
    try {
      const response = await fetch("/activities");
      const activities = await response.json();

      // Clear loading message
      activitiesList.innerHTML = "";
      activitySelect.innerHTML = '<option value="">-- Select an activity --</option>';

      // Populate activities list
      Object.entries(activities).forEach(([name, details]) => {
        const activityCard = document.createElement("div");
        activityCard.className = "activity-card";

        const spotsLeft =
          details.max_participants - details.participants.length;

        // Create participants HTML with delete icons instead of bullet points
        const participantsHTML =
          details.participants.length > 0
            ? `<div class="participants-section">
              <h5>Participants:</h5>
              <ul class="participants-list">
                ${details.participants
                  .map(
                    (email) =>
                      `<li><span class="participant-email">${email}</span>${
                        teacherUsername
                          ? `<button class="delete-btn" data-activity="${name}" data-email="${email}">Remove</button>`
                          : ""
                      }</li>`
                  )
                  .join("")}
              </ul>
            </div>`
            : `<p><em>No participants yet</em></p>`;

        activityCard.innerHTML = `
          <h4>${name}</h4>
          <p>${details.description}</p>
          <p><strong>Schedule:</strong> ${details.schedule}</p>
          <p><strong>Availability:</strong> ${spotsLeft} spots left</p>
          <div class="participants-container">
            ${participantsHTML}
          </div>
        `;

        activitiesList.appendChild(activityCard);

        // Add option to select dropdown
        const option = document.createElement("option");
        option.value = name;
        option.textContent = name;
        activitySelect.appendChild(option);
      });

      // Add event listeners to delete buttons
      document.querySelectorAll(".delete-btn").forEach((button) => {
        button.addEventListener("click", handleUnregister);
      });
    } catch (error) {
      activitiesList.innerHTML =
        "<p>Failed to load activities. Please try again later.</p>";
      console.error("Error fetching activities:", error);
    }
  }

  // Handle unregister functionality
  async function handleUnregister(event) {
    const button = event.target;
    const activity = button.getAttribute("data-activity");
    const email = button.getAttribute("data-email");

    if (!teacherToken) {
      showMessage("Teacher login is required before removing a student.", "error");
      openLoginModal();
      return;
    }

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/unregister?email=${encodeURIComponent(email)}`,
        {
          method: "DELETE",
          headers: {
            "X-Teacher-Token": teacherToken,
          },
        }
      );

      const result = await response.json();

      if (response.ok) {
        showMessage(result.message, "success");

        // Refresh activities list to show updated participants
        fetchActivities();
      } else {
        if (response.status === 401) {
          teacherToken = null;
          window.localStorage.removeItem("teacherToken");
          setAdminState(false);
        }
        showMessage(result.detail || "An error occurred", "error");
      }
    } catch (error) {
      showMessage("Failed to unregister. Please try again.", "error");
      console.error("Error unregistering:", error);
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = document.getElementById("username").value.trim();
    const password = document.getElementById("password").value;

    try {
      const response = await fetch("/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const result = await response.json();
      if (!response.ok) {
        showMessage(result.detail || "Sign in failed.", "error");
        return;
      }

      teacherToken = result.token;
      window.localStorage.setItem("teacherToken", teacherToken);
      setAdminState(true, result.username);
      closeLoginModal();
      showMessage(result.message, "success");
      fetchActivities();
    } catch (error) {
      showMessage("Failed to sign in. Please try again.", "error");
      console.error("Error signing in:", error);
    }
  });

  logoutButton.addEventListener("click", async () => {
    try {
      await fetch("/auth/logout", {
        method: "POST",
        headers: teacherToken
          ? { "X-Teacher-Token": teacherToken }
          : {},
      });
    } catch (error) {
      console.error("Error signing out:", error);
    }

    teacherToken = null;
    window.localStorage.removeItem("teacherToken");
    setAdminState(false);
    fetchActivities();
    showMessage("Signed out", "success");
  });

  accountButton.addEventListener("click", () => {
    if (!teacherUsername) {
      openLoginModal();
    }
  });

  closeLoginModalButton.addEventListener("click", closeLoginModal);

  loginModal.addEventListener("click", (event) => {
    if (event.target === loginModal) {
      closeLoginModal();
    }
  });

  // Handle form submission
  signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value;
    const activity = document.getElementById("activity").value;

    if (!teacherToken) {
      showMessage("Teacher login is required before registering a student.", "error");
      openLoginModal();
      return;
    }

    try {
      const response = await fetch(
        `/activities/${encodeURIComponent(
          activity
        )}/signup?email=${encodeURIComponent(email)}`,
        {
          method: "POST",
          headers: {
            "X-Teacher-Token": teacherToken,
          },
        }
      );

      const result = await response.json();

      if (response.ok) {
        showMessage(result.message, "success");
        signupForm.reset();

        // Refresh activities list to show updated participants
        fetchActivities();
      } else {
        if (response.status === 401) {
          teacherToken = null;
          window.localStorage.removeItem("teacherToken");
          setAdminState(false);
        }
        showMessage(result.detail || "An error occurred", "error");
      }
    } catch (error) {
      showMessage("Failed to sign up. Please try again.", "error");
      console.error("Error signing up:", error);
    }
  });

  // Initialize app
  setAdminState(false);
  refreshSession().finally(fetchActivities);
});
