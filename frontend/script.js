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

  const userInfo = document.getElementById("userInfo");
  if (userInfo) {
    userInfo.innerHTML = `
      <div class="user-info">
        ${getRoleIcon(role)} ${currentUser.full_name} (${capitalize(role)})
        <span onclick="logout()" style="cursor:pointer; margin-left:10px;">🚪 Logout</span>
      </div>
    `;
  }

  // Sembunyikan menu Users jika bukan admin
  if (role !== "admin") {
    const menuUsers = document.getElementById("menu-users");
    if (menuUsers) menuUsers.style.display = "none";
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
  const elTotalProducts = document.getElementById("totalProducts");
  if (elTotalProducts) elTotalProducts.innerText = totalProducts;

  const totalStock = products.reduce(
    (sum, product) => sum + (product.stock || 0),
    0,
  );
  const elTotalStock = document.getElementById("totalStock");
  if (elTotalStock) elTotalStock.innerText = totalStock.toLocaleString();

  const lowStockItems = products.filter((product) => (product.stock || 0) < 5);
  const lowStockCount = lowStockItems.length;
  const elLowStockCount = document.getElementById("lowStockCount");
  if (elLowStockCount) elLowStockCount.innerText = lowStockCount;

  if (products.length > 0) {
    const highestStockProduct = products.reduce(
      (max, product) =>
        (product.stock || 0) > (max.stock || 0) ? product : max,
      products[0],
    );
    const elHighestStock = document.getElementById("highestStock");
    if (elHighestStock) {
      elHighestStock.innerHTML = `${highestStockProduct.name}<br><span style="font-size:12px;">(${highestStockProduct.stock} pcs)</span>`;
    }
  } else {
    const elHighestStock = document.getElementById("highestStock");
    if (elHighestStock) elHighestStock.innerHTML = "-";
  }
}

// ========== GRAFIK DASHBOARD ==========
let topStockChart = null;
let distributionChart = null;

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

  const ctx1 = document.getElementById("topStockChart");
  if (ctx1) {
    if (topStockChart) topStockChart.destroy();
    topStockChart = new Chart(ctx1.getContext("2d"), {
      type: "bar",
      data: {
        labels: chartLabels,
        datasets: [
          {
            label: "Jumlah Stok",
            data: chartData,
            backgroundColor: "#0058ab",
            borderRadius: 8,
          },
        ],
      },
      options: { responsive: true, maintainAspectRatio: true },
    });
  }

  // 2. Pie Chart
  const allLabels = products.map((p) =>
    p.name.length > 15 ? p.name.substring(0, 15) + "..." : p.name,
  );
  const allData = products.map((p) => p.stock || 0);

  const ctx2 = document.getElementById("distributionChart");
  if (ctx2) {
    if (distributionChart) distributionChart.destroy();
    distributionChart = new Chart(ctx2.getContext("2d"), {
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
      options: { responsive: true, maintainAspectRatio: true },
    });
  }
}

// ========== GRAFIK PENJUALAN ==========
let topSalesChart = null;
let salesTimelineChart = null;

async function getSalesData(period = "week") {
  try {
    const response = await authFetch(`${API_URL}/transactions`);
    const transactions = await response.json();
    const salesData = transactions.filter((t) => t.type === "OUT");

    if (salesData.length === 0) {
      return { topProducts: [], timelineData: [], labels: [] };
    }

    const productSales = {};
    salesData.forEach((sale) => {
      const productName = sale.product_name || `Produk ID ${sale.product_id}`;
      productSales[productName] = (productSales[productName] || 0) + sale.qty;
    });

    const sortedProducts = Object.entries(productSales)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    const topProducts = sortedProducts.map(([name, qty]) => ({ name, qty }));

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
        const dayIndex = new Date(sale.created_at).getDay();
        if (dayIndex >= 0 && dayIndex < 7) timelineData[dayIndex] += sale.qty;
      });
    } else if (period === "month") {
      for (let i = 0; i < 4; i++) timelineData.push(0);
      filteredSales.forEach((sale) => {
        const weekIndex = Math.floor(
          (new Date(sale.created_at).getDate() - 1) / 7,
        );
        if (weekIndex >= 0 && weekIndex < 4)
          timelineData[weekIndex] += sale.qty;
      });
    } else {
      timelineData = [filteredSales.reduce((sum, sale) => sum + sale.qty, 0)];
    }

    return { topProducts, timelineData, labels };
  } catch (error) {
    console.error("Error loading sales data:", error);
    return { topProducts: [], timelineData: [], labels: [] };
  }
}

async function updateSalesChart(period = "week") {
  const { topProducts, timelineData, labels } = await getSalesData(period);

  const ctx1 = document.getElementById("topSalesChart");
  if (ctx1) {
    if (topSalesChart) topSalesChart.destroy();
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
          },
        ],
      },
      options: { responsive: true },
    });
  }

  const ctx2 = document.getElementById("salesTimelineChart");
  if (ctx2) {
    if (salesTimelineChart) salesTimelineChart.destroy();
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
          },
        ],
      },
      options: { responsive: true },
    });
  }
}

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

    // Update tampilan jika sedang di halaman inventory
    if (document.getElementById("productList") && currentUser) {
      displayProducts(products);
    }
  } catch (error) {
    console.error("Error loading products:", error);
  }
}

function displayProducts(products) {
  const productList = document.getElementById("productList");
  if (!productList) return;

  if (products.length === 0) {
    productList.innerHTML =
      '<tr><td colspan="5" class="loading">🔍 Tidak ada produk yang cocok</td></td>';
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
        actionButtons = `<button class="btn-info" style="background:#17a2b8;color:white;padding:6px 12px;border:none;border-radius:4px;">📋 Lihat</button>`;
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

  const name = document.getElementById("name")?.value.trim();
  const code = document.getElementById("code")?.value.trim();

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
      if (document.getElementById("name"))
        document.getElementById("name").value = "";
      if (document.getElementById("code"))
        document.getElementById("code").value = "";
      loadProducts();
      if (document.getElementById("productList")) displayProducts(allProducts);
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

  if (!confirm(`⚠️ Apakah Anda yakin ingin menghapus barang dengan ID ${id}?`))
    return;

  try {
    const response = await authFetch(`${API_URL}/products/${id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (response.ok) {
      alert(`✅ ${data.message}`);
      loadProducts();
      if (document.getElementById("productList")) displayProducts(allProducts);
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
      if (document.getElementById("productList")) displayProducts(allProducts);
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
      if (document.getElementById("productList")) displayProducts(allProducts);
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
  const editName = document.getElementById("editName");
  const editCode = document.getElementById("editCode");
  if (editName) editName.value = name;
  if (editCode) editCode.value = code;
  const modal = document.getElementById("editModal");
  if (modal) modal.style.display = "block";
}

function closeEditModal() {
  const modal = document.getElementById("editModal");
  if (modal) modal.style.display = "none";
  currentEditId = null;
}

async function saveEdit() {
  const newName = document.getElementById("editName")?.value.trim();
  const newCode = document.getElementById("editCode")?.value.trim();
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
      if (document.getElementById("productList")) displayProducts(allProducts);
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
    ?.value.trim()
    .toLowerCase();
  const searchInfo = document.getElementById("searchInfo");
  if (!keyword || keyword === "") {
    displayProducts(allProducts);
    if (searchInfo) searchInfo.classList.remove("show");
    return;
  }
  const filtered = allProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(keyword) ||
      p.code.toLowerCase().includes(keyword),
  );
  displayProducts(filtered);
  if (searchInfo) {
    if (filtered.length > 0) {
      searchInfo.innerHTML = `🔍 Menampilkan ${filtered.length} dari ${allProducts.length} produk untuk "${keyword}"`;
      searchInfo.classList.add("show");
    } else {
      searchInfo.innerHTML = `🔍 Tidak ada produk yang cocok dengan "${keyword}"`;
      searchInfo.classList.add("show");
    }
  }
}

function clearSearch() {
  const searchInput = document.getElementById("searchInput");
  if (searchInput) searchInput.value = "";
  displayProducts(allProducts);
  const searchInfo = document.getElementById("searchInfo");
  if (searchInfo) searchInfo.classList.remove("show");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ========== SIDEBAR NAVIGASI ==========

function showPage(page) {
  // Update active menu
  document.querySelectorAll(".sidebar-menu a").forEach((link) => {
    link.classList.remove("active");
  });
  const activeMenu = document.getElementById(`menu-${page}`);
  if (activeMenu) activeMenu.classList.add("active");

  // Update page title
  const titles = {
    dashboard: "Dashboard",
    inventory: "Manajemen Inventory",
    sales: "Grafik Penjualan",
    transactions: "Riwayat Transaksi",
    users: "Manajemen User",
  };
  const pageTitle = document.getElementById("pageTitle");
  if (pageTitle) pageTitle.innerText = titles[page] || page;

  const contentDiv = document.getElementById("pageContent");
  if (!contentDiv) return;

  if (page === "dashboard") {
    contentDiv.innerHTML = `
      <div class="dashboard" id="dashboardContainer">
        <div class="stat-card"><div class="stat-icon">📦</div><div class="stat-info"><h3>Total Produk</h3><p id="totalProducts">0</p></div></div>
        <div class="stat-card"><div class="stat-icon">📊</div><div class="stat-info"><h3>Total Stok</h3><p id="totalStock">0</p></div></div>
        <div class="stat-card"><div class="stat-icon">⚠️</div><div class="stat-info"><h3>Stok Menipis</h3><p id="lowStockCount">0</p></div></div>
        <div class="stat-card"><div class="stat-icon">🏆</div><div class="stat-info"><h3>Stok Terbanyak</h3><p id="highestStock">-</p></div></div>
      </div>
      <div class="card"><h2>📊 Grafik Stok</h2><div class="charts-container"><div class="chart-box"><h3>Top 5 Stok Terbanyak</h3><canvas id="topStockChart"></canvas></div><div class="chart-box"><h3>Distribusi Stok</h3><canvas id="distributionChart"></canvas></div></div></div>
      <div class="card"><h2>📉 Grafik Penjualan</h2><div class="charts-container"><div class="chart-box"><h3>Top 5 Produk Paling Laris</h3><canvas id="topSalesChart"></canvas></div><div class="chart-box"><h3>Periode Penjualan</h3><div class="period-selector"><button onclick="loadSalesChart('week')" class="period-btn">Minggu Ini</button><button onclick="loadSalesChart('month')" class="period-btn">Bulan Ini</button><button onclick="loadSalesChart('all')" class="period-btn">Semua</button></div><canvas id="salesTimelineChart"></canvas></div></div></div>
    `;

    // Tunggu DOM terupdate, baru update grafik
    setTimeout(() => {
      if (allProducts && allProducts.length > 0) {
        updateDashboard(allProducts);
        updateCharts(allProducts);
      } else {
        console.log("Belum ada data produk, coba load ulang...");
        loadProducts().then(() => {
          updateDashboard(allProducts);
          updateCharts(allProducts);
        });
      }
      updateSalesChart("week");
    }, 100);
  } else if (page === "inventory") {
    contentDiv.innerHTML = `
      <div class="card"><h2>Tambah Barang</h2><div class="form-group"><input type="text" id="name" placeholder="Nama Barang" autocomplete="off"><input type="text" id="code" placeholder="Kode Barang" autocomplete="off"><button onclick="addProduct()" class="btn-primary">➕ Tambah Barang</button></div></div>
      <div class="card"><h2>Daftar Barang</h2><div class="search-container"><input type="text" id="searchInput" placeholder="🔍 Cari barang..." autocomplete="off"><button onclick="clearSearch()" class="btn-clear">✖ Bersihkan</button><div class="search-info" id="searchInfo"></div></div><div class="table-wrapper"><table><thead><tr><th>ID</th><th>Kode Barang</th><th>Nama Barang</th><th>Stok</th><th>Aksi</th></tr></thead><tbody id="productList"></tbody></table></div></div>
    `;
    // Hide form tambah jika bukan admin
    if (currentUser.role !== "admin") {
      const tambahCard = contentDiv.querySelector(".card:first-child");
      if (tambahCard) tambahCard.style.display = "none";
    }
    // Re-attach event listeners
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("keyup", function (e) {
        searchProducts();
        if (e.key === "Escape") clearSearch();
      });
    }
    document.getElementById("name")?.addEventListener("keypress", (e) => {
      if (e.key === "Enter") addProduct();
    });
    document.getElementById("code")?.addEventListener("keypress", (e) => {
      if (e.key === "Enter") addProduct();
    });
    displayProducts(allProducts);
  } else if (page === "sales") {
    contentDiv.innerHTML = `
      <div class="card"><h2>📈 Top 5 Produk Paling Laris</h2><canvas id="topSalesChartPage"></canvas></div>
      <div class="card"><h2>📊 Timeline Penjualan</h2><div class="period-selector"><button onclick="loadSalesChartPage('week')" class="period-btn">Minggu Ini</button><button onclick="loadSalesChartPage('month')" class="period-btn">Bulan Ini</button><button onclick="loadSalesChartPage('all')" class="period-btn">Semua</button></div><canvas id="salesTimelineChartPage"></canvas></div>
    `;
    setTimeout(() => updateSalesChartPage("week"), 100);
  } else if (page === "transactions") {
    contentDiv.innerHTML = `<div class="card"><h2>📋 Riwayat Transaksi</h2><div class="table-wrapper"><table><thead><tr><th>ID</th><th>Produk</th><th>Tipe</th><th>Jumlah</th><th>Tanggal</th></tr></thead><tbody id="transactionsList"><tr><td colspan="5">Memuat...</td></tr></tbody></table></div></div>`;
    loadTransactionsHistory();
  }
}

// Grafik penjualan untuk halaman Sales
async function updateSalesChartPage(period) {
  console.log("Membuat grafik penjualan untuk periode:", period);

  const { topProducts, timelineData, labels } = await getSalesData(period);

  console.log("Top Products:", topProducts);
  console.log("Timeline Data:", timelineData);

  // 1. Bar Chart - Top 5 Produk Paling Laris
  const canvas1 = document.getElementById("topSalesChartPage");
  if (canvas1) {
    if (
      window.topSalesChartPage &&
      typeof window.topSalesChartPage.destroy === "function"
    ) {
      window.topSalesChartPage.destroy();
    }

    if (topProducts.length === 0) {
      const ctx = canvas1.getContext("2d");
      ctx.clearRect(0, 0, canvas1.width, canvas1.height);
      ctx.font = "14px Arial";
      ctx.fillStyle = "#999";
      ctx.fillText(
        "Belum ada data penjualan",
        canvas1.width / 2 - 80,
        canvas1.height / 2,
      );
      return;
    }

    window.topSalesChartPage = new Chart(canvas1.getContext("2d"), {
      type: "bar",
      data: {
        labels: topProducts.map((p) =>
          p.name.length > 25 ? p.name.substring(0, 25) + "..." : p.name,
        ),
        datasets: [
          {
            label: "Jumlah Terjual (pcs)",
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
  } else {
    console.error("Canvas topSalesChartPage tidak ditemukan!");
  }

  // 2. Line Chart - Timeline Penjualan
  const canvas2 = document.getElementById("salesTimelineChartPage");
  if (canvas2) {
    if (
      window.salesTimelineChartPage &&
      typeof window.salesTimelineChartPage.destroy === "function"
    ) {
      window.salesTimelineChartPage.destroy();
    }

    window.salesTimelineChartPage = new Chart(canvas2.getContext("2d"), {
      type: "line",
      data: {
        labels: labels,
        datasets: [
          {
            label:
              period === "all"
                ? "Total Penjualan (pcs)"
                : "Jumlah Terjual (pcs)",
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
  } else {
    console.error("Canvas salesTimelineChartPage tidak ditemukan!");
  }
}

function loadSalesChartPage(period) {
  updateSalesChartPage(period);
}

// Load riwayat transaksi
async function loadTransactionsHistory() {
  try {
    const response = await authFetch(`${API_URL}/transactions`);
    const transactions = await response.json();
    const tbody = document.getElementById("transactionsList");
    if (!tbody) return;
    if (transactions.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5">Belum ada transaksi</td></tr>';
    } else {
      tbody.innerHTML = transactions
        .map(
          (t) => `
        <tr>
          <td>${t.id}</td>
          <td>${t.product_name || "Produk " + t.product_id}</td>
          <td>${t.type === "IN" ? "➕ Stok Masuk" : "➖ Stok Keluar"}</td>
          <td>${t.qty}</td>
          <td>${new Date(t.created_at).toLocaleString()}</td>
        </tr>
      `,
        )
        .join("");
    }
  } catch (error) {
    console.error("Error loading transactions:", error);
  }
}

// ========== INISIALISASI ==========
document.addEventListener("DOMContentLoaded", async () => {
  if (!checkAuth()) return;

  // Load products terlebih dahulu dan tunggu selesai
  await loadProducts();

  // Update UI berdasarkan role
  updateUIByRole();

  // Tampilkan dashboard
  showPage("dashboard");

  // Klik di luar modal
  window.onclick = function (event) {
    const modal = document.getElementById("editModal");
    if (event.target === modal) closeEditModal();
  };

  console.log(
    `✅ Login sebagai: ${currentUser.role} - ${currentUser.full_name}`,
  );
  console.log(`✅ Jumlah produk: ${allProducts.length}`);
});
