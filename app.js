
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithCustomToken,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  runTransaction,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const C = window.ADRIX_CONFIG || {};
const firebaseConfig = C.firebase || {};

let app, auth, db;
let me = null;
let profile = null;
let isAdmin = false;
let isSignup = false;
let selected = null;

const $ = id => document.getElementById(id);

const safe = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
}[c]));

function modal(id, on = true) {
  const el = $(id);
  if (el) el.classList.toggle("hidden", !on);
}

function note(id, message) {
  const el = $(id);
  if (el) el.textContent = message;
}

function ready() {
  return !!(auth && db);
}

function updateHeaderAuth() {
  const loggedIn = !!me;
  $("loginOpen")?.classList.toggle("hidden", loggedIn);
  $("signupOpen")?.classList.toggle("hidden", loggedIn);
  $("profileLink")?.classList.toggle("hidden", !loggedIn);
  $("headerLogout")?.classList.toggle("hidden", !loggedIn);
}

function authForm(signup) {
  isSignup = signup;

  $("authTitle").textContent = signup
    ? "Create your account"
    : "Welcome back";

  $("signupFields").classList.toggle("hidden", !signup);
  $("loginFields").classList.toggle("hidden", signup);

  $("authSubmit").textContent = signup
    ? "CREATE ACCOUNT"
    : "LOGIN";

  $("switchAuth").textContent = signup
    ? "Already registered? Login"
    : "Create an account";

  note("authNotice", "");
  modal("authModal");
}

async function loadProfile() {
  const snap = await getDoc(doc(db, "profiles", me.uid));
  profile = snap.exists() ? snap.data() : null;

  const token = await me.getIdTokenResult(true);
  isAdmin = token.claims.admin === true;
}

async function loadTournaments() {
  if (!ready()) return;

  const grid = $("tournamentGrid");

  try {
    const q = query(
      collection(db, "tournaments"),
      where("published", "==", true),
      orderBy("starts_at", "asc")
    );

    const snap = await getDocs(q);

    const list = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    grid.innerHTML = list.length
      ? list.map(t => `
        <article class="tour">
          <div>
            <span class="pill">${safe(t.mode || "SQUAD")}</span>
            <span class="pill ${Number(t.entry_fee) ? "gold" : ""}">
              ${Number(t.entry_fee) ? "₹" + Number(t.entry_fee) : "FREE"}
            </span>
          </div>

          <h3>${safe(t.title)}</h3>
          <p>${safe(t.description || "Official ADRIX ESPORTS tournament.")}</p>

          <div class="meta">
            <div>
              <small>STARTS</small>
              <b>${t.starts_at ? safe(new Date(t.starts_at).toLocaleString()) : "TBA"}</b>
            </div>
            <div>
              <small>PRIZE POOL</small>
              <b>${safe(t.prize_pool || "TBA")}</b>
            </div>
            <div>
              <small>MAP</small>
              <b>${safe(t.map_name || "Bermuda")}</b>
            </div>
            <div>
              <small>SLOTS</small>
              <b>${safe(t.slots || "TBA")}</b>
            </div>
          </div>

          <button class="btn primary" data-apply="${safe(t.id)}">
            JOIN TOURNAMENT ↗
          </button>
        </article>
      `).join("")
      : '<p class="empty">No tournaments published yet.</p>';

    document.querySelectorAll("[data-apply]").forEach(button => {
      button.onclick = () => {
        const tournament = list.find(t => t.id === button.dataset.apply);
        if (tournament) apply(tournament);
      };
    });

  } catch (error) {
    grid.innerHTML = `<p class="empty">${safe(error.message)}</p>`;
  }
}

async function loadLeaderboard() {
  if (!ready()) return;

  try {
    const q = query(
      collection(db, "results"),
      orderBy("points", "desc"),
      limit(20)
    );

    const snap = await getDocs(q);

    $("leaderboardBody").innerHTML = snap.empty
      ? '<tr><td colspan="4">No results published yet.</td></tr>'
      : snap.docs.map((d, i) => {
          const x = d.data();
          return `
            <tr>
              <td>#${i + 1}</td>
              <td>${safe(x.player_name || "Player")}</td>
              <td>${safe(x.username || "—")}</td>
              <td>${safe(x.points || 0)}</td>
            </tr>
          `;
        }).join("");

  } catch (error) {
    console.error("Leaderboard:", error);
  }
}

async function account() {
  const panel = $("accountPanel");

  if (!me) {
    panel.innerHTML = `
      <h3>Welcome to ADRIX</h3>
      <p>Log in to view your applications and tournament status.</p>
      <button class="btn primary" id="accountLogin">LOGIN</button>
    `;
    return;
  }

  try {
    const q = query(
      collection(db, "applications"),
      where("user_id", "==", me.uid),
      orderBy("created_at", "desc")
    );

    const snap = await getDocs(q);

    const applications = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    panel.innerHTML = `
      <h3>Welcome, ${safe(profile?.username || me.email)}</h3>
      <p>${safe(me.email)} · ${isAdmin ? "ADMIN" : "PLAYER"}</p>

      ${isAdmin
        ? '<button class="btn primary" id="adminOpen">ADMIN CONSOLE</button><div id="adminPanel"></div>'
        : ""}

      <div>
        ${applications.map(a => `
          <p>
            <b>${safe(a.squad_name)}</b>
            · ${safe(a.tournament_title || "Tournament")}
            — <b>${safe(a.status)}</b>
            / ${safe(a.payment_status)}
          </p>
        `).join("") || "<p>No applications yet.</p>"}
      </div>

      <button class="btn outline" id="logout">LOG OUT</button>
    `;

    $("logout").onclick = async () => {
      await signOut(auth);
    };

    if (isAdmin) {
      $("adminOpen").onclick = admin;
    }

  } catch (error) {
    panel.innerHTML = `<p>${safe(error.message)}</p>`;
  }
}

function apply(tournament) {
  if (!me) {
    authForm(false);
    note("authNotice", "Please log in before joining a tournament.");
    return;
  }

  selected = tournament;

  $("applyInfo").textContent =
    `${tournament.title} · ${
      Number(tournament.entry_fee)
        ? "₹" + tournament.entry_fee
        : "FREE"
    } · Admin approval required.`;

  $("paymentFields").classList.toggle(
    "hidden",
    !Number(tournament.entry_fee)
  );

  $("upiDisplay").textContent = C.upiId || "UPI ID not configured";

  $("squadName").value = "";
  $("paymentRef").value = "";

  note("applyNotice", "");
  modal("applyModal");
}

async function admin() {
  if (!isAdmin) {
    alert("Admin permission required.");
    return;
  }

  const root = $("adminPanel");

  root.innerHTML = `
    <h3>Create tournament</h3>

    <form id="newTour">
      <label>Tournament title<input id="tt" required></label>
      <label>Description<input id="td"></label>

      <label>Mode
        <select id="tm">
          <option>SQUAD</option>
          <option>DUO</option>
          <option>SOLO</option>
        </select>
      </label>

      <label>Entry fee (₹; 0 = free)
        <input id="tf" type="number" min="0" value="0">
      </label>

      <label>Prize pool<input id="tp"></label>
      <label>Map<input id="tmap" value="Bermuda"></label>
      <label>Slots<input id="ts" type="number" value="48"></label>

      <label>Start time
        <input id="tdate" type="datetime-local">
      </label>

      <button class="btn primary">PUBLISH TOURNAMENT</button>
    </form>

    <h3>Pending applications</h3>
    <div id="pending">Loading...</div>
  `;

  $("newTour").onsubmit = async e => {
    e.preventDefault();

    try {
      await addDoc(collection(db, "tournaments"), {
        title: $("tt").value.trim(),
        description: $("td").value.trim(),
        mode: $("tm").value,
        entry_fee: Number($("tf").value),
        prize_pool: $("tp").value.trim(),
        map_name: $("tmap").value.trim(),
        slots: Number($("ts").value),
        starts_at: $("tdate").value
          ? new Date($("tdate").value).toISOString()
          : null,
        published: true,
        created_by: me.uid,
        created_at: serverTimestamp()
      });

      alert("Tournament published!");
      loadTournaments();

    } catch (error) {
      alert(error.message);
    }
  };

  try {
    const q = query(
      collection(db, "applications"),
      where("status", "==", "pending")
    );

    const snap = await getDocs(q);

    $("pending").innerHTML = snap.empty
      ? "No pending entries."
      : snap.docs.map(d => {
          const a = d.data();

          return `
            <article class="tour">
              <b>${safe(a.squad_name)}</b>
              <p>
                ${safe(a.username || "Player")}
                · ${safe(a.tournament_title || "Tournament")}
                · ${safe(a.payment_status)}
                · UTR: ${safe(a.payment_ref || "—")}
              </p>
              <button class="btn primary" data-ok="${d.id}">APPROVE</button>
              <button class="btn outline" data-no="${d.id}">REJECT</button>
            </article>
          `;
        }).join("");

    document.querySelectorAll("[data-ok]").forEach(b => {
      b.onclick = () => decision(b.dataset.ok, "approved");
    });

    document.querySelectorAll("[data-no]").forEach(b => {
      b.onclick = () => decision(b.dataset.no, "rejected");
    });

  } catch (error) {
    $("pending").textContent = error.message;
  }
}

async function decision(id, status) {
  if (!isAdmin) return alert("Admin permission required.");

  try {
    const ref = doc(db, "applications", id);
    const snap = await getDoc(ref);

    if (!snap.exists()) throw new Error("Application not found.");

    const current = snap.data();

    await setDoc(ref, {
      status,
      payment_status: status === "approved"
        ? current.payment_status
        : "rejected",
      reviewed_at: serverTimestamp()
    }, { merge: true });

    alert("Application updated.");
    await admin();
    await account();

  } catch (error) {
    alert(error.message);
  }
}

async function start() {
  $("year").textContent = new Date().getFullYear();

  if (!firebaseConfig.apiKey ||
      !firebaseConfig.projectId ||
      String(firebaseConfig.apiKey).startsWith("PASTE_")) {
    $("tournamentGrid").innerHTML =
      '<p class="empty">Firebase configuration is missing in config.js.</p>';
    return;
  }

  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);

    await loadTournaments();
    await loadLeaderboard();

    onAuthStateChanged(auth, async user => {
      me = user;
      profile = null;
      isAdmin = false;
      updateHeaderAuth();

      if (me) {
        try {
          await loadProfile();
        } catch (error) {
          console.error("Profile loading:", error);
        }
      }

      await account();
    });

  } catch (error) {
    console.error(error);
    $("tournamentGrid").innerHTML =
      `<p class="empty">${safe(error.message)}</p>`;
  }
}

window.openAdrixAuth = authForm;

document.addEventListener("click", e => {
  const button = e.target.closest("#loginOpen,#signupOpen,#accountLogin");

  if (!button) return;

  e.preventDefault();
  authForm(button.id === "signupOpen");
});

$("switchAuth").onclick = () => authForm(!isSignup);

$("headerLogout").onclick = async () => {
  try {
    await signOut(auth);
    window.location.hash = "home";
  } catch (error) {
    alert(error.message || "Could not log out.");
  }
};

$("menuBtn").onclick = () => {
  $("nav").classList.toggle("open");
};

$("refreshBtn").onclick = loadTournaments;

$("forgotBtn").onclick = () => {
  modal("authModal", false);
  modal("resetModal");
};

document.querySelectorAll("[data-close]").forEach(button => {
  button.onclick = () => {
    modal("authModal", false);
    modal("applyModal", false);
    modal("resetModal", false);
  };
});

$("authForm").onsubmit = async e => {
  e.preventDefault();

  if (!ready()) return note("authNotice", "Firebase is not ready.");

  try {
    if (isSignup) {
      const email = $("authEmail").value.trim();
      const username = $("authUsername").value.trim();
      const password = $("authPassword").value;

      if (password !== $("confirmPassword").value) {
        return note("authNotice", "Passwords do not match.");
      }

      if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
        return note("authNotice", "Username must be 3–24 letters, numbers or underscores.");
      }

      const usernameKey = username.toLowerCase();

      const credential = await createUserWithEmailAndPassword(
        auth,
        email,
        password
      );

      try {
        await runTransaction(db, async transaction => {
          const usernameRef = doc(db, "usernames", usernameKey);
          const usernameSnap = await transaction.get(usernameRef);

          if (usernameSnap.exists()) {
            throw new Error("Username is already taken.");
          }

          transaction.set(usernameRef, { uid: credential.user.uid });

          transaction.set(
            doc(db, "profiles", credential.user.uid),
            {
              username,
              email,
              created_at: serverTimestamp()
            }
          );
        });

      } catch (error) {
        await credential.user.delete();
        throw error;
      }

      note("authNotice", "Account created successfully. You can now log in.");

    } else {
      const identity = $("loginIdentity").value.trim();
      const password = $("loginPassword").value;

      if (!identity || !password) {
        return note("authNotice", "Enter your username/email and password.");
      }

      if (identity.includes("@")) {
        await signInWithEmailAndPassword(auth, identity, password);
      } else {
        const response = await fetch("/api/login", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            username: identity,
            password
          })
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok || !result.customToken) {
          throw new Error(result.error || "Invalid username or password.");
        }

        await signInWithCustomToken(auth, result.customToken);
      }

      modal("authModal", false);
    }

  } catch (error) {
    console.error("Authentication error:", error);
    note("authNotice", error.message || "Authentication failed.");
  }
};

$("resetForm").onsubmit = async e => {
  e.preventDefault();

  try {
    await sendPasswordResetEmail(
      auth,
      $("resetEmail").value.trim()
    );

    note(
      "resetNotice",
      "If this email is registered, a password reset link has been sent."
    );

  } catch (error) {
    note("resetNotice", error.message);
  }
};

$("applyForm").onsubmit = async e => {
  e.preventDefault();

  if (!me || !selected) return;

  const fee = Number(selected.entry_fee);
  const ref = $("paymentRef").value.trim();
  const squad = $("squadName").value.trim();

  if (!squad) return note("applyNotice", "Enter your squad name.");

  if (fee && !ref) {
    return note("applyNotice", "Enter your UPI transaction reference.");
  }

  try {
    await addDoc(collection(db, "applications"), {
      tournament_id: selected.id,
      tournament_title: selected.title,
      user_id: me.uid,
      username: profile?.username || "",
      squad_name: squad,
      payment_ref: fee ? ref : null,
      payment_status: fee ? "submitted" : "not_required",
      status: "pending",
      created_at: serverTimestamp()
    });

    modal("applyModal", false);
    await account();

    alert("Squad entry submitted. Await admin approval.");

  } catch (error) {
    note("applyNotice", error.message);
  }
};

$("copyUpi").onclick = () => {
  if (C.upiId) {
    navigator.clipboard?.writeText(C.upiId);
  }
};

start();
