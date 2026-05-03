const express = require("express");
const mysql = require("mysql2");
const cors = require("cors");
const jwt = require("jsonwebtoken");

const app = express();
app.use(cors());
app.use(express.json());

// Konfigurasi database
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

// JWT Secret
const JWT_SECRET = "ikea_inventory_secret_key_2024";

// Middleware Auth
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

// ========== AUTH ENDPOINT ==========
app.post("/api/login", (req, res) => {
  const { username, password } = req.body;

  db.query(
    "SELECT * FROM users WHERE username = ?",
    [username],
    (err, result) => {
      if (err) {
        return res.status(500).json({ error: "Database error" });
      }

      if (result.length === 0) {
        return res.status(401).json({ error: "Username atau password salah" });
      }

      const user = result[0];

      if (password !== user.password) {
        return res.status(401).json({ error: "Username atau password salah" });
      }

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

// ========== ENDPOINT PRODUK ==========
app.get("/api/products", verifyToken, (req, res) => {
  db.query("SELECT * FROM products ORDER BY id DESC", (err, result) => {
    if (err) {
      return res.status(500).json({ error: "Database error" });
    }
    res.json(result);
  });
});

app.post("/api/products", verifyToken, isAdmin, (req, res) => {
  const { name, code } = req.body;

  if (!name || !code) {
    return res.status(400).json({ error: "Nama dan kode produk wajib diisi" });
  }

  db.query(
    "INSERT INTO products (name, code, stock, created_by) VALUES (?, ?, 0, ?)",
    [name, code, req.user.username],
    (err, result) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ message: "Produk berhasil ditambahkan", id: result.insertId });
    },
  );
});

app.put("/api/products/:id", verifyToken, (req, res) => {
  const { name, code } = req.body;
  db.query(
    "UPDATE products SET name = ?, code = ? WHERE id = ?",
    [name, code, req.params.id],
    (err) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ message: "Produk berhasil diupdate" });
    },
  );
});

app.delete("/api/products/:id", verifyToken, isAdmin, (req, res) => {
  db.query("DELETE FROM products WHERE id = ?", [req.params.id], (err) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ message: "Produk berhasil dihapus" });
  });
});

// ========== ENDPOINT TRANSAKSI ==========

// GET semua transaksi
app.get("/api/transactions", verifyToken, (req, res) => {
  db.query(
    `SELECT t.*, p.name as product_name 
     FROM transactions t 
     JOIN products p ON t.product_id = p.id 
     ORDER BY t.id DESC`,
    (err, result) => {
      if (err) {
        console.error("Database error:", err);
        return res.status(500).json({ error: "Database error" });
      }
      res.json(result);
    },
  );
});

// POST transaksi stok (IN/OUT)
app.post("/api/transactions", verifyToken, (req, res) => {
  const { product_id, type, qty } = req.body;

  if (!product_id || !type || !qty) {
    return res.status(400).json({ error: "Data tidak lengkap" });
  }

  if (type === "OUT") {
    // Cek stok cukup
    db.query(
      "SELECT stock FROM products WHERE id = ?",
      [product_id],
      (err, result) => {
        if (err) {
          return res.status(500).json({ error: "Database error" });
        }
        if (result.length === 0) {
          return res.status(404).json({ error: "Produk tidak ditemukan" });
        }
        if (result[0].stock < qty) {
          return res.status(400).json({ error: "Stok tidak mencukupi" });
        }

        // Update stok
        db.query(
          "UPDATE products SET stock = stock - ? WHERE id = ?",
          [qty, product_id],
          (err) => {
            if (err) {
              return res.status(500).json({ error: err.message });
            }

            // Catat transaksi
            db.query(
              "INSERT INTO transactions (product_id, type, qty) VALUES (?, ?, ?)",
              [product_id, type, qty],
              (err) => {
                if (err) {
                  console.error("Insert error:", err);
                  return res
                    .status(500)
                    .json({ error: "Gagal mencatat transaksi" });
                }
                res.json({ message: "Stok berhasil dikurangi" });
              },
            );
          },
        );
      },
    );
  } else if (type === "IN") {
    // Update stok
    db.query(
      "UPDATE products SET stock = stock + ? WHERE id = ?",
      [qty, product_id],
      (err) => {
        if (err) {
          return res.status(500).json({ error: err.message });
        }

        // Catat transaksi
        db.query(
          "INSERT INTO transactions (product_id, type, qty) VALUES (?, ?, ?)",
          [product_id, type, qty],
          (err) => {
            if (err) {
              console.error("Insert error:", err);
              return res
                .status(500)
                .json({ error: "Gagal mencatat transaksi" });
            }
            res.json({ message: "Stok berhasil ditambahkan" });
          },
        );
      },
    );
  } else {
    return res.status(400).json({ error: "Type transaksi harus IN atau OUT" });
  }
});

// ========== START SERVER ==========
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server berjalan di http://localhost:${PORT}`);
  console.log(`✅ Database connected`);
  console.log(`📦 Endpoint tersedia:`);
  console.log(`   - POST   /api/login`);
  console.log(`   - GET    /api/products`);
  console.log(`   - POST   /api/products`);
  console.log(`   - PUT    /api/products/:id`);
  console.log(`   - DELETE /api/products/:id`);
  console.log(`   - GET    /api/transactions`);
  console.log(`   - POST   /api/transactions`);
});
