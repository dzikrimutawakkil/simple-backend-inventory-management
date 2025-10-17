const express = require('express');
const router = express.Router();
const multer = require('multer');
const auth = require('../middleware/authMiddleware');
const {
    createBarang,
    updateStok,
    setHarga,
    getStokByDate,
    getHargaByDate
} = require('../controllers/barangController');

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, './uploads/');
    },
    filename: function (req, file, cb) {
        cb(null, new Date().toISOString().replace(/:/g, '-') + file.originalname);
    }
});
const upload = multer({ storage: storage });

// --- Protected Routes ---
// Base CRUD for barang
router.post('/', auth, upload.single('foto'), createBarang);

// Specific function routes
router.post('/:id/stok', auth, updateStok);
router.post('/:id/harga', auth, setHarga);
router.get('/stok', auth, getStokByDate); // e.g., /api/barang/stok?tanggal=2025-10-11
router.get('/harga', auth, getHargaByDate); // e.g., /api/barang/harga?tanggal=2025-10-11

module.exports = router;