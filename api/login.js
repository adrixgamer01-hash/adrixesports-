
const { initializeApp, getApps, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT
);

const app = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: cert(serviceAccount),
    });

const db = getFirestore(app);
const adminAuth = getAuth(app);

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed",
    });
  }

  try {
    const { username, password } = req.body || {};

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        error: "Username and password required",
      });
    }

    const cleanUsername = username.trim().toLowerCase();

    const userDoc = await db
      .collection("usernames")
      .doc(cleanUsername)
      .get();

    if (!userDoc.exists) {
      return res.status(401).json({
        error: "Invalid username or password",
      });
    }

    const uid = userDoc.data().uid;

    const user = await adminAuth.getUser(uid);

    if (!user.email) {
      return res.status(401).json({
        error: "Invalid username or password",
      });
    }

    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${process.env.FIREBASE_API_KEY}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          password,
          returnSecureToken: true,
        }),
      }
    );

    const result = await response.json();

    if (!response.ok || !result.localId || result.localId !== uid) {
      return res.status(401).json({
        error: "Invalid username or password",
      });
    }

    const customToken = await adminAuth.createCustomToken(uid);

    return res.status(200).json({
      success: true,
      customToken,
    });

  } catch (error) {
    console.error("Login API error:", error.message);

    return res.status(500).json({
      error: "Login service unavailable",
    });
  }
};
