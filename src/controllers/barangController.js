// controllers/barangController.js
const pool = require('../config/db');

// @desc    Create a new barang
exports.createBarang = async (req, res) => {
    const { nama_barang, stok, harga } = req.body;

    // Validate input
    if (!nama_barang || !stok || !harga) {
        return res.status(400).json({ msg: "Please provide nama_barang, stok, and harga" });
    }
    if (!req.file) {
        return res.status(400).json({ msg: "Foto is required" });
    }
    
    try {
        // --- Generate Kode Barang: BRG/YY/MM/00001 ---
        const now = new Date();
        const year = now.getFullYear().toString().slice(-2);
        const month = ('0' + (now.getMonth() + 1)).slice(-2);
        
        // Find the last counter for the current month and year
        const countResult = await pool.query(
            "SELECT COUNT(*) FROM master_barang WHERE kode_barang LIKE $1",
            [`BRG/${year}/${month}/%`]
        );
        const counter = parseInt(countResult.rows[0].count) + 1;
        const formattedCounter = counter.toString().padStart(5, '0');
        const kode_barang = `BRG/${year}/${month}/${formattedCounter}`;
        // --------------------------------------------------

        const fotoPath = req.file.path; // Path where multer saved the file

        // Use a transaction to ensure all or nothing
        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // 1. Insert into master_barang
            const barangResult = await client.query(
                "INSERT INTO master_barang (kode_barang, nama_barang, foto) VALUES ($1, $2, $3) RETURNING id",
                [kode_barang, nama_barang, fotoPath]
            );
            const barangId = barangResult.rows[0].id;

            // 2. Insert initial stock into stok_transaksi
            await client.query(
                "INSERT INTO stok_transaksi (id_barang, jumlah) VALUES ($1, $2)",
                [barangId, parseInt(stok)]
            );

            // 3. Insert initial price into harga_history
            await client.query(
                "INSERT INTO harga_history (id_barang, harga, tanggal_berlaku) VALUES ($1, $2, CURRENT_DATE)",
                [barangId, parseFloat(harga)]
            );

            await client.query('COMMIT');
            res.status(201).json({ msg: 'Barang created successfully', kode_barang });

        } catch (e) {
            await client.query('ROLLBACK');
            throw e;
        } finally {
            client.release();
        }

    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Update stock (add or reduce)
exports.updateStok = async (req, res) => {
    const { id } = req.params;
    const { jumlah } = req.body; // positive to add, negative to reduce
    if (!jumlah) {
        return res.status(400).json({ msg: 'Jumlah is required' });
    }

    try {
        await pool.query(
            "INSERT INTO stok_transaksi (id_barang, jumlah) VALUES ($1, $2)",
            [id, parseInt(jumlah)]
        );
        res.json({ msg: 'Stock updated successfully' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Set a new price with an effective date
exports.setHarga = async (req, res) => {
    const { id } = req.params;
    const { harga, tanggal_berlaku } = req.body;
    if (!harga || !tanggal_berlaku) {
        return res.status(400).json({ msg: 'Harga and Tanggal Berlaku are required' });
    }

    try {
        await pool.query(
            "INSERT INTO harga_history (id_barang, harga, tanggal_berlaku) VALUES ($1, $2, $3)",
            [id, parseFloat(harga), tanggal_berlaku]
        );
        res.json({ msg: 'Price set successfully' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Get stock per filtered date
exports.getStokByDate = async (req, res) => {
    const { tanggal } = req.query;
    if (!tanggal) {
        return res.status(400).json({ msg: 'Tanggal query parameter is required' });
    }

    try {
        const result = await pool.query(`
            SELECT 
                b.nama_barang,
                SUM(st.jumlah) AS total_stok
            FROM master_barang b
            JOIN stok_transaksi st ON b.id = st.id_barang
            WHERE st.tanggal_transaksi <= $1
            GROUP BY b.nama_barang;
        `, [tanggal]);
        
        res.json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};

// @desc    Get price per filtered date
exports.getHargaByDate = async (req, res) => {
    const { tanggal } = req.query;
    if (!tanggal) {
        return res.status(400).json({ msg: 'Tanggal query parameter is required' });
    }

    try {
        const result = await pool.query(`
            SELECT DISTINCT ON (b.id)
                b.nama_barang,
                h.harga
            FROM master_barang b
            JOIN harga_history h ON b.id = h.id_barang
            WHERE h.tanggal_berlaku <= $1
            ORDER BY b.id, h.tanggal_berlaku DESC;
        `, [tanggal]);

        res.json(result.rows);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
};