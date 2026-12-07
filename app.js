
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
  updateDoc,
  deleteDoc,
  addDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  onSnapshot,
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
let chatUnsubscribe = null;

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
  if (!root) return;

  root.innerHTML = '<h3>ADMIN DASHBOARD</h3><p class="muted">Loading secure admin data...</p>';

  try {
    const [tourSnap, appSnap, playerSnap, resultSnap] = await Promise.all([
      getDocs(collection(db, "tournaments")),
      getDocs(collection(db, "applications")),
      getDocs(collection(db, "profiles")),
      getDocs(collection(db, "results"))
    ]);

    const tournaments = tourSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const applications = appSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const players = playerSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const results = resultSnap.docs.map(d => ({ id: d.id, ...d.data() }));
    const pending = applications.filter(a => a.status === "pending");
    const payments = applications.filter(a => a.payment_status === "submitted");

    root.innerHTML =
      '<div class="admin-stats">' +
        '<div class="admin-stat"><b>' + players.length + '</b><small>PLAYERS</small></div>' +
        '<div class="admin-stat"><b>' + tournaments.length + '</b><small>TOURNAMENTS</small></div>' +
        '<div class="admin-stat"><b>' + pending.length + '</b><small>PENDING ENTRIES</small></div>' +
        '<div class="admin-stat"><b>' + payments.length + '</b><small>PAYMENTS TO VERIFY</small></div>' +
      '</div>' +

      '<details class="admin-section" open><summary>CREATE TOURNAMENT</summary>' +
      '<form id="newTour" class="admin-form">' +
        '<label>Tournament title<input id="tt" maxlength="80" required></label>' +
        '<label>Description<input id="td" maxlength="240"></label>' +
        '<label>Mode<select id="tm"><option>SQUAD</option><option>DUO</option><option>SOLO</option></select></label>' +
        '<label>Entry fee (₹; 0 = free)<input id="tf" type="number" min="0" max="100000" value="0" required></label>' +
        '<label>Prize pool<input id="tp" maxlength="80"></label>' +
        '<label>Map<input id="tmap" maxlength="40" value="Bermuda"></label>' +
        '<label>Slots<input id="ts" type="number" min="1" max="1000" value="48" required></label>' +
        '<label>Start time<input id="tdate" type="datetime-local"></label>' +
        '<button class="btn primary" type="submit">PUBLISH TOURNAMENT</button>' +
      '</form></details>' +

      '<details class="admin-section" open><summary>APPLICATIONS & PAYMENT VERIFICATION (' + applications.length + ')</summary>' +
      (applications.length ? applications.map(a =>
        '<article class="admin-item"><div><b>' + safe(a.squad_name || "Squad") + '</b><p>' +
        safe(a.username || "Player") + ' · ' + safe(a.tournament_title || "Tournament") +
        '<br>Status: <b>' + safe(a.status || "pending") + '</b> · Payment: <b>' +
        safe(a.payment_status || "unknown") + '</b><br>UTR: ' + safe(a.payment_ref || "—") +
        '</p></div><div class="admin-actions">' +
        (a.payment_status === "submitted" ? '<button class="btn primary" data-verify-payment="' + safe(a.id) + '">VERIFY PAYMENT</button>' : '') +
        (a.status === "pending" ? '<button class="btn primary" data-approve="' + safe(a.id) + '">APPROVE ENTRY</button><button class="btn outline" data-reject="' + safe(a.id) + '">REJECT</button>' : '') +
        '</div></article>'
      ).join("") : '<p class="empty">No applications submitted yet.</p>') +
      '</details>' +

      '<details class="admin-section"><summary>TOURNAMENT MANAGEMENT (' + tournaments.length + ')</summary>' +
      (tournaments.length ? tournaments.map(t =>
        '<article class="admin-item"><div><b>' + safe(t.title || "Untitled") + '</b><p>' +
        safe(t.mode || "SQUAD") + ' · ₹' + safe(t.entry_fee ?? 0) + ' · ' +
        (t.published ? 'Published' : 'Hidden') + '</p></div><div class="admin-actions">' +
        '<button class="btn outline" data-toggle-tour="' + safe(t.id) + '" data-published="' + String(!!t.published) + '">' +
        (t.published ? 'UNPUBLISH' : 'PUBLISH') + '</button>' +
        '<button class="btn outline" data-delete-tour="' + safe(t.id) + '">DELETE</button>' +
        '</div></article>'
      ).join("") : '<p class="empty">No tournaments created yet.</p>') +
      '</details>' +

      '<details class="admin-section"><summary>PLAYER DIRECTORY (' + players.length + ')</summary>' +
      (players.length ? '<div class="tablewrap"><table><thead><tr><th>USERNAME</th><th>EMAIL</th><th>UID</th></tr></thead><tbody>' +
        players.map(p => '<tr><td>' + safe(p.username || "—") + '</td><td>' + safe(p.email || "—") +
        '</td><td><small>' + safe(p.id) + '</small></td></tr>').join("") +
        '</tbody></table></div>' : '<p class="empty">No player profiles found.</p>') +
      '</details>' +

      '<details class="admin-section"><summary>PUBLISH MATCH RESULT</summary>' +
      '<form id="resultForm" class="admin-form">' +
        '<label>Tournament<input id="resultTournament" maxlength="80" required></label>' +
        '<label>Player / Squad name<input id="resultPlayer" maxlength="60" required></label>' +
        '<label>Username (optional)<input id="resultUsername" maxlength="24"></label>' +
        '<label>Kills<input id="resultKills" type="number" min="0" max="1000" value="0" required></label>' +
        '<label>Placement<input id="resultPlacement" type="number" min="1" max="12" value="1" required></label>' +
        '<p class="muted">Points = kills + placement points. 1st: 12, 2nd: 9, 3rd: 8, 4th: 7, 5th: 6, 6th: 5, 7th: 4, 8th: 3, 9th: 2, 10th: 1, 11th/12th: 0.</p>' +
        '<button class="btn primary" type="submit">PUBLISH RESULT</button>' +
      '</form></details>' +

      '<details class="admin-section"><summary>RECENT RESULTS (' + results.length + ')</summary>' +
      (results.length ? results.slice(0, 30).map(r =>
        '<article class="admin-item"><div><b>' + safe(r.player_name || "Player") + '</b><p>' +
        safe(r.tournament_title || "Tournament") + ' · ' + safe(r.kills || 0) +
        ' kills · Rank ' + safe(r.placement || "—") + ' · ' + safe(r.points || 0) + ' points</p></div></article>'
      ).join("") : '<p class="empty">No results published yet.</p>') +
      '</details>';

    $("newTour").onsubmit = async e => {
      e.preventDefault();
      try {
        const fee = Number($("tf").value);
        const slots = Number($("ts").value);
        if (!Number.isFinite(fee) || fee < 0 || !Number.isInteger(slots) || slots < 1) {
          throw new Error("Enter a valid entry fee and slot count.");
        }
        await addDoc(collection(db, "tournaments"), {
          title: $("tt").value.trim(),
          description: $("td").value.trim(),
          mode: $("tm").value,
          entry_fee: fee,
          prize_pool: $("tp").value.trim(),
          map_name: $("tmap").value.trim(),
          slots,
          starts_at: $("tdate").value ? new Date($("tdate").value).toISOString() : null,
          published: true,
          created_by: me.uid,
          created_at: serverTimestamp()
        });
        alert("Tournament published successfully.");
        await loadTournaments();
        await admin();
      } catch (error) {
        alert(error.message || "Could not publish tournament.");
      }
    };

    $("resultForm").onsubmit = async e => {
      e.preventDefault();
      try {
        const kills = Number($("resultKills").value);
        const placement = Number($("resultPlacement").value);
        const placementPoints = ({1:12,2:9,3:8,4:7,5:6,6:5,7:4,8:3,9:2,10:1})[placement] || 0;
        await addDoc(collection(db, "results"), {
          tournament_title: $("resultTournament").value.trim(),
          player_name: $("resultPlayer").value.trim(),
          username: $("resultUsername").value.trim(),
          kills,
          placement,
          points: kills + placementPoints,
          created_by: me.uid,
          created_at: serverTimestamp()
        });
        alert("Result published. Leaderboard will update.");
        await loadLeaderboard();
        await admin();
      } catch (error) {
        alert(error.message || "Could not publish result.");
      }
    };

    root.querySelectorAll("[data-verify-payment]").forEach(b => {
      b.onclick = async () => {
        if (!confirm("Confirm that this payment has been checked in your UPI/bank account?")) return;
        try {
          await updateDoc(doc(db, "applications", b.dataset.verifyPayment), {
            payment_status: "verified",
            payment_verified_by: me.uid,
            payment_verified_at: serverTimestamp()
          });
          await admin();
        } catch (error) { alert(error.message); }
      };
    });

    root.querySelectorAll("[data-approve]").forEach(b => {
      b.onclick = () => decision(b.dataset.approve, "approved");
    });
    root.querySelectorAll("[data-reject]").forEach(b => {
      b.onclick = () => decision(b.dataset.reject, "rejected");
    });

    root.querySelectorAll("[data-toggle-tour]").forEach(b => {
      b.onclick = async () => {
        try {
          await updateDoc(doc(db, "tournaments", b.dataset.toggleTour), {
            published: b.dataset.published !== "true"
          });
          await loadTournaments();
          await admin();
        } catch (error) { alert(error.message); }
      };
    });

    root.querySelectorAll("[data-delete-tour]").forEach(b => {
      b.onclick = async () => {
        if (!confirm("Delete this tournament? Existing applications/results will remain.")) return;
        try {
          await deleteDoc(doc(db, "tournaments", b.dataset.deleteTour));
          await loadTournaments();
          await admin();
        } catch (error) { alert(error.message); }
      };
    });

  } catch (error) {
    root.innerHTML = '<p class="notice">Admin data could not load: ' + safe(error.message) + '</p>';
  }
}

async function decision(id, status) {
  if (!isAdmin) return alert("Admin permission required.");

  try {
    const ref = doc(db, "applications", id);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error("Application not found.");

    const current = snap.data();
    if (status === "approved" && ["submitted", "rejected"].includes(current.payment_status)) {
      throw new Error("Verify the payment first, then approve this entry.");
    }

    await updateDoc(ref, {
      status,
      reviewed_by: me.uid,
      reviewed_at: serverTimestamp()
    });

    alert("Application " + status + ".");
    await admin();
    await account();
  } catch (error) {
    alert(error.message || "Could not update application.");
  }
}


function stopChat() {
  if (chatUnsubscribe) chatUnsubscribe();
  chatUnsubscribe = null;
}

function startChat() {
  stopChat();
  const list = $("chatMessages");
  if (!list || !db) return;

  if (!me) {
    list.innerHTML = '<p class="empty">Log in to read and join the community chat.</p>';
    $("chatForm")?.classList.add("hidden");
    return;
  }

  $("chatForm")?.classList.remove("hidden");
  chatUnsubscribe = onSnapshot(
    query(collection(db, "chats", "global", "messages"), orderBy("created_at", "desc"), limit(50)),
    snap => {
      const messages = snap.docs.map(d => ({ id:d.id, ...d.data() })).reverse();
      list.innerHTML = messages.length ? messages.map(m => {
        const stamp = m.created_at?.toDate ? m.created_at.toDate().toLocaleString() : "";
        return '<article class="chat-message"><b>' + safe(m.username || "Player") +
          '</b><small>' + safe(stamp) + '</small><p>' + safe(m.text || "") + '</p></article>';
      }).join("") : '<p class="empty">No messages yet. Start the conversation!</p>';
      list.scrollTop = list.scrollHeight;
    },
    error => {
      list.innerHTML = '<p class="notice">Chat unavailable: ' + safe(error.message) + '</p>';
    }
  );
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
      stopChat();
      updateHeaderAuth();

      if (me) {
        try {
          await loadProfile();
        } catch (error) {
          console.error("Profile loading:", error);
        }
      }

      await account();
      startChat();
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

      // Immediately synchronize the signed-in UI for both email and username login.
      me = auth.currentUser;
      if (!me) {
        throw new Error("Login could not be completed. Please try again.");
      }

      try {
        await loadProfile();
      } catch (profileError) {
        console.error("Post-login profile loading:", profileError);
      }

      updateHeaderAuth();
      modal("authModal", false);
      await account();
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


$("chatForm").onsubmit = async e => {
  e.preventDefault();
  if (!me) return note("chatNotice", "Please log in to send a message.");
  const field = $("chatInput");
  const message = field.value.trim();
  if (!message) return;
  if (message.length > 400) return note("chatNotice", "Message must be 400 characters or less.");
  try {
    await addDoc(collection(db, "chats", "global", "messages"), {
      user_id: me.uid,
      username: profile?.username || "Player",
      text: message,
      created_at: serverTimestamp()
    });
    field.value = "";
    note("chatNotice", "");
  } catch (error) {
    note("chatNotice", error.message || "Could not send message.");
  }
};

start();
