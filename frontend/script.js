// ========== KONFIGURASI ==========
const API_URL = "http://localhost:3000/api";

// ========== AUTHENTICATION ==========
let currentUser = null;
let authToken = null;
let allProducts = [];
let currentEditId = null;

// Cek session saat load
function checkAuth() {
  authToken = localStorage.getItem("token");
  const userStr = localStorage.getItem("user");

  if (!authToken || !userStr) {
    window.location.href = "login.html";
    return false;
  }

  try {
    currentUser = JSON.parse(userStr);
    return true;
  } catch (e) {
    logout();
    return false;
  }
}

// Logout function
function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "login.html";
}

// Helper untuk fetch dengan auth header
async function authFetch(url, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${authToken}`,
    ...options.headers,
  };

  const response = await fetch(url, { ...options, headers });

  if (response.status === 401 || response.status === 403) {
    logout();
    throw new Error("Session expired");
  }

  return response;
}

// ========== ROLE-BASED UI ==========
function updateUIByRole() {
  const role = currentUser.role;

  // Tampilkan user info di header
  const userInfo = document.getElementById("userInfo");
  if (userInfo) {
    userInfo.innerHTML = `
            <div class="user-info">
                ${getRoleIcon(role)} ${currentUser.full_name} (${capitalize(role)})
                <span onclick="logout()" style="cursor:pointer; margin-left:10px;">🚪 Logout</span>
            </div>
        `;
  }

  // Sembunyikan form tambah barang untuk non-admin
  const cardTambah = document.querySelector(".card"); // Card pertama (form tambah)
  if (cardTambah) {
    if (role === "admin") {
      cardTambah.style.display = "block";
    } else {
      cardTambah.style.display = "none";
    }
  }

  // Sembunyikan/sesuaikan tombol berdasarkan role
  const btnTambah = document.querySelector(".btn-primary");
  if (btnTambah) {
    if (role !== "admin") {
      btnTambah.style.display = "none";
    } else {
      btnTambah.style.display = "inline-block";
    }
  }
}

function getRoleIcon(role) {
  switch (role) {
    case "admin":
      return "👑";
    case "staff":
      return "👤";
    case "manager":
      return "📊";
    default:
      return "👤";
  }
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ========== DASHBOARD STATISTIK ==========
function updateDashboard(products) {
  const totalProducts = products.length;
  document.getElementById("totalProducts").innerText = totalProducts;

  const totalStock = products.reduce(
    (sum, product) => sum + (product.stock || 0),
    0,
  );
  document.getElementById("totalStock").innerText = totalStock.toLocaleString();

  const lowStockItems = products.filter((product) => (product.stock || 0) < 5);
  const lowStockCount = lowStockItems.length;
  document.getElementById("lowStockCount").innerText = lowStockCount;

  if (products.length > 0) {
    const highestStockProduct = products.reduce(
      (max, product) =>
        (product.stock || 0) > (max.stock || 0) ? product : max,
      products[0],
    );
    document.getElementById("highestStock").innerHTML =
      `${highestStockProduct.name}<br><span style="font-size:12px;">(${highestStockProduct.stock} pcs)</span>`;
  } else {
    document.getElementById("highestStock").innerHTML = "-";
  }
}

// ========== CRUD PRODUK ==========
async function loadProducts() {
  try {
    const response = await authFetch(`${API_URL}/products`);
    const products = await response.json();

    allProducts = products;
    updateDashboard(products);

    const productList = document.getElementById("productList");
    if (products.length === 0) {
      productList.innerHTML =
        '<tr><td colspan="5" class="loading">Belum ada produk</td></tr>';
      return;
    }

    displayProducts(products);
  } catch (error) {
    console.error("Error loading products:", error);
    const productList = document.getElementById("productList");
    productList.innerHTML =
      '<tr><td colspan="5" class="loading">Gagal memuat data. Pastikan server berjalan.</td></tr>';
  }
}

function displayProducts(products) {
  const productList = document.getElementById("productList");

  if (products.length === 0) {
    productList.innerHTML =
      '<tr><td colspan="5" class="loading">🔍 Tidak ada produk yang cocok</td></tr>';
    return;
  }

  productList.innerHTML = products
    .map((product) => {
      let actionButtons = "";

      if (currentUser.role === "admin") {
        actionButtons = `
                <button class="btn-success" onclick="addStock(${product.id})">+ Stok Masuk</button>
                <button class="btn-warning" onclick="reduceStock(${product.id})">- Stok Keluar</button>
                <button class="btn-edit" onclick="openEditModal(${product.id}, '${escapeHtml(product.name).replace(/'/g, "\\'")}', '${escapeHtml(product.code).replace(/'/g, "\\'")}')">✏️ Edit</button>
                <button class="btn-danger" onclick="deleteProduct(${product.id})">🗑 Hapus</button>
            `;
      } else if (currentUser.role === "staff") {
        actionButtons = `
                <button class="btn-success" onclick="addStock(${product.id})">+ Stok Masuk</button>
                <button class="btn-warning" onclick="reduceStock(${product.id})">- Stok Keluar</button>
                <button class="btn-edit" onclick="openEditModal(${product.id}, '${escapeHtml(product.name).replace(/'/g, "\\'")}', '${escapeHtml(product.code).replace(/'/g, "\\'")}')">✏️ Edit</button>
            `;
      } else if (currentUser.role === "manager") {
        actionButtons = `
                <button class="btn-info" style="background:#17a2b8;color:white;padding:6px12px;border:none;border-radius:4px;">📋 Lihat</button>
            `;
      }

      return `
            <tr>
                <td>${product.id}</td>
                <td><strong>${escapeHtml(product.code)}</strong></td>
                <td>${escapeHtml(product.name)}</td>
                <td><span class="stock-badge">${product.stock || 0}</span></td>
                <td>${actionButtons}</td>
            </tr>
        `;
    })
    .join("");
}

async function addProduct() {
  if (currentUser.role !== "admin") {
    alert("❌ Hanya Admin yang bisa menambah produk!");
    return;
  }

  const name = document.getElementById("name").value.trim();
  const code = document.getElementById("code").value.trim();

  if (!name || !code) {
    alert("❌ Nama dan kode barang harus diisi!");
    return;
  }

  try {
    const response = await authFetch(`${API_URL}/products`, {
      method: "POST",
      body: JSON.stringify({ name, code }),
    });

    const data = await response.json();

    if (response.ok) {
      alert(`✅ ${data.message}`);
      document.getElementById("name").value = "";
      document.getElementById("code").value = "";
      loadProducts();
    } else {
      alert(`❌ Gagal: ${data.error || "Unknown error"}`);
    }
  } catch (error) {
    console.error("Error adding product:", error);
    alert("❌ Gagal menambah barang. Periksa koneksi ke server!");
  }
}

async function deleteProduct(id) {
  if (currentUser.role !== "admin") {
    alert("❌ Hanya Admin yang bisa menghapus produk!");
    return;
  }

  const isConfirmed = confirm(
    `⚠️ Apakah Anda yakin ingin menghapus barang dengan ID ${id}?\n\nData yang dihapus TIDAK BISA dikembalikan!`,
  );

  if (!isConfirmed) return;

  try {
    const response = await authFetch(`${API_URL}/products/${id}`, {
      method: "DELETE",
    });
    const data = await response.json();

    if (response.ok) {
      alert(`✅ ${data.message}`);
      loadProducts();
    } else {
      alert(`❌ Gagal: ${data.error || "Produk tidak ditemukan"}`);
    }
  } catch (error) {
    console.error("Error deleting product:", error);
    alert("❌ Terjadi kesalahan saat menghapus barang.");
  }
}

async function addStock(id) {
  const qty = prompt("📦 Masukkan jumlah stok yang akan DITAMBAHKAN:", "1");
  if (!qty) return;

  const quantity = parseInt(qty);
  if (isNaN(quantity) || quantity <= 0) {
    alert("❌ Jumlah harus berupa angka positif!");
    return;
  }

  try {
    const response = await authFetch(`${API_URL}/transactions`, {
      method: "POST",
      body: JSON.stringify({ product_id: id, type: "IN", qty: quantity }),
    });

    const data = await response.json();

    if (response.ok) {
      alert(`✅ ${data.message}`);
      loadProducts();
    } else {
      alert(`❌ Gagal: ${data.error || "Transaksi gagal"}`);
    }
  } catch (error) {
    console.error("Error adding stock:", error);
    alert("❌ Gagal menambah stok.");
  }
}

async function reduceStock(id) {
  const qty = prompt("📤 Masukkan jumlah stok yang akan DIKURANGI:", "1");
  if (!qty) return;

  const quantity = parseInt(qty);
  if (isNaN(quantity) || quantity <= 0) {
    alert("❌ Jumlah harus berupa angka positif!");
    return;
  }

  try {
    const response = await authFetch(`${API_URL}/transactions`, {
      method: "POST",
      body: JSON.stringify({ product_id: id, type: "OUT", qty: quantity }),
    });

    const data = await response.json();

    if (response.ok) {
      alert(`✅ ${data.message}`);
      loadProducts();
    } else {
      alert(`❌ Gagal: ${data.error || "Stok mungkin tidak mencukupi"}`);
    }
  } catch (error) {
    console.error("Error reducing stock:", error);
    alert("❌ Gagal mengurangi stok.");
  }
}

// ========== FITUR EDIT ==========
function openEditModal(id, name, code) {
  currentEditId = id;
  document.getElementById("editName").value = name;
  document.getElementById("editCode").value = code;
  document.getElementById("editModal").style.display = "block";
}

function closeEditModal() {
  document.getElementById("editModal").style.display = "none";
  currentEditId = null;
  document.getElementById("editName").value = "";
  document.getElementById("editCode").value = "";
}

async function saveEdit() {
  const newName = document.getElementById("editName").value.trim();
  const newCode = document.getElementById("editCode").value.trim();

  if (!newName || !newCode) {
    alert("❌ Nama dan kode tidak boleh kosong!");
    return;
  }

  try {
    const response = await authFetch(`${API_URL}/products/${currentEditId}`, {
      method: "PUT",
      body: JSON.stringify({ name: newName, code: newCode }),
    });

    const data = await response.json();

    if (response.ok) {
      alert(`✅ ${data.message}`);
      closeEditModal();
      loadProducts();
    } else {
      alert(`❌ Gagal update: ${data.error || "Unknown error"}`);
    }
  } catch (error) {
    console.error("Error updating product:", error);
    alert("❌ Terjadi kesalahan saat update produk.");
  }
}

// ========== FITUR PENCARIAN ==========
function searchProducts() {
  const keyword = document
    .getElementById("searchInput")
    .value.trim()
    .toLowerCase();
  const searchInfo = document.getElementById("searchInfo");

  if (keyword === "") {
    displayProducts(allProducts);
    searchInfo.classList.remove("show");
    return;
  }

  const filtered = allProducts.filter((product) => {
    return (
      product.name.toLowerCase().includes(keyword) ||
      product.code.toLowerCase().includes(keyword)
    );
  });

  displayProducts(filtered);

  if (filtered.length > 0) {
    searchInfo.innerHTML = `🔍 Menampilkan ${filtered.length} dari ${allProducts.length} produk untuk "${keyword}"`;
    searchInfo.classList.add("show");
  } else {
    searchInfo.innerHTML = `🔍 Tidak ada produk yang cocok dengan "${keyword}"`;
    searchInfo.classList.add("show");
  }
}

function clearSearch() {
  document.getElementById("searchInput").value = "";
  displayProducts(allProducts);
  document.getElementById("searchInfo").classList.remove("show");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ========== INISIALISASI ==========
document.addEventListener("DOMContentLoaded", () => {
  if (!checkAuth()) return;

  loadProducts();
  updateUIByRole();

  // Event listener pencarian
  const searchInput = document.getElementById("searchInput");
  if (searchInput) {
    searchInput.addEventListener("keyup", function (e) {
      searchProducts();
      if (e.key === "Escape") clearSearch();
    });
  }

  // Enter key untuk tambah barang
  document.getElementById("name")?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") addProduct();
  });
  document.getElementById("code")?.addEventListener("keypress", (e) => {
    if (e.key === "Enter") addProduct();
  });

  // Klik di luar modal
  window.onclick = function (event) {
    const modal = document.getElementById("editModal");
    if (event.target === modal) closeEditModal();
  };

  console.log(
    `✅ Login sebagai: ${currentUser.role} - ${currentUser.full_name}`,
  );
});
