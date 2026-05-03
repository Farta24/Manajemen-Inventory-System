@echo off
title IKEA Inventory Database Backup Tool
color 0A

echo ========================================
echo    IKEA INVENTORY - BACKUP DATABASE
echo ========================================
echo.

:: Set folder backup
set BACKUP_DIR=D:\Project\Inventory-web\backup

:: Buat nama file dengan tanggal
set DATESTAMP=%DATE:~10,4%%DATE:~4,2%%DATE:~7,2%
set TIMESTAMP=%TIME:~0,2%%TIME:~3,2%%TIME:~6,2%
set TIMESTAMP=%TIMESTAMP: =0%
set FILENAME=ikea_backup_%DATESTAMP%_%TIMESTAMP%.sql

echo 📂 Lokasi backup: %BACKUP_DIR%
echo 📄 Nama file: %FILENAME%
echo.

:: Jalankan backup
echo 🔄 Sedang membackup database...
mysqldump -u root -p inventory_db > "%BACKUP_DIR%\%FILENAME%"

:: Cek apakah backup berhasil
if %errorlevel% equ 0 (
    echo.
    echo ========================================
    echo    ✅ BACKUP BERHASIL!
    echo ========================================
    echo.
    echo 📁 File: %FILENAME%
    echo 📏 Ukuran: 
    dir "%BACKUP_DIR%\%FILENAME%" | find "%FILENAME%"
    echo.
    echo 📅 Waktu: %DATE% %TIME%
    echo.
) else (
    echo.
    echo ========================================
    echo    ❌ BACKUP GAGAL!
    echo ========================================
    echo.
    echo Pastikan:
    echo 1. MySQL/XAMPP sedang berjalan
    echo 2. Password database benar
    echo 3. Koneksi database aktif
    echo.
)

echo.
echo Tekan tombol apa saja untuk keluar...
pause > nul