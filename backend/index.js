// 1. IMPORT MODULES (PERTAMA)
const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

// 2. BUAT APP (KEDUA)
const app = express();

// 3. MIDDLEWARE (KETIGA)
app.use(cors());
app.use(express.json());

// 4. KONFIGURASI DATABASE (KEEMPAT)
const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "inventory_db",
});

db.connect((err) => {
  if (err) {
    console.error("❌ Database connection failed:", err);
    return;
  }
  console.log("✅ Database connected");
});

// 5. JWT SECRET (KELIMA)
const JWT_SECRET = "ikea_inventory_secret_key_2024";

// 6. FUNGSI LOG ACTIVITY (KEENAM)
function logActivity(username, role, action, details = null) {
  db.query(
    "INSERT INTO activity_log (username, role, action, details, ip_address) VALUES (?, ?, ?, ?, ?)",
    [username, role, action, details, null],
  );
}

// 7. MIDDLEWARE AUTH (KETUJUH)
function verifyToken(req, res, next) {
  const token = req.headers["authorization"]?.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: "Invalid or expired token." });
  }
}

function isAdmin(req, res, next) {
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Access denied. Admin only." });
  }
  next();
}

function isAdminOrStaff(req, res, next) {
  if (req.user.role !== "admin" && req.user.role !== "staff") {
    return res.status(403).json({ error: "Access denied." });
  }
  next();
}

// 8. ENDPOINT LOGIN (KEDELAPAN) - PASTIKAN INI SETELAH app SUDAH DIBUAT
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: "Username dan password wajib diisi" });
  }

  db.query(
    "SELECT * FROM users WHERE username = ? AND is_active = TRUE",
    [username],
    async (err, result) => {
      if (err) {
        console.error(err);
        return res.status(500).json({ error: "Database error" });
      }

      if (result.length === 0) {
        return res.status(401).json({ error: "Username atau password salah" });
      }

      const user = result[0];

      if (password !== user.password) {
        return res.status(401).json({ error: "Username atau password salah" });
      }

      db.query("UPDATE users SET last_login = NOW() WHERE id = ?", [user.id]);
      logActivity(user.username, user.role, "Login", `User login`);

      const token = jwt.sign(
        {
          id: user.id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
        },
        JWT_SECRET,
        { expiresIn: "8h" },
      );

      res.json({
        success: true,
        token: token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role,
          full_name: user.full_name,
        },
      });
    },
  );
});

// 9. ENDPOINT LAINNYA (GET, POST, PUT, DELETE)
app.get("/api/products", verifyToken, (req, res) => {
  db.query("SELECT * FROM products ORDER BY id DESC", (err, result) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: "Database error" });
    }
    res.json(result);
  });
});

// ... dan seterusnya untuk endpoint lainnya

// 10. START SERVER (TERAKHIR)
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
  console.log(`📦 Endpoint API:`);
  console.log(`   - POST   /api/login`);
  console.log(`   - GET    /api/products`);
  console.log(`   - POST   /api/products`);
  console.log(`   - DELETE /api/products/:id`);
  console.log(`   - PUT    /api/products/:id`);
  console.log(`   - POST   /api/transactions`);
  console.log(`   - GET    /api/transactions`);
});
