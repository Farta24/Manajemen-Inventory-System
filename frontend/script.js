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

// ========== GRAFIK DASHBOARD ==========

let topStockChart = null;
let distributionChart = null;

// Fungsi untuk update grafik
function updateCharts(products) {
  // 1. Bar Chart: Top 5 produk dengan stok terbanyak
  const sortedByStock = [...products].sort(
    (a, b) => (b.stock || 0) - (a.stock || 0),
  );
  const top5 = sortedByStock.slice(0, 5);

  const chartLabels = top5.map((p) =>
    p.name.length > 20 ? p.name.substring(0, 20) + "..." : p.name,
  );
  const chartData = top5.map((p) => p.stock || 0);

  // Hancurkan chart lama jika ada
  if (topStockChart) {
    topStockChart.destroy();
  }

  const ctx1 = document.getElementById("topStockChart").getContext("2d");
  topStockChart = new Chart(ctx1, {
    type: "bar",
    data: {
      labels: chartLabels,
      datasets: [
        {
          label: "Jumlah Stok",
          data: chartData,
          backgroundColor: "#0058ab",
          borderRadius: 8,
          borderColor: "#003d7a",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { position: "top" },
        tooltip: { callbacks: { label: (ctx) => `${ctx.raw} pcs` } },
      },
    },
  });

  // 2. Pie Chart: Distribusi stok (semua produk)
  const allLabels = products.map((p) =>
    p.name.length > 15 ? p.name.substring(0, 15) + "..." : p.name,
  );
  const allData = products.map((p) => p.stock || 0);

  if (distributionChart) {
    distributionChart.destroy();
  }

  const ctx2 = document.getElementById("distributionChart").getContext("2d");
  distributionChart = new Chart(ctx2, {
    type: "pie",
    data: {
      labels: allLabels,
      datasets: [
        {
          data: allData,
          backgroundColor: [
            "#0058ab",
            "#28a745",
            "#ffc107",
            "#dc3545",
            "#17a2b8",
            "#6f42c1",
            "#fd7e14",
            "#20c997",
            "#e83e8c",
            "#007bff",
          ],
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: { position: "right", labels: { font: { size: 11 } } },
        tooltip: {
          callbacks: { label: (ctx) => `${ctx.label}: ${ctx.raw} pcs` },
        },
      },
    },
  });
}

// ========== GRAFIK PENJUALAN ==========

let topSalesChart = null;
let salesTimelineChart = null;
let currentPeriod = "week";

// Fungsi untuk mengambil data penjualan dari backend
async function getSalesData(period = "week") {
  try {
    const response = await authFetch(`${API_URL}/transactions`);
    const transactions = await response.json();

    // Filter hanya transaksi OUT (penjualan)
    const salesData = transactions.filter((t) => t.type === "OUT");

    if (salesData.length === 0) {
      return { topProducts: [], timelineData: [], labels: [] };
    }

    // 1. TOP 5 PRODUK PALING LARIS
    const productSales = {};
    salesData.forEach((sale) => {
      const productName = sale.product_name || `Produk ID ${sale.product_id}`;
      if (!productSales[productName]) {
        productSales[productName] = 0;
      }
      productSales[productName] += sale.qty;
    });

    const sortedProducts = Object.entries(productSales)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topProducts = sortedProducts.map(([name, qty]) => ({ name, qty }));

    // 2. DATA TIMELINE berdasarkan periode
    const now = new Date();
    let filteredSales = [...salesData];
    let labels = [];

    if (period === "week") {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      filteredSales = salesData.filter(
        (s) => new Date(s.created_at) >= weekAgo,
      );
      labels = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
    } else if (period === "month") {
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      filteredSales = salesData.filter(
        (s) => new Date(s.created_at) >= monthAgo,
      );
      labels = ["Minggu 1", "Minggu 2", "Minggu 3", "Minggu 4"];
    } else {
      labels = ["Total Penjualan"];
    }

    let timelineData = [];
    if (period === "week") {
      for (let i = 0; i < 7; i++) timelineData.push(0);
      filteredSales.forEach((sale) => {
        const saleDate = new Date(sale.created_at);
        const dayIndex = saleDate.getDay();
        if (dayIndex >= 0 && dayIndex < 7) timelineData[dayIndex] += sale.qty;
      });
    } else if (period === "month") {
      for (let i = 0; i < 4; i++) timelineData.push(0);
      filteredSales.forEach((sale) => {
        const saleDate = new Date(sale.created_at);
        const weekIndex = Math.floor((saleDate.getDate() - 1) / 7);
        if (weekIndex >= 0 && weekIndex < 4)
          timelineData[weekIndex] += sale.qty;
      });
    } else {
      const total = filteredSales.reduce((sum, sale) => sum + sale.qty, 0);
      timelineData = [total];
    }

    return { topProducts, timelineData, labels };
  } catch (error) {
    console.error("Error loading sales data:", error);
    return { topProducts: [], timelineData: [], labels: [] };
  }
}

// Fungsi untuk update grafik penjualan
async function updateSalesChart(period = "week") {
  currentPeriod = period;

  const { topProducts, timelineData, labels } = await getSalesData(period);

  // 1. Bar Chart - Top 5 Produk Paling Laris
  if (topSalesChart) {
    topSalesChart.destroy();
  }

  const ctx1 = document.getElementById("topSalesChart");
  if (ctx1) {
    topSalesChart = new Chart(ctx1.getContext("2d"), {
      type: "bar",
      data: {
        labels: topProducts.map((p) =>
          p.name.length > 20 ? p.name.substring(0, 20) + "..." : p.name,
        ),
        datasets: [
          {
            label: "Jumlah Terjual",
            data: topProducts.map((p) => p.qty),
            backgroundColor: "#28a745",
            borderRadius: 8,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: "top" },
          tooltip: { callbacks: { label: (ctx) => `${ctx.raw} pcs` } },
        },
      },
    });
  }

  // 2. Line Chart - Timeline Penjualan
  if (salesTimelineChart) {
    salesTimelineChart.destroy();
  }

  const ctx2 = document.getElementById("salesTimelineChart");
  if (ctx2) {
    salesTimelineChart = new Chart(ctx2.getContext("2d"), {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label: period === "all" ? "Total Penjualan" : "Jumlah Terjual",
            data: timelineData,
            borderColor: "#ffc107",
            backgroundColor: "rgba(255, 193, 7, 0.1)",
            fill: true,
            tension: 0.3,
            pointBackgroundColor: "#0058ab",
            pointBorderColor: "#0058ab",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: "top" },
          tooltip: { callbacks: { label: (ctx) => `${ctx.raw} pcs` } },
        },
      },
    });
  }
}

// Fungsi untuk load grafik penjualan (dipanggil dari tombol)
async function loadSalesChart(period) {
  await updateSalesChart(period);
}

// ========== CRUD PRODUK ==========
async function loadProducts() {
  try {
    const response = await authFetch(`${API_URL}/products`);
    const products = await response.json();

    allProducts = products;
    updateDashboard(products);
    updateCharts(products);
    updateSalesChart("week");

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
