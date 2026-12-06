
const { initializeApp, getApps, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const crypto = require("crypto");

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const secret = process.env.ADMIN_SETUP_SECRET;
    const serviceAccount = JSON.parse(
      process.env.FIREBASE_SERVICE_ACCOUNT
    );

    if (!secret) {
      return res.status(500).json({
        error: "Admin setup is not configured"
      });
    }

    const supplied = req.body?.secret;

    if (typeof supplied !== "string") {
      return res.status(401).json({
        error: "Unauthorized"
      });
    }

    const expectedBuffer = Buffer.from(secret);
    const suppliedBuffer = Buffer.from(supplied);

    if (
      expectedBuffer.length !== suppliedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)
    ) {
      return res.status(401).json({
        error: "Unauthorized"
      });
    }

    const app = getApps().length
      ? getApps()[0]
      : initializeApp({
          credential: cert(serviceAccount)
        });

    const adminAuth = getAuth(app);

    const uid = "2QeSEjR1MCe8X1XbdcH2wRmJYhu1";

    const user = await adminAuth.getUser(uid);

    await adminAuth.setCustomUserClaims(uid, {
      ...(user.customClaims || {}),
      admin: true
    });

    return res.status(200).json({
      success: true,
      message: "Admin permission assigned successfully."
    });

  } catch (error) {
    console.error("Admin setup error:", error.message);

    return res.status(500).json({
      error: "Admin setup failed"
    });
  }
};
